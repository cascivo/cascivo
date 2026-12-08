//! The smallest Worker: an axum router behind `serve_router`. Compiles for wasm32 only; deploy
//! it with `wrangler`.
//!
//! Build: `cargo build -p cascivo-worker --example hello --target wasm32-unknown-unknown`
#![cfg_attr(target_arch = "wasm32", no_main)]

#[cfg(target_arch = "wasm32")]
mod worker_app {
    use axum::{Router, routing::get};

    #[worker::event(fetch)]
    async fn fetch(
        req: worker::HttpRequest,
        env: worker::Env,
        _ctx: worker::Context,
    ) -> worker::Result<axum::http::Response<axum::body::Body>> {
        let router = Router::new().route("/", get(|| async { "hello from cascivo-worker" }));
        cascivo_worker::serve_router(req, env, &router).await
    }
}

#[cfg(not(target_arch = "wasm32"))]
fn main() {
    eprintln!("this example targets wasm32-unknown-unknown; see the doc comment");
}
