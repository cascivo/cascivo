use std::fmt::Write as _;

use std::sync::Arc;

use axum::Router;
use axum::extract::{Request, State};
use axum::http::{HeaderMap, HeaderName, HeaderValue, header};
use axum::middleware::{Next, from_fn_with_state};
use axum::response::{IntoResponse, Response};

use crate::Error;

/// The CSP nonce of one request: 128 random bits, hex. In the request extensions
/// (`Extension<Nonce>`) and in every template as `request.nonce`; `theme_script()` and
/// `islands_script()` add it themselves.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Nonce(String);

impl Nonce {
    /// A fresh random 128-bit nonce; errors only if the OS random source fails.
    pub fn generate() -> Result<Self, getrandom::Error> {
        let mut b = [0u8; 16];
        getrandom::fill(&mut b)?;
        let mut s = String::with_capacity(32);
        for x in b {
            let _ = write!(s, "{x:02x}");
        }
        Ok(Self(s))
    }

    /// The nonce as written into a CSP header and a `nonce` attribute.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// Security headers added to every response, unless the handler already set that header.
/// `None` leaves a header out. In `csp`, `{nonce}` becomes the request's [`Nonce`].
///
/// The default CSP is strict: scripts only by nonce (`'strict-dynamic'` lets them load
/// modules), no `unsafe-inline`/`unsafe-eval`, no `<object>`, no `<base>`, no framing, forms
/// post to the same origin. htmx then needs `allowEval: false` and no `hx-on`/`js:` values.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Headers {
    /// `Content-Security-Policy`; `None` omits the header. The nonce is substituted per request.
    pub csp: Option<String>,
    /// `Strict-Transport-Security`; remove it for plain-HTTP development hosts other than localhost.
    pub hsts: Option<String>,
    /// `Referrer-Policy`.
    pub referrer_policy: Option<String>,
    /// `Permissions-Policy`.
    pub permissions_policy: Option<String>,
    /// `X-Frame-Options`, for browsers without CSP `frame-ancestors`.
    pub frame_options: Option<String>,
    /// `X-Content-Type-Options: nosniff`.
    pub nosniff: bool,
}

/// The default [`Headers::csp`]; `{nonce}` is the request's [`Nonce`].
pub const DEFAULT_CSP: &str = "default-src 'self'; script-src 'nonce-{nonce}' 'strict-dynamic'; \
     style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; \
     object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

impl Default for Headers {
    fn default() -> Self {
        Self {
            csp: Some(DEFAULT_CSP.into()),
            hsts: Some("max-age=63072000; includeSubDomains".into()),
            referrer_policy: Some("strict-origin-when-cross-origin".into()),
            permissions_policy: Some(
                "camera=(), microphone=(), geolocation=(), payment=(), usb=()".into(),
            ),
            frame_options: Some("DENY".into()),
            nosniff: true,
        }
    }
}

impl Headers {
    /// No security headers at all (tests, or a proxy that sets them).
    pub fn none() -> Self {
        Self {
            csp: None,
            hsts: None,
            referrer_policy: None,
            permissions_policy: None,
            frame_options: None,
            nosniff: false,
        }
    }

    /// Wraps `router`: a fresh [`Nonce`] goes into the request extensions and the headers onto
    /// every response. Errors on an invalid value (see [`compile`](Self::compile)).
    pub fn layer<S: Clone + Send + Sync + 'static>(
        &self,
        router: Router<S>,
    ) -> Result<Router<S>, String> {
        let c = Arc::new(self.compile()?);
        Ok(router.layer(from_fn_with_state(c, layer)))
    }

    /// Checks every value once, so a typo fails at startup instead of silently dropping a
    /// header (and with it the CSP) on each response.
    pub fn compile(&self) -> Result<Compiled, String> {
        let value = |name: &str, v: &str| {
            HeaderValue::from_str(v)
                .map_err(|_| format!("security header `{name}`: invalid value {v:?}"))
        };
        let mut fixed = Vec::new();
        let named = [
            (header::STRICT_TRANSPORT_SECURITY, &self.hsts),
            (header::REFERRER_POLICY, &self.referrer_policy),
            (
                HeaderName::from_static("permissions-policy"),
                &self.permissions_policy,
            ),
            (header::X_FRAME_OPTIONS, &self.frame_options),
        ];
        for (name, v) in named {
            if let Some(v) = v {
                fixed.push((name.clone(), value(name.as_str(), v)?));
            }
        }
        if self.nosniff {
            fixed.push((
                header::X_CONTENT_TYPE_OPTIONS,
                HeaderValue::from_static("nosniff"),
            ));
        }
        if let Some(csp) = &self.csp {
            value(
                "content-security-policy",
                &csp.replace("{nonce}", &"0".repeat(32)),
            )?;
        }
        Ok(Compiled {
            fixed,
            csp: self.csp.clone(),
        })
    }
}

/// [`Headers`] checked once: `Headers::compile`, then [`apply`](Self::apply) per response.
#[derive(Debug, Clone)]
pub struct Compiled {
    fixed: Vec<(HeaderName, HeaderValue)>,
    csp: Option<String>,
}

impl Compiled {
    /// Adds the headers (and the CSP with `nonce`) that `h` does not already carry.
    pub fn apply(&self, h: &mut HeaderMap, nonce: &Nonce) {
        for (name, v) in &self.fixed {
            h.entry(name).or_insert_with(|| v.clone());
        }
        if let Some(csp) = &self.csp
            && !h.contains_key(header::CONTENT_SECURITY_POLICY)
            // Valid: checked in `compile` with a nonce of the same shape (32 hex digits).
            && let Ok(v) = HeaderValue::from_str(&csp.replace("{nonce}", nonce.as_str()))
        {
            h.insert(header::CONTENT_SECURITY_POLICY, v);
        }
    }
}

async fn layer(State(c): State<Arc<Compiled>>, mut req: Request, next: Next) -> Response {
    let nonce = match Nonce::generate() {
        Ok(n) => n,
        Err(e) => {
            return Error::internal(format!("no randomness for the CSP nonce: {e}"))
                .into_response();
        }
    };
    req.extensions_mut().insert(nonce.clone());
    let mut res = next.run(req).await;
    c.apply(res.headers_mut(), &nonce);
    res
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nonces_are_hex_and_differ() {
        let (a, b) = (Nonce::generate().unwrap(), Nonce::generate().unwrap());
        assert_ne!(a, b);
        assert!(a.as_str().len() == 32 && a.as_str().bytes().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn invalid_values_fail_compile() {
        let h = Headers {
            referrer_policy: Some("a\nb".into()),
            ..Headers::default()
        };
        assert!(h.compile().unwrap_err().contains("referrer-policy"));
        let h = Headers {
            csp: Some("x\u{0}".into()),
            ..Headers::none()
        };
        assert!(h.compile().is_err());
        assert!(Headers::default().compile().is_ok());
    }
}
