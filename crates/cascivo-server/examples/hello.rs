//! A one-page htmx app: a template, one route, served on 127.0.0.1:3000.
//!
//! Run: `cargo run -p cascivo-server --example hello`

use std::collections::BTreeMap;

use axum::{Router, routing::get};
use cascivo_server::{App, View};
use cascivo_web::{Bundle, Config, Engine, engine::BUNDLE_FORMAT};

const PAGE: &str = "<!doctype html><html><head>{{ theme_script() }}</head>\
<body><main><h1>Hello, {{ name }}</h1></main></body></html>";

#[tokio::main(flavor = "current_thread")]
async fn main() -> std::io::Result<()> {
    let engine = Engine::new(&Bundle {
        format: BUNDLE_FORMAT,
        config: Config::parse("title = \"Hello\"").expect("config"),
        templates: BTreeMap::from([("hello.html".to_string(), PAGE.to_string())]),
        messages: BTreeMap::new(),
        vite_manifest: None,
        css_modules: None,
        data: serde_json::Value::Null,
    })
    .expect("engine");
    let app = App::new(engine).routes(Router::new().route(
        "/",
        get(|| async { View::page("hello.html").ctx(serde_json::json!({ "name": "world" })) }),
    ));
    println!("http://127.0.0.1:3000");
    app.serve("127.0.0.1:3000").await
}
