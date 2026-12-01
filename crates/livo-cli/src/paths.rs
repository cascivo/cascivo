//! Path safety for everything the generator writes: the Rust equivalent of the CLI's
//! `isSafeRelativePath` (parse time) plus `assertInside` (write time).

use std::path::{Component, Path, PathBuf};

/// A relative path with no `..`, no absolute or drive prefix, no NUL and no empty input.
/// Both `/` and `\` count as separators so a Windows-style escape is rejected on Linux too.
pub fn is_safe_relative_path(p: &str) -> bool {
    if p.is_empty() || p.contains('\0') || p.starts_with('/') || p.starts_with('\\') {
        return false;
    }
    let bytes = p.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return false;
    }
    !p.split(['/', '\\']).any(|seg| seg == "..")
}

/// Joins `rel` onto `root` and checks the result stays inside it, following symlinks on the
/// deepest ancestor that exists (a symlinked `src/` pointing out of the project is refused).
pub fn assert_inside(root: &Path, rel: &str) -> Result<PathBuf, String> {
    if !is_safe_relative_path(rel) {
        return Err(format!(
            "unsafe path `{rel}`: must be relative and contain no `..`"
        ));
    }
    let target = root.join(rel);
    let canon_root = root
        .canonicalize()
        .map_err(|e| format!("cannot resolve {}: {e}", root.display()))?;
    let mut probe = target.as_path();
    loop {
        if let Ok(real) = probe.canonicalize() {
            return if real.starts_with(&canon_root) {
                Ok(target)
            } else {
                Err(format!("`{rel}` resolves outside {}", root.display()))
            };
        }
        match probe.parent() {
            Some(parent) if probe.components().next_back() != Some(Component::RootDir) => {
                probe = parent;
            }
            _ => return Err(format!("cannot resolve `{rel}` under {}", root.display())),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_plain_relative_paths() {
        for p in ["src/a.ts", "a", "src/resources/x/y.tsx", "a..b/c"] {
            assert!(is_safe_relative_path(p), "{p}");
        }
    }

    #[test]
    fn rejects_escapes() {
        for p in [
            "",
            "/etc/passwd",
            "../x",
            "a/../../x",
            "a/..",
            "..\\x",
            "a\\..\\b",
            "\\x",
            "C:\\x",
            "c:/x",
            "a\0b",
        ] {
            assert!(!is_safe_relative_path(p), "{p:?}");
        }
    }

    #[test]
    fn assert_inside_resolves_new_files_under_root() {
        let dir = std::env::temp_dir().join(format!("livo-paths-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        assert!(assert_inside(&dir, "src/new/file.ts").is_ok());
        assert!(assert_inside(&dir, "../escape.ts").is_err());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn assert_inside_refuses_a_symlink_out() {
        let base = std::env::temp_dir().join(format!("livo-paths-sym-{}", std::process::id()));
        let outside = base.join("outside");
        let root = base.join("root");
        std::fs::create_dir_all(&outside).unwrap();
        std::fs::create_dir_all(&root).unwrap();
        std::os::unix::fs::symlink(&outside, root.join("src")).unwrap();
        assert!(assert_inside(&root, "src/a.ts").is_err());
        std::fs::remove_dir_all(&base).unwrap();
    }
}
