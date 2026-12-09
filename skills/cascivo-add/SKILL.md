---
name: cascivo-add
description: Add cascivo components to the current project with the CLI (`npx cascivo add`), finding the right name first with `list`, `search` and `view`, then checking with `doctor --ci`. Use when the user asks to add, install or find a cascivo component (e.g. "add a Button and a Modal", "I need a data table").
---

# cascivo-add

Components are owned code copied into the project. Never fetch or read the full `registry.json` (about 1.6 MB); ask the CLI.

## Procedure

1. **Check setup.** A project is initialised when `cascivo.config.ts`, `.js` or `.mjs` exists in the root. If none does, run `npx cascivo init` first (or tell the user to), then continue.
2. **Resolve names.** If the user gave an exact name, skip ahead. Otherwise:
   - `npx cascivo search "<query>"` for a fuzzy find (`--registry <@ns>` limits it to one registry).
   - `npx cascivo list --json` to browse everything as compact rows (name, category, description); `--installed` shows what the project already has.
   - `npx cascivo view <name>` to preview files, dependencies and description before installing.

   One close match: confirm it with the user. Several: list them and ask. None: say so.

3. **Install.** `npx cascivo add <name...>` (space-separated; `@ns/name` for a namespaced registry). Show the output; on a non-zero exit report the error and stop.
4. **Verify.** `npx cascivo doctor --ci` exits non-zero on rule violations or missing runtime dependencies (`@cascivo/core`, `@cascivo/tokens`, `@cascivo/themes`, `@preact/signals-react`). Fix what it reports, for example by installing the missing packages. If the project uses TypeScript, also run `npx tsc --noEmit`.
5. **Report** which components were added, where the files landed (from the CLI output), and the import path to use. To refresh later: `npx cascivo update --check`.
