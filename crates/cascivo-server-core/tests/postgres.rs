//! `PgStore` against a real Postgres: set `CASCIVO_TEST_DATABASE_URL`, e.g.
//! `postgres://postgres@localhost/cascivo_test`. Skipped, with a note, when unset.
#![cfg(feature = "postgres")]

use std::time::Duration;

use cascivo_server_core::{PgStore, Record, SessionId, SessionStore};

async fn store() -> Option<PgStore> {
    let Ok(url) = std::env::var("CASCIVO_TEST_DATABASE_URL") else {
        eprintln!("skipped: CASCIVO_TEST_DATABASE_URL is not set");
        return None;
    };
    let pool = sqlx::postgres::PgPoolOptions::new()
        .max_connections(4)
        .connect(&url)
        .await
        .expect("connect to CASCIVO_TEST_DATABASE_URL");
    let s = PgStore::new(pool);
    s.migrate().await.unwrap();
    // Idempotent.
    s.migrate().await.unwrap();
    Some(s)
}

const TTL: Duration = Duration::from_secs(60);

/// A user name no other test (or earlier run) used, so tests can share one database.
fn unique(prefix: &str) -> String {
    format!("{prefix}-{}", SessionId::generate().unwrap().as_str())
}

#[tokio::test]
async fn roundtrip_upsert_and_delete() {
    let Some(s) = store().await else { return };
    let id = SessionId::generate().unwrap();
    assert_eq!(s.load(&id).await.unwrap(), None);
    let mut r = Record::new(1).unwrap();
    r.data.insert("k".into(), serde_json::json!({"a": [1, 2]}));
    r.user = Some(unique("u"));
    s.save(&id, &r, TTL).await.unwrap();
    assert_eq!(s.load(&id).await.unwrap(), Some(r.clone()));
    r.csrf = "changed".into();
    r.user = None;
    s.save(&id, &r, TTL).await.unwrap();
    assert_eq!(s.load(&id).await.unwrap(), Some(r), "save upserts");
    s.delete(&id).await.unwrap();
    assert_eq!(s.load(&id).await.unwrap(), None);
    s.delete(&id).await.unwrap();
}

#[tokio::test]
async fn expired_rows_are_ignored_and_swept() {
    let Some(s) = store().await else { return };
    let id = SessionId::generate().unwrap();
    s.save(&id, &Record::new(1).unwrap(), Duration::ZERO)
        .await
        .unwrap();
    assert_eq!(s.load(&id).await.unwrap(), None, "expired");
    assert!(s.delete_expired().await.unwrap() >= 1);
}

#[tokio::test]
async fn delete_user_removes_only_that_users_sessions() {
    let Some(s) = store().await else { return };
    let (alice, bob) = (unique("alice"), unique("bob"));
    let mut ids = Vec::new();
    for user in [&alice, &alice, &bob] {
        let id = SessionId::generate().unwrap();
        let mut r = Record::new(1).unwrap();
        r.user = Some(user.clone());
        s.save(&id, &r, TTL).await.unwrap();
        ids.push(id);
    }
    assert_eq!(s.delete_user(&alice).await.unwrap(), 2);
    assert_eq!(s.load(&ids[0]).await.unwrap(), None);
    assert_eq!(s.load(&ids[1]).await.unwrap(), None);
    assert!(s.load(&ids[2]).await.unwrap().is_some());
    assert_eq!(s.delete_user(&alice).await.unwrap(), 0);
    assert_eq!(s.delete_user(&bob).await.unwrap(), 1);
}
