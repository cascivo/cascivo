//! Engine-free axum building blocks: sessions, CSRF and security headers.
//!
//! This is the part of `cascivo-server` that needs no template engine. An axum SPA or JSON
//! backend that only wants sessions, CSRF protection and a strict CSP depends on this crate and
//! pulls in no minijinja, `cascivo-web` or `cascivo-html`. `cascivo-server` builds on it and
//! re-exports everything here.
//!
//! - [`sessions`] adds the session layer: an id in a `__Host-` cookie, the [`Record`] in a
//!   [`SessionStore`] ([`CookieStore`], [`MemoryStore`], `SqliteStore`, `PgStore`, or your own).
//!   The [`Session`] extractor carries typed data, flash messages, the CSRF token and an
//!   optional user id ([`Session::set_user_id`]) that [`SessionStore::delete_user`] revokes.
//! - [`Csrf`] checks `Sec-Fetch-Site`/`Origin` and the session's synchronizer token on every
//!   unsafe method.
//! - [`Headers`] adds security headers and a CSP with a per-request [`Nonce`].
//!
//! Features: `native` (default), `workers` (wasm32 without tokio; [`MaybeSend`] has no `Send`
//! bound), `sqlite` (`SqliteStore`), `postgres` (`PgStore`).

/// Not public API: helpers shared with `cascivo-server` only. `Local` is `Send` in a
/// workers-only build on any target (so the host can type-check it), which is sound only on
/// single-threaded wasm; nothing outside the cascivo crates may use it. No semver guarantees.
#[doc(hidden)]
#[path = "util.rs"]
pub mod __private;
mod csrf;
mod error;
mod headers;
#[cfg(feature = "postgres")]
mod postgres;
mod session;
mod stores;
use __private as util;

pub use csrf::Csrf;
pub use error::Error;
pub use headers::{Compiled, DEFAULT_CSP, Headers, Nonce};
#[cfg(feature = "postgres")]
pub use postgres::PgStore;
pub use session::{
    Flash, Hooks, Record, SameSite, Session, SessionConfig, SessionId, SessionStore, StoreError,
    sessions, sessions_with,
};
#[cfg(feature = "sqlite")]
pub use stores::SqliteStore;
pub use stores::{CookieStore, MemoryStore};

/// `Send` on native targets, nothing on Workers (`workers` without `native`), whose
/// futures and bindings are `!Send`. Bound traits that must work on both with this.
#[cfg(any(feature = "native", not(feature = "workers")))]
pub trait MaybeSend: Send {}
#[cfg(any(feature = "native", not(feature = "workers")))]
impl<T: Send + ?Sized> MaybeSend for T {}

/// `Send` on native targets, nothing on Workers (`workers` without `native`), whose
/// futures and bindings are `!Send`. Bound traits that must work on both with this.
#[cfg(all(feature = "workers", not(feature = "native")))]
pub trait MaybeSend {}
#[cfg(all(feature = "workers", not(feature = "native")))]
impl<T: ?Sized> MaybeSend for T {}
