#!/usr/bin/env node
// The baseline arm's CRUD scaffolder (PROPOSAL §5: "a starter template with a CRUD scaffolder").
//   node scripts/scaffold-crud.mjs <resource> <field:type>… [--singular=name] [--out=dir] [--force] [--dry]
// Field types: string, email, number, boolean, date, enum(a|b|c); a trailing `?` makes it optional.
// Output is a pure function of its arguments (no clock, no randomness) so a run is reproducible.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const words = (s) => s.split(/[-_\s]+|(?<=[a-z0-9])(?=[A-Z])/).filter(Boolean)
const pascal = (s) =>
  words(s)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('')
const camel = (s) => pascal(s)[0].toLowerCase() + pascal(s).slice(1)
const label = (s) => {
  const t = words(s)
    .map((w) => w.toLowerCase())
    .join(' ')
  return t[0].toUpperCase() + t.slice(1)
}

export function singularOf(resource) {
  if (resource.endsWith('ies')) return `${resource.slice(0, -3)}y`
  if (resource.endsWith('s') && !resource.endsWith('ss')) return resource.slice(0, -1)
  return resource
}

export function parseField(spec) {
  const m =
    /^([a-zA-Z][a-zA-Z0-9]*):(string|email|number|boolean|date|enum\(([a-z0-9-]+(?:\|[a-z0-9-]+)+)\))(\?)?$/.exec(
      spec,
    )
  if (m === null)
    throw new Error(
      `bad field "${spec}": expected name:type, type one of string, email, number, boolean, date, enum(a|b)`,
    )
  const type = m[3] === undefined ? m[2] : 'enum'
  return { name: m[1], type, options: m[3]?.split('|') ?? [], optional: m[4] === '?' }
}

function zodFor(f) {
  const msg = label(f.name)
  const base = {
    string: f.optional ? 'z.string()' : `z.string().min(1, '${msg} is required')`,
    email: `z.email('Enter a valid email')`,
    number: `z.number('${msg} must be a number')`,
    boolean: 'z.boolean()',
    date: f.optional ? 'z.string()' : `z.string().min(1, '${msg} is required')`,
    enum: `z.enum([${f.options.map((o) => `'${o}'`).join(', ')}])`,
  }[f.type]
  return f.optional && (f.type === 'number' || f.type === 'email') ? `${base}.optional()` : base
}

// A number has no honest empty default; leaving it out keeps the input empty, and an explicit
// `undefined` is not assignable under exactOptionalPropertyTypes.
const defaultFor = (f) => {
  if (f.type === 'number') return null
  if (f.type === 'boolean') return 'false'
  return f.type === 'enum' ? `'${f.options[0]}'` : "''"
}

function fieldJsx(f) {
  const open = `        <FormField control={form.control} name="${f.name}" render={({ field }) => (\n          <FormItem>\n            <FormLabel>${label(f.name)}</FormLabel>\n            <FormControl>\n`
  const close = `\n            </FormControl>\n            <FormMessage />\n          </FormItem>\n        )} />\n`
  const control = {
    string: `              <Input {...field} />`,
    email: `              <Input type="email" {...field} />`,
    date: `              <Input type="date" {...field} />`,
    number: `              <Input type="number" name={field.name} ref={field.ref} onBlur={field.onBlur} value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value === '' ? undefined : e.target.valueAsNumber)} />`,
    boolean: `              <input type="checkbox" className="h-4 w-4" name={field.name} ref={field.ref} onBlur={field.onBlur} checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />`,
    enum: `              <select className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm" {...field}>\n${f.options.map((o) => `                <option value="${o}">${label(o)}</option>`).join('\n')}\n              </select>`,
  }[f.type]
  return open + control + close
}

const cell = (f) =>
  f.type === 'boolean'
    ? `{row.${f.name} ? 'Yes' : 'No'}`
    : f.optional
      ? `{row.${f.name} ?? ''}`
      : `{row.${f.name}}`

const fill = (template, vars) =>
  template.replace(/__(\w+?)__/g, (_, k) => {
    if (vars[k] === undefined) throw new Error(`template token __${k}__ has no value`)
    return vars[k]
  })

const SCHEMA = `import { z } from 'zod'

export const __s__InputSchema = z.object({
__ZOD__
})
export const __s__Schema = __s__InputSchema.extend({ id: z.string() })

export type __S__Input = z.infer<typeof __s__InputSchema>
export type __S__ = z.infer<typeof __s__Schema>
`

const API = `import { request } from '@/lib/http'
import type { __S__, __S__Input } from './schema'

const BASE = '/api/__r__'

export const list__P__ = () => request<__S__[]>(BASE)
export const get__S__ = (id: string) => request<__S__>(BASE + '/' + encodeURIComponent(id))
export const create__S__ = (input: __S__Input) =>
  request<__S__>(BASE, { method: 'POST', body: JSON.stringify(input) })
export const update__S__ = (id: string, input: __S__Input) =>
  request<__S__>(BASE + '/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(input) })
export const delete__S__ = (id: string) =>
  request<void>(BASE + '/' + encodeURIComponent(id), { method: 'DELETE' })
`

const HOOKS = `import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { create__S__, delete__S__, get__S__, list__P__, update__S__ } from './api'
import type { __S__Input } from './schema'

export const __s__Keys = {
  all: ['__r__'] as const,
  detail: (id: string) => ['__r__', id] as const,
}

export const use__P__ = () => useQuery({ queryKey: __s__Keys.all, queryFn: list__P__ })

export const use__S__ = (id: string) =>
  useQuery({ queryKey: __s__Keys.detail(id), queryFn: () => get__S__(id) })

export function useCreate__S__() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: __S__Input) => create__S__(input),
    onSuccess: () => client.invalidateQueries({ queryKey: __s__Keys.all }),
  })
}

export function useUpdate__S__(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: __S__Input) => update__S__(id, input),
    onSuccess: () => client.invalidateQueries({ queryKey: __s__Keys.all }),
  })
}

export function useDelete__S__() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => delete__S__(id),
    onSuccess: () => client.invalidateQueries({ queryKey: __s__Keys.all }),
  })
}
`

const FORM = `import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type DefaultValues } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { __s__InputSchema, type __S__Input } from './schema'

interface __S__FormProps {
  defaultValues?: DefaultValues<__S__Input>
  onSubmit: (value: __S__Input) => void
  pending?: boolean
  submitLabel?: string
}

const EMPTY: DefaultValues<__S__Input> = {
__DEFAULTS__
}

export function __S__Form({ defaultValues = EMPTY, onSubmit, pending = false, submitLabel = 'Save' }: __S__FormProps) {
  const form = useForm<__S__Input>({ resolver: zodResolver(__s__InputSchema), defaultValues })
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
__FIELDS__
        <Button type="submit" disabled={pending}>{submitLabel}</Button>
      </form>
    </Form>
  )
}
`

const TABLE = `import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { __S__ } from './schema'

interface __S__TableProps {
  items: __S__[]
  onDelete: (id: string) => void
}

export function __S__Table({ items, onDelete }: __S__TableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
__HEADS__
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((row) => (
          <TableRow key={row.id}>
__CELLS__
            <TableCell>
              <div className="flex gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to={'/__r__/' + row.id}>Edit</Link>
              </Button>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="destructive" size="sm" aria-label={'Delete ' + String(row.__first__)}>Delete</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Delete {String(row.__first__)}?</DialogTitle>
                    <DialogDescription>This cannot be undone.</DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline">Cancel</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button variant="destructive" onClick={() => onDelete(row.id)}>Delete</Button>
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
`

const ROUTES = `import { Link, createRoute, useNavigate, useParams, type AnyRoute } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { __S__Form } from './form'
import { useCreate__S__, useDelete__S__, use__P__, use__S__, useUpdate__S__ } from './hooks'
import { __S__Table } from './table'

function __P__Page() {
  const query = use__P__()
  const remove = useDelete__S__()
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">__PL__</h1>
      <Button asChild className="w-fit">
        <Link to="/__r__/new">New __sl__</Link>
      </Button>
      {query.isPending && <p>Loading…</p>}
      {query.isError && <p role="alert">Could not load __pl__</p>}
      {query.data && <__S__Table items={query.data} onDelete={(id) => remove.mutate(id)} />}
    </main>
  )
}

function New__S__Page() {
  const navigate = useNavigate()
  const create = useCreate__S__()
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">New __sl__</h1>
      {create.isError && <p role="alert">Could not save</p>}
      <__S__Form
        pending={create.isPending}
        onSubmit={(value) => create.mutate(value, { onSuccess: () => void navigate({ to: '/__r__' }) })}
      />
    </main>
  )
}

function Edit__S__Page() {
  const { id = '' } = useParams({ strict: false })
  const navigate = useNavigate()
  const query = use__S__(id)
  const update = useUpdate__S__(id)
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Edit __sl__</h1>
      {update.isError && <p role="alert">Could not save</p>}
      {query.isPending && <p>Loading…</p>}
      {query.isError && <p role="alert">__S__ not found</p>}
      {query.data && (
        <__S__Form
          defaultValues={query.data}
          pending={update.isPending}
          onSubmit={(value) => update.mutate(value, { onSuccess: () => void navigate({ to: '/__r__' }) })}
        />
      )}
    </main>
  )
}

export function __r__Routes(parent: AnyRoute): AnyRoute[] {
  return [
    createRoute({ getParentRoute: () => parent, path: '/__r__', component: __P__Page }),
    createRoute({ getParentRoute: () => parent, path: '/__r__/new', component: New__S__Page }),
    createRoute({ getParentRoute: () => parent, path: '/__r__/$id', component: Edit__S__Page }),
  ]
}
`

/** Every file the scaffolder writes for one resource, keyed by path under the project root. */
export function generate(resource, fieldSpecs, options = {}) {
  if (!/^[a-z][a-z0-9-]*$/.test(resource))
    throw new Error(`bad resource "${resource}": use lowercase letters, digits and dashes`)
  if (fieldSpecs.length === 0) throw new Error('give at least one field, for example name:string')
  const fields = fieldSpecs.map(parseField)
  const dup = fields.find((f, i) => fields.findIndex((g) => g.name === f.name) !== i)
  if (dup !== undefined) throw new Error(`duplicate field "${dup.name}"`)
  const singular = options.singular ?? singularOf(resource)
  const vars = {
    r: resource,
    s: camel(singular),
    S: pascal(singular),
    P: pascal(resource),
    p: camel(resource),
    pl: label(resource).toLowerCase(),
    PL: label(resource),
    sl: label(singular).toLowerCase(),
    first: fields[0].name,
    ZOD: fields.map((f) => `  ${f.name}: ${zodFor(f)},`).join('\n'),
    DEFAULTS: fields
      .filter((f) => defaultFor(f) !== null)
      .map((f) => `  ${f.name}: ${defaultFor(f)},`)
      .join('\n'),
    FIELDS: fields.map(fieldJsx).join('\n'),
    HEADS: fields.map((f) => `          <TableHead>${label(f.name)}</TableHead>`).join('\n'),
    CELLS: fields.map((f) => `            <TableCell>${cell(f)}</TableCell>`).join('\n'),
  }
  const dir = `src/resources/${resource}`
  // The route factory is named after the resource (customersRoutes), as src/resources/index.ts imports it.
  const files = {
    [`${dir}/schema.ts`]: fill(SCHEMA, vars),
    [`${dir}/api.ts`]: fill(API, vars),
    [`${dir}/hooks.ts`]: fill(HOOKS, vars),
    [`${dir}/form.tsx`]: fill(FORM, vars),
    [`${dir}/table.tsx`]: fill(TABLE, vars),
    [`${dir}/routes.tsx`]: fill(ROUTES.replace('__r__Routes', `${camel(resource)}Routes`), vars),
  }
  return files
}

/** Adds the resource's routes to `src/resources/index.ts` once, before its two markers. */
export function patchIndex(source, resource) {
  const fn = `${camel(resource)}Routes`
  const line = `import { ${fn} } from './${resource}/routes'`
  if (source.includes(line)) return source
  if (!source.includes('// scaffold:imports') || !source.includes('// scaffold:routes'))
    throw new Error('src/resources/index.ts lost its scaffold:imports / scaffold:routes markers')
  return source
    .replace('// scaffold:imports', `${line}\n// scaffold:imports`)
    .replace('  // scaffold:routes', `  ${fn},\n  // scaffold:routes`)
}

export function run(argv, cwd = process.cwd(), log = console.log) {
  const flags = argv.filter((a) => a.startsWith('--'))
  const [resource, ...specs] = argv.filter((a) => !a.startsWith('--'))
  if (resource === undefined)
    throw new Error(
      'usage: scaffold-crud.mjs <resource> <field:type>… [--singular=x] [--force] [--dry]',
    )
  const flag = (name) => flags.find((f) => f.startsWith(`--${name}=`))?.slice(name.length + 3)
  const root = flag('out') ?? cwd
  const opts = flag('singular') === undefined ? {} : { singular: flag('singular') }
  const files = generate(resource, specs, opts)
  const dry = flags.includes('--dry')
  for (const path of Object.keys(files)) {
    if (!dry && existsSync(join(root, path)) && !flags.includes('--force'))
      throw new Error(`${path} exists; pass --force to overwrite`)
  }
  for (const [path, contents] of Object.entries(files)) {
    log(`${dry ? 'would write' : 'write'} ${path}`)
    if (dry) continue
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), contents)
  }
  const indexPath = join(root, 'src/resources/index.ts')
  if (!dry && existsSync(indexPath))
    writeFileSync(indexPath, patchIndex(readFileSync(indexPath, 'utf8'), resource))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    run(process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
