//! Port of `packages/design/src/check/declared.ts`: the tokens a DESIGN.md's front matter
//! declares. The file is untrusted text: it is read as a narrow YAML subset, capped, and its
//! values are only ever handed to the style engine as single validated declarations.

/// One declared value, still as the CSS text the file held.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct DeclaredValue {
    pub name: String,
    pub value: String,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Declared {
    pub color: Vec<DeclaredValue>,
    pub space: Vec<DeclaredValue>,
    pub text: Vec<DeclaredValue>,
    pub radius: Vec<DeclaredValue>,
}

const MAX_VALUES: usize = 400;
const MAX_VALUE_LENGTH: usize = 200;

fn unquote(raw: &str) -> Option<String> {
    let text = raw.trim();
    if text.is_empty() {
        return None;
    }
    if text.starts_with('"') {
        return serde_json::from_str::<String>(text).ok();
    }
    if text.len() >= 2 && text.starts_with('\'') && text.ends_with('\'') {
        return Some(text[1..text.len() - 1].to_owned());
    }
    // A bare scalar ends at a YAML comment: whitespace then `#`.
    let bytes = text.as_bytes();
    for (i, b) in bytes.iter().enumerate() {
        if *b == b'#' && i > 0 && bytes[i - 1].is_ascii_whitespace() {
            return Some(text[..i].trim_end().to_owned());
        }
    }
    Some(text.to_owned())
}

/// `^( *)("[^"]*"|'[^']*'|[\w.-]+):(.*)$`: indent, key, rest.
fn split_line(line: &str) -> Option<(usize, String, &str)> {
    let indent = line.len() - line.trim_start_matches(' ').len();
    let body = &line[indent..];
    let (key, rest) = match body.chars().next()? {
        q @ ('"' | '\'') => {
            let end = body[1..].find(q)? + 1;
            let rest = body[end + 1..].strip_prefix(':')?;
            (body[1..end].to_owned(), rest)
        }
        _ => {
            let end = body.find(':')?;
            let key = &body[..end];
            let word = |c: char| c.is_alphanumeric() || c == '_' || c == '.' || c == '-';
            if key.is_empty() || !key.chars().all(word) {
                return None;
            }
            (key.to_owned(), &body[end + 1..])
        }
    };
    Some((indent, key, rest))
}

pub(crate) fn parse_design_md(source: &str) -> Declared {
    let mut out = Declared::default();
    let source = source.strip_prefix('\u{feff}').unwrap_or(source);
    let lines: Vec<&str> = source
        .split('\n')
        .map(|l| l.strip_suffix('\r').unwrap_or(l))
        .collect();
    if lines.first().map(|l| l.trim()) != Some("---") {
        return out;
    }
    let Some(end) = lines
        .iter()
        .skip(1)
        .position(|l| *l == "---")
        .map(|i| i + 1)
    else {
        return out;
    };

    let mut total = 0;
    let mut top = String::new();
    let mut step = String::new();
    for line in &lines[1..end] {
        let Some((indent, key, rest)) = split_line(line) else {
            continue;
        };
        let target = match indent {
            0 => {
                top = key;
                step.clear();
                None
            }
            2 => {
                step = key.clone();
                let scale = match top.as_str() {
                    "colors" => Some(&mut out.color),
                    "spacing" => Some(&mut out.space),
                    "rounded" => Some(&mut out.radius),
                    _ => None,
                };
                scale.map(|s| (s, format!("{top}.{key}")))
            }
            4 if top == "typography" && key == "fontSize" => {
                Some((&mut out.text, format!("typography.{step}.fontSize")))
            }
            _ => None,
        };
        if let Some((scale, name)) = target
            && let Some(value) = unquote(rest)
            && value.len() <= MAX_VALUE_LENGTH
            && total < MAX_VALUES
        {
            total += 1;
            scale.push(DeclaredValue { name, value });
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_front_matter_tokens() {
        let d = parse_design_md(
            "---\nname: x\ncolors:\n  rust: '#7c2d12'\n  sky: \"#0ea5e9\" \nspacing:\n  gap: 18px # note\nrounded:\n  note: 5px\ntypography:\n  body:\n    fontSize: 1.0625rem\n---\n# body\n",
        );
        let v = |s: &[DeclaredValue]| {
            s.iter()
                .map(|d| (d.name.clone(), d.value.clone()))
                .collect::<Vec<_>>()
        };
        assert_eq!(
            v(&d.color),
            [
                ("colors.rust".into(), "#7c2d12".into()),
                ("colors.sky".into(), "#0ea5e9".into())
            ]
        );
        assert_eq!(v(&d.space), [("spacing.gap".into(), "18px".into())]);
        assert_eq!(v(&d.radius), [("rounded.note".into(), "5px".into())]);
        assert_eq!(
            v(&d.text),
            [("typography.body.fontSize".into(), "1.0625rem".into())]
        );
    }

    #[test]
    fn no_front_matter_declares_nothing() {
        assert_eq!(
            parse_design_md("# hi\ncolors:\n  a: red\n"),
            Declared::default()
        );
        assert_eq!(
            parse_design_md("---\ncolors:\n  a: red\n"),
            Declared::default()
        );
    }

    #[test]
    fn caps_long_values() {
        let long = "x".repeat(300);
        let d = parse_design_md(&format!("---\ncolors:\n  a: {long}\n---\n"));
        assert!(d.color.is_empty());
    }
}
