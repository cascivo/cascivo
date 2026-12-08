//! Resource rooms: one Durable Object per tenant and resource that serialises writes, keeps D1
//! in step and pushes patches to subscribers (livo proposal §3.7, §3.8).
//!
//! The room's HTTP surface, under `/t/{tenant}/r/{resource}`:
//!
//! - `GET  /snapshot`: `{ "records": [Record] }`.
//! - `GET  /subscribe` (WebSocket upgrade): first message `{ "type": "snapshot", "records" }`,
//!   then `{ "type": "patch", "op": "upsert" | "delete", .. }` per committed write.
//! - `PUT  /records/{id}` with `{ "version": n | null, "data": {..} }`: 200 `{ "record" }`;
//!   409 `{ "error": "stale", "current" }`; 422 `{ "error": "invalid", "errors" }`.
//! - `DELETE /records/{id}?version=n`: 200, or 409 as above.
//!
//! Subscribers use the hibernation API (`state.accept_web_socket`), so an idle room with open
//! sockets is evicted from memory and not billed for duration; the records reload from D1.
//!
//! ```ignore
//! const CONFIG: RoomConfig = RoomConfig { db: "DB", schema };
//! cascivo_worker::resource_room!(TaskRoom, CONFIG);
//!
//! #[worker::event(fetch)]
//! async fn fetch(req: worker::Request, env: worker::Env, _: worker::Context) -> worker::Result<worker::Response> {
//!     match cascivo_worker::room::route(req, &env, "ROOMS", &CONFIG).await? {
//!         Some(res) => Ok(res),
//!         None => worker::Response::error("not found", 404),
//!     }
//! }
//! ```

mod core;

use std::cell::RefCell;

use futures_util::lock::Mutex;
use serde::Deserialize;
use serde_json::{Value, json};
use worker::wasm_bindgen::JsValue;
use worker::{
    Env, Method, Request, Response, Result, State, WebSocket, WebSocketIncomingMessage,
    WebSocketPair,
};

pub use self::core::{
    Commit, NOT_OBJECT, Patch, PutBody, Record, Rejected, RoomState, Schema, UNKNOWN_FIELD, Write,
    errors_json, patch_message, room_name, snapshot_message, valid_id,
};

/// The D1 table every room writes. Rows are keyed by tenant, resource and id, so one database
/// holds all tenants (tenant isolation is the room address, not a database per tenant).
pub const MIGRATION: &str = "CREATE TABLE IF NOT EXISTS livo_records (
  tenant TEXT NOT NULL,
  resource TEXT NOT NULL,
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (tenant, resource, id)
)";

/// What a room needs: its D1 binding and the schema of each resource it may serve.
#[derive(Clone, Copy)]
pub struct RoomConfig {
    /// Name of the D1 binding the room persists to.
    pub db: &'static str,
    /// Looks up a resource's schema by name; `None` for an unknown resource.
    pub schema: fn(resource: &str) -> Option<Schema>,
}

/// Forwards `/t/{tenant}/r/{resource}/..` to that room in the `binding` namespace. `None` for
/// any other path. The tenant comes from the path here; a real app derives it from the
/// authenticated user (Cloudflare Access) and never trusts the client for it. An unknown
/// resource is a 404 here, before any Durable Object is created for it.
pub async fn route(
    req: Request,
    env: &Env,
    binding: &str,
    config: &RoomConfig,
) -> Result<Option<Response>> {
    let path = req.path();
    let mut segs = path.trim_start_matches('/').split('/');
    let (Some("t"), Some(tenant), Some("r"), Some(resource)) =
        (segs.next(), segs.next(), segs.next(), segs.next())
    else {
        return Ok(None);
    };
    let Some(name) = room_name(tenant, resource) else {
        return Response::error("bad room", 400).map(Some);
    };
    if (config.schema)(resource).is_none() {
        return Response::error("unknown resource", 404).map(Some);
    }
    let stub = env.durable_object(binding)?.get_by_name(&name)?;
    stub.fetch_with_request(req).await.map(Some)
}

/// The room behind a Durable Object class; see [`resource_room!`] for the class itself.
pub struct ResourceRoom {
    state: State,
    env: Env,
    config: RoomConfig,
    records: RefCell<Option<RoomState>>,
    /// Held across a write's D1 round trip: D1 calls are not storage operations, so the DO's
    /// input gate would otherwise let a second write interleave and both pass the version check.
    writing: Mutex<()>,
}

#[derive(Deserialize)]
struct Row {
    id: String,
    version: u64,
    data: String,
}

#[derive(Deserialize)]
struct DeleteQuery {
    version: u64,
}

fn json_response(status: u16, body: &Value) -> Result<Response> {
    Ok(Response::from_json(body)?.with_status(status))
}

impl ResourceRoom {
    /// Builds a room around the Durable Object `state`, with an empty (lazily loaded) cache.
    pub fn new(state: State, env: Env, config: RoomConfig) -> Self {
        Self {
            state,
            env,
            config,
            records: RefCell::new(None),
            writing: Mutex::new(()),
        }
    }

    /// `(tenant, resource)` from the request path (`/t/{tenant}/r/{resource}/..`, as [`route`]
    /// forwards it). Where the runtime exposes the object's name it must match, so a stub
    /// called with another room's path fails closed; the path is used because the name is not
    /// guaranteed inside the object on every runtime.
    fn address(&self, path: &str) -> Option<(String, String)> {
        let mut segs = path.trim_start_matches('/').split('/');
        let (Some("t"), Some(t), Some("r"), Some(r)) =
            (segs.next(), segs.next(), segs.next(), segs.next())
        else {
            return None;
        };
        let name = room_name(t, r)?;
        if self.state.id().name().is_some_and(|n| n != name) {
            return None;
        }
        Some((t.to_owned(), r.to_owned()))
    }

    async fn load(&self, (tenant, resource): &(String, String)) -> Result<()> {
        if self.records.borrow().is_some() {
            return Ok(());
        }
        let rows = self
            .env
            .d1(self.config.db)?
            .prepare(
                "SELECT id, version, data FROM livo_records WHERE tenant = ?1 AND resource = ?2",
            )
            .bind(&[tenant.as_str().into(), resource.as_str().into()])?
            .all()
            .await?
            .results::<Row>()?;
        let mut records = Vec::with_capacity(rows.len());
        for row in rows {
            let data = serde_json::from_str(&row.data)?;
            records.push(Record {
                id: row.id,
                version: row.version,
                data,
            });
        }
        // Another event may have loaded while this one awaited D1; the first load wins.
        self.records
            .borrow_mut()
            .get_or_insert_with(|| RoomState::from_records(records));
        Ok(())
    }

    fn snapshot(&self) -> Vec<Record> {
        self.records
            .borrow()
            .as_ref()
            .map(RoomState::snapshot)
            .unwrap_or_default()
    }

    /// Handles an HTTP or WebSocket-upgrade request forwarded by [`route`].
    pub async fn fetch(&self, mut req: Request) -> Result<Response> {
        let path = req.path();
        let Some(addr) = self.address(&path) else {
            return Response::error("wrong room", 400);
        };
        let Some(schema) = (self.config.schema)(&addr.1) else {
            return Response::error("unknown resource", 404);
        };
        let tail: Vec<&str> = path.trim_start_matches('/').split('/').skip(4).collect();
        match (req.method(), tail.as_slice()) {
            (Method::Get, ["snapshot"]) => {
                self.load(&addr).await?;
                json_response(200, &json!({ "records": self.snapshot() }))
            }
            (Method::Get, ["subscribe"]) => {
                if req.headers().get("Upgrade")?.as_deref() != Some("websocket") {
                    return Response::error("expected a WebSocket upgrade", 426);
                }
                self.load(&addr).await?;
                let pair = WebSocketPair::new()?;
                self.state.accept_web_socket(&pair.server);
                pair.server.send(&snapshot_message(&self.snapshot()))?;
                Response::from_websocket(pair.client)
            }
            (Method::Put, ["records", id]) => {
                let body: PutBody = match req.json().await {
                    Ok(b) => b,
                    Err(_) => return Response::error("bad body", 400),
                };
                let write = Write::Put {
                    id: (*id).to_owned(),
                    version: body.version,
                    data: body.data,
                };
                self.write(&addr, &schema, write).await
            }
            (Method::Delete, ["records", id]) => {
                let Ok(q) = req.query::<DeleteQuery>() else {
                    return Response::error("version required", 400);
                };
                let write = Write::Delete {
                    id: (*id).to_owned(),
                    version: q.version,
                };
                self.write(&addr, &schema, write).await
            }
            _ => Response::error("not found", 404),
        }
    }

    async fn write(
        &self,
        addr: &(String, String),
        schema: &Schema,
        write: Write,
    ) -> Result<Response> {
        let _guard = self.writing.lock().await;
        self.load(addr).await?;
        let planned = self
            .records
            .borrow()
            .as_ref()
            .map(|s| s.plan(schema, write));
        let commit = match planned {
            Some(Ok(c)) => c,
            Some(Err(rejected)) => return json_response(rejected.status(), &rejected.body()),
            None => return Response::error("room not loaded", 500),
        };
        let persisted = match self.persist(addr, &commit).await {
            Ok(p) => p,
            Err(e) => {
                // D1 may have committed before the error reached us: drop the cache so the
                // next event reloads the truth instead of serving a stale version.
                self.records.borrow_mut().take();
                return Err(e);
            }
        };
        if !persisted {
            // D1 no longer matches memory (a write from outside the room): reload and let the
            // client retry against what is there now.
            self.records.borrow_mut().take();
            self.load(addr).await?;
            let id = match &commit.patch {
                Patch::Upsert { record } => &record.id,
                Patch::Delete { id, .. } => id,
            };
            let current = self
                .records
                .borrow()
                .as_ref()
                .and_then(|s| s.get(id).cloned());
            let rejected = Rejected::Stale { current };
            return json_response(rejected.status(), &rejected.body());
        }
        if let Some(s) = self.records.borrow_mut().as_mut() {
            s.apply(&commit.patch);
        }
        self.broadcast(&commit.patch);
        match commit.patch {
            Patch::Upsert { record } => json_response(200, &json!({ "record": record })),
            Patch::Delete { id, version } => {
                json_response(200, &json!({ "deleted": id, "version": version }))
            }
        }
    }

    /// Writes the commit to D1 only if the row still has the expected version. `false`: it
    /// did not (0 rows changed).
    async fn persist(
        &self,
        (tenant, resource): &(String, String),
        commit: &Commit,
    ) -> Result<bool> {
        let (tenant, resource) = (tenant.as_str(), resource.as_str());
        let db = self.env.d1(self.config.db)?;
        let n = |v: u64| JsValue::from_f64(v as f64);
        let stmt = match (&commit.patch, commit.expected) {
            (Patch::Upsert { record }, None) => db
                .prepare(
                    "INSERT INTO livo_records (tenant, resource, id, version, data) \
                     VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT DO NOTHING",
                )
                .bind(&[
                    tenant.into(),
                    resource.into(),
                    record.id.as_str().into(),
                    n(record.version),
                    serde_json::to_string(&record.data)?.into(),
                ])?,
            (Patch::Upsert { record }, Some(expected)) => db
                .prepare(
                    "UPDATE livo_records SET version = ?4, data = ?5 \
                     WHERE tenant = ?1 AND resource = ?2 AND id = ?3 AND version = ?6",
                )
                .bind(&[
                    tenant.into(),
                    resource.into(),
                    record.id.as_str().into(),
                    n(record.version),
                    serde_json::to_string(&record.data)?.into(),
                    n(expected),
                ])?,
            (Patch::Delete { id, version }, _) => db
                .prepare(
                    "DELETE FROM livo_records \
                     WHERE tenant = ?1 AND resource = ?2 AND id = ?3 AND version = ?4",
                )
                .bind(&[
                    tenant.into(),
                    resource.into(),
                    id.as_str().into(),
                    n(*version),
                ])?,
        };
        match stmt.run().await?.meta()?.and_then(|m| m.changes) {
            Some(n) => Ok(n == 1),
            // Unknown is not "0 rows": report an error (the cache is dropped) rather than a 409.
            None => Err(worker::Error::RustError(
                "D1 returned no change count".into(),
            )),
        }
    }

    /// Sends the patch to every subscriber; a socket that fails is closed (its client
    /// reconnects and gets a fresh snapshot).
    fn broadcast(&self, patch: &Patch) {
        let Ok(text) = serde_json::to_string(&patch_message(patch)) else {
            return;
        };
        for ws in self.state.get_websockets() {
            if ws.send_with_str(&text).is_err() {
                let _ = ws.close(Some(1011), Some("send failed"));
            }
        }
    }

    /// Subscribers only listen; a client message is ignored.
    pub async fn websocket_message(
        &self,
        _ws: WebSocket,
        _msg: WebSocketIncomingMessage,
    ) -> Result<()> {
        Ok(())
    }

    /// Closes the socket, mapping close codes that may not be sent to 1000.
    pub async fn websocket_close(&self, ws: WebSocket, code: usize, reason: String) -> Result<()> {
        // Only these codes may be sent; reserved ones (1004-1006, 1015, ..) become 1000.
        let code = u16::try_from(code)
            .ok()
            .filter(|c| matches!(c, 1000..=1003 | 1007..=1014 | 3000..=4999))
            .unwrap_or(1000);
        let _ = ws.close(Some(code), Some(reason));
        Ok(())
    }

    /// A socket that errored is closed; its client reconnects and gets a fresh snapshot. The
    /// workers-rs default for this event panics, which would abort the room.
    pub async fn websocket_error(&self, ws: WebSocket) -> Result<()> {
        let _ = ws.close(Some(1011), Some("error"));
        Ok(())
    }
}

/// Declares a Durable Object class `$name` that is a [`ResourceRoom`] with `$config`. The class
/// must be exported from the Worker's own crate (and bound in `wrangler.jsonc` with a
/// `new_sqlite_classes` migration), so it is a macro rather than a type here.
#[macro_export]
macro_rules! resource_room {
    ($name:ident, $config:expr) => {
        #[::worker::durable_object]
        pub struct $name($crate::room::ResourceRoom);

        impl ::worker::DurableObject for $name {
            fn new(state: ::worker::State, env: ::worker::Env) -> Self {
                Self($crate::room::ResourceRoom::new(state, env, $config))
            }

            async fn fetch(&self, req: ::worker::Request) -> ::worker::Result<::worker::Response> {
                self.0.fetch(req).await
            }

            async fn websocket_message(
                &self,
                ws: ::worker::WebSocket,
                msg: ::worker::WebSocketIncomingMessage,
            ) -> ::worker::Result<()> {
                self.0.websocket_message(ws, msg).await
            }

            async fn websocket_close(
                &self,
                ws: ::worker::WebSocket,
                code: usize,
                reason: String,
                _was_clean: bool,
            ) -> ::worker::Result<()> {
                self.0.websocket_close(ws, code, reason).await
            }

            async fn websocket_error(
                &self,
                ws: ::worker::WebSocket,
                _error: ::worker::Error,
            ) -> ::worker::Result<()> {
                self.0.websocket_error(ws).await
            }
        }
    };
}
