/**
 * The site serves Cascivo Sans from `apps/site/public/fonts/cascivo-sans/` — copies of the
 * font build in `fonts/cascivo-sans/`. A rebuilt font with a stale site copy would serve old
 * files to everyone who downloads from /cascivo-sans, so the copies are byte-compared here.
 * Refresh them with `pnpm fonts:site:sync` (part of `pnpm regen`).
 *
 * Also covers the type tester's pure helpers, since apps/site has no unit-test runner in CI.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  FONT_FILES,
  axesLabel,
  bytesPerCodepoint,
  clampAxis,
  countCodepoints,
  downloadHref,
  fontFaceSnippet,
  formatKb,
  testerStyle,
} from '../../apps/site/src/marketing/pages/cascivo-sans/data.ts'
import {
  FAMILIES,
  familySnippet,
  hasItalic,
  MATH,
  MATH_SNIPPET,
  SERVED_FAMILIES,
} from '../../apps/site/src/marketing/pages/fonts/families.ts'
import { PRERENDER_ROUTES, ROUTE_HEAD } from '../../apps/site/src/marketing/route-head.ts'

const ROOT = join(import.meta.dirname, '../..')
const PUBLIC = join(ROOT, 'apps/site/public/fonts/cascivo-sans')
const FIX = 'run `pnpm fonts:site:sync`'

/** The unicode-range the font build wrote for a Symbols web file. */
function builtRange(file: string): string {
  const id = file.match(/^Cascivo([A-Z][a-z]+)/)?.[1]?.toLowerCase() ?? ''
  const ranges: unknown = JSON.parse(
    readFileSync(join(ROOT, `fonts/cascivo-${id}/fonts/web-ranges.json`), 'utf8'),
  )
  const range =
    typeof ranges === 'object' && ranges !== null
      ? (ranges as Record<string, unknown>)[file]
      : undefined
  assert.equal(typeof range, 'string', `${file} is not in web-ranges.json`)
  return String(range)
}

describe('site copy of Cascivo Sans', () => {
  it('every FONT_FILES entry is in public and byte-identical to its source', () => {
    for (const f of FONT_FILES) {
      const copy = join(PUBLIC, f.name)
      assert.ok(existsSync(copy), `${f.name} missing from the site — ${FIX}`)
      const same = readFileSync(copy).equals(readFileSync(join(ROOT, f.source)))
      assert.ok(same, `${f.name} differs from ${f.source} — ${FIX}`)
    }
  })

  it('public/fonts/cascivo-sans holds no extra files', () => {
    const names = existsSync(PUBLIC) ? readdirSync(PUBLIC).sort() : []
    assert.deepEqual(names, FONT_FILES.map((f) => f.name).sort(), FIX)
  })

  it('FONT_SIZES matches the source byte length for every file', async () => {
    // Imported lazily: the module is generated, and a missing one should fail this test only.
    const { FONT_SIZES } =
      await import('../../apps/site/src/marketing/pages/cascivo-sans/sizes.generated.ts')
    for (const f of FONT_FILES) {
      const bytes = readFileSync(join(ROOT, f.source)).length
      assert.equal(FONT_SIZES[f.name], bytes, `${f.name} size is stale — ${FIX}`)
    }
  })
})

describe('site copy of the family fonts', () => {
  for (const family of SERVED_FAMILIES) {
    it(`cascivo-${family.id} serves exactly its files, byte-identical to the build`, () => {
      const dir = join(ROOT, 'apps/site/public/fonts', `cascivo-${family.id}`)
      assert.deepEqual(
        existsSync(dir) ? readdirSync(dir).sort() : [],
        family.files.map((f) => f.name).sort(),
        FIX,
      )
      for (const f of family.files) {
        const same = readFileSync(join(dir, f.name)).equals(readFileSync(join(ROOT, f.source)))
        assert.ok(same, `${f.name} differs from ${f.source} — ${FIX}`)
      }
    })

    it(`cascivo-${family.id} sizes are current and the header picker's face is a web file`, async () => {
      const { FAMILY_SIZES } =
        await import('../../apps/site/src/marketing/pages/fonts/sizes.generated.ts')
      for (const f of family.files) {
        assert.equal(
          FAMILY_SIZES[`${family.id}/${f.name}`],
          readFileSync(join(ROOT, f.source)).length,
        )
      }
      const css = readFileSync(
        join(ROOT, `apps/site/src/marketing/font-faces/${family.id}.css`),
        'utf8',
      )
      const webs = family.files.filter((f) => f.kind === 'web')
      assert.ok(webs.length > 0)
      for (const web of webs) {
        assert.ok(css.includes(`/fonts/cascivo-${family.id}/${web.name}`), 'picker face drifted')
      }
      assert.equal(css.includes('font-style: italic'), hasItalic(family))
    })
  }

  it('a family with a built italic serves it as web and desktop files', () => {
    for (const family of FAMILIES) {
      const Name = family.name.replace('Cascivo ', '')
      const built = existsSync(
        join(ROOT, `fonts/cascivo-${family.id}/fonts/Cascivo${Name}-Italic[opsz,wght].ttf`),
      )
      assert.equal(hasItalic(family), built, `${family.name}: italic build and site disagree`)
      const kinds = family.files.filter((f) => f.name.includes('Italic')).map((f) => f.kind)
      assert.deepEqual(kinds, built ? ['web', 'web', 'web', 'desktop'] : [])
    }
  })

  it('every family page is routed, prerendered and has a head', () => {
    for (const route of ['/fonts', ...SERVED_FAMILIES.map((f) => f.route)]) {
      assert.ok(ROUTE_HEAD[route], `no ROUTE_HEAD for ${route}`)
      assert.ok(PRERENDER_ROUTES.includes(route.slice(1)), `${route} is not prerendered`)
      assert.ok(
        (ROUTE_HEAD[route]?.description ?? '').length <= 160,
        `${route} description too long`,
      )
    }
  })

  it('familySnippet points relative url()s at the web file', () => {
    for (const family of FAMILIES) {
      const snippet = familySnippet(family)
      for (const web of family.files.filter((f) => f.kind === 'web')) {
        assert.ok(snippet.includes(`url('${web.name}')`), `snippet lacks ${web.name}`)
      }
      assert.equal(snippet.includes('font-style: italic'), hasItalic(family))
    }
  })
})

describe('Cascivo Math', () => {
  it('is first in the stack its snippet and the site use: browsers read MATH from the first font', () => {
    const first = `'${MATH.name}', 'Cascivo Sans', math`
    assert.ok(MATH_SNIPPET.includes(`--cascivo-font-math: ${first};`))
    const css = readFileSync(join(ROOT, 'apps/site/src/marketing/pages/fonts/fonts.css'), 'utf8')
    assert.ok(css.includes(`font-family: ${first};`))
  })

  it('no @font-face gives it a unicode-range: without the space it is not the first font', () => {
    const face = readFileSync(join(ROOT, 'apps/site/src/marketing/font-faces/math.css'), 'utf8')
    const guide = readFileSync(join(ROOT, 'docs/USING-CASCIVO-MATH.md'), 'utf8')
    for (const css of [MATH_SNIPPET, face, guide]) {
      const rule = css.match(/@font-face \{[^}]*Cascivo Math[^}]*\}/)?.[0] ?? ''
      assert.match(rule, /CascivoMath\[opsz,wght\]\.woff2/)
      assert.doesNotMatch(rule, /unicode-range/)
    }
  })
})

describe('fonts CI', () => {
  // The fonts are built by Python, so ci.yml never sees them: a family left out of fonts.yml
  // can ship committed files that no longer match its source.
  const workflow = readFileSync(join(ROOT, '.github/workflows/fonts.yml'), 'utf8')
  const [triggers = '', jobs = ''] = workflow.split('\njobs:\n')
  const filters = triggers.split(/^ {2}push:$/m)

  for (const id of ['sans', 'mono', 'serif', 'condensed', 'math']) {
    it(`cascivo-${id} has a job and triggers it from its sources and site copy`, () => {
      assert.ok(jobs.includes(`\n  cascivo-${id}:\n`) || jobs.startsWith(`  cascivo-${id}:\n`))
      assert.equal(filters.length, 2)
      for (const filter of filters) {
        assert.ok(filter.includes(`'fonts/cascivo-${id}/**'`), 'source path filter')
        assert.ok(
          filter.includes(`'apps/site/public/fonts/cascivo-${id}/**'`),
          'site copy path filter',
        )
      }
    })
  }
})

describe('@font-face cache busting', () => {
  // /fonts/* is cached for a day under one URL: without a content hash in the url(), a visitor who
  // loaded round 2's Serif kept its slab-footed period after round 3 shipped round dots.
  const sheets = [
    'apps/site/src/marketing/pages/cascivo-sans/font.css',
    'apps/site/src/marketing/font-faces/formulas.css',
    ...SERVED_FAMILIES.map((f) => `apps/site/src/marketing/font-faces/${f.id}.css`),
  ]
  for (const sheet of sheets) {
    it(`${sheet} versions every url() with the served file's hash`, () => {
      const css = readFileSync(join(ROOT, sheet), 'utf8')
      const urls = [...css.matchAll(/url\('(\/fonts\/[^'?]+)(\?v=[0-9a-f]*)?'\)/g)]
      assert.ok(urls.length > 0, `${sheet} has no /fonts/ url()`)
      for (const [, file = '', query] of urls) {
        const hash = createHash('sha256')
          .update(readFileSync(join(ROOT, 'apps/site/public', file)))
          .digest('hex')
          .slice(0, 10)
        assert.equal(query, `?v=${hash}`, `${file} is not versioned with its content — ${FIX}`)
      }
    })
  }
})

describe('comparison data', () => {
  it('comparison.generated.ts equals fonts/cascivo-sans/comparison.json', async () => {
    const { COMPARISON } =
      await import('../../apps/site/src/marketing/pages/cascivo-sans/comparison.generated.ts')
    const json: unknown = JSON.parse(
      readFileSync(join(ROOT, 'fonts/cascivo-sans/comparison.json'), 'utf8'),
    )
    assert.deepEqual(JSON.parse(JSON.stringify(COMPARISON)), json, FIX)
  })

  it('formats sizes as KB with one decimal and bytes per codepoint as integers', () => {
    assert.equal(formatKb(21096), '20.6 KB')
    assert.equal(bytesPerCodepoint(21096, 211), 100)
  })

  it('counts the requested codepoint set', () => {
    assert.equal(countCodepoints('U+0041-0043,U+00A0'), 4)
  })

  it('names the axes and whether an italic file exists', async () => {
    const { COMPARISON } =
      await import('../../apps/site/src/marketing/pages/cascivo-sans/comparison.generated.ts')
    const label = (name: string) => {
      const font = COMPARISON.fonts.find((f) => f.name === name)
      assert.ok(font, name)
      return axesLabel(font)
    }
    assert.equal(label('Geist'), 'Weight · no italic')
    assert.equal(label('IBM Plex Sans'), 'Weight · italic file')
  })
})

describe('type tester helpers', () => {
  it('clampAxis rounds, clamps, and maps NaN to the initial value', () => {
    assert.equal(clampAxis('wght', 1200), 900)
    assert.equal(clampAxis('opsz', 7.6), 8)
    assert.equal(clampAxis('wght', 412.4), 412)
    assert.equal(clampAxis('size', Number.NaN), 40)
  })

  it('testerStyle clamps every axis and maps italic to font-style', () => {
    assert.deepEqual(testerStyle({ wght: 1000, opsz: 14, size: 40, italic: true }), {
      '--cs-wght': '900',
      '--cs-opsz': '14',
      '--cs-size': '40px',
      'font-style': 'italic',
    })
  })
})

describe('download list and snippet', () => {
  it('downloadHref uses the URL form the browser requests for url()', () => {
    // A literal comma, as Chromium sends for the @font-face url() — one spelling per file.
    assert.equal(
      downloadHref('CascivoSans-Latin[opsz,wght].woff2'),
      '/fonts/cascivo-sans/CascivoSans-Latin%5Bopsz,wght%5D.woff2',
    )
  })

  it('fontFaceSnippet points relative url()s at every web file, as the page tells adopters', () => {
    const snippet = fontFaceSnippet()
    for (const f of FONT_FILES.filter((file) => file.kind === 'web')) {
      assert.ok(snippet.includes(`url('${f.name}')`), `snippet lacks url('${f.name}')`)
    }
    assert.ok(!snippet.includes('/fonts/'), 'snippet must not hard-code a server path')
  })

  it('web files say which characters they have', () => {
    for (const f of [...FONT_FILES, ...FAMILIES.flatMap((family) => family.files)]) {
      if (f.kind !== 'web') continue
      const end = f.name.includes('-Latin')
        ? /Latin$/
        : f.name.includes('-Symbols')
          ? /symbols$/
          : /all scripts$/
      assert.match(f.label, end, f.name)
    }
  })

  it('each character comes from the smallest file that has it', () => {
    // CSS takes the last matching @font-face. The full file last, or without a range, would be
    // downloaded for every “ and —; the slice alone set "Łódź" in two typefaces.
    const readme = (id: string) => readFileSync(join(ROOT, `fonts/cascivo-${id}/README.md`), 'utf8')
    const sources: Record<string, string> = {
      'sans snippet': fontFaceSnippet(),
      'sans README': readme('sans'),
      'mono README': readme('mono'),
    }
    for (const family of FAMILIES) {
      sources[`${family.id} snippet`] = familySnippet(family)
      const sheet = `apps/site/src/marketing/font-faces/${family.id}.css`
      sources[sheet] = readFileSync(join(ROOT, sheet), 'utf8')
    }
    const sans = 'apps/site/src/marketing/pages/cascivo-sans/font.css'
    sources[sans] = readFileSync(join(ROOT, sans), 'utf8')

    const parse = (range: string) =>
      [...range.matchAll(/U\+([0-9a-f]+)(?:-([0-9a-f]+))?/gi)].map(([, from = '', to = from]) => [
        Number.parseInt(from, 16),
        Number.parseInt(to, 16),
      ])
    for (const [name, css] of Object.entries(sources)) {
      for (const style of ['normal', 'italic']) {
        const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)]
          .map(([, body = '']) => body)
          .filter((b) => /url\([^)]*Cascivo/.test(b) && b.includes(`font-style: ${style}`))
        if (faces.length === 0) continue
        const pick = (char: string): string | undefined =>
          faces.findLast((body) =>
            parse(body.match(/unicode-range:([^;]*)/)?.[1] ?? 'U+0-10FFFF').some(
              ([from = 0, to = 0]) =>
                (char.codePointAt(0) ?? 0) >= from && (char.codePointAt(0) ?? 0) <= to,
            ),
          )
        // what Cascivo draws but the Latin slice lacks came from a system font until round 25
        for (const char of '∞≈‰№⅔₂★✗⇒●') {
          assert.match(pick(char) ?? '', /-Symbols\[/, `${name} ${style}: ${char}`)
        }
        const symbols = faces.find((body) => body.includes('-Symbols['))
        const file = symbols?.match(/([^/']+-Symbols\[opsz,wght\]\.woff2)/)?.[1] ?? ''
        assert.deepEqual(
          parse(symbols?.match(/unicode-range:([^;]*)/)?.[1] ?? ''),
          parse(builtRange(file)),
          `${name} ${style}: the range is not the built file's — ${FIX}`,
        )
        for (const char of 'aé“—…€œ™→−✓') {
          assert.match(pick(char) ?? '', /-Latin\[/, `${name} ${style}: ${char}`)
        }
        for (const char of 'łşŐəΩжệ₽ﬁǎḥ') {
          assert.match(pick(char) ?? '', /woff2/, `${name} ${style}: ${char}`)
          assert.doesNotMatch(pick(char) ?? '', /-(Latin|Symbols)\[/, `${name} ${style}: ${char}`)
        }
      }
    }
  })
})

describe('/cascivo-sans head', () => {
  it('meta description fits a search snippet (≤ 160 characters)', () => {
    const description = ROUTE_HEAD['/cascivo-sans']?.description ?? ''
    assert.ok(description.length > 0, 'no description for /cascivo-sans')
    assert.ok(description.length <= 160, `description is ${description.length} characters`)
  })
})
