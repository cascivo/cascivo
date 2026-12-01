//! `livo`: the livo command line. `livo generate <resource> <field:type>…` writes a client-side
//! CRUD resource (schema, endpoints, list, detail, form, routes) and registers its routes.
//! Docs: docs/proposals/rich-client/mvp/PLAN.md §4.

mod fields;
mod generate;
mod paths;

use std::fs;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use fields::did_you_mean;

const USAGE: &str = "livo: scaffold and generate livo apps

usage:
  livo generate <resource> <field:type>... [--singular=name] [--out=dir] [--force] [--dry]
  livo --help

field types: string, email, number, boolean, date, enum(a|b); a trailing `?` makes it optional.
Quote enums for the shell: 'status:enum(open|done)'.
Files are never overwritten without --force.
";

const COMMANDS: [&str; 1] = ["generate"];
const FLAGS: [&str; 4] = ["force", "dry", "out", "singular"];

#[derive(Debug)]
/// Exit code 2 is a usage mistake, 1 is a failed run.
pub struct Failure {
    pub message: String,
    pub code: u8,
}

fn usage_error(message: impl Into<String>) -> Failure {
    Failure {
        message: format!("{}\n\n{USAGE}", message.into()),
        code: 2,
    }
}

fn run_error(message: impl Into<String>) -> Failure {
    Failure {
        message: message.into(),
        code: 1,
    }
}

struct GenerateArgs {
    resource: String,
    fields: Vec<String>,
    singular: Option<String>,
    out: Option<String>,
    force: bool,
    dry: bool,
}

fn parse_generate(args: &[String]) -> Result<GenerateArgs, Failure> {
    let mut positional = Vec::new();
    let (mut singular, mut out, mut force, mut dry) = (None, None, false, false);
    for a in args {
        let Some(flag) = a.strip_prefix("--") else {
            positional.push(a.clone());
            continue;
        };
        let (name, value) = match flag.split_once('=') {
            Some((n, v)) => (n, Some(v.to_string())),
            None => (flag, None),
        };
        match (name, value) {
            ("force", None) => force = true,
            ("dry", None) => dry = true,
            ("singular", Some(v)) => singular = Some(v),
            ("out", Some(v)) => out = Some(v),
            ("singular" | "out", None) => {
                return Err(usage_error(format!(
                    "--{name} needs a value: --{name}=<value>"
                )));
            }
            ("force" | "dry", Some(_)) => {
                return Err(usage_error(format!("--{name} takes no value")));
            }
            _ => {
                let hint = did_you_mean(name, &FLAGS)
                    .map(|f| format!(" did you mean `--{f}`?"))
                    .unwrap_or_default();
                return Err(usage_error(format!("unknown flag `--{name}`;{hint}")));
            }
        }
    }
    let mut it = positional.into_iter();
    let Some(resource) = it.next() else {
        return Err(usage_error("missing <resource>"));
    };
    Ok(GenerateArgs {
        resource,
        fields: it.collect(),
        singular,
        out,
        force,
        dry,
    })
}

/// A symlink target (even a dangling one) could redirect the write out of the project.
fn refuse_symlink(rel: &str, target: &Path) -> Result<(), Failure> {
    match fs::symlink_metadata(target) {
        Ok(m) if m.file_type().is_symlink() => {
            Err(run_error(format!("{rel} is a symlink; remove it first")))
        }
        _ => Ok(()),
    }
}

fn read_if_exists(path: &Path) -> Result<Option<String>, Failure> {
    match fs::read_to_string(path) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(run_error(format!("cannot read {}: {e}", path.display()))),
    }
}

fn write_file(path: &Path, contents: &str) -> Result<(), Failure> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| run_error(format!("cannot create {}: {e}", parent.display())))?;
    }
    fs::write(path, contents)
        .map_err(|e| run_error(format!("cannot write {}: {e}", path.display())))
}

fn generate_cmd(args: &[String], cwd: &Path) -> Result<String, Failure> {
    let a = parse_generate(args)?;
    let files =
        generate::generate(&a.resource, &a.fields, a.singular.as_deref()).map_err(usage_error)?;
    let root: PathBuf = match &a.out {
        Some(o) => cwd.join(o),
        None => cwd.to_path_buf(),
    };
    if !a.dry {
        fs::create_dir_all(&root)
            .map_err(|e| run_error(format!("cannot create {}: {e}", root.display())))?;
    }
    // Resolve and check every target before writing any, so a refusal leaves nothing half-written.
    let mut targets = Vec::new();
    for (rel, contents) in &files {
        let target = if a.dry {
            if !paths::is_safe_relative_path(rel) {
                return Err(run_error(format!("unsafe path `{rel}`")));
            }
            root.join(rel)
        } else {
            paths::assert_inside(&root, rel).map_err(run_error)?
        };
        refuse_symlink(rel, &target)?;
        if !a.dry && !a.force && fs::symlink_metadata(&target).is_ok() {
            return Err(run_error(format!(
                "{rel} exists; pass --force to overwrite"
            )));
        }
        targets.push((rel, target, contents));
    }
    let index_rel = generate::ROUTES_INDEX_PATH;
    let index_target = if a.dry {
        root.join(index_rel)
    } else {
        paths::assert_inside(&root, index_rel).map_err(run_error)?
    };
    refuse_symlink(index_rel, &index_target)?;
    let index_source = read_if_exists(&index_target)?;
    let (index_new, index_verb) = match &index_source {
        Some(src) => (
            generate::patch_routes(src, &a.resource).map_err(run_error)?,
            "patch",
        ),
        None => (
            generate::patch_routes(generate::ROUTES_INDEX, &a.resource).map_err(run_error)?,
            "write",
        ),
    };
    let would = if a.dry { "would " } else { "" };
    let mut log = String::new();
    for (rel, target, contents) in &targets {
        log.push_str(&format!("{would}write {rel}\n"));
        if !a.dry {
            write_file(target, contents)?;
        }
    }
    if index_source.as_deref() != Some(index_new.as_str()) {
        log.push_str(&format!("{would}{index_verb} {index_rel}\n"));
        if !a.dry {
            write_file(&index_target, &index_new)?;
        }
    }
    Ok(log)
}

/// The log to print on success, or the failure; the testable core of `main`.
pub fn run(args: &[String], cwd: &Path) -> Result<String, Failure> {
    match args.first().map(String::as_str) {
        None | Some("--help" | "-h") => Ok(USAGE.to_string()),
        Some("generate") => generate_cmd(&args[1..], cwd),
        Some(other) => {
            let hint = did_you_mean(other, &COMMANDS)
                .map(|c| format!(" did you mean `{c}`?"))
                .unwrap_or_default();
            Err(usage_error(format!("unknown command `{other}`;{hint}")))
        }
    }
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let cwd = match std::env::current_dir() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("livo: cannot read the current directory: {e}");
            return ExitCode::from(1);
        }
    };
    match run(&args, &cwd) {
        Ok(out) => {
            print!("{out}");
            ExitCode::SUCCESS
        }
        Err(f) => {
            eprintln!("livo: {}", f.message);
            ExitCode::from(f.code)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(a: &[&str]) -> Vec<String> {
        a.iter().map(|s| s.to_string()).collect()
    }

    fn scratch(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("livo-cli-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    const T: [&str; 5] = [
        "generate",
        "tickets",
        "title:string",
        "status:enum(open|done)",
        "due:date?",
    ];

    #[test]
    fn no_args_prints_usage() {
        assert!(run(&[], Path::new(".")).unwrap().contains("usage:"));
    }

    #[test]
    fn unknown_command_suggests_generate() {
        let e = run(&args(&["generat"]), Path::new(".")).err().unwrap();
        assert_eq!(e.code, 2);
        assert!(e.message.contains("did you mean `generate`"));
    }

    #[test]
    fn writes_files_and_registers_routes() {
        let d = scratch("write");
        let log = run(&args(&T), &d).ok().unwrap();
        assert!(log.contains("write src/resources/tickets/schema.ts"));
        assert!(log.contains("write src/routes.ts"));
        assert!(d.join("src/resources/tickets/list.tsx").is_file());
        let routes = fs::read_to_string(d.join("src/routes.ts")).unwrap();
        assert!(routes.contains("...ticketsRoutes,"));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn refuses_to_overwrite_without_force() {
        let d = scratch("force");
        run(&args(&T), &d).ok().unwrap();
        let schema = d.join("src/resources/tickets/schema.ts");
        fs::write(&schema, "edited").unwrap();
        let e = run(&args(&T), &d).err().unwrap();
        assert_eq!(e.code, 1);
        assert!(e.message.contains("exists; pass --force"), "{}", e.message);
        assert_eq!(fs::read_to_string(&schema).unwrap(), "edited");
        let mut forced = T.to_vec();
        forced.push("--force");
        run(&args(&forced), &d).ok().unwrap();
        assert_ne!(fs::read_to_string(&schema).unwrap(), "edited");
        // Re-registering must not duplicate the route entry.
        let routes = fs::read_to_string(d.join("src/routes.ts")).unwrap();
        assert_eq!(routes.matches("...ticketsRoutes").count(), 1);
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn a_refusal_writes_nothing() {
        let d = scratch("atomic");
        let list = d.join("src/resources/tickets/list.tsx");
        fs::create_dir_all(list.parent().unwrap()).unwrap();
        fs::write(&list, "mine").unwrap();
        assert!(run(&args(&T), &d).is_err());
        assert!(!d.join("src/resources/tickets/schema.ts").exists());
        assert!(!d.join("src/routes.ts").exists());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn dry_run_writes_nothing() {
        let d = scratch("dry");
        let mut a = T.to_vec();
        a.push("--dry");
        let log = run(&args(&a), &d).ok().unwrap();
        assert!(log.contains("would write src/resources/tickets/api.ts"));
        assert!(fs::read_dir(&d).unwrap().next().is_none());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn path_safety_on_out_and_resource() {
        let d = scratch("paths");
        assert!(run(&args(&["generate", "../evil", "a:string"]), &d).is_err());
        assert!(run(&args(&["generate", "/etc", "a:string"]), &d).is_err());
        assert!(run(&args(&["generate", "a/b", "a:string"]), &d).is_err());
        assert!(!d.parent().unwrap().join("evil").exists());
        fs::remove_dir_all(&d).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn refuses_a_symlinked_src_that_leaves_the_project() {
        let base = scratch("symlink");
        let (root, outside) = (base.join("root"), base.join("outside"));
        fs::create_dir_all(&root).unwrap();
        fs::create_dir_all(&outside).unwrap();
        std::os::unix::fs::symlink(&outside, root.join("src")).unwrap();
        let e = run(&args(&T), &root).err().unwrap();
        assert!(e.message.contains("outside"), "{}", e.message);
        assert!(fs::read_dir(&outside).unwrap().next().is_none());
        fs::remove_dir_all(&base).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn refuses_a_dangling_symlink_target() {
        let base = scratch("dangling");
        let (root, outside) = (base.join("root"), base.join("outside"));
        fs::create_dir_all(root.join("src/resources/tickets")).unwrap();
        fs::create_dir_all(&outside).unwrap();
        let victim = outside.join("pwned.ts");
        std::os::unix::fs::symlink(&victim, root.join("src/resources/tickets/schema.ts")).unwrap();
        let mut a = T.to_vec();
        a.push("--force");
        assert!(run(&args(&a), &root).is_err());
        assert!(!victim.exists());
        fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn errors_name_the_problem() {
        let d = scratch("errors");
        let e = run(&args(&["generate", "tickets", "title:strng"]), &d)
            .err()
            .unwrap();
        assert!(e.message.contains("did you mean `string`"));
        assert_eq!(e.code, 2);
        assert!(
            run(&args(&["generate"]), &d)
                .err()
                .unwrap()
                .message
                .contains("missing <resource>")
        );
        assert!(
            run(&args(&["generate", "t", "a:string", "--forse"]), &d)
                .err()
                .unwrap()
                .message
                .contains("did you mean `--force`")
        );
        assert!(
            run(&args(&["generate", "t", "a:string", "--out"]), &d)
                .err()
                .unwrap()
                .message
                .contains("needs a value")
        );
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn out_flag_targets_another_dir() {
        let d = scratch("out");
        let mut a = T.to_vec();
        a.push("--out=app");
        run(&args(&a), &d).ok().unwrap();
        assert!(d.join("app/src/resources/tickets/schema.ts").is_file());
        fs::remove_dir_all(&d).unwrap();
    }
}
