// Query understanding shared by `search_components` (registry.ts) and `select_component`
// (select.ts), so both read a natural-language need the same way.

// Words that say nothing about which component is wanted. Without this list "after", "the" and
// "pick" decided rankings ("pick a date range" → LineChart).
export const STOPWORDS = new Set([
  'a',
  'about',
  'after',
  'all',
  'an',
  'and',
  'any',
  'are',
  'as',
  'at',
  'be',
  'before',
  'build',
  'by',
  'can',
  'component',
  'do',
  'for',
  'from',
  'get',
  'has',
  'have',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'let',
  'lets',
  'like',
  'make',
  'me',
  'my',
  'need',
  'of',
  'on',
  'one',
  'or',
  'our',
  'pick',
  'show',
  'so',
  'some',
  'that',
  'the',
  'their',
  'them',
  'then',
  'this',
  'to',
  'ui',
  'use',
  'user',
  'users',
  'using',
  'want',
  'we',
  'when',
  'where',
  'which',
  'with',
  'you',
  'your',
])

/** Crude plural folding, enough for "options"/"option" and "notifications"/"notification". */
function stem(word: string): string {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word
}

/** `DateRangePicker` / `date-range-picker` / prose → stemmed lowercase words. */
export function words(text: string): string[] {
  return (
    text
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .match(/[a-z0-9]+/g) ?? []
  ).map(stem)
}

/** The words of a query that say which component is wanted: stemmed, deduplicated, no stopwords. */
export function queryWords(query: string): string[] {
  return [...new Set(words(query).filter((w) => w.length >= 2 && !STOPWORDS.has(w)))]
}

/**
 * Phrases that name a component without using its name. Word matching alone cannot get these
 * right: "autocomplete search input" matched Search and OtpInput on "search" and "input", "choose
 * one option from a list" matched List, and "tooltip on hover" ranked HoverCard first on "hover".
 */
const INTENTS: readonly { label: string; pattern: RegExp; names: readonly string[] }[] = [
  {
    label: 'autocomplete',
    pattern: /\b(auto-?complete|auto-?suggest|type-?ahead)/,
    names: ['Combobox'],
  },
  {
    label: 'choose one',
    pattern: /\b(choose|pick|select)\s+(one|a single|exactly one|only one)\b|\bsingle choice\b/,
    names: ['Select', 'Radio'],
  },
  // cascivo has no theme-switch component: dark mode is a theme (get_guide theming), and the
  // control that flips it is a Toggle; BrightnessControl dims the night theme further.
  {
    label: 'dark mode',
    pattern: /\b(dark|light|night)\s+(mode|theme)\b|\btheme\s+(switch|toggle)/,
    names: ['Toggle', 'BrightnessControl'],
  },
  { label: 'hover', pattern: /\bhover(s|ing|ed)?\b/, names: ['Tooltip'] },
]

/** Display name → the intent label that named it, for every intent the query expresses. */
export function intentNames(query: string): Map<string, string> {
  const q = query.toLowerCase()
  const names = new Map<string, string>()
  for (const { label, pattern, names: targets } of INTENTS) {
    if (!pattern.test(q)) continue
    for (const name of targets) if (!names.has(name)) names.set(name, label)
  }
  return names
}
