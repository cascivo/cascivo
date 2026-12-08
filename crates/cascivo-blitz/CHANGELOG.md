# cascivo-blitz

## Before 0.1.0 (unpublished)

- `cascivo-blitz` binary (feature `cli`): `design check` (text or `--json`, exit 1 on errors) and
  `design see` (PNG plus a text digest). `Report::to_text` / `Report::errors` expose the same text.
- `.cv` pages without `@title` get the first heading as `<title>` on the Blitz target.

- `audit`: native `cascivo design check` on a Blitz document (overflow, touch targets with
  `pointer: coarse` emulation, contrast, tokens, hierarchy, a native axe subset). Reads the TS
  check's `spec.json`; a parity test holds it to the TS report on a fixture.
