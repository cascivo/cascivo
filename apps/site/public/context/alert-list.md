# AlertList

**Category:** display  
**Description:** Priority-sorted list of operational alerts with severity, acknowledge action and severity-aware screen-reader announcements

## When to use

- Operator consoles and monitoring dashboards with many concurrent alerts of differing priority
- Alerts that must be acknowledged (critical, high) before they are considered handled

## When NOT to use

- A single inline message — use Alert
- Transient confirmations — use Toast

## Anti-patterns

### Colour alone fails colour-blind operators and forced-colors mode

**Bad:** `Colouring rows by severity and nothing else`  
**Good:** `Rely on the built-in severity label and the unacknowledged marker`  
**Why:** Colour alone fails colour-blind operators and forced-colors mode

## Related components

- **AlertCounter** (pairs-with): Compact severity tally for the header
- **Alert** (alternative): Single inline message

## Accessibility rationale

New alerts are announced through one persistent live region: assertive for unacknowledged critical, polite otherwise. Severity is text, unacknowledged state is text plus a heavier edge, and the flash is a synced, sub-3 Hz, reduced-motion-gated accent on the dot only.

## Props

| Name            | Type                       | Required | Default | Description                                                                                                                                                                                                                                                     |
| --------------- | -------------------------- | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`         | `readonly AlertListItem[]` | Yes      | —       | Alerts to show: `{ id, severity, raisedAt, title, description?, acknowledged? }`. Sorted by severity, then unacknowledged first, then newest first. Severity is `critical \| high \| medium \| low \| diagnostic`; only critical and high need acknowledgement. |
| `onSelect`      | `(id: string) => void`     | No       | —       | Called with the alert id when its row is activated.                                                                                                                                                                                                             |
| `onAcknowledge` | `(id: string) => void`     | No       | —       | Called with the alert id when Acknowledge is pressed. Omit to hide the button; unacknowledged rows still carry the non-colour cue.                                                                                                                              |
| `unackedOnly`   | `boolean`                  | No       | false   | Show only alerts that still need acknowledgement.                                                                                                                                                                                                               |
| `labels`        | `AlertListLabels`          | No       | —       | Override the built-in strings (list label, empty text, acknowledge).                                                                                                                                                                                            |

## Object types

### `AlertListItem`

| Field          | Type                                                        | Required | Description                                                     |
| -------------- | ----------------------------------------------------------- | -------- | --------------------------------------------------------------- |
| `id`           | `string`                                                    | Yes      | Stable alert id.                                                |
| `severity`     | `'critical' \| 'high' \| 'medium' \| 'low' \| 'diagnostic'` | Yes      | Priority tier; only critical and high need acknowledgement.     |
| `raisedAt`     | `number`                                                    | Yes      | Epoch ms the alert was raised; newer sorts first within a tier. |
| `acknowledged` | `boolean`                                                   | No       | True once an operator acknowledged it.                          |
| `title`        | `string`                                                    | Yes      | Short alert text.                                               |
| `description`  | `ReactNode`                                                 | No       | Optional detail line.                                           |

## Tokens

- `--cascivo-font-sans`
- `--cascivo-font-medium`
- `--cascivo-text-xs`
- `--cascivo-text-sm`
- `--cascivo-space-1`
- `--cascivo-space-2`
- `--cascivo-space-3`
- `--cascivo-space-4`
- `--cascivo-radius-surface`
- `--cascivo-radius-full`
- `--cascivo-color-text`
- `--cascivo-color-text-muted`
- `--cascivo-color-surface`
- `--cascivo-color-border`
- `--cascivo-color-bg-subtle`
- `--cascivo-alert-critical`
- `--cascivo-alert-high`
- `--cascivo-alert-medium`
- `--cascivo-alert-low`
- `--cascivo-alert-diagnostic`
- `--cascivo-flash-phase`
- `--cascivo-flash-phase-fast`
- `--cascivo-target-min-coarse`

## Examples

### Acknowledge

```jsx
<AlertList
  items={[
    { id: 'a1', severity: 'critical', raisedAt: 2, title: 'Engine fire' },
    { id: 'a2', severity: 'low', raisedAt: 1, title: 'Door open' },
  ]}
  onSelect={() => {}}
  onAcknowledge={() => {}}
/>
```

### Unacknowledged only

```jsx
<AlertList
  unackedOnly
  items={[
    { id: 'a1', severity: 'critical', raisedAt: 2, title: 'Engine fire' },
    { id: 'a2', severity: 'low', raisedAt: 1, title: 'Door open' },
  ]}
  onAcknowledge={() => {}}
/>
```

## Boundaries

| Area        | Level  | Note                                                                           |
| ----------- | ------ | ------------------------------------------------------------------------------ |
| token names | strict | Severity colours must come from --cascivo-alert-* so every theme stays legible |

## AI context prompt

Copy this into an LLM context bar before editing this component:

```text
I am modifying the cascivo AlertList component (display). Priority-sorted list of operational alerts with severity, acknowledge action and severity-aware screen-reader announcements

Architecture constraints — follow exactly:
- Signals only (useSignal/useComputed/useSignalEffect from @cascivo/core). Never useState/useEffect/useContext/useReducer.
- Style only through --cascivo-* custom properties. No Tailwind, no inline styles, no CSS-in-JS.
- Responsive via @container queries on the canonical scale (30rem/40rem/64rem/80rem). Do not use global viewport @media breakpoints.
- @container queries need an ancestor that establishes containment (container-type: inline-size). An element can never be its own query container, so a component whose own rule restyles itself via @container must render an outer wrapper that establishes the container (see Grid/Columns). Section and other layout wrappers already establish one for their descendants.
- Visual states (hover/focus/active/disabled) via CSS pseudo-classes, not JS.
- CSS logical properties only (RTL-safe).

AlertList is strictly bound to these tokens — use only these, do not invent token names:
  --cascivo-font-sans, --cascivo-font-medium, --cascivo-text-xs, --cascivo-text-sm, --cascivo-space-1, --cascivo-space-2, --cascivo-space-3, --cascivo-space-4, --cascivo-radius-surface, --cascivo-radius-full, --cascivo-color-text, --cascivo-color-text-muted, --cascivo-color-surface, --cascivo-color-border, --cascivo-color-bg-subtle, --cascivo-alert-critical, --cascivo-alert-high, --cascivo-alert-medium, --cascivo-alert-low, --cascivo-alert-diagnostic, --cascivo-flash-phase, --cascivo-flash-phase-fast, --cascivo-target-min-coarse

Accessibility: role "region", WCAG 2.2-AA, keyboard: Tab/Enter/Space. Keep it AA.

Do not change (strict): token names — Severity colours must come from --cascivo-alert-* so every theme stays legible

Do not invent props, tokens, or global viewport media queries.
```
