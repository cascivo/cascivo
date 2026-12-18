//! The [`Session`] of an [`App`](crate::App): the engine-free session from
//! `cascivo-server-core` plus what templates need (the user [`Value`], [`ToastKind`] flashes and
//! the [`Facts`] the layer fills).

use std::fmt;
use std::sync::{Mutex, PoisonError};

use axum::extract::FromRequestParts;
use axum::http::Extensions;
use axum::http::request::Parts;
use axum::response::Response;
use cascivo_server_core as core;
use cascivo_web::Flash;
use minijinja::Value;
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::{AppError, Facts, ToastKind, View};

/// The authenticated user as a template value, shared by every clone of one request's session.
#[derive(Default)]
struct UserSlot(Mutex<Option<Value>>);

/// The request's session (extractor; needs [`App::sessions`](crate::App::sessions)). A session
/// starts lazily: on the first write, [`csrf_token`](Self::csrf_token), or a [`View`] response.
/// A thin wrapper over [`cascivo_server_core::Session`]; every method there is here too.
#[derive(Clone)]
pub struct Session(core::Session);

impl fmt::Debug for Session {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("Session(..)")
    }
}

impl Session {
    /// The value under `key`, or `None` if absent or not a `T`.
    pub fn get<T: DeserializeOwned>(&self, key: &str) -> Option<T> {
        self.0.get(key)
    }

    /// Stores `value` under `key`; errors if it cannot be serialized to JSON.
    pub fn insert(&self, key: &str, value: impl Serialize) -> Result<(), AppError> {
        Ok(self.0.insert(key, value)?)
    }

    /// Removes `key` and returns its old value, if any.
    pub fn remove(&self, key: &str) -> Option<serde_json::Value> {
        self.0.remove(key)
    }

    /// A message for the next rendered page (it survives redirects and non-page responses).
    /// `msg_key` is an i18n key, like [`View::toast`].
    pub fn flash(&self, kind: ToastKind, msg_key: impl Into<String>) {
        self.0.flash(kind.as_str(), msg_key);
    }

    /// A new id and CSRF token, same data. Call it on login and on any privilege change, so an
    /// id planted or seen before (session fixation) is worthless afterwards.
    pub fn rotate_id(&self) {
        self.0.rotate_id();
    }

    /// Logout: deletes the stored record and expires the cookie. A later write in the same
    /// request (a "signed out" flash) starts a fresh session.
    pub fn destroy(&self) {
        self.0.destroy();
        *self
            .0
            .slot::<UserSlot>()
            .0
            .lock()
            .unwrap_or_else(PoisonError::into_inner) = None;
    }

    /// The CSRF token (starts the session): for responses that are not a [`View`], which get
    /// it as `request.csrf` anyway.
    pub fn csrf_token(&self) -> Result<String, AppError> {
        Ok(self.0.csrf_token()?)
    }

    /// Binds the session to `user` (a stable id such as the primary key) so
    /// [`SessionStore::delete_user`](crate::SessionStore::delete_user) can revoke it. Call it on
    /// login, after [`rotate_id`](Self::rotate_id).
    pub fn set_user_id(&self, user: impl Into<String>) -> Result<(), AppError> {
        Ok(self.0.set_user_id(user)?)
    }

    /// The user bound by [`set_user_id`](Self::set_user_id), if any.
    pub fn user_id(&self) -> Option<String> {
        self.0.user_id()
    }

    pub(crate) fn from_extensions(e: &Extensions) -> Option<Self> {
        e.get::<core::Session>().cloned().map(Self)
    }

    pub(crate) fn set_user(&self, u: Value) {
        *self
            .0
            .slot::<UserSlot>()
            .0
            .lock()
            .unwrap_or_else(PoisonError::into_inner) = Some(u);
    }
}

/// `take_flash` empties the record's flash (a page is about to show it).
fn facts(s: &core::Session, take_flash: bool) -> Facts {
    let flash = if take_flash {
        s.take_flash()
    } else {
        s.peek_flash()
    };
    Facts {
        locale: s.get::<String>("locale").unwrap_or_default(),
        csrf: s.csrf_if_live(),
        user: s
            .slot::<UserSlot>()
            .0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone(),
        flash: flash
            .into_iter()
            .map(|f| Flash {
                kind: f.kind,
                message: f.message,
            })
            .collect(),
    }
}

fn before(s: &core::Session, ext: &mut Extensions) {
    ext.insert(facts(s, false));
}

fn after(s: &core::Session, res: &mut Response) {
    if res.extensions().get::<View>().is_none() {
        return;
    }
    // A rendered page always has a CSRF token for its forms.
    let _ = s.start();
    let f = facts(s, true);
    match res.extensions_mut().get_mut::<Facts>() {
        Some(h) => {
            h.csrf = h.csrf.take().or(f.csrf);
            h.user = h.user.take().or(f.user);
            h.flash.extend(f.flash);
            if h.locale.is_empty() {
                h.locale = f.locale;
            }
        }
        None => {
            res.extensions_mut().insert(f);
        }
    }
}

pub(crate) const HOOKS: core::Hooks = core::Hooks { before, after };

impl<S: Sync> FromRequestParts<S> for Session {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, Self::Rejection> {
        Self::from_extensions(&parts.extensions)
            .ok_or_else(|| AppError::internal("Session needs App::sessions"))
    }
}
