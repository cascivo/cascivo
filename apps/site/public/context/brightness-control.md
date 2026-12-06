# BrightnessControl

**Category:** inputs  
**Description:** Slider that dims the interface in steps for night-vision use, driving data-dim on the document root

## When to use

- Dark control rooms or bridges where operators need to lower overall luminance
- Paired with the night theme, whose tokens scale with the dim level

## When NOT to use

- Choosing between light and dark themes: use a theme switcher
- Any other numeric range: use Slider

## Anti-patterns

### A page-wide CSS filter also dims alerts and lowers text contrast below AA; the dim level scales surface tokens and keeps ink legible

**Bad:** `<Slider label="Brightness" onChange={() => (document.body.style.filter = "brightness(.5)")} />`  
**Good:** `<BrightnessControl />`  
**Why:** A page-wide CSS filter also dims alerts and lowers text contrast below AA; the dim level scales surface tokens and keeps ink legible

## Related components

- **Slider** (pairs-with): Renders a native range input

## Accessibility rationale

A native range input gives the slider role and keyboard support; aria-valuetext announces the level in percent.

## Props

| Name            | Type                      | Required | Default | Description                                                                            |
| --------------- | ------------------------- | -------- | ------- | -------------------------------------------------------------------------------------- |
| `value`         | `number`                  | No       | —       | The controlled dim level in percent: 40, 55, 70, 85 or 100.                            |
| `defaultValue`  | `number`                  | No       | 100     | The initial level when uncontrolled.                                                   |
| `onValueChange` | `(value: number) => void` | No       | —       | Called with the new level in percent.                                                  |
| `apply`         | `boolean`                 | No       | true    | Writes the level to `data-dim` on `<html>`. Set false to drive the attribute yourself. |
| `labels`        | `BrightnessControlLabels` | No       | —       | Overrides the built-in strings (`label`, `valueText`).                                 |
| `disabled`      | `boolean`                 | No       | —       | Disables the control.                                                                  |

## Examples

### Basic

```jsx
<BrightnessControl />
```

### Persisted

```jsx
<BrightnessControl
  defaultValue={70}
  onValueChange={(v) => localStorage.setItem('dim', String(v))}
/>
```

## Boundaries

| Area  | Level  | Note                                                 |
| ----- | ------ | ---------------------------------------------------- |
| steps | strict | Steps match the [data-dim] values in the night theme |

## AI context prompt

Copy this into an LLM context bar before editing this component:

```text
I am modifying the cascivo BrightnessControl component (inputs). Slider that dims the interface in steps for night-vision use, driving data-dim on the document root

Architecture constraints — follow exactly:
- Signals only (useSignal/useComputed/useSignalEffect from @cascivo/core). Never useState/useEffect/useContext/useReducer.
- Style only through --cascivo-* custom properties. No Tailwind, no inline styles, no CSS-in-JS.
- Responsive via @container queries on the canonical scale (30rem/40rem/64rem/80rem). Do not use global viewport @media breakpoints.
- @container queries need an ancestor that establishes containment (container-type: inline-size). An element can never be its own query container, so a component whose own rule restyles itself via @container must render an outer wrapper that establishes the container (see Grid/Columns). Section and other layout wrappers already establish one for their descendants.
- Visual states (hover/focus/active/disabled) via CSS pseudo-classes, not JS.
- CSS logical properties only (RTL-safe).

BrightnessControl is strictly bound to these tokens — use only these, do not invent token names:
  none declared

Accessibility: role "slider", WCAG 2.2-AA, keyboard: ArrowLeft/ArrowRight/ArrowUp/ArrowDown/Home/End. Keep it AA.

Do not change (strict): steps — Steps match the [data-dim] values in the night theme

Do not invent props, tokens, or global viewport media queries.
```
