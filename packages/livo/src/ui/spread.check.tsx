// Type test (compiled by `tsc --noEmit`, not run): the object `form.field(x).input` evaluates to
// must spread onto the controls. If a prop type drifts from `FieldInput` in `../api.ts`, this fails.
import type { FieldInput } from '../api.ts'
import { Checkbox, Input, Select, Textarea } from './index.ts'

declare const input: FieldInput

export const spreads = [
  <Input label="x" {...input} />,
  <Textarea label="x" {...input} />,
  <Checkbox label="x" {...input} checked={input.checked} />,
  <Select label="x" {...input} options={[{ value: 'a', label: 'A' }]} />,
  // `checked` arrives through the same spread, as `form.field(x).input` returns it for booleans.
  <Checkbox label="x" {...input} />,
]

// @ts-expect-error Select takes `options` items of { value, label }, not strings.
export const badOptions = <Select label="x" options={['a']} />
// @ts-expect-error `size` is a closed union.
export const badVariant = <Input label="x" size="huge" />
