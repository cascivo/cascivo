//! Renders the six resource files and patches `src/routes.ts`. Pure: `generate` is a function of
//! its arguments (no clock, no randomness), so a run is reproducible.

use crate::fields::{Field, FieldType, camel, label, parse_field, pascal, singular_of};

const SCHEMA: &str = include_str!("templates/schema.ts.tmpl");
const API: &str = include_str!("templates/api.ts.tmpl");
const LIST: &str = include_str!("templates/list.tsx.tmpl");
const DETAIL: &str = include_str!("templates/detail.tsx.tmpl");
const FORM: &str = include_str!("templates/form.tsx.tmpl");
const ROUTES: &str = include_str!("templates/routes.ts.tmpl");
pub const ROUTES_INDEX: &str = include_str!("templates/routes-index.ts.tmpl");

pub const ROUTES_INDEX_PATH: &str = "src/routes.ts";
const IMPORTS_MARKER: &str = "// livo:imports";
const ROUTES_MARKER: &str = "  // livo:routes";

/// `__token__` substitution; a token without a value is an error, never silently left in.
fn fill(template: &str, vars: &[(&str, String)]) -> Result<String, String> {
    let mut out = String::with_capacity(template.len());
    let mut rest = template;
    while let Some(start) = rest.find("__") {
        out.push_str(&rest[..start]);
        let after = &rest[start + 2..];
        // Shortest run of word characters followed by `__` (the baseline's lazy `\w+?`).
        let end = after.char_indices().find_map(|(i, _)| {
            let word = &after[..i];
            (!word.is_empty() && after[i..].starts_with("__")).then_some(i)
        });
        match end {
            Some(i) if after[..i].chars().all(|c| c.is_alphanumeric() || c == '_') => {
                let key = &after[..i];
                let value = vars
                    .iter()
                    .find(|(k, _)| *k == key)
                    .map(|(_, v)| v.as_str())
                    .ok_or_else(|| format!("template token __{key}__ has no value"))?;
                out.push_str(value);
                rest = &after[i + 2..];
            }
            _ => {
                out.push_str("__");
                rest = after;
            }
        }
    }
    out.push_str(rest);
    Ok(out)
}

fn zod_for(f: &Field) -> String {
    let msg = label(&f.name);
    let base = match f.ty {
        FieldType::String | FieldType::Date if f.optional => "z.string()".to_string(),
        FieldType::String | FieldType::Date => format!("z.string().min(1, '{msg} is required')"),
        FieldType::Email => "z.email('Enter a valid email')".to_string(),
        FieldType::Number => format!("z.number('{msg} must be a number')"),
        FieldType::Boolean => "z.boolean()".to_string(),
        FieldType::Enum => {
            let opts: Vec<String> = f.options.iter().map(|o| format!("'{o}'")).collect();
            format!("z.enum([{}])", opts.join(", "))
        }
    };
    if f.optional && matches!(f.ty, FieldType::Number | FieldType::Email) {
        format!("{base}.optional()")
    } else {
        base
    }
}

/// The empty starting value. An optional number has no honest default, and omitting it keeps the
/// input empty (an explicit `undefined` is not assignable under exactOptionalPropertyTypes).
fn default_for(f: &Field) -> Option<String> {
    match f.ty {
        FieldType::Number if f.optional => None,
        FieldType::Number => Some("0".into()),
        FieldType::Boolean => Some("false".into()),
        FieldType::Enum => Some(format!("'{}'", f.options[0])),
        FieldType::Email if f.optional => None,
        _ => Some("''".into()),
    }
}

fn var(f: &Field) -> String {
    format!("{}Field", f.name)
}

fn field_jsx(f: &Field) -> String {
    let v = var(f);
    let l = label(&f.name);
    let control = match f.ty {
        FieldType::String => {
            format!("<input class=\"cv-input-input\" type=\"text\" {{...{v}.input}} />")
        }
        FieldType::Email => {
            format!("<input class=\"cv-input-input\" type=\"email\" {{...{v}.input}} />")
        }
        FieldType::Date => {
            format!("<input class=\"cv-input-input\" type=\"date\" {{...{v}.input}} />")
        }
        FieldType::Number => {
            format!("<input class=\"cv-input-input\" type=\"number\" {{...{v}.input}} />")
        }
        FieldType::Boolean => format!("<input type=\"checkbox\" {{...{v}.input}} />"),
        FieldType::Enum => {
            let options: Vec<String> = f
                .options
                .iter()
                .map(|o| format!("          <option value=\"{o}\">{}</option>", label(o)))
                .collect();
            format!(
                "<select aria-label=\"{l}\" {{...{v}.input}}>\n{}\n        </select>",
                options.join("\n")
            )
        }
    };
    format!(
        "      <div>\n        <label for={{{v}.input.id}}>{l}</label>\n        {control}\n        <Show when={{{v}.error}}>\n          <p role=\"alert\" id={{{v}.input['aria-describedby']}}>\n            {{{v}.error}}\n          </p>\n        </Show>\n      </div>"
    )
}

fn cell(f: &Field) -> String {
    let n = &f.name;
    if f.ty == FieldType::Boolean {
        format!("{{row.{n} ? 'Yes' : 'No'}}")
    } else if f.optional {
        format!("{{row.{n} ?? ''}}")
    } else {
        format!("{{row.{n}}}")
    }
}

pub fn is_resource_name(s: &str) -> bool {
    let mut chars = s.chars();
    // No `--` or trailing `-`: `a-b` and `a--b` would both become `aB` and collide in routes.ts.
    chars.next().is_some_and(|c| c.is_ascii_lowercase())
        && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        && !s.contains("--")
        && !s.ends_with('-')
}

/// Every file written for one resource, `(path under the project root, contents)`.
pub fn generate(
    resource: &str,
    field_specs: &[String],
    singular: Option<&str>,
) -> Result<Vec<(String, String)>, String> {
    if !is_resource_name(resource) {
        return Err(format!(
            "bad resource \"{resource}\": use lowercase letters, digits and dashes, starting with a letter"
        ));
    }
    if field_specs.is_empty() {
        return Err("give at least one field, for example title:string".into());
    }
    let fields = field_specs
        .iter()
        .map(|s| parse_field(s))
        .collect::<Result<Vec<_>, _>>()?;
    for (i, f) in fields.iter().enumerate() {
        if fields[..i].iter().any(|g| g.name == f.name) {
            return Err(format!("duplicate field \"{}\"", f.name));
        }
    }
    let singular = match singular {
        Some(s) if !is_resource_name(s) => {
            return Err(format!(
                "bad --singular \"{s}\": use lowercase letters, digits and dashes, starting with a letter"
            ));
        }
        Some(s) => s.to_string(),
        None => singular_of(resource),
    };
    if pascal(&singular).is_empty() || camel(resource).is_empty() {
        return Err(format!(
            "resource \"{resource}\" gives an empty name; pass --singular=<name>"
        ));
    }
    let join = |sep: &str, f: &dyn Fn(&Field) -> String| {
        fields.iter().map(f).collect::<Vec<_>>().join(sep)
    };
    let vars: Vec<(&str, String)> = vec![
        ("r", resource.to_string()),
        ("s", camel(&singular)),
        ("S", pascal(&singular)),
        ("P", pascal(resource)),
        ("p", camel(resource)),
        ("pl", label(resource).to_lowercase()),
        ("PL", label(resource)),
        ("sl", label(&singular).to_lowercase()),
        (
            "first",
            fields
                .iter()
                .find(|f| !f.optional)
                .map_or("id", |f| f.name.as_str())
                .to_string(),
        ),
        (
            "ZOD",
            join("\n", &|f| format!("  {}: {},", f.name, zod_for(f))),
        ),
        (
            "DEFAULTS",
            fields
                .iter()
                .filter_map(|f| default_for(f).map(|d| format!("  {}: {d},", f.name)))
                .collect::<Vec<_>>()
                .join("\n"),
        ),
        (
            "DECLS",
            join("\n", &|f| {
                format!("  const {} = f.field('{}')", var(f), f.name)
            }),
        ),
        ("FIELDS", join("\n", &field_jsx)),
        (
            "HEADS",
            join("\n", &|f| {
                format!("            <th scope=\"col\">{}</th>", label(&f.name))
            }),
        ),
        (
            "CELLS",
            join("\n", &|f| format!("                <td>{}</td>", cell(f))),
        ),
    ];
    let dir = format!("src/resources/{resource}");
    Ok(vec![
        (format!("{dir}/schema.ts"), fill(SCHEMA, &vars)?),
        (format!("{dir}/api.ts"), fill(API, &vars)?),
        (format!("{dir}/list.tsx"), fill(LIST, &vars)?),
        (format!("{dir}/detail.tsx"), fill(DETAIL, &vars)?),
        (format!("{dir}/form.tsx"), fill(FORM, &vars)?),
        (format!("{dir}/routes.ts"), fill(ROUTES, &vars)?),
    ])
}

/// Registers the resource in `src/routes.ts` once, before its two markers.
pub fn patch_routes(source: &str, resource: &str) -> Result<String, String> {
    let name = format!("{}Routes", camel(resource));
    let import = format!("import {{ {name} }} from './resources/{resource}/routes'");
    if source.contains(&import) {
        return Ok(source.to_string());
    }
    if !source.contains(IMPORTS_MARKER) || !source.contains(ROUTES_MARKER) {
        return Err(format!(
            "{ROUTES_INDEX_PATH} lost its `{IMPORTS_MARKER}` / `{}` markers; add them back or register `...{name}` by hand",
            ROUTES_MARKER.trim()
        ));
    }
    Ok(source
        .replacen(IMPORTS_MARKER, &format!("{import}\n{IMPORTS_MARKER}"), 1)
        .replacen(ROUTES_MARKER, &format!("  ...{name},\n{ROUTES_MARKER}"), 1))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn specs(s: &[&str]) -> Vec<String> {
        s.iter().map(|x| x.to_string()).collect()
    }

    fn tickets() -> Vec<(String, String)> {
        generate(
            "tickets",
            &specs(&["title:string", "status:enum(open|done)", "due:date?"]),
            None,
        )
        .unwrap()
    }

    fn file<'a>(files: &'a [(String, String)], name: &str) -> &'a str {
        files
            .iter()
            .find(|(p, _)| p.ends_with(name))
            .map(|(_, c)| c.as_str())
            .unwrap()
    }

    #[test]
    fn writes_the_six_files_under_the_resource_dir() {
        let paths: Vec<String> = tickets().into_iter().map(|(p, _)| p).collect();
        let want: Vec<String> = [
            "schema.ts",
            "api.ts",
            "list.tsx",
            "detail.tsx",
            "form.tsx",
            "routes.ts",
        ]
        .iter()
        .map(|f| format!("src/resources/tickets/{f}"))
        .collect();
        assert_eq!(paths, want);
    }

    #[test]
    fn no_template_token_is_left_behind() {
        for (p, c) in tickets() {
            assert!(!c.contains("__"), "{p} still has a token");
        }
    }

    #[test]
    fn schema_matches_the_baseline_zod() {
        let s = file(&tickets(), "schema.ts").to_string();
        assert!(s.contains("title: z.string().min(1, 'Title is required'),"));
        assert!(s.contains("status: z.enum(['open', 'done']),"));
        assert!(s.contains("due: z.string(),"));
        assert!(
            s.contains("export const ticketSchema = ticketInputSchema.extend({ id: z.string() })")
        );
    }

    #[test]
    fn optional_number_and_email_get_optional_and_no_default() {
        let f = generate(
            "items",
            &specs(&["qty:number?", "mail:email?", "n:number"]),
            None,
        )
        .unwrap();
        let schema = file(&f, "schema.ts");
        assert!(schema.contains("qty: z.number('Qty must be a number').optional(),"));
        assert!(schema.contains("mail: z.email('Enter a valid email').optional(),"));
        let form = file(&f, "form.tsx");
        assert!(!form.contains("qty:") || !form.contains("  qty: "));
        assert!(form.contains("  n: 0,"));
    }

    #[test]
    fn uses_the_frozen_api_surface_only() {
        let f = tickets();
        let api = file(&f, "api.ts");
        assert!(api.contains("endpoint<void, Ticket[]>"));
        assert!(api.contains("path: '/api/tickets/:id'"));
        let list = file(&f, "list.tsx");
        assert!(list.contains("query(listTickets, () => undefined)"));
        assert!(list.contains("invalidates: [listTickets]"));
        let routes = file(&f, "routes.ts");
        assert!(routes.contains("route('/tickets/new'"));
        assert!(routes.contains("export const ticketsRoutes: Route[]"));
        for (p, c) in &f {
            assert!(!c.contains("className") && !c.contains("htmlFor"), "{p}");
            assert!(!c.contains("react") && !c.contains("useState"), "{p}");
        }
    }

    #[test]
    fn form_imports_the_store_from_its_subpath_and_routes_422_to_the_fields() {
        let form = file(&tickets(), "form.tsx").to_string();
        // `form` is outside the index bundle (the 15 kB budget), so it has its own subpath.
        assert!(form.contains("import { form } from '@cascivo/livo/form'"));
        assert!(!form.contains("form, mutation") && !form.contains("Show, form"));
        // The store maps a thrown ValidationError to setServerErrors; the page must not swallow it.
        assert!(form.contains("err instanceof HttpError && err.status === 422"));
        assert!(form.contains("throw err"));
    }

    #[test]
    fn a_non_422_save_failure_shows_one_alert_and_is_not_reported_submitted() {
        let f = tickets();
        let form = file(&f, "form.tsx");
        // The form owns the failure alert (New and Edit both render the form). Every failure is
        // rethrown so the store leaves `submitted` false; the submit call site catches it, so
        // nothing rejects unhandled.
        assert!(form.contains("signal(false)"));
        assert!(form.contains(
            "if (!(err instanceof HttpError && err.status === 422)) failed.value = true"
        ));
        assert!(form.contains("failed.value = false"));
        assert!(form.contains("throw err"));
        assert!(form.contains("void f.submit(e).catch(() => undefined)"));
        assert!(form.contains("<Show when={failed.value}>"));
        assert!(form.contains("<p role=\"alert\">Could not save ticket</p>"));
        // Exactly one alert path: the pages no longer duplicate it from `mutation.error`.
        assert!(!form.contains("create.error"));
        let detail = file(&f, "detail.tsx");
        assert!(!detail.contains("save.error") && !detail.contains("Could not save"));
        assert_eq!(form.matches("Could not save").count(), 1);
    }

    #[test]
    fn enum_select_has_an_aria_label_and_options() {
        let form = file(&tickets(), "form.tsx").to_string();
        assert!(form.contains("<select aria-label=\"Status\" {...statusField.input}>"));
        assert!(form.contains("<option value=\"open\">Open</option>"));
    }

    #[test]
    fn boolean_is_a_checkbox_and_defaults_false() {
        let f = generate("tasks", &specs(&["done:boolean"]), None).unwrap();
        assert!(file(&f, "form.tsx").contains("type=\"checkbox\" {...doneField.input}"));
        assert!(file(&f, "form.tsx").contains("  done: false,"));
        assert!(file(&f, "list.tsx").contains("{row.done ? 'Yes' : 'No'}"));
    }

    #[test]
    fn generation_is_deterministic() {
        assert_eq!(tickets(), tickets());
    }

    #[test]
    fn rejects_bad_resource_singular_and_duplicates() {
        assert!(generate("Tickets", &specs(&["a:string"]), None).is_err());
        assert!(generate("../x", &specs(&["a:string"]), None).is_err());
        assert!(
            generate("t", &[], None)
                .unwrap_err()
                .contains("at least one field")
        );
        assert!(
            generate("t", &specs(&["a:string", "a:number"]), None)
                .unwrap_err()
                .contains("duplicate")
        );
        assert!(generate("t", &specs(&["a:string"]), Some("../x")).is_err());
        assert!(
            generate("t", &specs(&["a:strng"]), None)
                .unwrap_err()
                .contains("did you mean")
        );
    }

    #[test]
    fn reserved_word_resources_use_fixed_local_names() {
        for r in [
            "news",
            "cases",
            "updates",
            "queries",
            "mutations",
            "returns",
            "defaults",
        ] {
            let f = generate(r, &specs(&["a:string"]), None).unwrap();
            for (p, c) in &f {
                assert!(
                    !c.contains("const new ") && !c.contains("const case "),
                    "{r} {p}"
                );
            }
        }
        assert!(
            generate("s", &specs(&["a:string"]), None)
                .unwrap_err()
                .contains("empty name")
        );
        assert!(!is_resource_name("a--b") && !is_resource_name("a-"));
    }

    #[test]
    fn delete_label_uses_a_required_field() {
        let f = generate("t", &specs(&["note:string?", "name:string"]), None).unwrap();
        assert!(file(&f, "list.tsx").contains("String(row.name)"));
        let f = generate("t", &specs(&["note:string?"]), None).unwrap();
        assert!(file(&f, "list.tsx").contains("String(row.id)"));
    }

    #[test]
    fn singular_override_renames_types_and_components() {
        let f = generate("people", &specs(&["name:string"]), Some("person")).unwrap();
        assert!(file(&f, "list.tsx").contains("export function PersonList()"));
        assert!(file(&f, "routes.ts").contains("export const peopleRoutes"));
    }

    #[test]
    fn patch_routes_registers_once() {
        let once = patch_routes(ROUTES_INDEX, "tickets").unwrap();
        assert!(once.contains(
            "import { ticketsRoutes } from './resources/tickets/routes'\n// livo:imports"
        ));
        assert!(once.contains("  ...ticketsRoutes,\n  // livo:routes"));
        assert_eq!(patch_routes(&once, "tickets").unwrap(), once);
        let twice = patch_routes(&once, "blog-posts").unwrap();
        assert!(twice.contains("...blogPostsRoutes,") && twice.contains("...ticketsRoutes,"));
    }

    #[test]
    fn patch_routes_errors_without_markers() {
        assert!(
            patch_routes("export const routes = []", "x")
                .unwrap_err()
                .contains("markers")
        );
    }

    #[test]
    fn fill_rejects_unknown_tokens() {
        assert!(fill("a __nope__ b", &[]).unwrap_err().contains("__nope__"));
        assert_eq!(fill("a__ b", &[]).unwrap(), "a__ b");
    }
}
