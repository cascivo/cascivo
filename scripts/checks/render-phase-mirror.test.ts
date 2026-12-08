/**
 * Render-phase prop-mirror guard.
 *
 * `CLAUDE.md` forbids hand-rolling `const s = useSignal(prop); s.value = prop` and points at
 * `useControllableSignal` (render reads) or `useEffectPropSignal` (effect reads). Nothing
 * checked it, so `DataTable` shipped four of them and the middle one made the documented
 * controlled-selection API log "Cannot update a component while rendering a different
 * component" on every click under React 19 (2026-08-08 report A). Eight more components
 * carried the same shape.
 *
 * Why the write is not merely untidy: a signal write during render notifies the
 * subscriptions opened by the PREVIOUS render, so the signals runtime calls
 * `forceStoreRerender` from inside the current render pass — a setState-in-render that React
 * 19 reports and that concurrent rendering can tear.
 *
 * What this cannot see: writes inside event handlers and `useSignalEffect` bodies are legal
 * and are excluded by the brace-depth heuristic below. It is deliberately conservative —
 * a statement-level write in a component body is unambiguous, and that is the whole
 * population of the defect.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { ts } from 'ts-morph'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SCAN = ['packages/components/src', 'packages/charts/src', 'packages/layouts/src']

/**
 * Files that own the pattern rather than repeat it. Each needs a reason, and the list is
 * asserted to stay small — an allowlist that grows is how a guard becomes decoration.
 */
const ALLOWLIST = new Map<string, string>([
  // The primitives CLAUDE.md tells everyone else to use. The mirror lives here on purpose,
  // guarded by an Object.is check so an unchanged value never notifies.
  ['packages/core/src/controllable.ts', 'the sanctioned controlled-prop mirror'],
  ['packages/core/src/effect-prop.ts', 'the sanctioned deferred mirror'],
  ['packages/core/src/machine.ts', 'FSM transition, not a prop mirror'],
  ['packages/core/src/theme.tsx', 'theme store reconciliation, covered by theme tests'],
  // Not a prop mirror: HSV is re-derived from the controlled colour only when the colour
  // names a different one than this component last emitted, so its own edits never round-trip
  // through lossy hex. The controlled value itself already goes through useControllableSignal.
  ['packages/components/src/color-picker/color-picker.tsx', 're-derived HSV, not a prop mirror'],
  // Found when the guard went AST-based (2026-12 B7). The `month`/`year` view mirror is
  // peek()-guarded, the same guard useControllableSignal applies, so it only writes on a real
  // change. Port it to useControllableSignal and drop this entry.
  ['packages/components/src/calendar/calendar.tsx', 'peek()-guarded month/year view mirror'],
])

function walk(dir: string): string[] {
  const out: string[] = []
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const entry of entries) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (/\.tsx?$/.test(full) && !/\.test\.tsx?$/.test(full)) out.push(full)
  }
  return out
}

/** A render-phase signal write found by {@link findRenderPhaseMirrors}. */
export interface Mirror {
  line: number
  text: string
}

/** The nearest enclosing function-like node, or the source file for module scope. */
function enclosingFunction(node: ts.Node): ts.Node {
  let cur = node.parent
  while (cur && !ts.isFunctionLike(cur) && !ts.isSourceFile(cur)) cur = cur.parent
  return cur
}

/** A prop mirror assigns a bare identifier or a property path, never a call or expression. */
function isBarePath(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr)) return true
  if (ts.isNonNullExpression(expr) || ts.isParenthesizedExpression(expr)) {
    return isBarePath(expr.expression)
  }
  if (ts.isPropertyAccessExpression(expr)) return isBarePath(expr.expression)
  return false
}

/**
 * Statement-level `x.value = <bare path>` where `x` is a `useSignal` declared in the SAME
 * function body as the write.
 *
 * An AST, not a line regex: the regex this replaced required exactly two spaces of indent
 * and a one-line `if`, so a `forwardRef` body (one level deeper) or an `if (...) { ... }`
 * block slipped through, and three components shipped the defect past it (2026-12 B7).
 * "Same function as the declaration" is what makes a write render-phase: handlers, effect
 * callbacks and nested helpers are each their own function, so they never match, whatever
 * their indent.
 */
export function findRenderPhaseMirrors(source: string, fileName = 'fixture.tsx'): Mirror[] {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const declared = new Map<ts.Node, Set<string>>()
  const writes: Array<{ fn: ts.Node; target: string; node: ts.Node }> = []

  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      ts.isIdentifier(node.initializer.expression) &&
      node.initializer.expression.text === 'useSignal'
    ) {
      const fn = enclosingFunction(node)
      let names = declared.get(fn)
      if (!names) declared.set(fn, (names = new Set()))
      names.add(node.name.text)
    } else if (
      ts.isExpressionStatement(node) &&
      ts.isBinaryExpression(node.expression) &&
      node.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.expression.left) &&
      node.expression.left.name.text === 'value' &&
      ts.isIdentifier(node.expression.left.expression) &&
      isBarePath(node.expression.right)
    ) {
      writes.push({
        fn: enclosingFunction(node),
        target: node.expression.left.expression.text,
        node,
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)

  const lines = source.split('\n')
  return writes
    .filter((w) => declared.get(w.fn)?.has(w.target))
    .map((w) => {
      const line = sf.getLineAndCharacterOfPosition(w.node.getStart(sf)).line
      return { line: line + 1, text: lines[line]!.trim() }
    })
}

describe('findRenderPhaseMirrors', () => {
  const caught = (src: string) => findRenderPhaseMirrors(src).map((m) => m.text)

  it('catches a top-level write in a function component', () => {
    const src = [
      'export function C({ open }: { open: boolean }) {',
      '  const isOpen = useSignal(open)',
      '  isOpen.value = open',
      '  return null',
      '}',
    ].join('\n')
    assert.deepEqual(caught(src), ['isOpen.value = open'])
  })

  it('catches a single-line guarded write', () => {
    const src = [
      'export function C({ value }: { value?: string }) {',
      "  const v = useSignal(value ?? '')",
      "  if (typeof value === 'string') v.value = value",
      '  return null',
      '}',
    ].join('\n')
    assert.deepEqual(caught(src), ["if (typeof value === 'string') v.value = value"])
  })

  it('catches a write inside a forwardRef body, at any indent', () => {
    const src = [
      'export const C = forwardRef<HTMLInputElement, P>(',
      '  function C({ value, defaultValue }, ref) {',
      '    const inputValue = useSignal<string>(defaultValue)',
      '    if (typeof value === "string") {',
      '      inputValue.value = value',
      '    }',
      '    return null',
      '  },',
      ')',
      'export const D = forwardRef((props: P, ref) => {',
      '      const s = useSignal(props.value)',
      '      s.value = props.value',
      '      return null',
      '})',
    ].join('\n')
    assert.deepEqual(caught(src), ['inputValue.value = value', 's.value = props.value'])
  })

  it('catches a multi-line if block', () => {
    const src = [
      'export function C({ value }: { value: string }) {',
      '  const isEditing = useSignal(false)',
      '  const editValue = useSignal(value)',
      '  if (!isEditing.value) {',
      '    editValue.value = value',
      '  }',
      '  return null',
      '}',
    ].join('\n')
    assert.deepEqual(caught(src), ['editValue.value = value'])
  })

  it('ignores writes in handlers, effects and nested functions', () => {
    const src = [
      'export function C({ value }: { value: string }) {',
      '  const s = useSignal(value)',
      '  useSignalEffect(() => {',
      '    s.value = value',
      '  })',
      '  function confirm() {',
      '    s.value = value',
      '  }',
      '  const cancel = () => {',
      '    if (value) {',
      '      s.value = value',
      '    }',
      '  }',
      '  return (',
      '    <button',
      '      onClick={() => {',
      '  s.value = value',
      '      }}',
      '    />',
      '  )',
      '}',
    ].join('\n')
    assert.deepEqual(caught(src), [])
  })

  it('ignores computed values and signals it did not declare', () => {
    const src = [
      'export function C({ value, other }: { value: number; other: Signal<number> }) {',
      '  const s = useSignal(value)',
      '  s.value = value + 1',
      '  s.value = compute(value)',
      '  other.value = value',
      '  return null',
      '}',
    ].join('\n')
    assert.deepEqual(caught(src), [])
  })

  it('scopes a declaration to its own function', () => {
    // `s` in B is a parameter, not B's own useSignal, so writing it is not B's mirror.
    const src = [
      'function A() {',
      '  const s = useSignal(0)',
      '  return s',
      '}',
      'function B(s: Signal<number>, v: number) {',
      '  s.value = v',
      '}',
    ].join('\n')
    assert.deepEqual(caught(src), [])
  })
})

describe('no hand-rolled render-phase prop mirrors', () => {
  const files = SCAN.flatMap((d) => walk(join(ROOT, d)))

  it('scans a plausible number of files', () => {
    assert.ok(files.length > 100, `only ${files.length} source files found — walker broken?`)
  })

  for (const file of files) {
    const rel = relative(ROOT, file).replaceAll('\\', '/')
    if (ALLOWLIST.has(rel)) continue
    const source = readFileSync(file, 'utf8')
    if (!/\.value = /.test(source)) continue

    it(`${rel} mirrors controlled props through a primitive`, () => {
      const offenders = findRenderPhaseMirrors(source, rel).map(
        (m) => `${rel}:${m.line}  ${m.text}`,
      )

      assert.deepEqual(
        offenders,
        [],
        `Hand-rolled render-phase prop mirror.\n${offenders.join('\n')}\n\n` +
          "A signal write during render notifies the previous render's subscriptions, which " +
          'React 19 reports as "Cannot update a component while rendering a different ' +
          'component". Use `useControllableSignal` (value read during render), ' +
          '`useEffectPropSignal` (value read only inside useSignalEffect), or read the prop ' +
          "directly when nothing derives from it — see DataTable's selection.",
      )
    })
  }

  it('the allowlist stays small', () => {
    assert.ok(
      ALLOWLIST.size <= 6,
      `allowlist has grown to ${ALLOWLIST.size} — migrate the call site instead of exempting it`,
    )
  })
})
