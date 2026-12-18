//! `SessionStore::delete_user` on every store that supports it.

use std::time::Duration;

use cascivo_server_core::{CookieStore, MemoryStore, Record, SessionId, SessionStore};

const TTL: Duration = Duration::from_secs(60);

async fn exercise<St: SessionStore>(store: &St) {
    let (a1, a2, b) = (
        SessionId::generate().unwrap(),
        SessionId::generate().unwrap(),
        SessionId::generate().unwrap(),
    );
    let mut ra = Record::new(1).unwrap();
    ra.user = Some("alice".into());
    let mut rb = Record::new(1).unwrap();
    rb.user = Some("bob".into());
    let anon = Record::new(1).unwrap();
    store.save(&a1, &ra, TTL).await.unwrap();
    store.save(&a2, &ra, TTL).await.unwrap();
    store.save(&b, &rb, TTL).await.unwrap();
    let c = SessionId::generate().unwrap();
    store.save(&c, &anon, TTL).await.unwrap();

    assert_eq!(store.delete_user("alice").await.unwrap(), 2);
    assert_eq!(store.load(&a1).await.unwrap(), None);
    assert_eq!(store.load(&a2).await.unwrap(), None);
    assert_eq!(store.load(&b).await.unwrap(), Some(rb));
    assert_eq!(
        store.load(&c).await.unwrap(),
        Some(anon),
        "no user: untouched"
    );
    assert_eq!(store.delete_user("alice").await.unwrap(), 0);
}

#[tokio::test]
async fn memory_store() {
    exercise(&MemoryStore::new()).await;
}

#[tokio::test]
async fn cookie_store_is_unsupported() {
    let s = CookieStore::new(&[&[1u8; 32][..]]).unwrap();
    let e = s.delete_user("alice").await.unwrap_err();
    assert!(e.0.contains("not supported"), "{e}");
}

#[test]
fn record_user_is_optional_in_json() {
    let r = Record::new(1).unwrap();
    assert!(!serde_json::to_string(&r).unwrap().contains("user"));
    let old = r#"{"csrf":"x","created":1,"touched":1}"#;
    assert_eq!(serde_json::from_str::<Record>(old).unwrap().user, None);
}

#[cfg(feature = "sqlite")]
#[tokio::test]
async fn sqlite_store() {
    let pool = sqlx::sqlite::SqlitePoolOptions::new()
        .max_connections(1)
        .connect("sqlite::memory:")
        .await
        .unwrap();
    let store = cascivo_server_core::SqliteStore::new(pool);
    store.migrate().await.unwrap();
    store.migrate().await.unwrap();
    exercise(&store).await;
}

#[cfg(feature = "sqlite")]
#[tokio::test]
async fn sqlite_migrate_adds_the_user_column_to_an_old_table() {
    let pool = sqlx::sqlite::SqlitePoolOptions::new()
        .max_connections(1)
        .connect("sqlite::memory:")
        .await
        .unwrap();
    sqlx::query(
        "CREATE TABLE cascivo_sessions \
         (key TEXT PRIMARY KEY NOT NULL, record TEXT NOT NULL, expires INTEGER NOT NULL)",
    )
    .execute(&pool)
    .await
    .unwrap();
    let store = cascivo_server_core::SqliteStore::new(pool);
    store.migrate().await.unwrap();
    exercise(&store).await;
}
