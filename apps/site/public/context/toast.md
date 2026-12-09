# Toast

**Category:** overlay  
**Description:** Transient notification surfaced via the useToast hook

## When to use

- Confirming that a background or just-completed action succeeded or failed (e.g. "Saved")
- Brief, transient feedback that should auto-dismiss without interrupting the task
- Non-blocking notifications that can stack and disappear on their own

## When NOT to use

- A persistent, inline message tied to a specific region of the page — use Alert
- Feedback that requires the user to acknowledge or decide before continuing — use Modal or AlertDialog

## Anti-patterns

### Toasts auto-dismiss and are easy to miss; a destructive decision needs a blocking dialog the user must confirm

**Bad:** `toast({ title: "Delete this account?", duration: 0 })`  
**Good:** `<AlertDialog title="Delete this account?" />`  
**Why:** Toasts auto-dismiss and are easy to miss; a destructive decision needs a blocking dialog the user must confirm

## Related components

- **Alert** (alternative): Use for persistent inline status that stays until resolved
- **Modal** (alternative): Use when the user must acknowledge before proceeding

## Accessibility rationale

Toasts render into a labelled region; non-critical ones use role="status" with aria-live="polite", while destructive variants escalate to role="alert" with aria-live="assertive" so urgency is conveyed without stealing focus.

## Props

| Name          | Type                                                                                                 | Required | Default | Description                                                                                                                                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------- | -------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`       | `string`                                                                                             | Yes      | —       | Title text for the component.                                                                                                                                                                                                                                                    |
| `description` | `string`                                                                                             | No       | —       | Supporting description text.                                                                                                                                                                                                                                                     |
| `variant`     | `'neutral' \| 'info' \| 'success' \| 'warning' \| 'danger' \| 'destructive' \| 'error' \| 'default'` | No       | default | Severity tone. Accepts the catalog-wide `Tone` vocabulary (`neutral \| info \| success \| warning \| danger`) plus the historical spellings `default` (→ neutral) and `destructive`/`error` (→ danger). Sets the icon and the accent colour; `danger` escalates to role="alert". |
| `duration`    | `number`                                                                                             | No       | 5000    | How long (ms) the toast stays visible before auto-dismiss.                                                                                                                                                                                                                       |

## Tokens

- `--cascivo-color-surface-overlay`
- `--cascivo-color-info`
- `--cascivo-color-success`
- `--cascivo-color-warning`
- `--cascivo-color-destructive`
- `--cascivo-radius-md`
- `--cascivo-z-toast`

## Examples

### Trigger

```jsx
const { toast } = useToast()
toast({ title: 'Saved', variant: 'success' })
```

## Boundaries

| Area     | Level    | Note                                                                                                                       |
| -------- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| variant  | strict   | The Tone vocabulary (neutral \| info \| success \| warning \| danger, plus aliases) — drives color and live-region urgency |
| duration | flexible | Consumer can tune auto-dismiss timing (default 5000ms)                                                                     |

## AI context prompt

Copy this into an LLM context bar before editing this component:

```text
I am modifying the cascivo Toast component (overlay). Transient notification surfaced via the useToast hook

Architecture constraints — follow exactly:
- Signals only (useSignal/useComputed/useSignalEffect from @cascivo/core). Never useState/useEffect/useContext/useReducer.
- Style only through --cascivo-* custom properties. No Tailwind, no inline styles, no CSS-in-JS.
- Responsive via @container queries on the canonical scale (30rem/40rem/64rem/80rem). Do not use global viewport @media breakpoints.
- @container queries need an ancestor that establishes containment (container-type: inline-size). An element can never be its own query container, so a component whose own rule restyles itself via @container must render an outer wrapper that establishes the container (see Grid/Columns). Section and other layout wrappers already establish one for their descendants.
- Visual states (hover/focus/active/disabled) via CSS pseudo-classes, not JS.
- CSS logical properties only (RTL-safe).

Toast is strictly bound to these tokens — use only these, do not invent token names:
  --cascivo-color-surface-overlay, --cascivo-color-info, --cascivo-color-success, --cascivo-color-warning, --cascivo-color-destructive, --cascivo-radius-md, --cascivo-z-toast

Accessibility: role "status", WCAG 2.2-AA, keyboard: Tab. Keep it AA.

Do not change (strict): variant — The Tone vocabulary (neutral | info | success | warning | danger, plus aliases) — drives color and live-region urgency
Flexible: duration.

Do not invent props, tokens, or global viewport media queries.
```
