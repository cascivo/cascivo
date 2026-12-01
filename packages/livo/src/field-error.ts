/**
 * Carrier for the field error inside `form.field(x).input`. A symbol key is skipped by `for...in`,
 * so spreading the input onto a native element emits no `error` attribute, while the ui components
 * (which receive the spread as props) read it. Registered with `Symbol.for` so a second copy of
 * the package still agrees on the key.
 */
export const FIELD_ERROR: unique symbol = Symbol.for('@cascivo/livo.field-error') as never
