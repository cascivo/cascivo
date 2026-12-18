//! Sessions, CSRF and security headers on a plain axum `Router`: no template engine anywhere.

use axum::Router;
use axum::body::{Body, to_bytes};
use axum::extract::Extension;
use axum::http::{Request, StatusCode, header};
use axum::response::Response;
use axum::routing::{get, post};
use cascivo_server_core::{
    CookieStore, Csrf, Error, Headers, MemoryStore, Nonce, Session, SessionConfig, SessionStore,
    sessions,
};
use tower::ServiceExt;

async fn token(s: Session) -> Result<String, Error> {
    s.csrf_token()
}

async fn put(s: Session) -> Result<&'static str, Error> {
    s.insert("n", 7)?;
    Ok("ok")
}

async fn read(s: Session) -> String {
    format!("{:?}", s.get::<u32>("n"))
}

async fn login(s: Session) -> Result<&'static str, Error> {
    s.rotate_id();
    s.set_user_id("u1")?;
    Ok("in")
}

async fn nonce(Extension(n): Extension<Nonce>) -> String {
    n.as_str().to_owned()
}

fn cfg() -> SessionConfig {
    SessionConfig {
        secure: false,
        ..SessionConfig::default()
    }
}

fn app<St: SessionStore>(store: St) -> Router {
    let r = Router::new()
        .route("/csrf", get(token))
        .route("/put", post(put))
        .route("/read", get(read))
        .route("/login", post(login))
        .route("/nonce", get(nonce));
    let r = sessions(Csrf::default().apply(r, true), store, cfg());
    Headers::default().layer(r).unwrap()
}

fn req(method: &str, uri: &str, cookie: Option<&str>, csrf: Option<&str>) -> Request<Body> {
    let mut b = Request::builder().method(method).uri(uri);
    if let Some(c) = cookie {
        b = b.header(header::COOKIE, c);
    }
    if let Some(t) = csrf {
        b = b.header("x-csrf-token", t);
    }
    b.body(Body::empty()).unwrap()
}

async fn text(r: Response) -> String {
    String::from_utf8(to_bytes(r.into_body(), 1 << 20).await.unwrap().to_vec()).unwrap()
}

fn cookie(r: &Response) -> String {
    r.headers()
        .get(header::SET_COOKIE)
        .expect("set-cookie")
        .to_str()
        .unwrap()
        .split(';')
        .next()
        .unwrap()
        .to_owned()
}

#[tokio::test]
async fn session_csrf_roundtrip_on_each_store() {
    let stores: [Box<dyn Fn() -> Router>; 2] = [
        Box::new(|| app(MemoryStore::new())),
        Box::new(|| app(CookieStore::new(&[&[7u8; 32][..]]).unwrap())),
    ];
    for mk in stores {
        let app = mk();
        let r = app
            .clone()
            .oneshot(req("GET", "/csrf", None, None))
            .await
            .unwrap();
        let c = cookie(&r);
        let t = text(r).await;
        assert_eq!(t.len(), 43);
        // Unsafe method without a token: refused. With it: the write lands in the session.
        let r = app
            .clone()
            .oneshot(req("POST", "/put", Some(&c), None))
            .await
            .unwrap();
        assert_eq!(r.status(), StatusCode::FORBIDDEN);
        let r = app
            .clone()
            .oneshot(req("POST", "/put", Some(&c), Some(&t)))
            .await
            .unwrap();
        assert_eq!(r.status(), StatusCode::OK);
        let c = cookie(&r);
        let r = app
            .oneshot(req("GET", "/read", Some(&c), None))
            .await
            .unwrap();
        assert_eq!(text(r).await, "Some(7)");
    }
}

#[tokio::test]
async fn cross_origin_is_refused_even_with_a_token() {
    let app = app(MemoryStore::new());
    let r = app
        .clone()
        .oneshot(req("GET", "/csrf", None, None))
        .await
        .unwrap();
    let (c, t) = (cookie(&r), text(r).await);
    let mut q = req("POST", "/put", Some(&c), Some(&t));
    q.headers_mut()
        .insert("sec-fetch-site", "cross-site".parse().unwrap());
    assert_eq!(
        app.oneshot(q).await.unwrap().status(),
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn headers_and_nonce() {
    let app = app(MemoryStore::new());
    let r = app.oneshot(req("GET", "/nonce", None, None)).await.unwrap();
    let csp = r
        .headers()
        .get(header::CONTENT_SECURITY_POLICY)
        .unwrap()
        .to_str()
        .unwrap()
        .to_owned();
    assert_eq!(r.headers()["x-content-type-options"], "nosniff");
    let n = text(r).await;
    assert!(csp.contains(&format!("'nonce-{n}'")), "{csp}");
}

#[tokio::test]
async fn login_binds_the_user_and_rotates_the_id() {
    let store = MemoryStore::new();
    let app = app(store.clone());
    let r = app
        .clone()
        .oneshot(req("GET", "/csrf", None, None))
        .await
        .unwrap();
    let (before, t) = (cookie(&r), text(r).await);
    let r = app
        .oneshot(req("POST", "/login", Some(&before), Some(&t)))
        .await
        .unwrap();
    assert_ne!(cookie(&r), before, "id rotated");
    assert_eq!(
        store.delete_user("u1").await.unwrap(),
        1,
        "old id gone, new one bound"
    );
}

#[tokio::test]
async fn session_without_the_layer_is_a_500() {
    let app = Router::new().route("/csrf", get(token));
    let r = app.oneshot(req("GET", "/csrf", None, None)).await.unwrap();
    assert_eq!(r.status(), StatusCode::INTERNAL_SERVER_ERROR);
}

/// The point of the crate: no engine in its dependency tree.
#[test]
fn manifest_has_no_engine_dependency() {
    let m = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/Cargo.toml")).unwrap();
    for banned in ["minijinja", "cascivo-web", "cascivo-html"] {
        assert!(!m.contains(banned), "{banned} must not be a dependency");
    }
}
