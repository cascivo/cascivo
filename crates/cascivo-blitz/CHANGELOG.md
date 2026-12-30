# cascivo-blitz

## 0.1.3

### Patch Changes

- Updated internal dependencies.

## 0.1.2

### Patch Changes

- Updated internal dependencies.

## 0.1.1

### Patch Changes

- Updated internal dependencies.

## 0.1.0

### Minor Changes

- First crates.io release. Targets Blitz `=0.3.0-beta.6` (Stylo 0.24); the README has a table of which release targets which Blitz. The `design check` spec and token catalogue are vendored into the crate (`assets/`), so it builds from the packaged tarball. Install the binary with `cargo install cascivo-blitz --features cli`.

## Before 0.1.0 (unpublished)

- `cascivo-blitz` binary (feature `cli`): `design check` (text or `--json`, exit 1 on errors) and
  `design see` (PNG plus a text digest). `Report::to_text` / `Report::errors` expose the same text.
- `.cv` pages without `@title` get the first heading as `<title>` on the Blitz target.

- `audit`: native `cascivo design check` on a Blitz document (overflow, touch targets with
  `pointer: coarse` emulation, contrast, tokens, hierarchy, a native axe subset). Reads the TS
  check's `spec.json`; a parity test holds it to the TS report on a fixture.
