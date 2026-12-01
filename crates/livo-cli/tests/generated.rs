//! End-to-end checks of the generated files.
//!
//! * `generated_files_type_check_against_the_livo_source`: `tsc` over the generated resource with
//!   `@cascivo/livo` and `@cascivo/livo/form` mapped to the package source. Needs the workspace's `pnpm install`.
//! * `golden_build_in_the_starter`: generate into a temp copy of the livo starter, then
//!   `vite build` and `tsc --noEmit`. Installs the starter's dependencies itself. A missing
//!   prerequisite skips and says why on stderr, except when `CI` is set: then it fails.
#![cfg(unix)]

use std::fs;
use std::io::Write;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::process::Command;

const LIVO: &str = env!("CARGO_BIN_EXE_livo");

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()
        .unwrap()
}

/// Written straight to stderr so the libtest output capture does not swallow it on a pass.
fn skip(test: &str, reason: &str) {
    // CI that installs the workspace sets LIVO_REQUIRE_E2E so a skip there is a failure.
    assert!(
        std::env::var_os("LIVO_REQUIRE_E2E").is_none(),
        "{test} cannot run: {reason}"
    );
    let _ = writeln!(std::io::stderr(), "SKIPPED {test}: {reason}");
}

fn scratch(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("livo-cli-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).unwrap();
    d
}

fn generate(into: &Path) {
    let out = Command::new(LIVO)
        .current_dir(into)
        .args([
            "generate",
            "tickets",
            "title:string",
            "status:enum(open|done)",
            "due:date?",
            "reporter:email",
            "points:number",
            "estimate:number?",
            "urgent:boolean",
        ])
        .output()
        .unwrap();
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
}

fn run(cmd: &Path, args: &[&str], cwd: &Path) -> Result<(), String> {
    let out = Command::new(cmd)
        .args(args)
        .current_dir(cwd)
        .output()
        .map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(())
    } else {
        Err(format!(
            "{}\n{}",
            String::from_utf8_lossy(&out.stdout),
            String::from_utf8_lossy(&out.stderr)
        ))
    }
}

fn find_zod(root: &Path) -> Option<PathBuf> {
    let mut best: Option<PathBuf> = None;
    for e in fs::read_dir(root.join("node_modules/.pnpm"))
        .ok()?
        .flatten()
    {
        let n = e.file_name().to_string_lossy().to_string();
        if n.starts_with("zod@4") {
            let p = e.path().join("node_modules/zod");
            if best.as_ref().is_none_or(|b| p > *b) {
                best = Some(p);
            }
        }
    }
    best
}

#[test]
fn generated_files_type_check_against_the_livo_source() {
    let name = "generated_files_type_check_against_the_livo_source";
    let root = repo_root();
    let livo_pkg = root.join("packages/livo");
    let tsc = livo_pkg.join("node_modules/typescript/bin/tsc");
    let solid = livo_pkg.join("node_modules/solid-js");
    let node = Path::new("node");
    let (Some(zod), true, true) = (find_zod(&root), tsc.exists(), solid.exists()) else {
        return skip(
            name,
            "tsc, solid-js or zod 4 not installed; run `pnpm install` at the repo root",
        );
    };
    let dir = scratch("types");
    generate(&dir);
    let nm = dir.join("node_modules");
    fs::create_dir_all(&nm).unwrap();
    symlink(&solid, nm.join("solid-js")).unwrap();
    symlink(&zod, nm.join("zod")).unwrap();
    let index = livo_pkg.join("src/index.ts");
    let form = livo_pkg.join("src/form.ts");
    // Same strictness as the repo (and the adopter): the generated code is owned code.
    fs::write(
        dir.join("tsconfig.json"),
        format!(
            r#"{{
  "compilerOptions": {{
    "target": "ES2022", "module": "ESNext", "moduleResolution": "bundler",
    "strict": true, "noUncheckedIndexedAccess": true, "exactOptionalPropertyTypes": true,
    "noUnusedLocals": true, "noUnusedParameters": true, "skipLibCheck": true, "noEmit": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"], "types": [],
    "jsx": "preserve", "jsxImportSource": "solid-js",
    "allowImportingTsExtensions": true,
    "baseUrl": ".", "paths": {{ "@cascivo/livo": ["{}"], "@cascivo/livo/form": ["{}"] }}
  }},
  "include": ["src"]
}}"#,
            index.display(),
            form.display()
        ),
    )
    .unwrap();
    let result = run(node, &[tsc.to_str().unwrap(), "-p", "tsconfig.json"], &dir);
    let _ = fs::remove_dir_all(&dir);
    if let Err(e) = result {
        panic!("generated files do not type-check against the livo source:\n{e}");
    }
}

fn copy_dir(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for e in fs::read_dir(from).unwrap().flatten() {
        let name = e.file_name();
        if name == "node_modules" || name == "dist" {
            continue;
        }
        let (src, dst) = (e.path(), to.join(&name));
        if src.is_dir() {
            copy_dir(&src, &dst);
        } else {
            fs::copy(&src, &dst).unwrap();
        }
    }
}

/// Like `skip`, but `CI` alone makes a missing prerequisite a failure: the golden build is the
/// only check that the templates work in the real starter, so CI must never go green without it.
fn skip_unless_ci(test: &str, reason: &str) {
    assert!(
        std::env::var_os("CI").is_none(),
        "{test} cannot run in CI: {reason}"
    );
    skip(test, reason);
}

#[test]
fn golden_build_in_the_starter() {
    let name = "golden_build_in_the_starter";
    let root = repo_root();
    let starter = root.join("apps/bench/agent/baselines/livo/starter");
    let pkg = fs::read_to_string(starter.join("package.json")).unwrap_or_default();
    if !pkg.contains("\"@cascivo/livo\"") {
        return skip_unless_ci(name, "the livo starter does not depend on @cascivo/livo");
    }
    if !starter.join("vendor/cascivo-livo-0.1.0.tgz").exists() {
        return skip_unless_ci(
            name,
            "starter/vendor/cascivo-livo-0.1.0.tgz is missing; run `node scripts/livo/pack-starter.mjs`",
        );
    }
    let dir = scratch("golden");
    copy_dir(&starter, &dir);
    // Installs the starter's own dependencies (the tarball, zod, vite, typescript) like the grader
    // does; needs the npm registry once, then npm's cache.
    let installed = Command::new("npm")
        .args(["install", "--ignore-scripts", "--no-audit", "--no-fund"])
        .current_dir(&dir)
        .output();
    match installed {
        Ok(o) if o.status.success() => {}
        Ok(o) => {
            let _ = fs::remove_dir_all(&dir);
            return skip_unless_ci(
                name,
                &format!(
                    "npm install failed in the starter copy: {}",
                    String::from_utf8_lossy(&o.stderr)
                ),
            );
        }
        Err(e) => {
            let _ = fs::remove_dir_all(&dir);
            return skip_unless_ci(name, &format!("npm is not available: {e}"));
        }
    }
    generate(&dir);
    let bin = dir.join("node_modules/.bin");
    let built = run(&bin.join("vite"), &["build"], &dir);
    let typed = run(&bin.join("tsc"), &["--noEmit"], &dir);
    let _ = fs::remove_dir_all(&dir);
    built.unwrap_or_else(|e| panic!("vite build failed:\n{e}"));
    typed.unwrap_or_else(|e| panic!("tsc --noEmit failed:\n{e}"));
}
