//! Sessions: an id in a `__Host-` cookie, the record in a [`SessionStore`], CSRF token and
//! flash messages in the record. Engine layers (`cascivo-server`) plug in through [`Hooks`].

use std::any::{Any, TypeId};
use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use axum::Router;
use axum::extract::{FromRequestParts, Request, State};
use axum::http::request::Parts;
use axum::http::{HeaderMap, HeaderValue, header};
use axum::middleware::{Next, from_fn_with_state};
use axum::response::{IntoResponse, Response};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::stores::CookieStore;
use crate::util::{Local, ct_eq, now, send, token};
use crate::{Error, MaybeSend};

/// A one-time message carried to the next page (same serde shape as `cascivo_web::Flash`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Flash {
    /// `info`, `success`, `warning` or `danger` by convention.
    pub kind: String,
    /// Text shown to the user (an i18n key, or plain text for a JSON API).
    pub message: String,
}

/// A session id: 256 random bits, base64url. The server never adopts an id a client made up:
/// an unknown id starts a new session under a fresh id.
#[derive(Clone, PartialEq, Eq, Hash)]
pub struct SessionId(String);

impl fmt::Debug for SessionId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("SessionId(..)")
    }
}

impl SessionId {
    /// A fresh random id; errors only if the OS random source fails.
    pub fn generate() -> Result<Self, getrandom::Error> {
        token().map(Self)
    }

    /// A cookie value of the right shape (43 base64url characters), or `None`.
    pub fn parse(s: &str) -> Option<Self> {
        (s.len() == 43
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_'))
        .then(|| Self(s.to_owned()))
    }

    /// The id as sent in the cookie.
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// SHA-256 of the id, hex: the key a store persists, so a leaked table or KV namespace
    /// holds no usable session ids.
    pub fn storage_key(&self) -> String {
        Sha256::digest(self.0.as_bytes())
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect()
    }
}

/// What a store persists for one session (serde: JSON in every built-in store).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Record {
    /// Application values by key; always JSON.
    #[serde(default)]
    pub data: serde_json::Map<String, serde_json::Value>,
    /// The synchronizer CSRF token; a new one on every id rotation.
    pub csrf: String,
    /// Messages for the next rendered page.
    #[serde(default)]
    pub flash: Vec<Flash>,
    /// The user this session belongs to ([`Session::set_user_id`]); what
    /// [`SessionStore::delete_user`] revokes by.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user: Option<String>,
    /// Unix seconds: creation (absolute TTL) and last save (idle TTL).
    pub created: u64,
    /// Unix seconds of the last save, for the idle timeout.
    pub touched: u64,
}

impl Record {
    /// A new empty record created at Unix time `now` (seconds) with a random CSRF token; errors if the OS random source fails.
    pub fn new(now: u64) -> Result<Self, getrandom::Error> {
        Ok(Self {
            data: serde_json::Map::new(),
            csrf: token()?,
            flash: Vec::new(),
            user: None,
            created: now,
            touched: now,
        })
    }
}

/// A store failure; the request fails with 500 (the detail is logged, never sent).
#[derive(Debug)]
pub struct StoreError(pub String);

impl fmt::Display for StoreError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "session store: {}", self.0)
    }
}

impl std::error::Error for StoreError {}

/// Where records live. Built in: [`CookieStore`](crate::CookieStore) (stateless, every
/// target), [`MemoryStore`](crate::MemoryStore) (tests, one process),
/// `SqliteStore` (`sqlite`), `PgStore` (`postgres`). A Workers KV store implements this with `MaybeSend` futures,
/// keyed by [`SessionId::storage_key`] with `ttl` as the KV expiration.
pub trait SessionStore: MaybeSend + Sync + 'static {
    /// Returns the record for `id`, or `None` if unknown or expired.
    fn load(
        &self,
        id: &SessionId,
    ) -> impl Future<Output = Result<Option<Record>, StoreError>> + MaybeSend;
    /// `ttl`: when the record may be dropped (the idle or absolute limit, whichever is first).
    fn save(
        &self,
        id: &SessionId,
        r: &Record,
        ttl: Duration,
    ) -> impl Future<Output = Result<(), StoreError>> + MaybeSend;
    /// Removes the record for `id`; absent ids are not an error.
    fn delete(&self, id: &SessionId) -> impl Future<Output = Result<(), StoreError>> + MaybeSend;
    /// Removes every session of `user` (see [`Session::set_user_id`]) and returns how many rows went (expired, not yet swept rows count too):
    /// "log out everywhere" after a password change or an account takeover. The default
    /// errors, so a store written before this method keeps compiling; [`CookieStore`] cannot
    /// support it (nothing is stored server-side).
    fn delete_user(
        &self,
        _user: &str,
    ) -> impl Future<Output = Result<u64, StoreError>> + MaybeSend {
        async {
            Err(StoreError(
                "delete_user is not supported by this store".into(),
            ))
        }
    }
    /// Stateless stores only: the record travels sealed in the cookie. Leave the default.
    fn cookie_store(&self) -> Option<&CookieStore> {
        None
    }
}

/// Cookie `SameSite` attribute.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SameSite {
    /// Sent on top-level navigations from other sites as well as same-site requests.
    Lax,
    /// Sent only on same-site requests.
    Strict,
}

/// Cookie and lifetime settings. The cookie is `HttpOnly; Path=/` always, `Secure` with a
/// `__Host-` name prefix (no `Domain`, so a sibling subdomain cannot set it) unless `secure` is
/// off for plain-HTTP development.
#[derive(Debug, Clone)]
pub struct SessionConfig {
    /// Cookie name.
    pub cookie: &'static str,
    /// Sets the cookie's `Secure` attribute; keep on except for plain-HTTP development.
    pub secure: bool,
    /// Defence in depth only; CSRF protection is the token and the origin check.
    pub same_site: SameSite,
    /// Dropped after this long without a request.
    pub idle: Duration,
    /// Dropped this long after creation (login rotates the id, not this clock).
    pub absolute: Duration,
}

impl Default for SessionConfig {
    fn default() -> Self {
        Self {
            cookie: "cv-session",
            secure: true,
            same_site: SameSite::Lax,
            idle: Duration::from_secs(24 * 3600),
            absolute: Duration::from_secs(7 * 24 * 3600),
        }
    }
}

/// An unchanged session is re-saved (sliding the idle TTL) at most this often.
const REFRESH: u64 = 60;

impl SessionConfig {
    pub(crate) fn cookie_name(&self) -> String {
        if self.secure {
            format!("__Host-{}", self.cookie)
        } else {
            self.cookie.to_owned()
        }
    }

    pub(crate) fn expired(&self, r: &Record, now: u64) -> bool {
        now.saturating_sub(r.touched) > self.idle.as_secs()
            || now.saturating_sub(r.created) > self.absolute.as_secs()
    }

    fn ttl(&self, r: &Record, now: u64) -> u64 {
        let left = self
            .absolute
            .as_secs()
            .saturating_sub(now.saturating_sub(r.created));
        left.min(self.idle.as_secs())
    }
}

/// The request's session (extractor; needs the [`sessions`] layer). A session starts lazily:
/// on the first write or [`csrf_token`](Self::csrf_token) (an engine layer also starts it for a rendered page).
#[derive(Clone)]
pub struct Session(Arc<Mutex<Inner>>);

impl fmt::Debug for Session {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("Session(..)")
    }
}

#[derive(Default)]
struct Inner {
    id: Option<SessionId>,
    record: Record,
    live: bool,
    dirty: bool,
    /// A persisted id to delete at commit (rotated away or destroyed).
    old: Option<SessionId>,
    slots: HashMap<TypeId, Arc<dyn Any + Send + Sync>>,
    now: u64,
    err: Option<String>,
}

impl Inner {
    fn ensure(&mut self) -> bool {
        if !self.live {
            match SessionId::generate().and_then(|id| Ok((id, Record::new(self.now)?))) {
                Ok((id, r)) => {
                    self.id = Some(id);
                    self.record = r;
                    self.live = true;
                    self.dirty = true;
                }
                Err(e) => {
                    self.err = Some(e.to_string());
                    return false;
                }
            }
        }
        true
    }
}

impl Session {
    fn new(loaded: Option<(Option<SessionId>, Record)>, now: u64) -> Self {
        let mut i = Inner {
            now,
            ..Inner::default()
        };
        if let Some((id, r)) = loaded {
            i.id = id;
            i.record = r;
            i.live = true;
        }
        Self(Arc::new(Mutex::new(i)))
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// The value under `key`, or `None` if absent or not a `T`.
    pub fn get<T: DeserializeOwned>(&self, key: &str) -> Option<T> {
        let i = self.lock();
        let v = i.record.data.get(key)?;
        serde_json::from_value(v.clone()).ok()
    }

    /// Stores `value` under `key`; errors if it cannot be serialized to JSON.
    pub fn insert(&self, key: &str, value: impl Serialize) -> Result<(), Error> {
        let v = serde_json::to_value(value).map_err(Error::internal)?;
        let mut i = self.lock();
        if !i.ensure() {
            return Err(Error::internal("no randomness for a session id"));
        }
        i.record.data.insert(key.to_owned(), v);
        i.dirty = true;
        Ok(())
    }

    /// Removes `key` and returns its old value, if any.
    pub fn remove(&self, key: &str) -> Option<serde_json::Value> {
        let mut i = self.lock();
        let v = i.record.data.remove(key)?;
        i.dirty = true;
        Some(v)
    }

    /// A message for the next rendered page (it survives redirects and non-page responses).
    /// `kind` is `info`, `success`, `warning` or `danger` by convention.
    pub fn flash(&self, kind: impl Into<String>, message: impl Into<String>) {
        let mut i = self.lock();
        if i.ensure() {
            i.record.flash.push(Flash {
                kind: kind.into(),
                message: message.into(),
            });
            i.dirty = true;
        }
    }

    /// The pending flash messages, left in place.
    pub fn peek_flash(&self) -> Vec<Flash> {
        self.lock().record.flash.clone()
    }

    /// Takes the pending flash messages (a page is about to show them).
    pub fn take_flash(&self) -> Vec<Flash> {
        let mut i = self.lock();
        let f = std::mem::take(&mut i.record.flash);
        i.dirty |= !f.is_empty();
        f
    }

    /// Binds the session to `user` (any stable id, e.g. the primary key) and starts it. Call it
    /// on login, after [`rotate_id`](Self::rotate_id); stores that can ([`MemoryStore`](crate::MemoryStore),
    /// `SqliteStore`, `PgStore`) then find the session by [`SessionStore::delete_user`].
    pub fn set_user_id(&self, user: impl Into<String>) -> Result<(), Error> {
        let mut i = self.lock();
        if !i.ensure() {
            return Err(Error::internal("no randomness for a session id"));
        }
        i.record.user = Some(user.into());
        i.dirty = true;
        Ok(())
    }

    /// The user bound by [`set_user_id`](Self::set_user_id), if any.
    pub fn user_id(&self) -> Option<String> {
        self.lock().record.user.clone()
    }

    /// The CSRF token if the session is live, without starting one.
    pub fn csrf_if_live(&self) -> Option<String> {
        let i = self.lock();
        i.live.then(|| i.record.csrf.clone())
    }

    /// Starts the session if it is not live yet. Errors only if the OS random source fails.
    pub fn start(&self) -> Result<(), Error> {
        if self.lock().ensure() {
            Ok(())
        } else {
            Err(Error::internal("no randomness for a session id"))
        }
    }

    /// Per-session state of type `T` shared by every clone of this session and living as long
    /// as the request: how an engine layer keeps request-scoped data next to the session. Not
    /// persisted.
    pub fn slot<T: Any + Send + Sync + Default>(&self) -> Arc<T> {
        let mut i = self.lock();
        let any = i
            .slots
            .entry(TypeId::of::<T>())
            .or_insert_with(|| Arc::new(T::default()))
            .clone();
        // Keyed by `TypeId::of::<T>()`, so the downcast cannot fail.
        any.downcast().unwrap_or_default()
    }

    /// A new id and CSRF token, same data. Call it on login and on any privilege change, so an
    /// id planted or seen before (session fixation) is worthless afterwards.
    pub fn rotate_id(&self) {
        let mut i = self.lock();
        if !i.live {
            i.ensure();
            return;
        }
        if i.old.is_none() {
            i.old = i.id.take();
        }
        match SessionId::generate().and_then(|id| Ok((id, token()?))) {
            Ok((id, csrf)) => {
                i.id = Some(id);
                i.record.csrf = csrf;
                i.dirty = true;
            }
            Err(e) => i.err = Some(e.to_string()),
        }
    }

    /// Logout: deletes the stored record and expires the cookie. A later write in the same
    /// request (a "signed out" flash) starts a fresh session.
    pub fn destroy(&self) {
        let mut i = self.lock();
        if i.old.is_none() {
            i.old = i.id.take();
        }
        i.id = None;
        i.record = Record::default();
        i.live = false;
        i.dirty = false;
    }

    /// The CSRF token (starts the session): for responses that are not a rendered page.
    pub fn csrf_token(&self) -> Result<String, Error> {
        let mut i = self.lock();
        if !i.ensure() {
            return Err(Error::internal("no randomness for a session id"));
        }
        Ok(i.record.csrf.clone())
    }

    pub(crate) fn csrf_matches(&self, t: &str) -> bool {
        let i = self.lock();
        i.live && !i.record.csrf.is_empty() && ct_eq(i.record.csrf.as_bytes(), t.as_bytes())
    }
}

impl<S: Sync> FromRequestParts<S> for Session {
    type Rejection = Error;

    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, Self::Rejection> {
        parts
            .extensions
            .get::<Self>()
            .cloned()
            .ok_or_else(|| Error::internal("Session needs the sessions layer"))
    }
}

/// Plug-ins for engine layers (`cascivo-server` fills its template facts through them). Plain
/// function pointers, so the layer stays `Send` on every target.
#[derive(Clone, Copy)]
pub struct Hooks {
    /// Runs once the session is loaded, before the handler; may add request extensions.
    pub before: fn(&Session, &mut axum::http::Extensions),
    /// Runs after the handler, before the session is committed; may change the response and
    /// the session.
    pub after: fn(&Session, &mut Response),
}

impl fmt::Debug for Hooks {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("Hooks(..)")
    }
}

struct SessionRt<St> {
    store: St,
    cfg: SessionConfig,
    name: String,
    hooks: Option<Hooks>,
}

/// Wraps `router` in the session layer over `store`: loads the session, inserts it for the
/// [`Session`] extractor, and saves it (and sets or expires the cookie) after the handler.
/// Put CSRF ([`Csrf::apply`](crate::Csrf::apply)) inside it, i.e. apply it first.
pub fn sessions<St: SessionStore, S: Clone + Send + Sync + 'static>(
    router: Router<S>,
    store: St,
    cfg: SessionConfig,
) -> Router<S> {
    build(router, store, cfg, None)
}

/// [`sessions`] with [`Hooks`] for an engine layer.
pub fn sessions_with<St: SessionStore, S: Clone + Send + Sync + 'static>(
    router: Router<S>,
    store: St,
    cfg: SessionConfig,
    hooks: Hooks,
) -> Router<S> {
    build(router, store, cfg, Some(hooks))
}

fn build<St: SessionStore, S: Clone + Send + Sync + 'static>(
    router: Router<S>,
    store: St,
    cfg: SessionConfig,
    hooks: Option<Hooks>,
) -> Router<S> {
    let rt = Local(Arc::new(SessionRt {
        store,
        name: cfg.cookie_name(),
        cfg,
        hooks,
    }));
    router.layer(from_fn_with_state(rt, layer::<St>))
}

fn layer<St: SessionStore>(
    State(rt): State<Local<Arc<SessionRt<St>>>>,
    req: Request,
    next: Next,
) -> impl Future<Output = Response> + Send {
    send(async move {
        match run(&rt.0, req, next).await {
            Ok(r) | Err(r) => r,
        }
    })
}

fn fail(e: impl Into<Error>) -> Response {
    e.into().into_response()
}

async fn run<St: SessionStore>(
    rt: &SessionRt<St>,
    mut req: Request,
    next: Next,
) -> Result<Response, Response> {
    let now = now();
    let codec = rt.store.cookie_store();
    let raw = read_cookie(req.headers(), &rt.name);
    let mut loaded = None;
    if let Some(v) = raw.as_deref() {
        if let Some(c) = codec {
            loaded = c.open(v, &rt.name).map(|r| (None, r));
        } else if let Some(id) = SessionId::parse(v)
            && let Some(r) = rt.store.load(&id).await.map_err(fail)?
        {
            loaded = Some((Some(id), r));
        }
    }
    if let Some((id, r)) = &loaded
        && rt.cfg.expired(r, now)
    {
        if let Some(id) = id {
            rt.store.delete(id).await.map_err(fail)?;
        }
        loaded = None;
    }
    let session = Session::new(loaded, now);
    req.extensions_mut().insert(session.clone());
    if let Some(h) = rt.hooks {
        (h.before)(&session, req.extensions_mut());
    }

    let mut res = next.run(req).await;

    if let Some(h) = rt.hooks {
        (h.after)(&session, &mut res);
    }

    let (old, save, live) = {
        let mut i = session.lock();
        if let Some(e) = i.err.take() {
            return Err(fail(Error::internal(e)));
        }
        let save = i.live && (i.dirty || now.saturating_sub(i.record.touched) >= REFRESH);
        if save {
            i.record.touched = now;
        }
        (
            i.old.take(),
            save.then(|| (i.id.clone(), i.record.clone())),
            i.live,
        )
    };
    if codec.is_none()
        && let Some(old) = old
    {
        rt.store.delete(&old).await.map_err(fail)?;
    }
    let h = res.headers_mut();
    if let Some((id, rec)) = save {
        let ttl = rt.cfg.ttl(&rec, now);
        let value = match (codec, id) {
            (Some(c), _) => c.seal(&rec, &rt.name).map_err(fail)?,
            (None, Some(id)) => {
                rt.store
                    .save(&id, &rec, Duration::from_secs(ttl))
                    .await
                    .map_err(fail)?;
                id.0
            }
            (None, None) => return Err(fail(Error::internal("live session without an id"))),
        };
        set_cookie(h, &rt.name, &value, ttl, &rt.cfg);
    } else if !live && raw.is_some() {
        set_cookie(h, &rt.name, "", 0, &rt.cfg);
    }
    if live || raw.is_some() {
        h.entry(header::CACHE_CONTROL)
            .or_insert(HeaderValue::from_static("private"));
    }
    Ok(res)
}

/// The first `name=value` pair for `name`; oversized or non-ASCII values read as absent.
fn read_cookie(h: &HeaderMap, name: &str) -> Option<String> {
    h.get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|kv| kv.trim().split_once('='))
        .find(|(k, _)| *k == name)
        .map(|(_, v)| v.to_owned())
        .filter(|v| !v.is_empty() && v.len() <= 4096)
}

fn set_cookie(h: &mut HeaderMap, name: &str, value: &str, max_age: u64, cfg: &SessionConfig) {
    let ss = match cfg.same_site {
        SameSite::Lax => "Lax",
        SameSite::Strict => "Strict",
    };
    let secure = if cfg.secure { "; Secure" } else { "" };
    let c = format!("{name}={value}; Path=/; Max-Age={max_age}; HttpOnly{secure}; SameSite={ss}");
    match HeaderValue::from_str(&c) {
        Ok(v) => {
            h.append(header::SET_COOKIE, v);
        }
        Err(_) => eprintln!("cascivo-server-core: unencodable session cookie"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_and_ttls() {
        let id = SessionId::generate().unwrap();
        assert_eq!(SessionId::parse(id.as_str()), Some(id.clone()));
        assert_eq!(id.storage_key().len(), 64);
        assert_ne!(id.storage_key(), id.as_str());
        assert!(format!("{id:?}").contains(".."), "ids are not logged");
        for bad in [
            "",
            "short",
            &"a".repeat(44),
            &format!("{}=", "a".repeat(42)),
        ] {
            assert_eq!(SessionId::parse(bad), None, "{bad}");
        }

        let cfg = SessionConfig {
            idle: Duration::from_secs(100),
            absolute: Duration::from_secs(1000),
            ..SessionConfig::default()
        };
        let mut r = Record::new(0).unwrap();
        assert!(!cfg.expired(&r, 100));
        assert!(cfg.expired(&r, 101), "idle");
        r.touched = 950;
        assert!(!cfg.expired(&r, 1000));
        assert!(cfg.expired(&r, 1001), "absolute, though active");
        assert_eq!(cfg.ttl(&r, 950), 50, "capped by the absolute limit");
        r.created = 900;
        assert_eq!(cfg.ttl(&r, 950), 100);
    }

    #[test]
    fn reads_the_first_cookie_only() {
        let mut h = HeaderMap::new();
        h.append(header::COOKIE, "a=1; s=first".parse().unwrap());
        h.append(header::COOKIE, "s=second".parse().unwrap());
        assert_eq!(read_cookie(&h, "s").as_deref(), Some("first"));
        assert_eq!(read_cookie(&h, "x"), None);
    }
}
