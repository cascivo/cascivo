//! axum layer for dynamic cascivo apps (Phase 3, workstream B1).
//!
//! Handlers return data as a [`View`]; the [`App`] layer renders it with a
//! [`cascivo_web::Engine`]: the whole page, or only the named block for a (non-boosted) htmx
//! request, plus out-of-band swaps, toasts and `HX-*` response headers. One template gives both
//! shapes, so a fragment is always the same markup as that part of the page
//! ([`check_fragment`]). Every response gets security headers and a strict CSP whose
//! per-request [`Nonce`] the engine's `theme_script()` and `islands_script()` carry.
//!
//! Sessions ([`App::sessions`]: [`CookieStore`], [`MemoryStore`], `SqliteStore`, or any
//! [`SessionStore`]) carry the CSRF token and flash messages and fill [`Facts`]; [`Csrf`]
//! checks every unsafe method; an [`Authenticator`] ([`App::auth`]) feeds [`User`] and
//! [`MaybeUser`].
//!
//! Server islands ([`App::islands`], [`App::server_island`], [`IslandKey::placeholder`]) load
//! a fragment after the page with HMAC-signed, expiring props. [`sse`] streams [`Fragment`]s
//! for the htmx `sse` extension (or Datastar, feature `datastar`); [`Hub`] fans them out by
//! allowlisted topic (`native` only: Workers have no fan-out without Durable Objects).
//!
//! Untrusted input: `HX-*` request headers are facts ([`Hx`]); they never pick a template or a
//! block. Redirect targets are [`LocalPath`]s.
//!
//! The engine-free parts (sessions, stores, [`Csrf`], [`Headers`], [`Nonce`]) live in
//! `cascivo-server-core`, re-exported here; depend on it directly for an app without templates.
//!
//! Features: `native` (default; tokio, [`App::serve`], [`Hub`], SSE keep-alive), `datastar`, `password` (default; Argon2id),
//! `sqlite` (`SqliteStore`, sqlx), `postgres` (`PgStore`) and `workers` (wasm32 Workers without
//! tokio; [`MaybeSend`] has no `Send` bound when `native` is off).

mod app;
mod auth;
mod error;
mod form_view;
mod forms;
mod hx;
mod islands;
mod locale;
mod multipart;
mod path;
mod session;
mod sse;
mod util;
mod view;

pub use app::{App, Facts};
pub use auth::{Authenticator, MaybeUser, OAuthCallback, OAuthStart, User};
#[cfg(feature = "password")]
pub use auth::{hash_password, verify_password};
#[cfg(feature = "postgres")]
pub use cascivo_server_core::PgStore;
#[cfg(feature = "sqlite")]
pub use cascivo_server_core::SqliteStore;
pub use cascivo_server_core::{
    CookieStore, Csrf, Headers, MaybeSend, MemoryStore, Nonce, Record, SameSite, SessionConfig,
    SessionId, SessionStore, StoreError,
};
pub use cascivo_web::{Engine, Flash, ReqCtx};
pub use error::AppError;
pub use forms::{
    DEFAULT_MESSAGES, FORM_LIMIT, Form, FormErrors, FormState, Kind, MSG_PREFIX, Msg, Rule,
    Submission, Validate, Values, parse as parse_form,
};
pub use hx::Hx;
pub use islands::{ISLAND_PREFIX, IslandError, IslandKey};
pub use multipart::{
    File as UploadedFile, MultipartForm, UPLOAD_LIMIT, boundary as multipart_boundary,
    parse_multipart,
};
pub use path::{LocalPath, LocalPathError, see_other};
pub use session::Session;
pub use sse::{Fragment, sse};
#[cfg(feature = "native")]
pub use sse::{Hub, HubError, Subscription};
#[cfg(feature = "datastar")]
pub use sse::{PatchMode, patch_elements, patch_signals};
pub use view::{ToastKind, View, check_fragment};
