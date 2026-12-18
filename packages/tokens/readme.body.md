A three-level system of CSS custom properties that every cascivo component, theme, and chart reads from.

```
Primitive  --cascivo-blue-500: oklch(0.623 0.214 250) the raw scale
    ↓
Semantic   --cascivo-color-accent: var(--…-blue-500)  intent (themes remap this layer)
    ↓
Component  --cascivo-button-primary-bg: var(--…-primary) usage (override per-brand)
```

## Usage

Import once at your app entry — or get tokens for free via `@cascivo/themes`, which self-imports this package:

```ts
import '@cascivo/tokens'
```

Then reference tokens anywhere in your CSS:

```css
.cta {
  background: var(--cascivo-color-accent);
  padding-block: var(--cascivo-space-3);
  border-radius: var(--cascivo-radius-md);
}
```

## React Native / Expo

`@cascivo/tokens/data` exports every theme as plain, typed data (generated from the same CSS, no dependencies): `themes`, `themeNames`, and per theme `name`, `scheme`, `colors` (sRGB hex, `#rrggbbaa` when translucent), `space`, `radius` and `typography` (`fontSizes`, `lineHeights` as unitless ratios, `fontWeights`, `fontFamilies`). Numbers are px (1rem = 16px). Values RN cannot use (`calc()`, `clamp()`, `em`, `var()`) are omitted. No native components.

```ts
import { StyleSheet } from 'react-native'
import { themes } from '@cascivo/tokens/data'

const theme = themes['graphite-dark']
export const styles = StyleSheet.create({
  button: {
    backgroundColor: theme.colors.accent,
    borderRadius: theme.radius.md,
    padding: theme.space['3'],
  },
})
```

## How the layers compose

- **Primitive** tokens define the raw palette, spacing, radius, and type scales. They never change between themes.
- **Semantic** tokens map intent (`--cascivo-color-accent`, `--cascivo-color-surface`). [`@cascivo/themes`](https://github.com/cascivo/cascivo/tree/main/packages/themes) overrides **only** this layer via `data-theme`.
- **Component** tokens map usage (`--cascivo-button-primary-bg`). Override these to adapt a single component to your brand — no rebuild, no theme fork.

A machine-readable catalog of every token, its layer, and its resolved default ships as `tokens.catalog.json`, so AI agents select from a closed set rather than inventing values.

## Canonical colour names

Some colours have two names for historical reasons. Set the **canonical** one: each alias is
declared as `var(<canonical>)` here and in every theme, so it follows. A custom theme only needs
the canonical names.

| Canonical                             | Aliases (follow it)                   |
| ------------------------------------- | ------------------------------------- |
| `--cascivo-color-background`          | `--cascivo-color-bg`                  |
| `--cascivo-color-foreground`          | `--cascivo-color-text`                |
| `--cascivo-color-surface`             | `--cascivo-color-bg-subtle`           |
| `--cascivo-color-primary-fg`          | `--cascivo-color-primary-content`     |
| `--cascivo-color-text-on-accent`      | `--cascivo-color-accent-content`      |
| `--cascivo-color-text-on-destructive` | `--cascivo-color-destructive-content` |

Set them where `data-theme` is (or on `:root`); an alias resolves on the element that declares it.
Look-alikes that are **not** aliases (`accent-foreground`, `primary`, `error`, `foreground-muted`,
`success-content`, …) differ per theme and must be set on their own. The map is also in
`style-contract.json` (`colorAliases`, `colorIndependent`); the full list with reasons is in
[`docs/TOKENS.md`](https://github.com/cascivo/cascivo/blob/main/docs/TOKENS.md#canonical-names-vs-aliases).
