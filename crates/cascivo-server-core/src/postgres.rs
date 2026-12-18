//! `PgStore`: sessions in Postgres (sqlx).

use std::time::Duration;

use crate::session::{Record, SessionId, SessionStore, StoreError};
use crate::util::now;

/// Records in Postgres (sqlx), keyed by [`SessionId::storage_key`], with the user id in its own
/// indexed column for [`SessionStore::delete_user`]. Call [`migrate`](Self::migrate) once at
/// startup and [`delete_expired`](Self::delete_expired) now and then.
///
/// This crate enables no TLS feature (no OpenSSL): turn on sqlx's `tls-rustls` (or another) in
/// your own manifest for a database that needs TLS.
#[derive(Clone, Debug)]
pub struct PgStore {
    pool: sqlx::PgPool,
}

fn db(e: sqlx::Error) -> StoreError {
    StoreError(e.to_string())
}

#[allow(clippy::cast_possible_wrap)]
fn now_i64() -> i64 {
    now() as i64
}

impl PgStore {
    /// A store over `pool`; call [`migrate`](Self::migrate) once first.
    pub fn new(pool: sqlx::PgPool) -> Self {
        Self { pool }
    }

    /// Creates the `cascivo_sessions` table and its user index if missing (idempotent). An
    /// advisory lock serializes concurrent callers (replicas starting together): bare
    /// `CREATE TABLE IF NOT EXISTS` races on the catalog.
    pub async fn migrate(&self) -> Result<(), StoreError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        sqlx::query("SELECT pg_advisory_xact_lock(hashtext('cascivo_sessions'))")
            .execute(&mut *tx)
            .await
            .map_err(db)?;
        sqlx::query(
            "CREATE TABLE IF NOT EXISTS cascivo_sessions \
             (key TEXT PRIMARY KEY NOT NULL, record JSONB NOT NULL, \
              expires BIGINT NOT NULL, user_id TEXT)",
        )
        .execute(&mut *tx)
        .await
        .map_err(db)?;
        sqlx::query(
            "CREATE INDEX IF NOT EXISTS cascivo_sessions_user ON cascivo_sessions (user_id)",
        )
        .execute(&mut *tx)
        .await
        .map_err(db)?;
        tx.commit().await.map_err(db)
    }

    /// Deletes expired sessions and returns how many; call it periodically, since loads only skip expired rows.
    pub async fn delete_expired(&self) -> Result<u64, StoreError> {
        let r = sqlx::query("DELETE FROM cascivo_sessions WHERE expires <= $1")
            .bind(now_i64())
            .execute(&self.pool)
            .await
            .map_err(db)?;
        Ok(r.rows_affected())
    }
}

impl SessionStore for PgStore {
    async fn load(&self, id: &SessionId) -> Result<Option<Record>, StoreError> {
        let row: Option<String> = sqlx::query_scalar(
            "SELECT record::text FROM cascivo_sessions WHERE key = $1 AND expires > $2",
        )
        .bind(id.storage_key())
        .bind(now_i64())
        .fetch_optional(&self.pool)
        .await
        .map_err(db)?;
        row.map(|s| serde_json::from_str(&s).map_err(|e| StoreError(e.to_string())))
            .transpose()
    }

    async fn save(&self, id: &SessionId, r: &Record, ttl: Duration) -> Result<(), StoreError> {
        let json = serde_json::to_string(r).map_err(|e| StoreError(e.to_string()))?;
        let ttl = i64::try_from(ttl.as_secs()).unwrap_or(i64::MAX);
        sqlx::query(
            "INSERT INTO cascivo_sessions (key, record, expires, user_id) \
             VALUES ($1, $2::jsonb, $3, $4) \
             ON CONFLICT (key) DO UPDATE SET record = EXCLUDED.record, \
             expires = EXCLUDED.expires, user_id = EXCLUDED.user_id",
        )
        .bind(id.storage_key())
        .bind(json)
        .bind(now_i64().saturating_add(ttl))
        .bind(r.user.clone())
        .execute(&self.pool)
        .await
        .map_err(db)?;
        Ok(())
    }

    async fn delete(&self, id: &SessionId) -> Result<(), StoreError> {
        sqlx::query("DELETE FROM cascivo_sessions WHERE key = $1")
            .bind(id.storage_key())
            .execute(&self.pool)
            .await
            .map_err(db)?;
        Ok(())
    }

    async fn delete_user(&self, user: &str) -> Result<u64, StoreError> {
        let r = sqlx::query("DELETE FROM cascivo_sessions WHERE user_id = $1")
            .bind(user)
            .execute(&self.pool)
            .await
            .map_err(db)?;
        Ok(r.rows_affected())
    }
}
