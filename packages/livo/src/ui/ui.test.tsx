import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import axe from 'axe-core'
import { createSignal, type JSX } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Contract, ContractPart } from '../../../css/src/contract.ts'
import type { FieldInput, StandardSchemaV1 } from '../api.ts'
import { form } from '../form.ts'
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  Select,
  Stack,
  Textarea,
} from './index.ts'

const contract = JSON.parse(
  readFileSync(resolve(process.cwd(), '../css/contract.json'), 'utf8'),
) as Contract

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.innerHTML = ''
})
function mount(view: () => JSX.Element): HTMLElement {
  const el = document.createElement('div')
  document.body.append(el)
  dispose = render(view, el)
  return el
}

// ---------------------------------------------------------------------------------------------
// Contract gate: every `cv-*` element in the DOM is a part of `contract.json` with an allowed tag,
// `data-*` names and values, and children. ARIA and roles the markup carries but the contract does
// not list are collected as gaps and pinned below, so a new one fails the test.
// ---------------------------------------------------------------------------------------------

interface Hit {
  unit: string
  key: string
  part: ContractPart
}
const byClass = new Map<string, Hit>()
for (const [unit, u] of Object.entries(contract.units)) {
  if (!u.anatomy) continue
  const add = (key: string, part: ContractPart) => {
    byClass.set(part.class, { unit, key, part })
    for (const m of Object.values(part.modifiers ?? {})) byClass.set(m.class, { unit, key, part })
  }
  add('root', u.anatomy.root)
  for (const [k, p] of Object.entries(u.anatomy.parts)) add(k, p)
}

function gate(root: Element): { errors: string[]; gaps: string[] } {
  const errors: string[] = []
  const gaps = new Set<string>()
  for (const el of root.querySelectorAll('[class*="cv-"]')) {
    const hits = [...el.classList].flatMap((cls) => byClass.get(cls) ?? [])
    const at = `<${el.tagName.toLowerCase()} class="${el.className}">`
    const hit = hits[0]
    if (!hit) {
      errors.push(`${at}: class is not in the contract`)
      continue
    }
    const { unit, key, part } = hit
    const tags = [part.element].flat()
    if (!tags.includes(el.tagName.toLowerCase()))
      errors.push(`${at}: ${unit}.${key} expects ${tags}`)
    for (const a of el.attributes) {
      if (a.name.startsWith('data-')) {
        const allowed = part.data?.[a.name]
        if (allowed === undefined) errors.push(`${at}: ${a.name} not in ${unit}.${key}`)
        else if (Array.isArray(allowed) && !allowed.includes(a.value))
          errors.push(`${at}: ${a.name}="${a.value}" not in [${allowed}]`)
      } else if (a.name.startsWith('aria-') && !part.aria?.includes(a.name)) {
        gaps.add(`${unit}.${key}: ${a.name}`)
      }
    }
    const role = el.getAttribute('role')
    if (part.role && role !== part.role)
      errors.push(`${at}: ${unit}.${key} requires role=${part.role}`)
    if (!part.role && role) gaps.add(`${unit}.${key}: role=${role}`)
    const kids = new Set(
      (part.children ?? []).map((k) => {
        const p = k === 'root' ? undefined : contract.units[unit]?.anatomy?.parts[k]
        return p?.class
      }),
    )
    const open = (part.children ?? []).some((k) => k.startsWith('$') || k.startsWith('@'))
    for (const child of el.children) {
      const ch = [...child.classList].flatMap((cls) => byClass.get(cls) ?? [])[0]
      if (ch && ch.unit === unit && !open && !kids.has(ch.part.class))
        errors.push(`${at}: child ${ch.key} not allowed by ${unit}.${key}`)
    }
  }
  return { errors, gaps: [...gaps].sort() }
}

const fieldInput = (over: Partial<FieldInput> = {}): FieldInput => ({
  name: 'email',
  id: 'email',
  value: 'a@b.c',
  onInput: () => {},
  onBlur: () => {},
  'aria-invalid': false,
  'aria-describedby': undefined,
  ...over,
})

function fixtures(): JSX.Element {
  const f = fieldInput({ 'aria-invalid': true, 'aria-describedby': 'email2-error' })
  return (
    <>
      <Button>Save</Button>
      <Button variant="destructive" size="lg" loading>
        Delete
      </Button>
      <Badge variant="success" size="sm">
        ok
      </Badge>
      <Card variant="outlined" padding="lg" title="T" footer="F">
        body
      </Card>
      <Alert title="Heads up">info</Alert>
      <Alert variant="destructive">bad</Alert>
      <Field description="d" error="e">
        x
      </Field>
      <Field disabled>x</Field>
      <Input label="Email" description="hint" size="sm" {...fieldInput()} />
      <Input label="Email2" error="Required" {...f} id="email2" />
      <Textarea label="Notes" description="hint" resize="vertical" name="notes" />
      <Textarea label="Notes2" error="Required" name="notes2" />
      <Checkbox label="Agree" name="agree" />
      <Checkbox label="Agree2" name="agree2" checked disabled />
      <Checkbox label="Agree3" {...fieldInput({ id: 'agree3', checked: false })} />
      <Checkbox label="Agree4" {...fieldInput({ id: 'agree4', 'aria-invalid': true })} />
      <Checkbox label="Agree5" name="agree5" error="Required" description="hint" />
      <Checkbox label="Agree6" name="agree6" description="hint" />
      <Field label="Plan" for="plan" description="pick" error="e">
        <Select name="plan" id="plan" aria-describedby="plan-hint plan-error" options={[]} />
      </Field>
      <Select
        label="Status"
        description="hint"
        name="status"
        options={[{ value: 'a', label: 'A' }]}
      />
      <Select label="Status2" error="Required" name="status2">
        <option>a</option>
      </Select>
      <Stack gap={4} wrap direction="horizontal">
        <Badge>a</Badge>
      </Stack>
    </>
  )
}

describe('contract gate', () => {
  it('every fixture validates against @cascivo/css/contract.json', () => {
    const { errors } = gate(mount(fixtures))
    expect(errors).toEqual([])
  })

  it('pins the ARIA/role usage the contract does not list (contract gaps)', () => {
    const { gaps } = gate(mount(fixtures))
    expect(gaps).toEqual([
      'alert.root: role=alert',
      'alert.root: role=status',
      // `form.field(x).input` carries aria-invalid / aria-describedby, which the checkbox part does
      // not list.
      'checkbox.input: aria-describedby',
      'checkbox.input: aria-invalid',
    ])
  })

  it('catches a violation (the gate is not vacuous)', () => {
    const el = document.createElement('div')
    el.innerHTML = '<span class="cv-button-button" data-variant="huge" aria-pressed="true"></span>'
    const { errors, gaps } = gate(el)
    expect(errors.join('\n')).toContain('expects button,a')
    expect(errors.join('\n')).toContain('data-variant="huge"')
    expect(gaps).toEqual(['button.root: aria-pressed'])
  })
})

// ---------------------------------------------------------------------------------------------
// a11y
// ---------------------------------------------------------------------------------------------

describe('a11y', () => {
  it('associates labels, descriptions and errors, and is axe clean', async () => {
    const el = mount(fixtures)
    for (const control of el.querySelectorAll('input:not([type=checkbox]),textarea,select')) {
      expect((control as HTMLInputElement).labels?.length, control.outerHTML).toBe(1)
    }
    const input = el.querySelector<HTMLInputElement>('#email')!
    expect(document.getElementById(input.getAttribute('aria-describedby')!)!.textContent).toBe(
      'hint',
    )
    const bad = el.querySelector('#email2')!
    expect(bad.getAttribute('aria-invalid')).toBe('true')
    const ids = bad.getAttribute('aria-describedby')!.split(' ')
    expect(ids).toEqual(['email2-error'])
    for (const d of el.querySelectorAll('[aria-describedby]'))
      for (const id of d.getAttribute('aria-describedby')!.split(' '))
        expect(document.getElementById(id), `${id} dangles`).not.toBeNull()
    expect(document.getElementById('email2-error')!.getAttribute('role')).toBe('alert')
    const res = await axe.run(el, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual(
      [],
    )
  })

  it('form-supplied aria-invalid=false renders no aria-invalid', () => {
    const el = mount(() => <Input label="L" {...fieldInput()} />)
    expect(el.querySelector('input')!.hasAttribute('aria-invalid')).toBe(false)
  })

  it('Checkbox is a native, tabbable, enabled checkbox; label click toggles it (jsdom has no key emulation)', () => {
    const onValueChange = vi.fn()
    const onInput = vi.fn()
    const el = mount(() => (
      <Checkbox label="Agree" name="agree" onValueChange={onValueChange} onInput={onInput} />
    ))
    const box = el.querySelector<HTMLInputElement>('input')!
    box.focus()
    expect(document.activeElement).toBe(box)
    expect(box.type).toBe('checkbox')
    expect(box.tabIndex).toBeGreaterThanOrEqual(0)
    expect(box.disabled).toBe(false)
    expect(box.labels?.[0]?.textContent).toBe('Agree')
    el.querySelector('label')!.click()
    expect(box.checked).toBe(true)
    expect(onValueChange).toHaveBeenLastCalledWith(true)
    expect(onInput).toHaveBeenCalledTimes(1)
    expect(el.querySelector('label')!.dataset.state).toBe('checked')
  })

  it('Select is a native, tabbable, enabled select and reports value changes', () => {
    const onValueChange = vi.fn()
    const el = mount(() => (
      <Select
        label="S"
        name="s"
        value="b"
        options={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ]}
        onValueChange={onValueChange}
      />
    ))
    const sel = el.querySelector('select')!
    sel.focus()
    expect(document.activeElement).toBe(sel)
    expect(sel.value).toBe('b')
    expect(sel.tabIndex).toBeGreaterThanOrEqual(0)
    sel.value = 'a'
    sel.dispatchEvent(new InputEvent('input', { bubbles: true }))
    expect(onValueChange).toHaveBeenCalledWith('a')
  })
})

describe('edge behaviour', () => {
  it('Select keeps its value when options are swapped at the same length', () => {
    const [opts, setOpts] = createSignal([
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ])
    const el = mount(() => <Select label="S" name="s" value="b" options={opts()} />)
    expect(el.querySelector('select')!.value).toBe('b')
    setOpts([
      { value: 'a', label: 'A2' },
      { value: 'b', label: 'B2' },
    ])
    expect(el.querySelector('select')!.value).toBe('b')
  })
  it('a controlled Checkbox snaps back when the parent does not accept the toggle', () => {
    const onValueChange = vi.fn()
    const el = mount(() => <Checkbox label="C" checked={false} onValueChange={onValueChange} />)
    el.querySelector('label')!.click()
    expect(el.querySelector('input')!.checked).toBe(false)
    expect(el.querySelector('label')!.dataset['state']).toBe('unchecked')
    expect(onValueChange).toHaveBeenCalledWith(true)
  })
  it('Checkbox renders error/description and wires aria, merged with a form spread', () => {
    const el = mount(() => (
      <>
        <Checkbox label="E" id="e" error="Required" description="hint" aria-describedby="x" />
        <Checkbox label="D" id="d" description="hint" />
        <Checkbox
          label="F"
          {...fieldInput({ id: 'f', 'aria-describedby': 'f-extra' })}
          error="Bad"
        />
      </>
    ))
    const e = el.querySelector('#e')!
    expect(e.getAttribute('aria-invalid')).toBe('true')
    expect(e.getAttribute('aria-describedby')).toBe('x e-error')
    const err = el.querySelector('#e-error')!
    expect(err.getAttribute('role')).toBe('alert')
    expect(err.textContent).toBe('Required')
    expect(el.querySelector('#e-hint')).toBeNull()
    const d = el.querySelector('#d')!
    expect(d.getAttribute('aria-invalid')).toBeNull()
    expect(d.getAttribute('aria-describedby')).toBe('d-hint')
    expect(el.querySelector('#d-hint')!.textContent).toBe('hint')
    expect(el.querySelector('#f')!.getAttribute('aria-describedby')).toBe('f-extra f-error')
  })
  it('Checkbox error is reactive', () => {
    const [err, setErr] = createSignal<string | undefined>(undefined)
    const el = mount(() => <Checkbox label="R" id="r" description="hint" error={err()} />)
    const box = el.querySelector('#r')!
    expect(box.getAttribute('aria-describedby')).toBe('r-hint')
    expect(el.querySelector('[role=alert]')).toBeNull()
    setErr('Nope')
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(box.getAttribute('aria-describedby')).toBe('r-error')
    expect(el.querySelector('#r-error')!.textContent).toBe('Nope')
    expect(el.querySelector('#r-hint')).toBeNull()
    setErr(undefined)
    expect(box.getAttribute('aria-invalid')).toBeNull()
    expect(el.querySelector('#r-error')).toBeNull()
    expect(el.querySelector('#r-hint')).not.toBeNull()
  })
  it('Alert is assertive for warning and destructive only', () => {
    const el = mount(() => (
      <>
        <Alert variant="warning">w</Alert>
        <Alert variant="info">i</Alert>
      </>
    ))
    expect([...el.querySelectorAll('.cv-alert-alert')].map((a) => a.getAttribute('role'))).toEqual([
      'alert',
      'status',
    ])
  })
})

describe('spread of form.field(x).input', () => {
  it('drives Input, Textarea, Checkbox and Select', () => {
    const onInput = vi.fn()
    const f = fieldInput({ onInput, value: 'b' })
    const el = mount(() => (
      <>
        <Input label="I" {...f} id="i" />
        <Textarea label="T" {...f} id="t" />
        <Checkbox label="C" {...fieldInput({ checked: true, id: 'c' })} />
        <Select label="S" {...f} id="s" options={[{ value: 'b', label: 'B' }]} />
      </>
    ))
    expect(el.querySelector<HTMLInputElement>('#i')!.value).toBe('b')
    expect(el.querySelector<HTMLTextAreaElement>('#t')!.value).toBe('b')
    expect(el.querySelector<HTMLInputElement>('#c')!.checked).toBe(true)
    expect(el.querySelector<HTMLSelectElement>('#s')!.value).toBe('b')
    el.querySelector('#i')!.dispatchEvent(new InputEvent('input', { bubbles: true }))
    expect(onInput).toHaveBeenCalledTimes(1)
  })
})

describe('form error from the spread alone', () => {
  interface V {
    a: string
    agree: boolean
  }
  const schema: StandardSchemaV1<V> = {
    '~standard': {
      version: 1,
      vendor: 'test',
      validate: (v) => {
        const o = typeof v === 'object' && v !== null ? { ...v } : {}
        const a = Object.entries(o).find(([k]) => k === 'a')?.[1]
        const g = Object.entries(o).find(([k]) => k === 'agree')?.[1]
        const issues = []
        if (a === '') issues.push({ message: 'a required', path: ['a'] })
        if (g !== true) issues.push({ message: 'must agree', path: ['agree'] })
        return issues.length ? { issues } : { value: Object.assign({} as V, o) }
      },
    },
  }
  const mk = () => form({ schema, initial: { a: '', agree: false }, onSubmit: async () => {} })
  const cases: [string, string, (f: ReturnType<typeof mk>) => JSX.Element, 'a' | 'agree'][] = [
    ['Input', 'input', (f) => <Input label="A" {...f.field('a').input} />, 'a'],
    ['Textarea', 'textarea', (f) => <Textarea label="A" {...f.field('a').input} />, 'a'],
    [
      'Select',
      'select',
      (f) => <Select label="A" {...f.field('a').input} options={[{ value: '', label: '-' }]} />,
      'a',
    ],
    ['Checkbox', 'input', (f) => <Checkbox label="A" {...f.field('agree').input} />, 'agree'],
  ]
  for (const [name, tag, view, key] of cases) {
    it(`${name} renders and clears the error with no error prop`, () => {
      const f = mk()
      const el = mount(() => view(f))
      const ctl = el.querySelector(tag)!
      expect(el.querySelector('[role="alert"]')).toBeNull()
      f.validate([key])
      const alert = el.querySelector('[role="alert"]')!
      expect(alert.textContent).toBe(f.field(key).error)
      expect(ctl.getAttribute('aria-invalid')).toBe('true')
      expect(ctl.getAttribute('aria-describedby')).toContain(alert.id)
      expect(ctl.hasAttribute('error')).toBe(false)
      f.reset()
      expect(el.querySelector('[role="alert"]')).toBeNull()
      expect(ctl.hasAttribute('aria-invalid')).toBe(false)
    })
  }

  it('an explicit error prop wins over the spread', () => {
    const f = mk()
    f.validate(['a'])
    const el = mount(() => <Input label="A" {...f.field('a').input} error="mine" />)
    expect(el.querySelector('[role="alert"]')!.textContent).toBe('mine')
  })

  it('a native input spread stays free of the error carrier', () => {
    const f = mk()
    f.validate(['a'])
    const el = mount(() => <input {...f.field('a').input} />)
    expect([...el.querySelector('input')!.getAttributeNames()].sort()).toEqual(
      ['aria-describedby', 'aria-invalid', 'id', 'name'].sort(),
    )
  })
})

// ---------------------------------------------------------------------------------------------
// Reactivity: props are read inside JSX, never destructured, so changing props update the DOM.
// ---------------------------------------------------------------------------------------------

describe('no prop destructuring', () => {
  it('every component follows changing props', () => {
    const [n, setN] = createSignal(0)
    const el = mount(() => (
      <>
        <Button id="b" variant={n() ? 'ghost' : 'primary'} loading={!!n()}>
          {`b${n()}`}
        </Button>
        <Badge size={n() ? 'sm' : 'md'} variant={n() ? 'info' : 'default'}>{`g${n()}`}</Badge>
        <Card
          variant={n() ? 'elevated' : 'default'}
          padding={n() ? 'sm' : 'md'}
          title={`c${n()}`}
          footer={`f${n()}`}
        >
          x
        </Card>
        <Alert variant={n() ? 'destructive' : 'info'} title={`a${n()}`}>
          x
        </Alert>
        <Field error={n() ? 'err' : undefined} description={`d${n()}`}>
          x
        </Field>
        <Input
          size={n() ? 'lg' : 'sm'}
          description={`id${n()}`}
          label={`il${n()}`}
          name="i"
          error={n() ? 'err' : undefined}
          value={`v${n()}`}
        />
        <Textarea
          resize={n() ? 'both' : 'none'}
          label={`tl${n()}`}
          name="t"
          error={n() ? 'err' : undefined}
          value={`v${n()}`}
        />
        <Checkbox label={`cl${n()}`} id="c" name="c" checked={!!n()} />
        <Select
          label={`sl${n()}`}
          name="s"
          error={n() ? 'err' : undefined}
          value={n() ? 'b' : 'a'}
          options={[
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
          ]}
        />
        <Stack wrap={!!n()} gap={n() ? 8 : 2} direction={n() ? 'horizontal' : 'vertical'}>
          x
        </Stack>
      </>
    ))
    const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!
    setN(1)
    expect(q('#b').dataset.variant).toBe('ghost')
    expect(q('#b').dataset.state).toBe('loading')
    expect(q('#b').textContent).toBe('b1')
    expect(q('.cv-badge-badge').dataset['variant']).toBe('info')
    expect(q('.cv-badge-badge').textContent).toBe('g1')
    expect(q('.cv-card-card').getAttribute('data-padding')).toBe('sm')
    expect(q('.cv-card-title').textContent).toBe('c1')
    expect(q('.cv-alert-alert').getAttribute('role')).toBe('alert')
    expect(q('.cv-alert-title').textContent).toBe('a1')
    expect(q('.cv-field-field').getAttribute('data-state')).toBe('invalid')
    expect(q('.cv-field-description').textContent).toBe('d1')
    expect(q('label[for=i]').textContent).toBe('il1')
    expect(q<HTMLInputElement>('#i').getAttribute('aria-invalid')).toBe('true')
    expect(q<HTMLInputElement>('#i').value).toBe('v1')
    expect(q('.cv-input-error').textContent).toBe('err')
    expect(q('label[for=t]').textContent).toBe('tl1')
    expect(q<HTMLTextAreaElement>('#t').value).toBe('v1')
    expect(q('#t').getAttribute('aria-invalid')).toBe('true')
    expect(q('label[for=s]').textContent).toBe('sl1')
    expect(q<HTMLSelectElement>('#s').value).toBe('b')
    expect(q('#s').getAttribute('aria-invalid')).toBe('true')
    expect(q<HTMLInputElement>('#c').checked).toBe(true)
    expect(q('.cv-checkbox-wrapper').getAttribute('data-state')).toBe('checked')
    expect(q('.cv-checkbox-label').textContent).toBe('cl1')
    expect(q('.cv-badge-badge').getAttribute('data-size')).toBe('sm')
    expect(q('.cv-card-card').getAttribute('data-variant')).toBe('elevated')
    expect(q('.cv-card-footer').textContent).toBe('f1')
    expect(q('.cv-input-wrapper').getAttribute('data-size')).toBe('lg')
    expect(q('.cv-textarea-wrapper').getAttribute('data-resize')).toBe('both')
    expect(q('.cv-flex-flex').hasAttribute('data-wrap')).toBe(true)
    expect(q('.cv-flex-flex').getAttribute('data-direction')).toBe('horizontal')
    expect(q('.cv-flex-flex').getAttribute('style')).toContain('--cascivo-space-8')
  })
})
