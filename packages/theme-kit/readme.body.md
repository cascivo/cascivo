Internal workspace package (not published). One theme config, three consumers: the
[/create](https://cascivo.com/create) theme builder, the `cascivo theme create` command, and the
tests that keep them agreeing. A config is a small object (`ThemeConfig`); everything else derives
from it.

## Usage

```ts
import { DEFAULT_CONFIG, configToCSS, configToHash, hashToConfig } from '@cascivo/theme-kit'

const hash = configToHash(DEFAULT_CONFIG) // the string the builder's "Copy CLI command" carries
const config = hashToConfig(hash) // back to a ThemeConfig, or null for an empty or malformed hash
const css = configToCSS(config, { themeName: 'brand' }) // a `[data-theme='brand']` overlay
```

- `configToHash` / `hashToConfig`: URL-safe base64 of the config's JSON. The hash is the whole contract between
  the builder and the CLI, so a config round-trips with no server.
- `configToCSS`: the CSS generator (`previewMode` inlines the base theme for the live preview). The builder previews with it and `theme create` writes its
  output, so the preview and the file you own cannot drift.
- `accentScale`, `RADIUS_STOPS`, `RADIUS_LABELS`, `DEFAULT_CONFIG`: the pieces the builder UI reads.

For adopters the entry point is the CLI, not this package: see "Custom theme with the CLI" in
[THEMING.md](../../docs/THEMING.md).
