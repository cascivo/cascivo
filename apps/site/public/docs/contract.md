<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/contract.md
  registry v1.13.0 · generated 2026-12-06
-->

# The markup contract (`@cascivo/css`)

cascivo's components are described by one contract: stable `cv-<unit>-<local>` class names, a
`cv-<unit>` alias on each root, and the `data-*` attributes that select variants and states. The
contract is plain CSS, so it works from HTML, htmx, Solid, Rust templates or any framework. React
renders the same names.

## Use it

```ts
import '@cascivo/themes/light.css'
import '@cascivo/css/cascivo.css' // all units; or '@cascivo/css/button.css' for one
import { classes as c } from '@cascivo/css'

c.button.root // 'cv-button-button' (the root class)
c.button.alias // 'cv-button' (same root, same specificity)
c.button.label // 'cv-button-label'
c.button.lable // type error: the map is typed from contract.json
```

```html
<button class="cv-button-button" data-variant="primary" data-state="idle">
  <span class="cv-button-label">Save</span>
</button>
```

- Variants, sizes and states are `data-*` attributes, never extra classes. The allowed values per
  unit are in `@cascivo/css/contract.json` (`units.<unit>.anatomy`).
- CSS lives in `@layer cascivo.component`, so your own unlayered CSS always wins.
- Vite CSS modules that compile cascivo source use `cascivoScopedName` from
  `@cascivo/css/vite` to get the same names.
- The runnable example is [`apps/examples/solid-htmx`](https://github.com/cascivo/cascivo/tree/main/apps/examples/solid-htmx): an axum
  server (`cascivo-server`) sends htmx fragments, one Solid island uses the typed `classes`.

## Tiers

| Tier        | Meaning                                                                              | Rust emitter (`cascivo-html`) |
| ----------- | ------------------------------------------------------------------------------------ | ----------------------------- |
| `static`    | Markup only                                                                          | yes, with a parity case       |
| `native`    | Native elements do the behaviour (`<details>`, form controls)                        | yes, with a parity case       |
| `behaviour` | Needs JS (menus, overlays, pickers). Markup is in the contract; behaviour is Phase 4 | no                            |

Six `static` units have no emitter yet and are listed with a reason in
`packages/components/test/html-conformance/parity-coverage-allowlist.json`: `code-snippet`,
`indicator`, `inline-citation`, `input-group`, `qr-code`, `relative-time`.

## Scope

`contract.json` has **162 units**, out of the **218** entries in `registry.json`:

| Tier        | Units | Where the behaviour comes from                                                                                                               |
| ----------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `static`    | 79    | none; markup and CSS only                                                                                                                    |
| `native`    | 21    | the browser (`<details>`, `<dialog>`, form controls)                                                                                         |
| `behaviour` | 62    | JS: [`@cascivo/elements`](https://github.com/cascivo/cascivo/blob/main/packages/elements/README.md) for 13 of them, nothing for the other 49 |

The 162 are 149 of the 150 `component` entries (`brand/logo` has no unit) and 13 layout primitives.
The other 56 registry entries are not in the contract: the 26 charts, 10 flow nodes, 10 blocks, 6
sections, 2 editor entries and one layout. They are React-only today, and a gap there is not a contract
violation.

A `behaviour` unit in the contract means the markup and class names are stable, not that something
drives them. Without an element the menu, the dialog or the picker renders and does not open. The 13
that have one are `menu`, `tabs`, `form`, `combobox`, `date-picker`, `modal`, `toast`, `data-table`,
`drawer`, `command-menu`, `tooltip`, `multi-select` and `tags-input`.

The Solid wrappers in [`@cascivo/solid`](https://github.com/cascivo/cascivo/blob/main/packages/solid/README.md) cover 8 units: `button`,
`badge`, `card`, `alert`, `field`, `input`, `textarea` and `select`. They are all `static` or
`native`; behaviour comes from the elements, not from Solid.

## Where it comes from (gate G2)

Each component's `<name>.meta.ts` declares `contractTier` (`static`, `native` or `behaviour`, see
Tiers) and `anatomy`: every part, its element and the `data-*` attributes and values it accepts.
`pnpm contract:generate` (in `regen`) builds `contract.json` from them and throws on an invalid
tier or anatomy (`scripts/contract/anatomy.ts`, tested in `pnpm contract:check`). The check runs
both ways: every class in the CSS module is an anatomy part and every part is a class, and the
`data-variant`/`data-size`/`data-state` values agree with the meta.

## Versioning (gate G1)

`packages/css/contract.baseline.json` is the contract of the last published `@cascivo/css`.
`scripts/contract/semver.test.ts` (in `pnpm contract:check`, part of `ready` and CI) diffs
`contract.json` against it.

- **Breaking:** a removed unit, class, part, `data-*` attribute or value; a renamed class or alias.
  It needs a changeset for `@cascivo/css` that bumps `minor` while the version is `0.x`, `major`
  from `1.0.0`.
- **Not breaking:** anything added.
- **Deprecation:** keep the old class as an alias selector for one major and mark the anatomy part
  `deprecated`. Removing it later is still breaking.
- **Releasing:** after `@cascivo/css` is published, run `pnpm contract:baseline` and commit the
  new baseline, so the next diff starts from what is on npm.

## Parity (gate G3)

Every `static` and `native` unit has a `cascivo-html` emitter, a React-vs-Rust parity case and a
`PARITY_COMPONENTS` row, or an allowlist entry with a reason (`scripts/checks/parity-coverage.test.ts`).
The allowlist may only shrink: an entry for a unit that gained an emitter fails as stale.

## Rules

- Renaming a local class in a `*.module.css` is a public change: G1 will fail until you add the
  changeset.
- `.cv` and Rust emitters take class names from `contract_gen.rs`, never from string literals
  (gate G4: `crates/cascivo-html/tests/contract.rs` fails on a `"cv-` literal outside `*_gen.rs`).
