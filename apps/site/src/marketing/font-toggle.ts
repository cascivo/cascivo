import { effect } from '@cascivo/core'
import { persistedSignal } from '@cascivo/storage'

export const FONT_CHOICES = ['default', 'cascivo', 'sans', 'mono', 'serif', 'condensed'] as const
export type FontChoice = (typeof FONT_CHOICES)[number]

export function isFontChoice(value: unknown): value is FontChoice {
  return FONT_CHOICES.some((c) => c === value)
}

/**
 * The typeface the whole site is set in. Persisted (storage failures are swallowed by
 * persistedSignal). The key predates the choice list: v1 stored a boolean, so v2 migrates
 * `true` → 'sans' and anything else → 'default'; unknown stored values fall back to 'default'.
 */
export const siteFont = persistedSignal<FontChoice>('cascivo-font-sans', 'default', {
  version: 2,
  migrate: (old) => (old === true ? 'sans' : 'default'),
  parse: (raw) => (isFontChoice(raw) ? raw : 'default'),
})

type Family = Exclude<FontChoice, 'default' | 'cascivo'>

const sheets: Record<Family, () => Promise<unknown>> = {
  sans: () => import('./pages/cascivo-sans/font.css'),
  mono: () => import('./font-faces/mono.css'),
  serif: () => import('./font-faces/serif.css'),
  condensed: () => import('./font-faces/condensed.css'),
}
const families: Record<Family, string> = {
  sans: 'Cascivo Sans',
  mono: 'Cascivo Mono',
  serif: 'Cascivo Serif',
  condensed: 'Cascivo Condensed',
}
const loaded = new Set<Family>()

// Start the download as soon as the rules exist, not when layout first needs a glyph. Asking by
// family name keeps the hashed URL in the CSS alone.
async function loadFamily(family: Family): Promise<void> {
  await sheets[family]()
  // A failed font download is not retried: the browser keeps the failed face, and the fallback stays.
  await document.fonts?.load(`1em "${families[family]}"`).catch(() => {})
}

// @font-face rules are imported only for the chosen family, so visitors who never opt in
// download nothing extra.
function loadFaces(choice: Exclude<FontChoice, 'default'>): void {
  const wanted: Family[] = choice === 'cascivo' ? ['sans', 'mono', 'serif', 'condensed'] : [choice]
  for (const family of wanted) {
    if (loaded.has(family)) continue
    loaded.add(family)
    // Forget a failed sheet import so choosing the family again retries it.
    loadFamily(family).catch(() => loaded.delete(family))
  }
}

if (typeof document !== 'undefined') {
  effect(() => {
    const root = document.documentElement
    const choice = siteFont.value
    if (choice === 'default') {
      root.removeAttribute('data-font')
    } else {
      loadFaces(choice)
      root.setAttribute('data-font', choice === 'cascivo' ? 'cascivo' : `cascivo-${choice}`)
    }
  })
}
