# AlertCounter

**Category:** display  
**Description:** Compact per-severity alert tally with one accessible summary label

## When to use

- A glanceable severity tally in a header, status bar or nav item

## When NOT to use

- Listing the alerts themselves — use AlertList

## Anti-patterns

### Counts per severity with a text summary label; colour is never the only cue

**Bad:** `A bare red number badge`  
**Good:** `<AlertCounter items={alerts} />`  
**Why:** Counts per severity with a text summary label; colour is never the only cue

## Related components

- **AlertList** (pairs-with): The detailed list behind the tally

## Accessibility rationale

One aria-label summarises totals, unacknowledged count and per-severity counts; the visible dots are decorative. Unacknowledged tiers carry a ring in addition to the flash, which reduced-motion users never see.

## Props

| Name    | Type                     | Required | Default | Description                                                                                                                                                         |
| ------- | ------------------------ | -------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items` | `readonly AlertRecord[]` | Yes      | —       | Alerts to count: `{ id, severity, raisedAt, acknowledged? }`. Each non-empty severity shows its count; unacknowledged critical/high dots flash on the shared clock. |

## Object types

### `AlertRecord`

| Field          | Type                                                        | Required | Description                                                     |
| -------------- | ----------------------------------------------------------- | -------- | --------------------------------------------------------------- |
| `id`           | `string`                                                    | Yes      | Stable alert id.                                                |
| `severity`     | `'critical' \| 'high' \| 'medium' \| 'low' \| 'diagnostic'` | Yes      | Priority tier; only critical and high need acknowledgement.     |
| `raisedAt`     | `number`                                                    | Yes      | Epoch ms the alert was raised; newer sorts first within a tier. |
| `acknowledged` | `boolean`                                                   | No       | True once an operator acknowledged it.                          |

## Tokens

- `--cascivo-font-sans`
- `--cascivo-text-sm`
- `--cascivo-space-1`
- `--cascivo-space-3`
- `--cascivo-radius-full`
- `--cascivo-color-text`
- `--cascivo-alert-critical`
- `--cascivo-alert-high`
- `--cascivo-alert-medium`
- `--cascivo-alert-low`
- `--cascivo-alert-diagnostic`
- `--cascivo-flash-phase`
- `--cascivo-flash-phase-fast`

## Examples

### Header tally

```jsx
<AlertCounter
  items={[
    { id: 'a1', severity: 'critical', raisedAt: 2 },
    { id: 'a2', severity: 'low', raisedAt: 1 },
  ]}
/>
```

## Boundaries

| Area        | Level  | Note                                              |
| ----------- | ------ | ------------------------------------------------- |
| token names | strict | Severity colours must come from --cascivo-alert-* |

## AI context prompt

Copy this into an LLM context bar before editing this component:

```text
I am modifying the cascivo AlertCounter component (display). Compact per-severity alert tally with one accessible summary label

Architecture constraints — follow exactly:
- Signals only (useSignal/useComputed/useSignalEffect from @cascivo/core). Never useState/useEffect/useContext/useReducer.
- Style only through --cascivo-* custom properties. No Tailwind, no inline styles, no CSS-in-JS.
- Responsive via @container queries on the canonical scale (30rem/40rem/64rem/80rem). Do not use global viewport @media breakpoints.
- @container queries need an ancestor that establishes containment (container-type: inline-size). An element can never be its own query container, so a component whose own rule restyles itself via @container must render an outer wrapper that establishes the container (see Grid/Columns). Section and other layout wrappers already establish one for their descendants.
- Visual states (hover/focus/active/disabled) via CSS pseudo-classes, not JS.
- CSS logical properties only (RTL-safe).

AlertCounter is strictly bound to these tokens — use only these, do not invent token names:
  --cascivo-font-sans, --cascivo-text-sm, --cascivo-space-1, --cascivo-space-3, --cascivo-radius-full, --cascivo-color-text, --cascivo-alert-critical, --cascivo-alert-high, --cascivo-alert-medium, --cascivo-alert-low, --cascivo-alert-diagnostic, --cascivo-flash-phase, --cascivo-flash-phase-fast

Accessibility: role "img", WCAG 2.2-AA. Keep it AA.

Do not change (strict): token names — Severity colours must come from --cascivo-alert-*

Do not invent props, tokens, or global viewport media queries.
```
