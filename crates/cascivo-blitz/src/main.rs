//! `cascivo-blitz design check|see`: the design tools without a browser. Args are parsed by
//! hand, like `cascivo-html`. Input paths are only read; the one write is the `-o` PNG.

use std::path::Path;
use std::process::ExitCode;

use cascivo_blitz::audit::{AuditOptions, DEFAULT_MAX};
use cascivo_blitz::{App, ColorScheme, InteractiveDocument, Options, ShotOptions};

const USAGE: &str = "\
cascivo-blitz: audit and look at a page without a browser

usage:
  cascivo-blitz design check <file.cv|file.html> [--design DESIGN.md] [--mobile] [--width N]...
                             [--theme T] [--scheme light|dark] [--max N] [--json]
  cascivo-blitz design see <file.cv|file.html> [--width 1280] [--height 800] [--full-page]
                           [--scale 1] [--theme T] [--scheme light|dark] [-o out.png]
  cascivo-blitz --help | --version

check: score, then findings with a fix. --design defaults to ./DESIGN.md when present.
  --mobile = widths 320/360/390/414 (44px targets); --width N adds one width (repeatable).
see: writes a PNG (default see.png) and prints headings, landmarks and interactive elements.
exit: 0 ok, 1 an error-level finding (check) or a document that does not build, 2 usage or I/O";

/// `Err` carries a message and the exit code.
type Fail = (String, u8);

fn usage(msg: impl Into<String>) -> Fail {
    (format!("{}\n(see cascivo-blitz --help)", msg.into()), 2)
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match run(&args) {
        Ok(code) => ExitCode::from(code),
        Err((msg, code)) => {
            eprintln!("{msg}");
            ExitCode::from(code)
        }
    }
}

fn run(args: &[String]) -> Result<u8, Fail> {
    match args
        .iter()
        .map(String::as_str)
        .collect::<Vec<_>>()
        .as_slice()
    {
        [] => Err(usage("missing command: design")),
        ["-h" | "--help" | "help"] => {
            println!("{USAGE}");
            Ok(0)
        }
        ["-V" | "--version"] => {
            println!("cascivo-blitz {}", env!("CARGO_PKG_VERSION"));
            Ok(0)
        }
        ["design", "check", ..] => check(&args[2..]),
        ["design", "see", ..] => see(&args[2..]),
        ["design"] | ["design", _, ..] => Err(usage("expected `design check` or `design see`")),
        [other, ..] => Err(usage(format!("unknown command '{other}'"))),
    }
}

#[derive(Default)]
struct Common {
    file: Option<String>,
    theme: Option<String>,
    dark: bool,
}

fn value<'a>(it: &mut impl Iterator<Item = &'a String>, flag: &str) -> Result<&'a String, Fail> {
    it.next()
        .ok_or_else(|| usage(format!("{flag} needs a value")))
}

fn number<T: std::str::FromStr>(s: &str, flag: &str) -> Result<T, Fail> {
    s.parse()
        .map_err(|_| usage(format!("{flag}: '{s}' is not a valid number")))
}

/// Flags both commands share. `Ok(true)` when `flag` was one of them.
fn common_flag<'a>(
    c: &mut Common,
    flag: &str,
    it: &mut impl Iterator<Item = &'a String>,
) -> Result<bool, Fail> {
    match flag {
        "--theme" => c.theme = Some(value(it, flag)?.clone()),
        "--scheme" => match value(it, flag)?.as_str() {
            "light" => c.dark = false,
            "dark" => c.dark = true,
            other => return Err(usage(format!("--scheme: '{other}' is not light or dark"))),
        },
        f if f.starts_with('-') && f != "-" => return Ok(false),
        f => {
            if c.file.replace(f.to_owned()).is_some() {
                return Err(usage("only one input file"));
            }
        }
    }
    Ok(true)
}

fn options(c: &Common) -> Options {
    let scheme = if c.dark {
        ColorScheme::Dark
    } else {
        ColorScheme::Light
    };
    let mut o = Options {
        theme: c.theme.clone(),
        color_scheme: scheme,
        ..Options::default()
    };
    o.viewport.color_scheme = scheme;
    o
}

fn read(path: &str) -> Result<String, Fail> {
    std::fs::read_to_string(path).map_err(|e| (format!("{path}: {e}"), 2))
}

fn load(c: &Common) -> Result<(String, App), Fail> {
    let path = c
        .file
        .as_deref()
        .ok_or_else(|| usage("missing input file"))?;
    let text = read(path)?;
    let opts = options(c);
    let html = Path::new(path)
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("html") || e.eq_ignore_ascii_case("htm"));
    let app = if html {
        App::from_html(&text, opts)
    } else {
        App::from_cv(&text, opts)
    };
    Ok((path.to_owned(), app))
}

fn check(args: &[String]) -> Result<u8, Fail> {
    let mut c = Common::default();
    let (mut design, mut mobile, mut json) = (None, false, false);
    let (mut widths, mut max) = (Vec::new(), DEFAULT_MAX);
    let mut it = args.iter();
    while let Some(a) = it.next() {
        if common_flag(&mut c, a, &mut it)? {
            continue;
        }
        match a.as_str() {
            "--design" => design = Some(value(&mut it, a)?.clone()),
            "--mobile" => mobile = true,
            "--width" => widths.push(number::<u32>(value(&mut it, a)?, a)?),
            "--max" => max = number(value(&mut it, a)?, a)?,
            "--json" => json = true,
            _ => return Err(usage(format!("unknown option '{a}'"))),
        }
    }
    if widths.contains(&0) {
        return Err(usage("--width must be at least 1"));
    }
    let (_, app) = load(&c)?;
    let mut audit = if mobile {
        AuditOptions::mobile()
    } else {
        AuditOptions::default()
    };
    for w in widths {
        if !audit.widths.contains(&w) {
            audit.widths.push(w);
        }
    }
    // An explicit --design must exist; the default is used only when it is there.
    let design_path =
        design.or_else(|| Path::new("DESIGN.md").is_file().then(|| "DESIGN.md".into()));
    if let Some(p) = design_path {
        audit.design = Some(read(&p)?);
    }
    let mut doc = app.build().map_err(|e| (e.to_string(), 1))?;
    let report = doc.audit(&audit).map_err(|e| (e.to_string(), 1))?;
    if json {
        println!("{}", report.to_json());
    } else {
        println!("{}", report.to_text(max));
    }
    Ok(u8::from(report.errors() > 0))
}

fn see(args: &[String]) -> Result<u8, Fail> {
    let mut c = Common::default();
    let mut shot = ShotOptions::default();
    let mut out = "see.png".to_owned();
    let mut it = args.iter();
    while let Some(a) = it.next() {
        if common_flag(&mut c, a, &mut it)? {
            continue;
        }
        match a.as_str() {
            "--width" => shot.width = number(value(&mut it, a)?, a)?,
            "--height" => shot.height = number(value(&mut it, a)?, a)?,
            "--scale" => shot.scale = number(value(&mut it, a)?, a)?,
            "--full-page" => shot.full_page = true,
            "-o" | "--out" => out = value(&mut it, a)?.clone(),
            _ => return Err(usage(format!("unknown option '{a}'"))),
        }
    }
    let (_, app) = load(&c)?;
    let mut doc = app.build().map_err(|e| (e.to_string(), 1))?;
    let png = doc.screenshot(&shot).map_err(|e| (e.to_string(), 2))?;
    std::fs::write(&out, png).map_err(|e| (format!("{out}: {e}"), 2))?;
    println!("wrote {out}");
    println!("{}", digest(&mut doc, &shot));
    Ok(0)
}

const LANDMARKS: &str = "header,nav,main,aside,footer,[role=banner],[role=navigation],[role=main],[role=complementary],[role=contentinfo],[role=search]";
const INTERACTIVE: &str = "a[href],button,input,select,textarea,summary,[role=button],[role=link],[role=tab],[role=switch],[tabindex]";
const LIST_MAX: usize = 12;

fn clip(s: &str, n: usize) -> String {
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    if s.chars().count() > n {
        format!("{}…", s.chars().take(n - 1).collect::<String>())
    } else {
        s
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Kind {
    Landmark,
    Heading,
    Control,
}

/// One line per element: `tag "label" x,y w×h`, hidden (zero-size) elements skipped.
fn list(doc: &mut InteractiveDocument, title: &str, selector: &str, kind: Kind) -> Vec<String> {
    let ids = doc.dom().query_all(selector);
    let mut rows = Vec::new();
    for id in ids {
        let Some(r) = doc
            .get_client_bounding_rect(id)
            .filter(|r| r.width > 0.0 && r.height > 0.0)
        else {
            continue;
        };
        let dom = doc.dom();
        let tag = dom.tag(id).unwrap_or_default();
        let label = dom
            .attr(id, "aria-label")
            .or_else(|| {
                Some(dom.text(id)).filter(|t| kind != Kind::Landmark && !t.trim().is_empty())
            })
            .or_else(|| dom.attr(id, "placeholder"))
            .or_else(|| dom.attr(id, "name"))
            .unwrap_or_default();
        let label = clip(&label, 40);
        let label = if label.is_empty() {
            String::new()
        } else {
            format!(" \"{label}\"")
        };
        let indent = match tag.strip_prefix('h').and_then(|n| n.parse::<usize>().ok()) {
            Some(n) if kind == Kind::Heading => "  ".repeat(n.saturating_sub(1)),
            _ => String::new(),
        };
        rows.push(format!(
            "  {indent}{tag}{label} {},{} {}×{}",
            r.x.round(),
            r.y.round(),
            r.width.round(),
            r.height.round()
        ));
    }
    let mut out = vec![format!(
        "{title}:{}",
        if rows.is_empty() { " none" } else { "" }
    )];
    if rows.len() > LIST_MAX {
        let hidden = rows.len() - LIST_MAX;
        rows.truncate(LIST_MAX);
        rows.push(format!("  … {hidden} more"));
    }
    out.extend(rows);
    out
}

/// A short text twin of the PNG: size, landmarks, headings, interactive elements.
fn digest(doc: &mut InteractiveDocument, shot: &ShotOptions) -> String {
    let page = doc.root_element().final_layout().size;
    let mut lines = vec![format!(
        "viewport {}×{}, page {}×{}",
        shot.width,
        shot.height,
        page.width.round(),
        page.height.round()
    )];
    lines.extend(list(doc, "landmarks (x,y w×h)", LANDMARKS, Kind::Landmark));
    lines.extend(list(
        doc,
        "headings",
        "h1,h2,h3,h4,h5,h6,[role=heading]",
        Kind::Heading,
    ));
    lines.extend(list(doc, "interactive", INTERACTIVE, Kind::Control));
    lines.join("\n")
}
