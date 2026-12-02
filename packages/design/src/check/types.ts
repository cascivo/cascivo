/** How serious a finding is. Any `error` makes `cascivo design check` exit 1. */
export type Level = 'error' | 'warn'

/** What a finding is about; each category is scored separately. */
export type Category = 'mobile' | 'a11y' | 'contrast' | 'tokens' | 'hierarchy'

/** One occurrence of a problem, before like findings are merged. */
export interface RawFinding {
  rule: string
  category: Category
  level: Level
  message: string
  fix: string
  selector?: string
}

/** One problem found on a rendered page, with every element it was found on. */
export interface Finding {
  /** Stable rule id, e.g. `contrast` or `token/spacing`. */
  rule: string
  /** The scored category the rule belongs to. */
  category: Category
  /** How serious the finding is. */
  level: Level
  /** What is wrong, in one sentence. */
  message: string
  /** What to change. Findings with the same rule and fix are merged into one. */
  fix: string
  /** CSS selector of the first offending element, when there is one. */
  selector?: string
  /** How many elements share this rule and fix. */
  count: number
  /** Every offending element's selector. */
  selectors: string[]
}

/** A page's score: 100 is nothing to fix. */
export interface Score {
  /** Weighted mean of the categories, 0-100. */
  total: number
  /** 0-100 per category. */
  categories: Record<Category, number>
}
