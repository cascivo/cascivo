//! An axum JSON backend with sessions, CSRF and security headers, and no template engine:
//! `cargo run -p cascivo-server-core --example spa_backend`, then
//! `curl -i -c jar localhost:3000/csrf` and
//! `curl -b jar -H "x-csrf-token: <token>" -X POST localhost:3000/login`.

use axum::routing::{get, post};
use axum::{Json, Router};
use cascivo_server_core::{Csrf, Headers, MemoryStore, Session, SessionConfig, sessions};
use serde_json::{Value, json};

async fn token(s: Session) -> Result<Json<Value>, cascivo_server_core::Error> {
    Ok(Json(json!({ "csrf": s.csrf_token()? })))
}

async fn login(s: Session) -> Result<Json<Value>, cascivo_server_core::Error> {
    // Rotate the id on every privilege change, then bind the user so "log out everywhere"
    // (`SessionStore::delete_user`) can find the session.
    s.rotate_id();
    s.set_user_id("user-1")?;
    Ok(Json(json!({ "user": s.user_id() })))
}

async fn logout(s: Session) -> Json<Value> {
    s.destroy();
    Json(json!({ "ok": true }))
}

fn app() -> Router {
    // Innermost first: routes, CSRF, sessions, security headers.
    let r = Router::new()
        .route("/csrf", get(token))
        .route("/login", post(login))
        .route("/logout", post(logout));
    let r = Csrf::default().apply(r, true);
    let r = sessions(
        r,
        MemoryStore::new(),
        // Plain HTTP on localhost: no `__Host-` prefix and `Secure` cookie.
        SessionConfig {
            secure: false,
            ..SessionConfig::default()
        },
    );
    Headers::default()
        .layer(r)
        .unwrap_or_else(|e| panic!("headers: {e}"))
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> std::io::Result<()> {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?;
    axum::serve(listener, app()).await
}
