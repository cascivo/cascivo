//! End-to-end checks of the generated files.
//!
//! * `generated_files_type_check_against_the_frozen_api`: `tsc` over the generated resource with
//!   `@cascivo/livo` mapped to `packages/livo/src/api.ts` (the types-only frozen API), so the
//!   templates are checked before W1-W3 land. Needs the workspace's `pnpm install`.
//! * `golden_build_in_the_starter`: generate into a temp copy of the livo starter, then
//!   `vite build` and `tsc --noEmit`. Needs the W1-W3 runtime and the W5 starter; until they
//!   exist it skips, and says why on stderr (never silently).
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
fn generated_files_type_check_against_the_frozen_api() {
    let name = "generated_files_type_check_against_the_frozen_api";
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
    // api.ts types `StandardIssue.path` as `ReadonlyArray<string | number | {key}>` without
    // `| undefined`, but the Standard Schema spec (and zod) use `PropertyKey` segments and an
    // explicit `undefined`, so under exactOptionalPropertyTypes no zod schema satisfies
    // `StandardSchemaV1` as frozen. The frozen file is not ours to edit (W0), so check against a
    // copy with that one line widened, and say so. Once api.ts is fixed the replacement finds
    // nothing and the copy is verbatim.
    let mut api_src = fs::read_to_string(livo_pkg.join("src/api.ts")).unwrap();
    let narrow =
        "readonly path?: ReadonlyArray<string | number | { readonly key: string | number }>";
    if api_src.contains(narrow) {
        let _ = writeln!(
            std::io::stderr(),
            "NOTE {name}: api.ts StandardIssue.path rejects zod issues (symbol keys, explicit undefined), so no zod schema satisfies StandardSchemaV1; checking a copy with path widened to PropertyKey | undefined"
        );
        api_src = api_src.replace(
            narrow,
            "readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined",
        );
    }
    let api = dir.join("livo-api.ts");
    fs::write(&api, api_src).unwrap();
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
    "baseUrl": ".", "paths": {{ "@cascivo/livo": ["{}"] }}
  }},
  "include": ["src"]
}}"#,
            api.display()
        ),
    )
    .unwrap();
    let result = run(node, &[tsc.to_str().unwrap(), "-p", "tsconfig.json"], &dir);
    let _ = fs::remove_dir_all(&dir);
    if let Err(e) = result {
        panic!("generated files do not type-check against api.ts:\n{e}");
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

#[test]
fn golden_build_in_the_starter() {
    let name = "golden_build_in_the_starter";
    let root = repo_root();
    let starter = root.join("apps/bench/agent/baselines/livo/starter");
    let pkg = fs::read_to_string(starter.join("package.json")).unwrap_or_default();
    if !pkg.contains("\"@cascivo/livo\"") {
        return skip(
            name,
            "the livo starter does not depend on @cascivo/livo yet (W5 replaces it)",
        );
    }
    let modules = starter.join("node_modules");
    if !modules.exists() {
        return skip(
            name,
            "starter dependencies are not installed (run the isolated install first)",
        );
    }
    let dir = scratch("golden");
    copy_dir(&starter, &dir);
    symlink(&modules, dir.join("node_modules")).unwrap();
    generate(&dir);
    let bin = dir.join("node_modules/.bin");
    let built = run(&bin.join("vite"), &["build"], &dir);
    let typed = run(&bin.join("tsc"), &["--noEmit"], &dir);
    let _ = fs::remove_dir_all(&dir);
    built.unwrap_or_else(|e| panic!("vite build failed:\n{e}"));
    typed.unwrap_or_else(|e| panic!("tsc --noEmit failed:\n{e}"));
}
