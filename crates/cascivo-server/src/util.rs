//! Helpers shared by sessions, auth and islands: the core ones come from `cascivo-server-core`.

pub(crate) use cascivo_server_core::__private::{Local, b64, ct_eq, now, send, token, unb64};

/// Percent-encodes everything but RFC 3986 unreserved characters (a query value).
pub(crate) fn encode_component(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.' | b'_' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_components() {
        assert_eq!(encode_component("/a?b=c d~"), "%2Fa%3Fb%3Dc%20d~");
    }
}
