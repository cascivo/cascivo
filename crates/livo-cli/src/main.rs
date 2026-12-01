//! `livo`: stub for the livo CLI (W5 adds `generate`).

use std::process::ExitCode;

const USAGE: &str = "livo: scaffold and generate livo apps\n\nusage:\n  livo --help\n";

fn run(args: &[String]) -> (String, u8) {
    match args.first().map(String::as_str) {
        None | Some("--help" | "-h") => (USAGE.to_string(), 0),
        Some(other) => (format!("livo: unknown command `{other}`\n\n{USAGE}"), 2),
    }
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let (out, code) = run(&args);
    if code == 0 {
        print!("{out}");
    } else {
        eprint!("{out}");
    }
    ExitCode::from(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_args_prints_usage() {
        let (out, code) = run(&[]);
        assert_eq!(code, 0);
        assert!(out.contains("usage:"));
    }

    #[test]
    fn unknown_command_fails() {
        assert_eq!(run(&["nope".to_string()]).1, 2);
    }
}
