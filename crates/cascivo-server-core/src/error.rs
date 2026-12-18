use std::fmt;

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};

/// A failure in the session, CSRF or header layers: the client sees only the status and its
/// reason phrase; the detail is logged to stderr (never echoed, it may hold internals).
#[derive(Debug)]
pub struct Error {
    /// HTTP status of the response.
    pub status: StatusCode,
    /// Developer-facing cause; logged, never sent to the client.
    pub detail: String,
}

impl Error {
    /// An error answering `status`, with `detail` kept for the log.
    pub fn new(status: StatusCode, detail: impl fmt::Display) -> Self {
        Self {
            status,
            detail: detail.to_string(),
        }
    }

    /// A 500 error with `detail` for the log.
    pub fn internal(detail: impl fmt::Display) -> Self {
        Self::new(StatusCode::INTERNAL_SERVER_ERROR, detail)
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: {}", self.status, self.detail)
    }
}

impl std::error::Error for Error {}

impl From<crate::StoreError> for Error {
    fn from(e: crate::StoreError) -> Self {
        Self::internal(e)
    }
}

impl IntoResponse for Error {
    fn into_response(self) -> Response {
        if self.status.is_server_error() {
            eprintln!("cascivo-server: {self}");
        }
        let reason = self.status.canonical_reason().unwrap_or("Error");
        (self.status, reason).into_response()
    }
}
