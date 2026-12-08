//! `cascivo-html render|check|guide`. Args are parsed by hand; the library never touches the
//! filesystem, so all file access (and its confinement) lives here.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use cascivo_html::{Diagnostic, Options, Target, parse_brand_file};

const USAGE: &str = "\
cascivo-html: render agent-written .cv text into one static HTML file

usage:
  cascivo-html render [in.cv|-] [-o out.html] [--brand brand.cv] [--target t] [asset options]
  cascivo-html check [in.cv|-] [--brand brand.cv] [--target t] [asset options]
  cascivo-html guide [component]
  cascivo-html script           print every client script (for --script-src)
  cascivo-html tokens [--theme name] [--target t]
                                print only the --cascivo-* design tokens as CSS
  cascivo-html --help | --version

`-` or no input reads stdin. Without -o, HTML goes to stdout.
Brand files (--brand, @brand-file) are read only from the input file's directory
(the current directory for stdin); absolute paths and `..` are rejected.
Images and SVG (`image logo.png`, `svg icon.svg`) are embedded as base64 / inlined so the
output stays one file. Local paths are read from the input file's directory (the current
directory for stdin) and any --assets roots; `..` and paths outside the roots are rejected.
--target browser|blitz  where the HTML is shown (default browser). `render --target blitz`
  lowers @container, :focus-visible and SVG styling for the Blitz native engine; `check
  --target blitz` also prints warnings (stderr, exit stays 0) for features that degrade there.
asset options:
  --assets <dir>       extra directory to read assets from (repeatable)
  --fetch              also download http(s) images and embed them (default: URLs stay links)
  --max-asset <bytes>  largest embedded asset (default 2097152)
output options (render):
  --no-inline-styles   CSP-safe: no style=\"\" attributes; rules go in the <style> block
  --script-src <url>   reference scripts as <script src=url defer> instead of inlining them
                       (write the source with `cascivo-html script > file.js`)
exit: 0 ok, 1 invalid .cv, 2 usage or I/O error";

/// `Err` carries a message and the exit code.
type Fail = (String, u8);

fn usage_err(msg: impl Into<String>) -> Fail {
    (format!("{}\n(see cascivo-html --help)", msg.into()), 2)
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match run(&args) {
        Ok(()) => ExitCode::SUCCESS,
        Err((msg, code)) => {
            if !msg.is_empty() {
                eprintln!("{msg}");
            }
            ExitCode::from(code)
        }
    }
}

fn run(args: &[String]) -> Result<(), Fail> {
    let Some((cmd, rest)) = args.split_first() else {
        return Err(usage_err(
            "missing command: render, check, guide, script or tokens",
        ));
    };
    match cmd.as_str() {
        "-h" | "--help" | "help" => {
            println!("{USAGE}");
            Ok(())
        }
        "-V" | "--version" => {
            println!("cascivo-html {}", env!("CARGO_PKG_VERSION"));
            Ok(())
        }
        "render" => build(rest, true),
        "check" => build(rest, false),
        "guide" => guide(rest),
        "script" if rest.is_empty() => {
            print!("{}", cascivo_html::script_bundle(None));
            Ok(())
        }
        "script" => Err(usage_err("script takes no arguments")),
        "tokens" => tokens(rest),
        other => Err(usage_err(format!(
            "unknown command '{other}'; expected render, check, guide, script or tokens"
        ))),
    }
}

fn tokens(args: &[String]) -> Result<(), Fail> {
    let (mut theme, mut target) = (None, Target::Browser);
    let mut it = args.iter();
    while let Some(arg) = it.next() {
        match arg.as_str() {
            "--theme" => {
                theme = Some(
                    it.next()
                        .ok_or_else(|| usage_err("--theme needs a theme name"))?
                        .as_str(),
                );
            }
            "--target" => {
                target = it
                    .next()
                    .and_then(|t| Target::parse(t))
                    .ok_or_else(|| usage_err("--target needs `browser` or `blitz`"))?;
            }
            other => return Err(usage_err(format!("unknown option '{other}'"))),
        }
    }
    let css = cascivo_html::tokens_css(theme, target).map_err(|e| (e, 1))?;
    println!("{css}");
    Ok(())
}

fn guide(args: &[String]) -> Result<(), Fail> {
    match args {
        [] => print!("{}", cascivo_html::GUIDE),
        [name] => match cascivo_html::guide_for(name) {
            Some(g) => print!("{g}"),
            None => {
                let hint = cascivo_html::suggest(name)
                    .map(|s| format!("; did you mean '{s}'?"))
                    .unwrap_or_default();
                return Err((
                    format!("unknown component '{name}'{hint} (cascivo-html guide lists all)"),
                    1,
                ));
            }
        },
        _ => return Err(usage_err("guide takes at most one component name")),
    }
    Ok(())
}

struct BuildArgs {
    input: Option<String>,
    output: Option<String>,
    brand: Option<String>,
    assets: Vec<String>,
    fetch: bool,
    max_asset: Option<usize>,
    inline_styles: bool,
    script_src: Option<String>,
    target: Target,
}

fn parse_build_args(args: &[String], render: bool) -> Result<BuildArgs, Fail> {
    let mut a = BuildArgs {
        input: None,
        output: None,
        brand: None,
        assets: Vec::new(),
        fetch: false,
        max_asset: None,
        inline_styles: true,
        script_src: None,
        target: Target::Browser,
    };
    let mut it = args.iter();
    while let Some(arg) = it.next() {
        match arg.as_str() {
            "-o" | "--output" if render => {
                a.output = Some(
                    it.next()
                        .ok_or_else(|| usage_err("-o needs a file name"))?
                        .clone(),
                );
            }
            "--brand" => {
                a.brand = Some(
                    it.next()
                        .ok_or_else(|| usage_err("--brand needs a file name"))?
                        .clone(),
                );
            }
            "--assets" => {
                a.assets.push(
                    it.next()
                        .ok_or_else(|| usage_err("--assets needs a directory"))?
                        .clone(),
                );
            }
            "--fetch" => a.fetch = true,
            "--no-inline-styles" if render => a.inline_styles = false,
            "--script-src" if render => {
                a.script_src = Some(
                    it.next()
                        .ok_or_else(|| usage_err("--script-src needs a URL"))?
                        .clone(),
                );
            }
            "--target" => {
                a.target = it
                    .next()
                    .and_then(|t| Target::parse(t))
                    .ok_or_else(|| usage_err("--target needs `browser` or `blitz`"))?;
            }
            "--max-asset" => {
                a.max_asset = Some(
                    it.next()
                        .and_then(|n| n.parse().ok())
                        .ok_or_else(|| usage_err("--max-asset needs a byte count"))?,
                );
            }
            "-" => set_input(&mut a, "-")?,
            f if f.starts_with('-') => return Err(usage_err(format!("unknown option '{f}'"))),
            f => set_input(&mut a, f)?,
        }
    }
    Ok(a)
}

fn set_input(a: &mut BuildArgs, f: &str) -> Result<(), Fail> {
    if a.input.replace(f.to_string()).is_some() {
        return Err(usage_err("only one input file is allowed"));
    }
    Ok(())
}

/// A path that stays inside `dir`: relative, no `..`, and (after symlinks) still under it.
fn confined(dir: &Path, rel: &str) -> Result<PathBuf, String> {
    let p = Path::new(rel);
    if !cascivo_html::path::is_safe_relative(rel) {
        return Err(format!(
            "'{rel}' must be a relative path inside the input file's directory (no '..', no absolute paths)"
        ));
    }
    let full = dir.join(p);
    let real = full.canonicalize().map_err(|e| e.to_string())?;
    let base = dir.canonicalize().map_err(|e| e.to_string())?;
    if !real.starts_with(&base) {
        return Err(format!(
            "'{rel}' resolves outside the input file's directory"
        ));
    }
    Ok(real)
}

/// Reads an asset from the first root that holds it. Same confinement as brand files, but over
/// several roots; `max` bounds the read so a huge file never fills memory.
fn read_asset(roots: &[PathBuf], rel: &str, max: usize) -> Result<Vec<u8>, String> {
    let mut last = format!("'{rel}' not found in the input directory or any --assets root");
    for root in roots {
        match confined(root, rel) {
            Ok(path) => {
                let file = std::fs::File::open(&path).map_err(|e| format!("{rel}: {e}"))?;
                let mut buf = Vec::new();
                file.take(max as u64 + 1)
                    .read_to_end(&mut buf)
                    .map_err(|e| format!("{rel}: {e}"))?;
                return Ok(buf);
            }
            // A path that escapes is an error on its own; a merely missing file tries the next root.
            Err(e) if e.contains("must be a relative path") || e.contains("outside") => {
                return Err(e);
            }
            Err(e) => last = e,
        }
    }
    Err(last)
}

#[cfg(feature = "fetch")]
fn fetch(url: &str, max: usize) -> Result<Vec<u8>, String> {
    use std::time::Duration;
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(15)))
        .build()
        .into();
    let mut resp = agent.get(url).call().map_err(|e| e.to_string())?;
    resp.body_mut()
        .with_config()
        .limit(max as u64 + 1)
        .read_to_vec()
        .map_err(|e| e.to_string())
}

#[cfg(not(feature = "fetch"))]
fn fetch(_: &str, _: usize) -> Result<Vec<u8>, String> {
    Err("this build has no network support (cargo feature `fetch`)".into())
}

fn read_brand(dir: &Path, rel: &str) -> Result<String, String> {
    let path = confined(dir, rel)?;
    std::fs::read_to_string(&path).map_err(|e| format!("{rel}: {e}"))
}

fn print_diags(name: &str, src: &str, diags: &[Diagnostic]) -> Fail {
    let lines: Vec<String> = diags.iter().map(|d| d.render(name, src)).collect();
    (lines.join("\n"), 1)
}

fn build(args: &[String], render: bool) -> Result<(), Fail> {
    let a = parse_build_args(args, render)?;
    let (name, src, dir) = match a.input.as_deref() {
        None | Some("-") => {
            let mut s = String::new();
            std::io::stdin()
                .read_to_string(&mut s)
                .map_err(|e| (format!("<stdin>: {e}"), 2))?;
            ("<stdin>".to_string(), s, PathBuf::from("."))
        }
        Some(f) => {
            let s = std::fs::read_to_string(f).map_err(|e| (format!("{f}: {e}"), 2))?;
            let dir = Path::new(f)
                .parent()
                .filter(|p| !p.as_os_str().is_empty())
                .map_or_else(|| PathBuf::from("."), Path::to_path_buf);
            (f.to_string(), s, dir)
        }
    };

    // The library wants a 'static resolver; the CLI is a one-shot process, so leaking is fine.
    let base = dir.clone();
    let resolver: &'static dyn Fn(&str) -> Result<String, String> =
        Box::leak(Box::new(move |p: &str| read_brand(&base, p)));
    if a.fetch && !cfg!(feature = "fetch") {
        return Err(usage_err("--fetch needs a build with the `fetch` feature"));
    }
    let max = a
        .max_asset
        .unwrap_or(cascivo_html::asset::DEFAULT_MAX_ASSET_BYTES);
    let mut roots = vec![dir.clone()];
    for r in &a.assets {
        if !Path::new(r).is_dir() {
            return Err(usage_err(format!("--assets {r}: not a directory")));
        }
        roots.push(PathBuf::from(r));
    }
    let asset_resolver: &'static dyn Fn(&str) -> Result<Vec<u8>, String> =
        Box::leak(Box::new(move |p: &str| {
            let l = p.to_ascii_lowercase();
            if l.starts_with("http://") || l.starts_with("https://") {
                fetch(p, max)
            } else {
                read_asset(&roots, p, max)
            }
        }));
    let mut opts = Options {
        brand_resolver: Some(resolver),
        asset_resolver: Some(asset_resolver),
        embed_urls: a.fetch,
        max_asset_bytes: a.max_asset,
        inline_styles: a.inline_styles,
        script_src: a.script_src.clone(),
        target: a.target,
        ..Options::default()
    };
    if let Some(b) = &a.brand {
        let text = read_brand(&dir, b).map_err(|e| (format!("--brand {e}"), 2))?;
        opts.brand = Some(parse_brand_file(&text).map_err(|d| print_diags(b, &text, &d))?);
    }

    let html = cascivo_html::render(&src, &opts).map_err(|d| print_diags(&name, &src, &d))?;
    if !render {
        for w in cascivo_html::lint(&src, a.target).unwrap_or_default() {
            eprintln!("{name}:{}:{}: warning: {}", w.line, w.col, w.msg);
        }
        return Ok(());
    }
    match a.output {
        Some(o) => std::fs::write(&o, html).map_err(|e| (format!("{o}: {e}"), 2)),
        None => std::io::stdout()
            .lock()
            .write_all(html.as_bytes())
            .map_err(|e| (e.to_string(), 2)),
    }
}
