//! The `cascivo-blitz` binary, run as a subprocess.
#![cfg(feature = "cli")]

use std::path::PathBuf;
use std::process::{Command, Output};

const BIN: &str = env!("CARGO_BIN_EXE_cascivo-blitz");
const GOOD: &str = "@title \"T\"\nh1 \"Hello\"\nbutton \"Go\" primary\n";

fn dir(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("cascivo-blitz-cli-{name}-{}", std::process::id()));
    std::fs::create_dir_all(&d).unwrap();
    d
}

fn run(cwd: &PathBuf, args: &[&str]) -> Output {
    Command::new(BIN)
        .current_dir(cwd)
        .args(args)
        .output()
        .unwrap()
}

fn out(o: &Output) -> String {
    String::from_utf8_lossy(&o.stdout).into_owned()
}

#[test]
fn check_prints_score_and_exits_zero_without_errors() {
    let d = dir("ok");
    std::fs::write(d.join("a.cv"), GOOD).unwrap();
    let o = run(&d, &["design", "check", "a.cv"]);
    assert_eq!(
        o.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&o.stderr)
    );
    assert!(out(&o).starts_with("score "), "{}", out(&o));
    assert!(out(&o).lines().next().unwrap().contains("hierarchy"));
}

#[test]
fn check_json_and_mobile_widths() {
    let d = dir("json");
    std::fs::write(d.join("a.cv"), GOOD).unwrap();
    let o = run(
        &d,
        &[
            "design", "check", "a.cv", "--json", "--mobile", "--width", "500",
        ],
    );
    let v: serde_json::Value = serde_json::from_str(&out(&o)).unwrap();
    assert!(v["score"]["total"].is_number());
    assert!(v["skipped"].is_array());
}

#[test]
fn check_exits_one_on_an_error_finding() {
    let d = dir("err");
    std::fs::write(d.join("a.html"), "<html lang=en><head><title>t</title></head><body><main><button></button></main></body></html>").unwrap();
    let o = run(&d, &["design", "check", "a.html"]);
    assert_eq!(o.status.code(), Some(1), "{}", out(&o));
    assert!(out(&o).contains("error a11y/button-name"), "{}", out(&o));
}

#[test]
fn cv_pages_have_a_title_without_a_directive() {
    let d = dir("title");
    std::fs::write(d.join("a.cv"), "h1 \"Hello\"\n").unwrap();
    assert!(!out(&run(&d, &["design", "check", "a.cv"])).contains("document-title"));
}

#[test]
fn check_reads_design_md_by_default_and_rejects_a_missing_one() {
    let d = dir("design");
    std::fs::write(d.join("a.cv"), GOOD).unwrap();
    std::fs::write(d.join("DESIGN.md"), "---\nname: x\n---\n").unwrap();
    assert_eq!(run(&d, &["design", "check", "a.cv"]).status.code(), Some(0));
    let o = run(&d, &["design", "check", "a.cv", "--design", "missing.md"]);
    assert_eq!(o.status.code(), Some(2));
}

#[test]
fn usage_and_io_errors_exit_two() {
    let d = dir("usage");
    for args in [
        vec![],
        vec!["design"],
        vec!["design", "check"],
        vec!["design", "check", "nope.cv"],
        vec!["design", "check", "a.cv", "--bogus"],
        vec!["design", "check", "a.cv", "--scheme", "blue"],
        vec!["design", "see", "a.cv", "--width", "x"],
    ] {
        assert_eq!(run(&d, &args).status.code(), Some(2), "{args:?}");
    }
}

#[test]
fn invalid_cv_exits_one() {
    let d = dir("bad");
    std::fs::write(d.join("a.cv"), "nonsense-component\n").unwrap();
    assert_eq!(run(&d, &["design", "check", "a.cv"]).status.code(), Some(1));
}

#[test]
fn see_writes_a_png_and_prints_a_digest() {
    let d = dir("see");
    std::fs::write(d.join("a.cv"), GOOD).unwrap();
    let o = run(
        &d,
        &[
            "design", "see", "a.cv", "--width", "400", "--height", "300", "-o", "shot.png",
        ],
    );
    assert_eq!(
        o.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&o.stderr)
    );
    let png = std::fs::read(d.join("shot.png")).unwrap();
    assert_eq!(&png[..4], b"\x89PNG");
    let text = out(&o);
    assert!(text.contains("wrote shot.png"), "{text}");
    assert!(text.contains("h1 \"Hello\""), "{text}");
    assert!(text.contains("button \"Go\""), "{text}");
    assert!(text.contains("viewport 400×300"), "{text}");
}

#[test]
fn help_and_version_exit_zero() {
    let d = dir("help");
    assert_eq!(run(&d, &["--help"]).status.code(), Some(0));
    assert!(out(&run(&d, &["--version"])).starts_with("cascivo-blitz "));
}
