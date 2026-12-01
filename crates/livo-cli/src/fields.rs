//! Field grammar, identical to the react-tanstack baseline's `scaffold-crud.mjs` `parseField`:
//! `name:type` with type one of `string email number boolean date enum(a|b)` and a trailing `?`
//! for optional. Where the baseline throws one generic message, this reports the exact problem
//! and, for a mistyped or foreign type name, a "did you mean".

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FieldType {
    String,
    Email,
    Number,
    Boolean,
    Date,
    Enum,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Field {
    pub name: String,
    pub ty: FieldType,
    pub options: Vec<String>,
    pub optional: bool,
}

const TYPES: [&str; 6] = ["string", "email", "number", "boolean", "date", "enum(a|b)"];

/// Names other ecosystems use for the same thing; checked before edit distance.
const ALIASES: [(&str, &str); 12] = [
    ("str", "string"),
    ("text", "string"),
    ("int", "number"),
    ("integer", "number"),
    ("float", "number"),
    ("double", "number"),
    ("decimal", "number"),
    ("bool", "boolean"),
    ("datetime", "date"),
    ("timestamp", "date"),
    ("time", "date"),
    ("mail", "email"),
];

pub fn levenshtein(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.chars().enumerate() {
        let mut cur = vec![i + 1];
        for (j, cb) in b.iter().enumerate() {
            let cost = usize::from(ca != *cb);
            cur.push((prev[j] + cost).min(prev[j + 1] + 1).min(cur[j] + 1));
        }
        prev = cur;
    }
    prev[b.len()]
}

/// The closest candidate within edit distance 2 (case-insensitive), if any.
pub fn did_you_mean<'a>(word: &str, candidates: &[&'a str]) -> Option<&'a str> {
    let w = word.to_lowercase();
    candidates
        .iter()
        .map(|c| (levenshtein(&w, c), *c))
        .filter(|(d, _)| *d <= 2)
        .min_by_key(|(d, _)| *d)
        .map(|(_, c)| c)
}

fn suggest_type(word: &str) -> Option<&'static str> {
    let w = word.to_lowercase();
    if let Some((_, to)) = ALIASES.iter().find(|(from, _)| *from == w) {
        return Some(to);
    }
    let plain: Vec<&str> = TYPES[..5].to_vec();
    did_you_mean(&w, &plain).and_then(|c| TYPES.iter().copied().find(|t| *t == c))
}

fn bad_type(spec: &str, word: &str) -> String {
    let hint = suggest_type(word)
        .map(|s| format!(" did you mean `{s}`?"))
        .unwrap_or_default();
    format!(
        "bad field \"{spec}\": unknown type `{word}`;{hint} types are string, email, number, boolean, date, enum(a|b)"
    )
}

fn valid_name(name: &str) -> bool {
    let mut chars = name.chars();
    chars.next().is_some_and(|c| c.is_ascii_alphabetic())
        && chars.all(|c| c.is_ascii_alphanumeric())
}

fn valid_option(option: &str) -> bool {
    option
        .chars()
        .any(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        && option
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

pub fn parse_field(spec: &str) -> Result<Field, String> {
    let Some((name, rest)) = spec.split_once(':') else {
        return Err(format!(
            "bad field \"{spec}\": expected name:type, for example `{spec}:string`"
        ));
    };
    if !valid_name(name) {
        return Err(format!(
            "bad field \"{spec}\": name `{name}` must start with a letter and contain only letters and digits"
        ));
    }
    if name == "id" {
        return Err(format!(
            "bad field \"{spec}\": `id` is added automatically, leave it out"
        ));
    }
    let (ty_text, optional) = match rest.strip_suffix('?') {
        Some(t) => (t, true),
        None => (rest, false),
    };
    if ty_text.is_empty() {
        return Err(format!(
            "bad field \"{spec}\": missing type after `:`; types are string, email, number, boolean, date, enum(a|b)"
        ));
    }
    let simple = |ty| {
        Ok(Field {
            name: name.to_string(),
            ty,
            options: Vec::new(),
            optional,
        })
    };
    match ty_text {
        "string" => return simple(FieldType::String),
        "email" => return simple(FieldType::Email),
        "number" => return simple(FieldType::Number),
        "boolean" => return simple(FieldType::Boolean),
        "date" => return simple(FieldType::Date),
        _ => {}
    }
    if let Some(inner) = ty_text.strip_prefix("enum(") {
        let Some(inner) = inner.strip_suffix(')') else {
            return Err(format!(
                "bad field \"{spec}\": enum is missing its closing `)`, write enum(a|b)"
            ));
        };
        let options: Vec<String> = inner.split('|').map(str::to_string).collect();
        if let Some(bad) = options.iter().find(|o| !valid_option(o)) {
            return Err(format!(
                "bad field \"{spec}\": enum option `{bad}` must be lowercase letters, digits and dashes"
            ));
        }
        if options.len() < 2 {
            return Err(format!(
                "bad field \"{spec}\": enum needs at least two options separated by `|`, write enum(a|b)"
            ));
        }
        return Ok(Field {
            name: name.to_string(),
            ty: FieldType::Enum,
            options,
            optional,
        });
    }
    if ty_text == "enum" {
        return Err(format!(
            "bad field \"{spec}\": enum needs its options, write enum(a|b). Quote it in the shell: 'status:enum(open|done)'"
        ));
    }
    Err(bad_type(spec, ty_text))
}

// --- Naming (port of the baseline's words/pascal/camel/label/singularOf) ------------------------

fn words(s: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut cur = String::new();
    let mut prev: Option<char> = None;
    for c in s.chars() {
        if c == '-' || c == '_' || c.is_whitespace() {
            if !cur.is_empty() {
                out.push(std::mem::take(&mut cur));
            }
        } else {
            let boundary =
                c.is_uppercase() && prev.is_some_and(|p| p.is_lowercase() || p.is_ascii_digit());
            if boundary && !cur.is_empty() {
                out.push(std::mem::take(&mut cur));
            }
            cur.push(c);
        }
        prev = Some(c);
    }
    if !cur.is_empty() {
        out.push(cur);
    }
    out
}

fn upper_first(w: &str) -> String {
    let mut chars = w.chars();
    chars
        .next()
        .map(|c| c.to_uppercase().collect::<String>() + chars.as_str())
        .unwrap_or_default()
}

pub fn pascal(s: &str) -> String {
    words(s).iter().map(|w| upper_first(w)).collect()
}

pub fn camel(s: &str) -> String {
    let p = pascal(s);
    let mut chars = p.chars();
    chars
        .next()
        .map(|c| c.to_lowercase().collect::<String>() + chars.as_str())
        .unwrap_or_default()
}

pub fn label(s: &str) -> String {
    let t = words(s)
        .iter()
        .map(|w| w.to_lowercase())
        .collect::<Vec<_>>()
        .join(" ");
    upper_first(&t)
}

pub fn singular_of(resource: &str) -> String {
    if let Some(stem) = resource.strip_suffix("ies") {
        return format!("{stem}y");
    }
    if resource.ends_with('s') && !resource.ends_with("ss") {
        return resource[..resource.len() - 1].to_string();
    }
    resource.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ok(spec: &str) -> Field {
        parse_field(spec).unwrap_or_else(|e| panic!("{spec}: {e}"))
    }

    #[test]
    fn parses_every_type() {
        assert_eq!(ok("title:string").ty, FieldType::String);
        assert_eq!(ok("e:email").ty, FieldType::Email);
        assert_eq!(ok("n:number").ty, FieldType::Number);
        assert_eq!(ok("b:boolean").ty, FieldType::Boolean);
        assert_eq!(ok("d:date").ty, FieldType::Date);
        let e = ok("status:enum(open|in-progress|done)");
        assert_eq!(e.ty, FieldType::Enum);
        assert_eq!(e.options, ["open", "in-progress", "done"]);
    }

    #[test]
    fn trailing_question_mark_is_optional() {
        assert!(ok("due:date?").optional);
        assert!(ok("s:enum(a|b)?").optional);
        assert!(!ok("due:date").optional);
    }

    #[test]
    fn rejects_missing_colon_and_type() {
        assert!(parse_field("title").unwrap_err().contains("name:type"));
        assert!(parse_field("title:").unwrap_err().contains("missing type"));
        assert!(parse_field("title:?").unwrap_err().contains("missing type"));
    }

    #[test]
    fn rejects_bad_names() {
        for spec in [
            "1a:string",
            "a-b:string",
            "a_b:string",
            ":string",
            "a b:string",
        ] {
            assert!(parse_field(spec).unwrap_err().contains("name"), "{spec}");
        }
        assert!(
            parse_field("id:string")
                .unwrap_err()
                .contains("added automatically")
        );
    }

    #[test]
    fn unknown_type_suggests_the_closest() {
        assert!(
            parse_field("a:strng")
                .unwrap_err()
                .contains("did you mean `string`")
        );
        assert!(
            parse_field("a:emial")
                .unwrap_err()
                .contains("did you mean `email`")
        );
        assert!(
            parse_field("a:bool")
                .unwrap_err()
                .contains("did you mean `boolean`")
        );
        assert!(
            parse_field("a:int")
                .unwrap_err()
                .contains("did you mean `number`")
        );
        assert!(
            parse_field("a:datetime")
                .unwrap_err()
                .contains("did you mean `date`")
        );
        assert!(
            parse_field("a:Number")
                .unwrap_err()
                .contains("unknown type")
        );
    }

    #[test]
    fn unknown_type_without_a_close_match_lists_the_types() {
        let e = parse_field("a:blob").unwrap_err();
        assert!(!e.contains("did you mean"), "{e}");
        assert!(e.contains("string, email, number, boolean, date, enum(a|b)"));
    }

    #[test]
    fn enum_errors_are_specific() {
        assert!(
            parse_field("a:enum")
                .unwrap_err()
                .contains("needs its options")
        );
        assert!(parse_field("a:enum(a|b").unwrap_err().contains("closing"));
        assert!(
            parse_field("a:enum(a)")
                .unwrap_err()
                .contains("at least two")
        );
        assert!(parse_field("a:enum(a|)").unwrap_err().contains("option ``"));
        assert!(
            parse_field("a:enum(-|b)")
                .unwrap_err()
                .contains("option `-`")
        );
        assert!(
            parse_field("a:enum(A|b)")
                .unwrap_err()
                .contains("option `A`")
        );
        assert!(
            parse_field("a:enum(a b|c)")
                .unwrap_err()
                .contains("option `a b`")
        );
    }

    #[test]
    fn did_you_mean_is_bounded() {
        assert_eq!(did_you_mean("generat", &["generate"]), Some("generate"));
        assert_eq!(did_you_mean("zzzzzz", &["generate"]), None);
    }

    #[test]
    fn naming_matches_the_baseline() {
        assert_eq!(singular_of("tickets"), "ticket");
        assert_eq!(singular_of("categories"), "category");
        assert_eq!(singular_of("address"), "address");
        assert_eq!(pascal("blog-posts"), "BlogPosts");
        assert_eq!(camel("blog-posts"), "blogPosts");
        assert_eq!(camel("dueDate"), "dueDate");
        assert_eq!(pascal("dueDate"), "DueDate");
        assert_eq!(label("dueDate"), "Due date");
        assert_eq!(label("blog-posts"), "Blog posts");
    }
}
