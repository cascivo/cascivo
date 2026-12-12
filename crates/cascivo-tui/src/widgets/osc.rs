//! Terminal escape helpers: OSC 8 hyperlinks and OSC 52 clipboard copy.
//!
//! These return strings; the kit never writes them for you. A ratatui buffer cell cannot hold
//! an escape sequence without corrupting width accounting, so write them to the terminal
//! *outside* a frame (before or after `draw`, on the same stdout the runtime owns).

use std::io::{self, Write};

const ESC: &str = "\x1b";
const ST: &str = "\x1b\\";

/// Longest OSC 52 payload (bytes before base64) most terminals accept.
pub const OSC52_MAX: usize = 74_994;

/// An OSC 8 hyperlink: `label` clickable to `url`. Control characters in either are
/// stripped, since they could end the sequence early.
///
/// ```
/// use cascivo_tui::widgets::hyperlink;
///
/// assert_eq!(
///     hyperlink("https://cascivo.dev", "docs"),
///     "\x1b]8;;https://cascivo.dev\x1b\\docs\x1b]8;;\x1b\\"
/// );
/// ```
pub fn hyperlink(url: &str, label: &str) -> String {
    let clean = |s: &str| s.chars().filter(|c| !c.is_control()).collect::<String>();
    format!("{ESC}]8;;{}{ST}{}{ESC}]8;;{ST}", clean(url), clean(label))
}

/// The OSC 52 sequence that puts `text` on the system clipboard. `None` when the text is over
/// [`OSC52_MAX`] bytes (terminals drop it silently).
///
/// ```
/// use cascivo_tui::widgets::clipboard_copy;
///
/// assert_eq!(clipboard_copy("hi").unwrap(), "\x1b]52;c;aGk=\x1b\\");
/// ```
pub fn clipboard_copy(text: &str) -> Option<String> {
    if text.len() > OSC52_MAX {
        return None;
    }
    Some(format!("{ESC}]52;c;{}{ST}", base64(text.as_bytes())))
}

/// Like [`clipboard_copy`], but a text over [`OSC52_MAX`] bytes is cut on a char boundary
/// instead of dropped. The flag is `true` when text was cut.
///
/// ```
/// use cascivo_tui::widgets::{OSC52_MAX, clipboard_copy_truncated};
///
/// let (seq, cut) = clipboard_copy_truncated("hi");
/// assert!(!cut && seq.contains("aGk="));
/// let (_, cut) = clipboard_copy_truncated(&"é".repeat(OSC52_MAX));
/// assert!(cut);
/// ```
pub fn clipboard_copy_truncated(text: &str) -> (String, bool) {
    if text.len() <= OSC52_MAX {
        return (format!("{ESC}]52;c;{}{ST}", base64(text.as_bytes())), false);
    }
    let mut end = OSC52_MAX;
    while !text.is_char_boundary(end) {
        end -= 1;
    }
    (
        format!("{ESC}]52;c;{}{ST}", base64(&text.as_bytes()[..end])),
        true,
    )
}

/// Writes [`clipboard_copy`] to `out` and flushes. Returns `Ok(false)` when the text was too
/// long to send.
///
/// # Errors
/// Any I/O error from `out`.
pub fn write_clipboard_copy(out: &mut impl Write, text: &str) -> io::Result<bool> {
    let Some(seq) = clipboard_copy(text) else {
        return Ok(false);
    };
    out.write_all(seq.as_bytes())?;
    out.flush()?;
    Ok(true)
}

fn base64(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for c in data.chunks(3) {
        let n = (u32::from(c[0]) << 16)
            | (u32::from(c.get(1).copied().unwrap_or(0)) << 8)
            | u32::from(c.get(2).copied().unwrap_or(0));
        for i in 0..4 {
            if i <= c.len() {
                out.push(char::from(T[((n >> (18 - 6 * i)) & 63) as usize]));
            } else {
                out.push('=');
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    #[test]
    fn truncated_copy_cuts_on_a_char_boundary() {
        let (seq, cut) = clipboard_copy_truncated("hi");
        assert!(!cut);
        assert_eq!(Some(seq), clipboard_copy("hi"));
        // 2-byte chars: OSC52_MAX is even, so use an odd prefix to force a mid-char limit.
        let text = format!("a{}", "é".repeat(OSC52_MAX));
        let (seq, cut) = clipboard_copy_truncated(&text);
        assert!(cut);
        let kept = (OSC52_MAX - 1) / 2 * 2 + 1; // 'a' + whole 'é's under the cap
        let expect = clipboard_copy(&text[..kept]).unwrap();
        assert_eq!(seq, expect);
    }

    use super::*;

    #[test]
    fn base64_vectors() {
        for (i, o) in [
            ("", ""),
            ("f", "Zg=="),
            ("fo", "Zm8="),
            ("foo", "Zm9v"),
            ("foob", "Zm9vYg=="),
            ("fooba", "Zm9vYmE="),
            ("foobar", "Zm9vYmFy"),
        ] {
            assert_eq!(base64(i.as_bytes()), o);
        }
    }

    #[test]
    fn link_strips_controls() {
        assert_eq!(
            hyperlink("http://a\x1b\\b", "x\ny"),
            "\x1b]8;;http://a\\b\x1b\\xy\x1b]8;;\x1b\\"
        );
    }

    #[test]
    fn copy_limits_and_writes() {
        assert!(clipboard_copy(&"a".repeat(OSC52_MAX + 1)).is_none());
        let mut v = Vec::new();
        assert!(write_clipboard_copy(&mut v, "é").unwrap());
        assert_eq!(v, b"\x1b]52;c;w6k=\x1b\\");
        assert!(!write_clipboard_copy(&mut v, &"a".repeat(OSC52_MAX + 1)).unwrap());
    }
}
