---
name: cascivo-create-theme
description: Create or install a cascivo theme with the real CLI (`npx cascivo theme create` / `theme add`) or the MCP `create_theme` tool. Use when the user wants brand colours, a custom theme, or one of the first-party themes (light, dark, night, midnight, …) applied.
---

# cascivo-create-theme

## Pick the route

1. **First-party theme** ("use the dark / night theme"): `npx cascivo theme add <name>`. It installs `@cascivo/themes` and prints the import and `data-theme` wiring. Valid names are the `THEMES` list in `packages/cli/src/utils/config.ts`; an unknown name prints the list. Do not hand-write a stylesheet for these.
2. **Custom theme from the builder**: the user designs it at https://cascivo.com/create and clicks "Copy CLI command", which yields a hash:

   ```bash
   npx cascivo theme create <name> --from <hash> [--out <path>] [--dry-run]
   ```

   `<name>` is lowercase letters, digits and dashes. It writes `<name>.theme.css` (or `--out`); `--dry-run` prints the CSS without writing.
3. **Custom theme from brand colours, no builder**: if the MCP server is connected, call `create_theme` with `primary`, `neutral`, `accent` (any CSS colours) and optional `name`. It returns CSS; save it as `<name>.theme.css`. Without MCP, ask the user for the builder hash (route 2).

For a seed-colour theme derived from `DESIGN.md`, `npx cascivo design theme --seed <hex> [--mode light|dark] [--name <name>]` prints CSS (needs `@cascivo/design`).

## Wire it up

`theme create` prints the exact lines; they look like:

```css
@import '@cascivo/themes/<baseMode>.css'; /* base theme the overlay builds on */
@import './<name>.theme.css';
```

```html
<div data-theme="<name>">…</div>
```

Scope `data-theme` to a subtree for partial theming. Theme CSS lives in `@layer cascivo.theme`; a one-off override that must beat everything belongs in `@layer cascivo.override { :root { … } }`. Never write overrides unlayered.

## Verify

Check text/surface pairs reach WCAG AA (4.5:1 normal text, 3:1 large). In the cascivo repo run `node scripts/quality/contrast-check.ts <file>`; elsewhere compute `(L1 + 0.05) / (L2 + 0.05)`. If a pair fails, adjust the colours (rebuild in /create or edit the generated tokens) and re-check. Then run `npx cascivo doctor --ci`.

Report the file written, the import lines added, and the contrast result.
