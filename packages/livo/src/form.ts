/** `@cascivo/livo/form`: a signal-backed form store that lives outside components, so values survive step changes. */
import type {
  Field,
  FieldInput,
  Form,
  Input,
  Output,
  StandardIssue,
  StandardSchemaV1,
} from './api.ts'
import { FIELD_ERROR } from './field-error.ts'
import { batch, createSignal } from './data-runtime.ts'
import { fieldErrors, HttpError, isObj, ValidationError } from './http.ts'

let nextId = 0

type Dict<T> = Record<string, T>

const keyOf = (issue: StandardIssue): string => {
  const p = issue.path?.[0]
  const k = isObj(p) ? p.key : p
  return k === undefined ? '' : String(k)
}

export function form<S extends StandardSchemaV1>(opts: {
  schema: S
  initial: Input<S>
  onSubmit: (v: Output<S>) => Promise<void>
}): Form<S> {
  const initial: Dict<unknown> = isObj(opts.initial) ? { ...opts.initial } : {}
  const id = `livo-form-${++nextId}`
  const [values, setValues] = createSignal<Dict<unknown>>({ ...initial })
  const [errors, setErrors] = createSignal<Dict<string>>({})
  const [touched, setTouched] = createSignal<Dict<boolean>>({})
  const [submitting, setSubmitting] = createSignal(false)
  const [submitted, setSubmitted] = createSignal(false)
  const names = Object.keys(initial)

  const touch = (ns: readonly string[]) =>
    setTouched((t) => ({ ...t, ...Object.fromEntries(ns.map((n) => [n, true])) }))

  function validate(only?: readonly (keyof Input<S>)[], quiet = false): boolean {
    const r = opts.schema['~standard'].validate(values())
    if (r instanceof Promise)
      throw new TypeError('livo form: validate() needs a synchronous schema')
    const checked = only ? only.map(String) : names
    const found: Dict<string> = {}
    for (const i of r.issues ?? []) found[keyOf(i)] ??= i.message
    batch(() => {
      if (!quiet) touch(checked)
      setErrors((prev) => {
        const next = only ? { ...prev } : {}
        for (const n of checked) delete next[n]
        for (const [k, m] of Object.entries(found)) if (!only || checked.includes(k)) next[k] = m
        return next
      })
    })
    return !checked.some((n) => n in found)
  }

  function setServerErrors(body: unknown): void {
    const e = fieldErrors(body)
    batch(() => {
      setErrors((p) => ({ ...p, ...e }))
      touch(Object.keys(e))
    })
  }

  async function submit(e?: Event): Promise<void> {
    e?.preventDefault()
    if (submitting()) return
    batch(() => {
      setSubmitting(true)
    })
    try {
      const r = await opts.schema['~standard'].validate(values())
      if (r.issues) {
        const found: Dict<string> = {}
        for (const i of r.issues) found[keyOf(i)] ??= i.message
        batch(() => {
          setErrors(found)
          touch(names)
        })
        return
      }
      setErrors({})
      try {
        await opts.onSubmit(r.value)
        // Only a resolved onSubmit counts: a failed validation, a 422 or any rejection stays false.
        setSubmitted(true)
      } catch (err) {
        if (err instanceof ValidationError || (err instanceof HttpError && err.status === 422))
          setServerErrors(err.body)
        else throw err
      }
    } finally {
      setSubmitting(false)
    }
  }

  const fields = new Map<string, Field<never>>()
  function field<K extends keyof Input<S> & string>(name: K): Field<Input<S>[K]> {
    const cached = fields.get(name)
    if (cached) return cached
    const kind = typeof initial[name]
    const fid = `${id}-${name}`
    const set = (v: unknown) => setValues((p) => ({ ...p, [name]: v }))
    const f = {
      get value() {
        return values()[name]
      },
      get error() {
        return errors()[name]
      },
      get touched() {
        return touched()[name] === true
      },
      get input(): FieldInput {
        const v = values()[name]
        const err = errors()[name]
        return {
          name,
          id: fid,
          value:
            kind === 'boolean'
              ? 'on'
              : typeof v === 'number'
                ? Number.isNaN(v)
                  ? ''
                  : v
                : String(v ?? ''),
          ...(kind === 'boolean' && { checked: v === true }),
          onInput: (ev) => {
            const t = ev.target
            if (
              !(
                t instanceof HTMLInputElement ||
                t instanceof HTMLSelectElement ||
                t instanceof HTMLTextAreaElement
              )
            )
              return
            if (kind === 'boolean') set(t instanceof HTMLInputElement && t.checked)
            else if (kind === 'number') set(t.value === '' ? NaN : Number(t.value))
            else set(t.value)
            // A touched or errored field re-validates as the user types, so a fix clears its error
            // at once; a pristine one stays quiet until its first blur. `quiet` leaves touched alone.
            if (touched()[name] === true || errors()[name] !== undefined) validate([name], true)
          },
          onBlur: () => {
            validate([name])
          },
          'aria-invalid': !!err,
          'aria-describedby': err ? `${fid}-error` : undefined,
          [FIELD_ERROR]: err,
        }
      },
    }
    // One cast: the values store is untyped by design (`Dict<unknown>`); `Input<S>[K]` is the caller's
    // schema contract, enforced by `validate`, not provable here.
    const typed = f as unknown as Field<Input<S>[K]>
    fields.set(name, typed as Field<never>)
    return typed
  }

  return {
    field,
    validate,
    submit,
    setServerErrors,
    get submitting() {
      return submitting()
    },
    get submitted() {
      return submitted()
    },
    get errors() {
      return errors()
    },
    get dirty() {
      const v = values()
      return names.some((n) => v[n] !== initial[n])
    },
    reset() {
      batch(() => {
        setValues({ ...initial })
        setErrors({})
        setTouched({})
        setSubmitted(false)
      })
    },
  }
}
