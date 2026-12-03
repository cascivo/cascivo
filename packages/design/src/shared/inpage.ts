/**
 * The one function that runs inside the audited page.
 *
 * Playwright serialises it with `Function.prototype.toString`, so it must be
 * self-contained: no imports, no references to anything outside its own body. Everything
 * it returns is plain data; every judgement about that data is made in Node, where it can
 * be unit-tested without a browser.
 */
import type { ScaleNames } from './tokens.ts'

/** 8-bit sRGB channels. */
export type Rgb8 = [number, number, number]

/** A rectangle in page coordinates, CSS pixels. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface InPageInput {
  /** Token names to resolve against the page's cascade; `null` to skip. */
  names: ScaleNames | null
  /**
   * Project tokens to resolve and report as on-scale: the values from DESIGN.md, plus (always,
   * when this is not `null`) the custom properties the page defines on `:root`. `null` to skip.
   */
  declared: {
    color: { name: string; value: string }[]
    space: { name: string; value: string }[]
    text: { name: string; value: string }[]
    radius: { name: string; value: string }[]
  } | null
  /**
   * Viewport width to hold the page to, or `null` to skip. Passed in rather than read
   * from `window.innerWidth`: under mobile emulation Chromium widens the layout viewport
   * to fit overflowing content, so the page would always appear to fit.
   */
  overflow: number | null
  /** Selector for interactive elements to size; `null` to skip. */
  targets: string | null
  elements: boolean
  outline: boolean
  maxElements: number
}

export interface OverflowSample {
  innerWidth: number
  scrollWidth: number
  /** Outermost elements that reach past the viewport's inline end. */
  offenders: string[]
}

export interface TargetSample {
  selector: string
  text: string
  width: number
  height: number
  /** A link inside a sentence: WCAG 2.5.8 exempts it from the target size. */
  inline: boolean
}

export interface SpacingSample {
  kind: 'padding' | 'margin' | 'gap'
  px: number
}

export interface ElementSample {
  selector: string
  tag: string
  box: Box
  /** Length of the element's own text (not its descendants'). */
  text: number
  fontSize: number
  /** True when the authored font-size is fluid (clamp/min/max/calc with a viewport or container unit). */
  fluidFont: boolean
  bold: boolean
  /** Text colour composited over the background; `null` when the element has no text. */
  color: Rgb8 | null
  /** False when the declared text colour was translucent. */
  solidColor: boolean
  /** What the text sits on; `null` behind an image or gradient (not measurable). */
  bg: Rgb8 | null
  /** The element's own opaque background colour, if it paints one. */
  ownBg: Rgb8 | null
  spacing: SpacingSample[]
  /** Largest corner radius in px; 0 for none or a pill. */
  radius: number
  /** Width of the text column in `ch`; 0 when not a text block. */
  lineCh: number
  /** How many lines the text block wraps to. */
  lines: number
  /** `text-transform: uppercase`: a label or caption, not running text. */
  uppercase: boolean
}

export interface HeadingSample {
  level: number
  text: string
  selector: string
}

export interface LandmarkSample {
  role: string
  label: string
  selector: string
  box: Box
}

export interface ResolvedLength {
  name: string
  px: number
}

export interface ResolvedColor {
  name: string
  rgb: Rgb8
}

export interface InPageResult {
  title: string
  viewport: { width: number; height: number }
  page: { width: number; height: number }
  overflow: OverflowSample | null
  targets: TargetSample[]
  elements: ElementSample[]
  /** True when the page had more elements than `maxElements`. */
  truncated: boolean
  headings: HeadingSample[]
  landmarks: LandmarkSample[]
  scales: {
    space: ResolvedLength[]
    text: ResolvedLength[]
    radius: ResolvedLength[]
    color: ResolvedColor[]
  }
  /**
   * The project's own tokens, resolved like `scales`. A length a page defines on `:root`
   * carries no scale, so it is listed under all three.
   */
  declared: {
    space: ResolvedLength[]
    text: ResolvedLength[]
    radius: ResolvedLength[]
    color: ResolvedColor[]
  }
}

export function inPage(input: InPageInput): InPageResult {
  const doc = document
  const root = doc.documentElement
  const body = doc.body
  const vw = window.innerWidth

  const clean = (s: string | null | undefined, max: number): string =>
    (s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

  const selectorOf = (el: Element): string => {
    const parts: string[] = []
    let cur: Element | null = el
    while (cur && cur !== body && cur !== root && parts.length < 3) {
      if (cur.id) {
        parts.unshift(`#${CSS.escape(cur.id)}`)
        break
      }
      let part = cur.tagName.toLowerCase()
      const cls = cur.classList[0]
      const parent: Element | null = cur.parentElement
      if (cls) {
        part += `.${CSS.escape(cls)}`
      } else if (parent) {
        const same = Array.from(parent.children).filter((s) => s.tagName === cur!.tagName)
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(cur) + 1})`
      }
      parts.unshift(part)
      cur = parent
    }
    return parts.length > 0 ? parts.join(' > ') : el.tagName.toLowerCase()
  }

  const visibleRect = (el: Element): DOMRect | null => {
    const r = el.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) return null
    const cs = getComputedStyle(el)
    return cs.visibility === 'visible' && cs.display !== 'none' ? r : null
  }

  const boxOf = (r: DOMRect): Box => ({
    x: Math.round(r.x + window.scrollX),
    y: Math.round(r.y + window.scrollY),
    w: Math.round(r.width),
    h: Math.round(r.height),
  })

  // A 1×1 canvas turns any CSS colour syntax the browser accepts (rgb, oklch, color-mix,
  // named) into the sRGB bytes it would actually paint.
  const canvas = doc.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const rgbaCache = new Map<string, [number, number, number, number]>()
  const rgba = (css: string): [number, number, number, number] => {
    const hit = rgbaCache.get(css)
    if (hit) return hit
    let out: [number, number, number, number] = [0, 0, 0, 0]
    if (ctx) {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = 'rgba(0,0,0,0)'
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      const d = ctx.getImageData(0, 0, 1, 1).data
      out = [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, (d[3] ?? 0) / 255]
    }
    rgbaCache.set(css, out)
    return out
  }
  const over = (top: [number, number, number, number], under: Rgb8): Rgb8 => [
    Math.round(top[0] * top[3] + under[0] * (1 - top[3])),
    Math.round(top[1] * top[3] + under[1] * (1 - top[3])),
    Math.round(top[2] * top[3] + under[2] * (1 - top[3])),
  ]

  /** The colour behind an element's text, or null when an image is in the way. */
  const backgroundOf = (el: Element): Rgb8 | null => {
    const layers: [number, number, number, number][] = []
    for (let cur: Element | null = el; cur; cur = cur.parentElement) {
      const cs = getComputedStyle(cur)
      if (cs.backgroundImage !== 'none') return null
      const c = rgba(cs.backgroundColor)
      if (c[3] > 0) {
        layers.push(c)
        if (c[3] >= 1) break
      }
    }
    // The canvas default: what shows through when nothing opaque is painted.
    let result: Rgb8 = [255, 255, 255]
    for (let i = layers.length - 1; i >= 0; i--) result = over(layers[i]!, result)
    return result
  }

  const result: InPageResult = {
    title: clean(doc.title, 80),
    viewport: { width: vw, height: window.innerHeight },
    page: { width: root.scrollWidth, height: root.scrollHeight },
    overflow: null,
    targets: [],
    elements: [],
    truncated: false,
    headings: [],
    landmarks: [],
    scales: { space: [], text: [], radius: [], color: [] },
    declared: { space: [], text: [], radius: [], color: [] },
  }

  if (input.overflow !== null) {
    const limit = input.overflow
    const scrollWidth = root.scrollWidth
    const offenders: string[] = []
    if (scrollWidth > limit) {
      const wide = Array.from(body.querySelectorAll('*')).filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.right + window.scrollX > limit + 0.5
      })
      // Outermost only: the first box to escape its container is the one to fix; what it
      // holds is carried out with it.
      for (const el of wide) {
        if (el.parentElement && wide.includes(el.parentElement)) continue
        offenders.push(selectorOf(el))
        if (offenders.length >= 3) break
      }
    }
    result.overflow = { innerWidth: limit, scrollWidth, offenders }
  }

  if (input.targets) {
    for (const el of Array.from(doc.querySelectorAll(input.targets))) {
      const r = visibleRect(el)
      if (!r) continue
      if ('disabled' in el && el.disabled === true) continue
      const cs = getComputedStyle(el)
      const parentText = clean(el.parentElement?.textContent, 10_000).length
      const ownText = clean(el.textContent, 10_000).length
      let width = r.width
      let height = r.height
      // A wrapping or associated <label> is part of the hit area of a checkbox or radio.
      const labels = 'labels' in el ? (el.labels as NodeListOf<HTMLLabelElement> | null) : null
      for (const label of Array.from(labels ?? [])) {
        const lr = label.getBoundingClientRect()
        width = Math.max(width, lr.width)
        height = Math.max(height, lr.height)
      }
      result.targets.push({
        selector: selectorOf(el),
        text: clean(el.textContent || el.getAttribute('aria-label'), 30),
        width: Math.round(width * 10) / 10,
        height: Math.round(height * 10) / 10,
        inline: cs.display === 'inline' && parentText > ownText,
      })
    }
  }

  if (input.names) {
    const probe = doc.createElement('div')
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;height:0'
    body.append(probe)
    const pcs = getComputedStyle(probe)
    const lengths = (names: string[]): ResolvedLength[] => {
      const out: ResolvedLength[] = []
      for (const name of names) {
        if (pcs.getPropertyValue(name).trim() === '') continue
        probe.style.width = `var(${name})`
        const px = Number.parseFloat(getComputedStyle(probe).width)
        if (Number.isFinite(px)) out.push({ name, px: Math.round(px * 100) / 100 })
      }
      probe.style.width = ''
      return out
    }
    result.scales.space = lengths(input.names.space)
    result.scales.text = lengths(input.names.text)
    result.scales.radius = lengths(input.names.radius)
    for (const name of input.names.color) {
      if (pcs.getPropertyValue(name).trim() === '') continue
      probe.style.color = `var(${name})`
      const c = rgba(getComputedStyle(probe).color)
      if (c[3] >= 1) result.scales.color.push({ name, rgb: [c[0], c[1], c[2]] })
    }
    probe.remove()
  }

  if (input.declared) {
    const probe = doc.createElement('div')
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;height:0'
    body.append(probe)
    const out = result.declared
    // Assigned through the CSSOM property, never as style text: a value that is not one
    // valid colour or length is dropped by the browser instead of being parsed as more CSS.
    const color = (name: string, value: string): boolean => {
      if (!CSS.supports('color', value)) return false
      probe.style.color = ''
      probe.style.color = value
      const c = rgba(getComputedStyle(probe).color)
      if (c[3] >= 1) out.color.push({ name, rgb: [c[0], c[1], c[2]] })
      return true
    }
    const length = (value: string): number | null => {
      // A percentage has no size of its own; it would resolve against this probe's parent.
      if (value.includes('%') || !CSS.supports('width', value)) return null
      probe.style.width = ''
      probe.style.width = value
      const px = Number.parseFloat(getComputedStyle(probe).width)
      return Number.isFinite(px) ? Math.round(px * 100) / 100 : null
    }
    for (const d of input.declared.color) color(d.name, d.value)
    for (const scale of ['space', 'text', 'radius'] as const) {
      for (const d of input.declared[scale]) {
        const px = length(d.value)
        if (px !== null) out[scale].push({ name: d.name, px })
      }
    }

    // Custom properties the page sets on its root: its own palette and steps.
    const own = new Set<string>()
    const collect = (style: CSSStyleDeclaration): void => {
      for (let i = 0; i < style.length; i++) {
        const name = style.item(i)
        if (name.startsWith('--') && !name.startsWith('--cascivo-')) own.add(name)
      }
    }
    const walk = (rules: CSSRuleList): void => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSStyleRule) {
          const onRoot = rule.selectorText
            .split(',')
            .some((part) => /^(:root|html)(?![\w-])/.test(part.trim()))
          if (onRoot) collect(rule.style)
        }
        // @layer, @media, @supports: the cascade decides below which value holds.
        if ('cssRules' in rule && rule.cssRules instanceof CSSRuleList) walk(rule.cssRules)
      }
    }
    for (const sheet of Array.from(doc.styleSheets)) {
      try {
        walk(sheet.cssRules)
      } catch {
        // a cross-origin sheet cannot be read
      }
    }
    collect(root.style)
    const rcs = getComputedStyle(root)
    let seen = 0
    for (const name of own) {
      if (++seen > 400) break
      const value = rcs.getPropertyValue(name).trim()
      if (value === '' || color(name, value)) continue
      const px = length(value)
      if (px === null) continue
      const step = { name, px }
      out.space.push(step)
      out.text.push(step)
      out.radius.push(step)
    }
    probe.remove()
  }

  if (input.elements) {
    const SKIP = new Set(['script', 'style', 'noscript', 'template', 'br', 'wbr', 'head'])
    const BLOCK_TEXT = new Set(['p', 'li', 'dd', 'blockquote'])
    // Fluid sizes (clamp(), min(), max(), calc() over vw/cqi...) resolve to one px value at the
    // measured width, so the computed style cannot tell them from a hard-coded one. Read what
    // the stylesheets authored instead: collect the rules that declare one, once.
    const FLUID_FN = /\b(?:clamp|min|max|calc)\(/
    const FLUID_UNIT = /\d(?:s|l|d)?(?:vw|vh|vi|vb|vmin|vmax|cqw|cqh|cqi|cqb|cqmin|cqmax)\b/
    const rootStyle = getComputedStyle(doc.documentElement)
    const isFluid = (value: string): boolean => {
      let v = value
      for (let i = 0; i < 3; i++) {
        v = v.replace(/var\(\s*(--[\w-]+)[^)]*\)/g, (_m, name: string) =>
          rootStyle.getPropertyValue(name),
        )
      }
      return FLUID_FN.test(v) && FLUID_UNIT.test(v)
    }
    const kindOf = (prop: string): string =>
      prop === 'font-size'
        ? 'font'
        : prop.startsWith('padding')
          ? 'padding'
          : prop.startsWith('margin')
            ? 'margin'
            : prop.endsWith('gap')
              ? 'gap'
              : ''
    const fluidRules: { sel: string; kinds: Set<string> }[] = []
    const fluidOf = (style: CSSStyleDeclaration): Set<string> => {
      const kinds = new Set<string>()
      for (let i = 0; i < style.length; i++) {
        const prop = style[i] ?? ''
        const kind = kindOf(prop)
        if (kind && isFluid(style.getPropertyValue(prop))) kinds.add(kind)
      }
      return kinds
    }
    const walk = (rules: CSSRuleList, parent: string): void => {
      for (const rule of Array.from(rules)) {
        let next = parent
        if (rule instanceof CSSStyleRule) {
          const own = rule.selectorText
          next = parent
            ? own
                .split(',')
                .map((part) =>
                  part.includes('&')
                    ? part.replaceAll('&', `:is(${parent})`)
                    : `:is(${parent}) ${part.trim()}`,
                )
                .join(',')
            : own
          const kinds = fluidOf(rule.style)
          if (kinds.size > 0) fluidRules.push({ sel: next, kinds })
        }
        if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules, next)
      }
    }
    for (const sheet of Array.from(doc.styleSheets)) {
      try {
        walk(sheet.cssRules, '')
      } catch {
        // A cross-origin sheet is unreadable; its values are judged as computed.
      }
    }
    const fluidKinds = (el: Element): Set<string> => {
      const kinds = new Set<string>()
      for (const rule of fluidRules) {
        let hit = false
        try {
          hit = el.matches(rule.sel)
        } catch {
          // A selector this engine cannot parse cannot match.
        }
        if (hit) for (const k of rule.kinds) kinds.add(k)
      }
      if (el instanceof HTMLElement) for (const k of fluidOf(el.style)) kinds.add(k)
      return kinds
    }
    // `margin: auto` computes to whatever centres the box: not a spacing choice.
    const autoMargin = (el: Element, prop: string): boolean => {
      try {
        return String(el.computedStyleMap().get(prop)) === 'auto'
      } catch {
        return false
      }
    }
    const px = (v: string): number => {
      const n = Number.parseFloat(v)
      return Number.isFinite(n) ? n : 0
    }
    for (const el of Array.from(body.querySelectorAll('*'))) {
      const tag = el.tagName.toLowerCase()
      // Inside an <svg>, lengths are user units and fills are not CSS backgrounds.
      if (SKIP.has(tag) || (el instanceof SVGElement && tag !== 'svg')) continue
      const r = visibleRect(el)
      if (!r) continue
      if (result.elements.length >= input.maxElements) {
        result.truncated = true
        break
      }
      const cs = getComputedStyle(el)
      const text = clean(
        Array.from(el.childNodes)
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.textContent)
          .join(' '),
        10_000,
      ).length
      const fontSize = px(cs.fontSize)

      const fluid = fluidKinds(el)
      const spacing: SpacingSample[] = []
      const add = (kind: SpacingSample['kind'], value: string, auto = false): void => {
        if (auto || fluid.has(kind)) return
        const v = Math.round(px(value) * 100) / 100
        if (v > 0 && !spacing.some((s) => s.kind === kind && s.px === v))
          spacing.push({ kind, px: v })
      }
      add('padding', cs.paddingTop)
      add('padding', cs.paddingRight)
      add('padding', cs.paddingBottom)
      add('padding', cs.paddingLeft)
      add('margin', cs.marginTop, autoMargin(el, 'margin-top'))
      add('margin', cs.marginBottom, autoMargin(el, 'margin-bottom'))
      add('margin', cs.marginLeft, autoMargin(el, 'margin-left'))
      add('margin', cs.marginRight, autoMargin(el, 'margin-right'))
      if (cs.display.includes('flex') || cs.display.includes('grid')) {
        add('gap', cs.rowGap)
        add('gap', cs.columnGap)
      }

      const corners = [
        cs.borderTopLeftRadius,
        cs.borderTopRightRadius,
        cs.borderBottomRightRadius,
        cs.borderBottomLeftRadius,
      ]
      let radius = corners.some((c) => c.includes('%')) ? 0 : Math.max(...corners.map(px))
      if (radius >= Math.min(r.width, r.height) / 2 - 0.5) radius = 0 // a pill or a circle

      const own = rgba(cs.backgroundColor)
      let color: Rgb8 | null = null
      let solidColor = false
      let bg: Rgb8 | null = null
      if (text > 0) {
        bg = backgroundOf(el)
        const c = rgba(cs.color)
        solidColor = c[3] >= 1
        color = over(c, bg ?? [255, 255, 255])
      }

      let lineCh = 0
      let lines = 0
      if (ctx && text > 0 && BLOCK_TEXT.has(tag)) {
        ctx.font = cs.font || `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
        const ch = ctx.measureText('0').width
        const column = r.width - px(cs.paddingLeft) - px(cs.paddingRight)
        const lineHeight = px(cs.lineHeight) || fontSize * 1.2
        if (ch > 0) lineCh = Math.round(column / ch)
        lines = Math.round((r.height - px(cs.paddingTop) - px(cs.paddingBottom)) / lineHeight)
      }

      result.elements.push({
        selector: selectorOf(el),
        tag,
        box: boxOf(r),
        text,
        fontSize: Math.round(fontSize * 100) / 100,
        fluidFont: fluid.has('font'),
        bold: Number.parseInt(cs.fontWeight, 10) >= 700,
        color,
        solidColor,
        bg,
        ownBg: own[3] >= 1 ? [own[0], own[1], own[2]] : null,
        spacing,
        radius: Math.round(radius * 100) / 100,
        lineCh,
        lines,
        uppercase: cs.textTransform === 'uppercase',
      })
    }
  }

  if (input.outline) {
    for (const el of Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]'))) {
      if (!visibleRect(el)) continue
      const aria = Number.parseInt(el.getAttribute('aria-level') ?? '', 10)
      const native = /^h[1-6]$/i.test(el.tagName) ? Number(el.tagName.slice(1)) : 2
      result.headings.push({
        level: Number.isFinite(aria) ? aria : native,
        text: clean(el.textContent, 60),
        selector: selectorOf(el),
      })
    }
    const ROLES: Record<string, string> = {
      header: 'banner',
      nav: 'navigation',
      main: 'main',
      aside: 'complementary',
      footer: 'contentinfo',
      form: 'form',
      section: 'region',
      search: 'search',
    }
    const LANDMARKS =
      'header,nav,main,aside,footer,search,section[aria-label],section[aria-labelledby],' +
      'form[aria-label],form[aria-labelledby],[role="banner"],[role="navigation"],' +
      '[role="main"],[role="complementary"],[role="contentinfo"],[role="search"],[role="region"]'
    for (const el of Array.from(doc.querySelectorAll(LANDMARKS))) {
      const r = visibleRect(el)
      if (!r) continue
      const labelledby = el.getAttribute('aria-labelledby')
      const label =
        el.getAttribute('aria-label') ??
        (labelledby ? doc.getElementById(labelledby)?.textContent : '') ??
        ''
      result.landmarks.push({
        role: el.getAttribute('role') ?? ROLES[el.tagName.toLowerCase()] ?? 'region',
        label: clean(label, 30),
        selector: selectorOf(el),
        box: boxOf(r),
      })
    }
  }

  return result
}
