//! The resource room's pure logic: schema validation, record versions and patches. No Workers
//! types, so it runs (and is tested) natively; [`super::ResourceRoom`] wraps it in a Durable
//! Object with D1 and WebSocket fan-out.

use std::collections::BTreeMap;

use cascivo_server::{FormErrors, Kind, Msg, Rule};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

/// One record of a resource: its id, whole-record version (1 on create, +1 per write) and data.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Record {
    /// Record id, unique within one tenant's resource.
    pub id: String,
    /// Whole-record version; the writer must echo it back to update or delete.
    pub version: u64,
    /// Field values, already validated against the [`Schema`].
    pub data: Map<String, Value>,
}

/// What subscribers receive after a committed write. A client applies an upsert only when its
/// `version` is newer than the one it holds, so a patch that races the snapshot is harmless.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "lowercase")]
pub enum Patch {
    /// Insert or replace one record.
    Upsert {
        /// The record as committed.
        record: Record,
    },
    /// Remove one record.
    Delete {
        /// Id of the removed record.
        id: String,
        /// Version the record had when it was removed.
        version: u64,
    },
}

/// A write request. `version` is the version the writer last saw: `None` creates the record.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct PutBody {
    #[serde(default)]
    /// Version the writer last saw; `None` asks to create the record.
    pub version: Option<u64>,
    /// Candidate field values; checked against the schema before commit.
    pub data: Value,
}

#[derive(Debug, Clone, PartialEq)]
/// A write to one record, before validation.
pub enum Write {
    /// Create (`version: None`) or update the record at `id`.
    Put {
        /// Target record id.
        id: String,
        /// Version the writer last saw, `None` when creating.
        version: Option<u64>,
        /// Candidate field values.
        data: Value,
    },
    /// Remove the record at `id`.
    Delete {
        /// Target record id.
        id: String,
        /// Version the writer last saw; a mismatch is [`Rejected::Stale`].
        version: u64,
    },
}

/// Why a write was refused, with the HTTP status the room answers.
#[derive(Debug, Clone, PartialEq)]
pub enum Rejected {
    /// 422: the data fails the schema (the `cascivo-server` form error shape).
    Invalid(FormErrors),
    /// 409: the writer's version is stale; `current` is the record now (`None`: it is gone).
    Stale {
        /// The record as it is now, `None` when it is gone.
        current: Option<Record>,
    },
    /// 400: the record id is not a safe identifier.
    BadId,
}

impl Rejected {
    /// The HTTP status this refusal is answered with.
    pub fn status(&self) -> u16 {
        match self {
            Self::Invalid(_) => 422,
            Self::Stale { .. } => 409,
            Self::BadId => 400,
        }
    }

    /// The JSON error body sent to the writer.
    pub fn body(&self) -> Value {
        match self {
            Self::Invalid(errors) => json!({ "error": "invalid", "errors": errors_json(errors) }),
            Self::Stale { current } => json!({ "error": "stale", "current": current }),
            Self::BadId => json!({ "error": "bad_id" }),
        }
    }
}

/// A planned commit: the patch to persist and broadcast, and the version the store must still
/// hold for it to apply (`None`: the record must not exist).
#[derive(Debug, Clone, PartialEq)]
pub struct Commit {
    /// The change to persist and broadcast.
    pub patch: Patch,
    /// Version the stored record must still have (`None`: it must not exist).
    pub expected: Option<u64>,
}

/// A resource's fields. Each field reuses `cascivo-server`'s [`Rule`], so the browser, the
/// htmx server and the room fail a value with the same `cascade.form.*` key.
#[derive(Debug, Clone, Copy)]
pub struct Schema {
    /// Field names with their validation rules.
    pub fields: &'static [(&'static str, Rule)],
}

/// Error keys the form rules have no flag for.
pub const UNKNOWN_FIELD: &str = "livo.room.unknownField";
/// Error key for a write whose data is not a JSON object.
pub const NOT_OBJECT: &str = "livo.room.notObject";

impl Schema {
    /// The data with only schema fields, or every failure. Unknown fields fail rather than
    /// being dropped, so a client built from an older schema finds out.
    pub fn validate(&self, data: &Value) -> Result<Map<String, Value>, FormErrors> {
        let mut errors = FormErrors::default();
        let Some(obj) = data.as_object() else {
            errors.add_form(Msg::new(NOT_OBJECT));
            return Err(errors);
        };
        for key in obj.keys() {
            if !self.fields.iter().any(|(name, _)| name == key) {
                errors.add_form(Msg::new(UNKNOWN_FIELD).arg("name", key));
            }
        }
        let mut out = Map::new();
        for (name, rule) in self.fields {
            let v = obj.get(*name).filter(|v| !v.is_null());
            let raw = match (v, rule.kind) {
                (None, _) => None,
                (Some(Value::Bool(b)), Kind::Checkbox) => Some(if *b { "on" } else { "" }.into()),
                (Some(Value::Number(n)), Kind::Number) => Some(n.to_string()),
                (Some(Value::String(s)), k) if k != Kind::Checkbox && k != Kind::Number => {
                    Some(s.clone())
                }
                (Some(_), _) => {
                    errors.add(name, Msg::new("cascade.form.typeMismatch"));
                    continue;
                }
            };
            if let Some(msg) = rule.check(raw.as_deref()) {
                errors.add(name, msg);
            } else if let Some(v) = v {
                out.insert((*name).to_owned(), v.clone());
            }
        }
        if errors.is_empty() {
            Ok(out)
        } else {
            Err(errors)
        }
    }
}

/// `{ "<field>": [{ "key", "args" }], "": [form-level] }`, the 422 body `cascivo-server` renders.
pub fn errors_json(errors: &FormErrors) -> Value {
    let msg = |m: &Msg| {
        let args: Map<String, Value> = m
            .args
            .iter()
            .map(|(k, v)| ((*k).to_owned(), Value::String(v.clone())))
            .collect();
        json!({ "key": m.key, "args": args })
    };
    let mut out = Map::new();
    for (field, msgs) in errors.fields() {
        out.insert(field.to_owned(), msgs.iter().map(msg).collect());
    }
    if !errors.form().is_empty() {
        out.insert(String::new(), errors.form().iter().map(msg).collect());
    }
    Value::Object(out)
}

/// The `{ "type": "patch", "op", .. }` message the room broadcasts to subscribers.
pub fn patch_message(patch: &Patch) -> Value {
    let mut msg = serde_json::to_value(patch).unwrap_or_default();
    if let Value::Object(m) = &mut msg {
        m.insert("type".into(), "patch".into());
    }
    msg
}

/// The `{ "type": "snapshot", "records" }` message a subscriber gets first.
pub fn snapshot_message(records: &[Record]) -> Value {
    json!({ "type": "snapshot", "records": records })
}

/// A record id: 1–64 of `[A-Za-z0-9_-]`. Ids travel in URL paths and D1 keys.
pub fn valid_id(id: &str) -> bool {
    (1..=64).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

/// A room's Durable Object name, `tenant/resource`, or `None` if either part is unsafe.
pub fn room_name(tenant: &str, resource: &str) -> Option<String> {
    (valid_id(tenant) && valid_id(resource)).then(|| format!("{tenant}/{resource}"))
}

/// The records of one tenant's resource, in memory. Writes go through [`RoomState::plan`] (pure)
/// and, once persisted, [`RoomState::apply`].
#[derive(Debug, Clone, Default, PartialEq)]
pub struct RoomState {
    records: BTreeMap<String, Record>,
}

impl RoomState {
    /// Builds the state from records already persisted, e.g. loaded from D1.
    pub fn from_records(records: impl IntoIterator<Item = Record>) -> Self {
        Self {
            records: records.into_iter().map(|r| (r.id.clone(), r)).collect(),
        }
    }

    /// The record with `id`, if present.
    pub fn get(&self, id: &str) -> Option<&Record> {
        self.records.get(id)
    }

    /// Number of records held.
    pub fn len(&self) -> usize {
        self.records.len()
    }

    /// Whether no records are held.
    pub fn is_empty(&self) -> bool {
        self.records.is_empty()
    }

    /// All records, ordered by id.
    pub fn snapshot(&self) -> Vec<Record> {
        self.records.values().cloned().collect()
    }

    /// Validates `write` and checks its version; changes nothing.
    pub fn plan(&self, schema: &Schema, write: Write) -> Result<Commit, Rejected> {
        let (id, version) = match &write {
            Write::Put { id, version, .. } => (id, *version),
            Write::Delete { id, version } => (id, Some(*version)),
        };
        if !valid_id(id) {
            return Err(Rejected::BadId);
        }
        let current = self.records.get(id);
        if current.map(|r| r.version) != version {
            return Err(Rejected::Stale {
                current: current.cloned(),
            });
        }
        match write {
            Write::Put { id, data, .. } => {
                let data = schema.validate(&data).map_err(Rejected::Invalid)?;
                Ok(Commit {
                    patch: Patch::Upsert {
                        record: Record {
                            id,
                            version: version.map_or(1, |v| v + 1),
                            data,
                        },
                    },
                    expected: version,
                })
            }
            Write::Delete { id, version } => Ok(Commit {
                patch: Patch::Delete { id, version },
                expected: Some(version),
            }),
        }
    }

    /// Applies a persisted patch to the in-memory records.
    pub fn apply(&mut self, patch: &Patch) {
        match patch {
            Patch::Upsert { record } => {
                self.records.insert(record.id.clone(), record.clone());
            }
            Patch::Delete { id, .. } => {
                self.records.remove(id);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TASK: Schema = Schema {
        fields: &[
            ("title", Rule::text().required().max_len(10)),
            ("done", Rule::checkbox()),
            ("estimate", Rule::number().min(0.0).max(40.0)),
        ],
    };

    fn put(id: &str, version: Option<u64>, data: Value) -> Write {
        Write::Put {
            id: id.into(),
            version,
            data,
        }
    }

    fn commit(state: &mut RoomState, w: Write) -> Result<Patch, Rejected> {
        let c = state.plan(&TASK, w)?;
        state.apply(&c.patch);
        Ok(c.patch)
    }

    fn keys(e: &Rejected) -> Value {
        match e {
            Rejected::Invalid(errors) => errors_json(errors),
            other => panic!("expected Invalid, got {other:?}"),
        }
    }

    #[test]
    fn validate_accepts_typed_values_and_keeps_only_schema_fields() {
        let ok = TASK
            .validate(&json!({ "title": "Ship", "done": true, "estimate": 3 }))
            .unwrap();
        assert_eq!(
            Value::Object(ok),
            json!({ "title": "Ship", "done": true, "estimate": 3 })
        );
        // Null and absent optional fields are fine and stay absent.
        let ok = TASK
            .validate(&json!({ "title": "x", "estimate": null }))
            .unwrap();
        assert_eq!(Value::Object(ok), json!({ "title": "x" }));
    }

    #[test]
    fn validate_reports_every_failure_with_form_keys() {
        let err = TASK
            .validate(&json!({ "title": "", "done": "yes", "estimate": 41, "x": 1 }))
            .unwrap_err();
        assert_eq!(
            errors_json(&err),
            json!({
                "title": [{ "key": "cascade.form.valueMissing", "args": {} }],
                "done": [{ "key": "cascade.form.typeMismatch", "args": {} }],
                "estimate": [{ "key": "cascade.form.rangeOverflow", "args": { "max": "40" } }],
                "": [{ "key": UNKNOWN_FIELD, "args": { "name": "x" } }],
            })
        );
        let err = TASK
            .validate(&json!({ "title": "far too long" }))
            .unwrap_err();
        assert_eq!(err.field("title")[0].key, "cascade.form.tooLong");
        let err = TASK.validate(&json!([1])).unwrap_err();
        assert_eq!(err.form()[0].key, NOT_OBJECT);
    }

    #[test]
    fn create_then_update_bumps_the_version() {
        let mut s = RoomState::default();
        let p = commit(&mut s, put("t1", None, json!({ "title": "a" }))).unwrap();
        assert!(matches!(p, Patch::Upsert { ref record } if record.version == 1));
        let p = commit(&mut s, put("t1", Some(1), json!({ "title": "b" }))).unwrap();
        let Patch::Upsert { record } = p else {
            panic!()
        };
        assert_eq!((record.version, &record.data["title"]), (2, &json!("b")));
        assert_eq!(s.get("t1").unwrap().version, 2);
    }

    #[test]
    fn stale_version_is_409_with_the_current_record_and_changes_nothing() {
        let mut s = RoomState::default();
        commit(&mut s, put("t1", None, json!({ "title": "a" }))).unwrap();
        commit(&mut s, put("t1", Some(1), json!({ "title": "theirs" }))).unwrap();
        let before = s.clone();
        let err = commit(&mut s, put("t1", Some(1), json!({ "title": "mine" }))).unwrap_err();
        assert_eq!(err.status(), 409);
        assert_eq!(err.body()["current"]["version"], 2);
        assert_eq!(err.body()["current"]["data"]["title"], "theirs");
        assert_eq!(s, before);
        // Creating an id that exists is stale too, as is writing one that was deleted.
        let err = commit(&mut s, put("t1", None, json!({ "title": "x" }))).unwrap_err();
        assert_eq!(err.status(), 409);
        let err = commit(&mut s, put("gone", Some(3), json!({ "title": "x" }))).unwrap_err();
        assert_eq!(err.body(), json!({ "error": "stale", "current": null }));
    }

    #[test]
    fn version_is_checked_before_the_schema() {
        // A stale writer learns about the conflict first; its data may be valid against the
        // current record once it merges.
        let mut s = RoomState::default();
        commit(&mut s, put("t1", None, json!({ "title": "a" }))).unwrap();
        let err = commit(&mut s, put("t1", Some(9), json!({ "title": "" }))).unwrap_err();
        assert_eq!(err.status(), 409);
        let err = commit(&mut s, put("t1", Some(1), json!({ "title": "" }))).unwrap_err();
        assert_eq!(keys(&err)["title"][0]["key"], "cascade.form.valueMissing");
        assert_eq!(err.status(), 422);
    }

    #[test]
    fn delete_needs_the_current_version() {
        let mut s = RoomState::default();
        commit(&mut s, put("t1", None, json!({ "title": "a" }))).unwrap();
        let err = commit(
            &mut s,
            Write::Delete {
                id: "t1".into(),
                version: 7,
            },
        )
        .unwrap_err();
        assert_eq!(err.status(), 409);
        let c = s
            .plan(
                &TASK,
                Write::Delete {
                    id: "t1".into(),
                    version: 1,
                },
            )
            .unwrap();
        assert_eq!(c.expected, Some(1));
        s.apply(&c.patch);
        assert!(s.is_empty());
        // Recreating starts again at version 1.
        let p = commit(&mut s, put("t1", None, json!({ "title": "b" }))).unwrap();
        assert!(matches!(p, Patch::Upsert { record } if record.version == 1));
    }

    #[test]
    fn ids_and_room_names_are_checked() {
        let mut s = RoomState::default();
        let err = commit(&mut s, put("../x", None, json!({ "title": "a" }))).unwrap_err();
        assert_eq!(err, Rejected::BadId);
        assert!(valid_id("task_1-A"));
        assert!(!valid_id(""));
        assert!(!valid_id(&"a".repeat(65)));
        assert_eq!(room_name("acme", "tasks").as_deref(), Some("acme/tasks"));
        assert_eq!(room_name("acme/x", "tasks"), None);
        assert_eq!(room_name("acme", ""), None);
    }

    #[test]
    fn patches_serialize_as_the_wire_format() {
        let p = Patch::Delete {
            id: "t1".into(),
            version: 2,
        };
        assert_eq!(
            serde_json::to_value(&p).unwrap(),
            json!({ "op": "delete", "id": "t1", "version": 2 })
        );
        let body: PutBody = serde_json::from_value(json!({ "data": { "title": "a" } })).unwrap();
        assert_eq!(body.version, None);
        let snapshot = RoomState::from_records([Record {
            id: "b".into(),
            version: 1,
            data: Map::new(),
        }])
        .snapshot();
        assert_eq!(snapshot.len(), 1);
    }

    /// Wire fixtures for the TypeScript client (`packages/livo/src/fixtures/room-protocol.json`),
    /// built from the real core types so the client tests cannot drift from the room. Set
    /// `CASCIVO_UPDATE_FIXTURES=1` to rewrite the file.
    #[test]
    fn protocol_fixtures_match_the_client_file() {
        let mut s = RoomState::default();
        let a = commit(&mut s, put("t1", None, json!({ "title": "Ship" }))).unwrap();
        let b = commit(
            &mut s,
            put("t2", None, json!({ "title": "Test", "done": true })),
        )
        .unwrap();
        let snapshot = snapshot_message(&s.snapshot());
        let upsert = commit(&mut s, put("t1", Some(1), json!({ "title": "Shipped" }))).unwrap();
        let gone = Patch::Delete {
            id: "t2".into(),
            version: 1,
        };
        let stale = commit(&mut s, put("t1", Some(1), json!({ "title": "Mine" }))).unwrap_err();
        let invalid =
            commit(&mut s, put("t1", Some(2), json!({ "title": "", "x": 1 }))).unwrap_err();
        let missing = commit(&mut s, put("nope", Some(3), json!({ "title": "a" }))).unwrap_err();
        let Patch::Upsert { record } = &upsert else {
            panic!()
        };
        let _ = (a, b);
        let fixtures = json!({
            "snapshot": snapshot,
            "patchUpsert": patch_message(&upsert),
            "patchDelete": patch_message(&gone),
            "putOk": { "record": record },
            "conflict": stale.body(),
            "conflictGone": missing.body(),
            "invalid": invalid.body(),
        });
        assert_eq!(
            (stale.status(), missing.status(), invalid.status()),
            (409, 409, 422)
        );
        // serde_json maps are sorted unless `preserve_order` is on, so the text is deterministic.
        let text = serde_json::to_string_pretty(&fixtures).unwrap() + "\n";
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../packages/livo/src/fixtures/room-protocol.json");
        if std::env::var("CASCIVO_UPDATE_FIXTURES").as_deref() == Ok("1") {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(&path, &text).unwrap();
        } else {
            assert_eq!(std::fs::read_to_string(&path).unwrap(), text);
        }
    }
}
