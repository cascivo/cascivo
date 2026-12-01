import { createRoot } from 'solid-js'
import { createComputed } from './data-runtime.ts'
import { describe, expect, it, vi } from 'vitest'
import type { StandardIssue, StandardSchemaV1 } from './api.ts'
import { form } from './form.ts'
import { HttpError, ValidationError } from './http.ts'

interface V {
  name: string
  email: string
  age: number
  agree: boolean
}

const run = (v: unknown): StandardIssue[] => {
  const o = typeof v === 'object' && v !== null ? { ...v } : {}
  const g = (k: string): unknown => Object.entries(o).find(([n]) => n === k)?.[1]
  const issues: StandardIssue[] = []
  if (g('name') === '') issues.push({ message: 'name required', path: ['name'] })
  if (typeof g('email') !== 'string' || !String(g('email')).includes('@'))
    issues.push({ message: 'bad email', path: [{ key: 'email' }] })
  if (Number.isNaN(g('age'))) issues.push({ message: 'age required', path: ['age'] })
  return issues
}
const schema: StandardSchemaV1<V> = {
  '~standard': {
    version: 1,
    vendor: 'test',
    validate: (v) => {
      const issues = run(v)
      // The tests only feed values built from `initial`, so this mirrors a real parse.
      return issues.length ? { issues } : { value: Object.assign({} as V, v) }
    },
  },
}
const asyncSchema: StandardSchemaV1<V> = {
  '~standard': { ...schema['~standard'], validate: async (v) => schema['~standard'].validate(v) },
}
const initial: V = { name: '', email: '', age: 1, agree: false }
const make = (onSubmit = vi.fn(async (_v: V) => {}), s = schema) => ({
  onSubmit,
  f: form({ schema: s, initial, onSubmit }),
})
const fire = (el: HTMLInputElement, fn: (e: Event) => void) => {
  el.addEventListener('input', fn)
  el.dispatchEvent(new Event('input'))
}

describe('livo form', () => {
  it('validate(names) touches and sets only those fields', () => {
    const { f } = make()
    expect(f.validate(['name', 'email'])).toBe(false)
    expect(f.field('name').touched).toBe(true)
    expect(f.field('email').touched).toBe(true)
    expect(f.field('age').touched).toBe(false)
    expect(f.errors).toEqual({ name: 'name required', email: 'bad email' })
    fire(
      Object.assign(document.createElement('input'), { value: 'x' }),
      f.field('name').input.onInput,
    )
    expect(f.validate(['name'])).toBe(true)
    expect(f.errors).toEqual({ email: 'bad email' })
    expect(f.validate(['age'])).toBe(true)
    expect(f.field('age').touched).toBe(true)
    expect(f.errors).toEqual({ email: 'bad email' })
  })

  it('validate() with no names checks everything and touches all', () => {
    const { f } = make()
    expect(f.validate()).toBe(false)
    expect(f.field('agree').touched).toBe(true)
  })

  it('throws on an async schema in validate()', () => {
    const { f } = make(undefined, asyncSchema)
    expect(() => f.validate()).toThrow(TypeError)
  })

  it('values survive step changes across roots', () => {
    const { f } = make()
    const read = () => {
      let v: unknown
      const d = createRoot((dispose) => {
        v = f.field('name').input.value
        return dispose
      })
      d()
      return v
    }
    createRoot((d) => {
      const el = document.createElement('input')
      el.value = 'Ada'
      fire(el, f.field('name').input.onInput)
      d()
    })
    expect(read()).toBe('Ada')
  })

  it('number fields: empty becomes NaN, shows as empty, fails the schema', () => {
    const { f } = make()
    const n = f.field('age')
    expect(n.input.value).toBe(1)
    const el = document.createElement('input')
    el.value = '42'
    fire(el, n.input.onInput)
    expect(n.value).toBe(42)
    el.value = ''
    fire(el, n.input.onInput)
    expect(Number.isNaN(n.value)).toBe(true)
    expect(n.input.value).toBe('')
    expect(f.validate(['age'])).toBe(false)
    expect(n.error).toBe('age required')
  })

  it('boolean fields use checked', () => {
    const { f } = make()
    const a = f.field('agree')
    expect(a.input.checked).toBe(false)
    expect(a.input.value).toBe('on')
    expect(f.field('name').input.checked).toBeUndefined()
    const el = document.createElement('input')
    el.type = 'checkbox'
    el.checked = true
    fire(el, a.input.onInput)
    expect(a.value).toBe(true)
    expect(a.input.checked).toBe(true)
  })

  it('reads select and textarea targets', () => {
    const { f } = make()
    const ta = document.createElement('textarea')
    ta.value = 'T'
    fire(ta as unknown as HTMLInputElement, f.field('name').input.onInput)
    expect(f.field('name').value).toBe('T')
    const sel = document.createElement('select')
    sel.add(new Option('S', 'S'))
    sel.value = 'S'
    fire(sel as unknown as HTMLInputElement, f.field('email').input.onInput)
    expect(f.field('email').value).toBe('S')
  })

  it('submit twice synchronously calls onSubmit once', async () => {
    const { f, onSubmit } = make()
    const e = document.createElement('input')
    e.value = 'a@b'
    fire(e, f.field('email').input.onInput)
    const el = document.createElement('input')
    el.value = 'n'
    fire(el, f.field('name').input.onInput)
    const a = f.submit()
    const b = f.submit()
    expect(f.submitting).toBe(true)
    await Promise.all([a, b])
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(f.submitting).toBe(false)
    expect(f.submitted).toBe(true)
  })

  it('submit with issues sets errors, touches all, skips onSubmit; async schema ok', async () => {
    const { f, onSubmit } = make(undefined, asyncSchema)
    const ev = new Event('submit', { cancelable: true })
    await f.submit(ev)
    expect(ev.defaultPrevented).toBe(true)
    expect(onSubmit).not.toHaveBeenCalled()
    expect(f.errors.name).toBe('name required')
    expect(f.field('age').touched).toBe(true)
  })

  const filled = () => {
    const ctx = make()
    for (const [k, v] of [
      ['name', 'n'],
      ['email', 'a@b'],
    ] as const) {
      const el = document.createElement('input')
      el.value = v
      fire(el, ctx.f.field(k).input.onInput)
    }
    return ctx
  }

  it('maps a 422 to fields (plain and room shapes)', async () => {
    const a = filled()
    a.onSubmit.mockRejectedValueOnce(new HttpError(422, { errors: { email: 'taken' } }))
    await a.f.submit()
    expect(a.f.field('email').error).toBe('taken')
    expect(a.f.field('email').touched).toBe(true)
    const b = filled()
    b.onSubmit.mockRejectedValueOnce(
      new ValidationError(422, { errors: { email: [{ key: 'k', args: {} }] } }),
    )
    await b.f.submit()
    expect(b.f.errors).toEqual({ email: 'k' })
  })

  it('rethrows other errors after submitting resets', async () => {
    const a = filled()
    a.onSubmit.mockRejectedValueOnce(new HttpError(500, null))
    await expect(a.f.submit()).rejects.toThrow('HTTP 500')
    expect(a.f.submitting).toBe(false)
  })

  it('aria attributes follow the error', () => {
    const { f } = make()
    const n = f.field('name')
    expect(n.input['aria-invalid']).toBe(false)
    expect(n.input['aria-describedby']).toBeUndefined()
    f.validate(['name'])
    expect(n.input['aria-invalid']).toBe(true)
    expect(n.input['aria-describedby']).toBe(`${n.input.id}-error`)
    expect(n.input.id.endsWith('-name')).toBe(true)
  })

  it('onBlur touches and validates the field', () => {
    const { f } = make()
    f.field('email').input.onBlur()
    expect(f.field('email').touched).toBe(true)
    expect(f.field('email').error).toBe('bad email')
    expect(f.field('name').error).toBeUndefined()
  })

  it('re-validates on input once touched or errored, never on first input of an untouched field', () => {
    const { f } = make()
    const email = f.field('email')
    const type = (v: string) =>
      fire(Object.assign(document.createElement('input'), { value: v }), email.input.onInput)
    type('nope')
    expect(email.error).toBeUndefined()
    expect(email.touched).toBe(false)
    email.input.onBlur()
    expect(email.error).toBe('bad email')
    type('a@b')
    expect(email.error).toBeUndefined()
    type('broken')
    expect(email.error).toBe('bad email')
  })

  it('input re-validates a server-errored field and touches nothing else', () => {
    const { f } = make()
    f.setServerErrors({ errors: { name: 'taken' } })
    fire(
      Object.assign(document.createElement('input'), { value: 'x' }),
      f.field('name').input.onInput,
    )
    expect(f.field('name').error).toBeUndefined()
    expect(f.field('email').touched).toBe(false)
  })

  it('submitted turns true only after onSubmit resolves', async () => {
    const bad = make()
    await bad.f.submit()
    expect(bad.f.submitted).toBe(false)
    const srv = make(
      vi.fn(async () => {
        throw new ValidationError(422, { errors: { name: 'taken' } })
      }),
    )
    srv.f.field('name').input.onInput({
      target: Object.assign(document.createElement('input'), { value: 'n' }),
    } as unknown as Event)
    srv.f.field('email').input.onInput({
      target: Object.assign(document.createElement('input'), { value: 'a@b' }),
    } as unknown as Event)
    await srv.f.submit()
    expect(srv.f.submitted).toBe(false)
    const boom = make(
      vi.fn(async () => {
        throw new Error('x')
      }),
    )
    boom.f.field('name').input.onInput({
      target: Object.assign(document.createElement('input'), { value: 'n' }),
    } as unknown as Event)
    boom.f.field('email').input.onInput({
      target: Object.assign(document.createElement('input'), { value: 'a@b' }),
    } as unknown as Event)
    await expect(boom.f.submit()).rejects.toThrow('x')
    expect(boom.f.submitted).toBe(false)
  })

  it('is reactive', () => {
    const { f } = make()
    const seen: (string | undefined)[] = []
    const d = createRoot((dispose) => {
      createComputed(() => seen.push(f.field('name').error))
      return dispose
    })
    f.validate(['name'])
    expect(seen).toEqual([undefined, 'name required'])
    d()
  })

  it('dirty and reset', async () => {
    const { f } = make()
    expect(f.dirty).toBe(false)
    const el = document.createElement('input')
    el.value = 'z'
    fire(el, f.field('name').input.onInput)
    expect(f.dirty).toBe(true)
    f.validate()
    f.reset()
    expect(f.dirty).toBe(false)
    expect(f.errors).toEqual({})
    expect(f.field('name').touched).toBe(false)
    expect(f.submitted).toBe(false)
  })
})
