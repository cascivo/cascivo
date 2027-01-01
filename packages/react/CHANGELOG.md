# @cascivo/react

## 1.17.0

### Minor Changes

- 75409ba: `--cascivo-font-math` sets the font of formulas, `math` (the browser's own) by default. `Prose` sets `<math>` in it, at the weight of the text around it.

### Patch Changes

- @cascivo/core@1.17.0
- @cascivo/i18n@1.17.0

## 1.16.0

### Patch Changes

- 98e1d78: Add an Agent Skills metadata and progressive-disclosure gate, derive theme lists and counts from the canonical 15-theme set, and use the shared development warning in CodeSnippet. Make charts tests build their workspace dependencies and align synthetic pointer-capture stubs with jsdom 31 so the core and component drag suites run reliably.
- Updated dependencies [98e1d78]
  - @cascivo/themes@1.2.1
  - @cascivo/core@1.16.0
  - @cascivo/i18n@1.16.0

## 1.15.1

### Patch Changes

- bb9a80e: Dependencies moved to their latest stable versions (ESLint 10.17, typescript-eslint 8.76, signals-core 1.15 and in-range updates).
  - @cascivo/core@1.15.1
  - @cascivo/i18n@1.15.1

## 1.15.0

### Minor Changes

- 6f709df: Graphite theme (#377). New `graphite` and `graphite-dark` themes (`data-theme="graphite"` /
  `"graphite-dark"`): graphite surfaces, Inter, pill controls, a working-blue accent, neutral
  ink primary, and one lime spark. The spark is a new semantic token every theme defines,
  `--cascivo-color-spark` (plus `-fg` and `-edge`), equal to the accent outside graphite. It is
  read only by the new `Status status="new"` unread dot and the new `accent` variant of
  `Button` and `IconButton`. Both also gain a `glass` variant for floating chrome. The CLI and
  MCP theme lists accept the two new names.

### Patch Changes

- Updated dependencies [6f709df]
  - @cascivo/themes@1.2.0
  - @cascivo/core@1.15.0
  - @cascivo/i18n@1.15.0

## 1.14.0

### Minor Changes

- 8afc626: Component API consistency (additive):

  - Modal, Sheet, HeaderPanel and AlertDialog accept `onOpenChange(open)` alongside their existing `onClose` / `onConfirm` / `onCancel`.
  - `defaultValue` for Editable, OtpInput, RatingGroup, ReorderList, SegmentedControl, TagsInput and WheelPicker; `defaultChecked` for Swap (matching Toggle).
  - Alert and Toast accept the canonical `Tone` vocabulary (`destructive` still works); Toast gains an `info` look. ProgressBar and InlineLoading `status` accept the `Progress` vocabulary (legacy values still work).
  - PasswordInput, Editable, OtpInput, LogViewer and Popover no longer write controlled props into signals during render.
  - Calendar, DateRangePicker and NumberInput reuse cached `Intl` formatters instead of building new ones every render; NumberInput now formats in the active cascivo locale.

- 8afc626: New `isDev()` and `devWarn(message)` in `@cascivo/core` (and `@cascivo/core/pure`): the guard
  reads `process.env.NODE_ENV` literally, so webpack 5 and esbuild fold it like Vite does and
  production bundles no longer ship the dev warnings of `Field`, `DataTable`, `CodeSnippet` and
  `ThemeProvider`. `@cascivo/i18n` warns once per unknown key in `translateKey()` and once when
  `t()` receives an undefined message (a version-skewed install), in development only.

  `DataTable` dev-warns above 1000 rows with neither `pagination` nor `virtualized`; its
  virtualized `aria-rowindex`/`aria-rowcount` now count the header rows; `labels.selectRow`
  also takes `(row) => string` to name each row checkbox. Body-row checkboxes no longer
  animate, which halves select-all on large tables.

  `Combobox` and `MultiSelect` render their options only while open (5k options: 20k DOM nodes
  and a 191ms mount while closed); the listbox stays mounted as the `aria-controls` target.
  `Combobox` now scrolls the listbox instead of the popup, which clears axe
  `scrollable-region-focusable`.

  `CommandMenu` scores and sorts only when the query changes, not on every ArrowDown.
  `formatDate(value, options, locale?)` takes an explicit locale (cached per locale and
  options); `Calendar` and `DateRangePicker` use it instead of their own formatter caches.

### Patch Changes

- 8afc626: Keyboard and a11y fixes. `Menu` focuses its first enabled item once the popover is open, opens on ArrowDown from the trigger and returns focus to the trigger on close. Nested `TreeView` items no longer pass keydown to their ancestors (ArrowDown from a deep item, Enter on a leaf). `AlertDialog` is a modal `<dialog>` (`showModal()`): Tab stays inside, the page behind is inert, Escape stays blocked and focus returns to the opener; the props API is unchanged. A keyboard open of `DatePicker` focuses the selected day, else today. `DateRangePicker` leaves layout while closed, becomes a full-width sheet below 40rem with its months stacked, names its dialog and wires `aria-controls`. `Menubar` moves between menus with ArrowLeft/ArrowRight. `Tooltip` and `HoverCard` write `position-visibility: anchor-visible` with the deprecated `anchors-visible` as fallback.
- Updated dependencies [8afc626]
- Updated dependencies [8afc626]
- Updated dependencies [8afc626]
- Updated dependencies [8afc626]
  - @cascivo/themes@1.1.1
  - @cascivo/i18n@1.14.0
  - @cascivo/core@1.14.0

## 1.13.0

### Minor Changes

- ecd08b1: Night theme and alerts. New `night` theme (`data-theme="night"`, `data-dim` 100 to 40) for dark-adapted control rooms, with a `BrightnessControl` and `<cv-theme>` range support, plus the alert components (`AlertList`, `AlertCounter`). Tokens, the `cv-*` contract, the token catalog used by the ESLint plugin, email theme output and the MCP context pick up the new theme and components.

### Patch Changes

- Updated dependencies [ecd08b1]
- Updated dependencies [bf7693e]
  - @cascivo/themes@1.1.0
  - @cascivo/i18n@1.13.0
  - @cascivo/core@1.13.0

## 1.12.1

### Patch Changes

- b6ee70b: `SkipNavLink` and the `ShellHeader` menu button are at least 44px on a coarse pointer
  (`--cascivo-target-min-coarse`). They were 35px and 40px, under the WCAG 2.2 target size.
  `cascivo design init` takes `--composition`, and `design plan` says its slots fix content order,
  not layout.
- f6d8cc6: The `CodeSnippet` copy button is at least 44px on a coarse pointer (it was 28px).
  `cascivo design check` no longer reports an uppercase label or caption as running text under
  `hierarchy/body-text`.
  - @cascivo/core@1.12.1
  - @cascivo/i18n@1.12.1

## 1.12.0

### Minor Changes

- eaefb56: Components now render the unhashed contract class names from `@cascivo/css` (`cv-button-button`, `cv-button-label`) instead of build hashes (`_button_1r5fv_83`). Rules, nesting and specificity are unchanged, so nothing looks different. Hashed names were never API; if you targeted one, use the `cv-*` class listed in `@cascivo/css/contract.json` or a `data-cascivo-*` style hook.

### Patch Changes

- Updated dependencies [eaefb56]
  - @cascivo/core@1.12.0
  - @cascivo/i18n@1.12.0

## 1.11.0

### Patch Changes

- 3668351: `transition(machine, state, event)`: the transition rule `useMachine` runs, as a pure function.
  `createMachine` and `transition` are now also on `@cascivo/core/pure`, for framework-free code.

  `Menu` trigger and items meet the 44px coarse-pointer target; on coarse pointers below `30rem`
  the `DatePicker` calendar opens as a bottom sheet instead of overflowing the viewport.

- Updated dependencies [3668351]
- Updated dependencies [9302aa3]
  - @cascivo/core@1.11.0
  - @cascivo/i18n@1.11.0

## 1.10.0

### Minor Changes

- 1af31ab: `TabsList`, `TabsTrigger`, `TabsContent`, `AccordionItem`, `AccordionTrigger` and
  `AccordionContent` now throw a guidance error when rendered outside their root instead of
  silently rendering nothing. Astro renders every `.astro` child separately, so React context cannot
  reach a compound part there; the message says to compose the parts in one `.tsx` island and hydrate
  that island, matching `PopoverTrigger` and `MenuTrigger`.
- 1af31ab: The theme runtime is now safe under SSR, hydration and soft navigation.

  - **Behaviour change:** during SSR and the hydration render, `useTheme()` returns the constant
    `'light'`. It moves to the persisted or controlled value in the render right after hydration
    (as `next-themes` does). Before, it returned the persisted client value during hydration, so
    any page whose visitor had picked another theme failed hydration with React #418. The
    `data-theme` attribute is still right on first paint, because `themePreloadScript()` and the
    controlled `ThemeProvider` script set it. This is a regression for controlled SSR: a Next.js
    `<ThemeProvider value="dark">` with a component that prints `useTheme()[0]` now renders `light`
    until hydration. Express theme-dependent visuals in CSS (`[data-theme='dark'] &`).
  - On the server, `ThemeProvider` no longer writes the module theme store, so a `value` from one
    request no longer leaks into the next.
  - `themePreloadScript({ reapplyOn })` re-runs the script on the named document events. Pass
    `'astro:after-swap'` so Astro's `<ClientRouter>` keeps the theme across soft navigations.
    Without the option the script is byte-identical to before.
  - `themePreloadScript` is also exported from `@cascivo/core/pure`.
  - `useToast().toast()` called during a server render is now a no-op instead of queueing a toast
    for the next visitor.

### Patch Changes

- 1af31ab: Server-rendered islands now render styled under a plain Astro config. Astro externalizes npm
  dependencies in its server build, so it never walked the CSS imports of these packages; they now
  carry the `astro-component` keyword, which makes Astro inline them. `vite.resolve.noExternal` is
  no longer required.
- 1af31ab: An open `Modal` or popover now survives being re-inserted into the document. Astro's
  `transition:persist` in browsers without `Element.moveBefore` (Safari, Firefox) re-inserts the
  persisted island by moving an ancestor. That dropped an open modal out of the top layer while it
  still counted as open, so Escape and the backdrop did nothing, and it hid an open popover without a
  `toggle` event. While open, `Modal` and `usePopover` (Popover, HoverCard, Menu and the other
  components built on it) now watch for re-insertion and show the overlay again, without firing
  `close` or `onClose`. Closed overlays do not watch.
- 1af31ab: Every component stylesheet now opens with the canonical `@layer` order statement. A sheet that
  started `@layer cascivo.component{…}` fixed the layer order by being loaded first, so a page
  that loaded it before the tokens (Astro dev with an MDX layout) ended up with `cascivo.component`
  below `cascivo.reset`. Identical statements are idempotent, so nothing changes where the order was
  already declared; the cost is about 120 bytes per file before gzip.
- Updated dependencies [33732bc]
- Updated dependencies [1af31ab]
  - @cascivo/i18n@1.10.0
  - @cascivo/core@1.10.0

## 1.9.0

### Minor Changes

- dafb2cc: `DashboardLayout`, `AuthLayout` and `SettingsLayout` are exported from `@cascivo/react`, with their props types. They were copy-paste only, which kept the registry blocks built on them (`empty-dashboard`, `login-page`, `settings-form-page`) out of every app scaffolded on the prebuilt package.

### Patch Changes

- dafb2cc: Accessibility fixes found by the workbench's axe sweep:

  - **Themes:** the static `--cascivo-color-text-on-destructive` / `--cascivo-color-text-on-accent` fallbacks of dark (destructive), midnight (both) and pastel (accent) were white on a light fill, below 3:1. Browsers without `contrast-color()` painted them; they are now dark ink, which is also what `contrast-color()` picks. A new check holds every theme's fallback to AA on its fill.
  - **Tokens:** `--cascivo-link-color` is declared on `[data-theme]` as well as `:root`, so a Link inside a scoped theme uses that theme's accent instead of the root theme's (3.67:1 on dark).
  - **Calendar:** each day is a `<button role="gridcell">` inside a presentational `<td>`, so `aria-selected` stays on the focused element and on a role ARIA allows it on. Tests that queried days by role `button` query `gridcell`.

- dafb2cc: `Alert` body text keeps the theme's text colour on every variant. The tinted variants used to
  set the whole alert's colour to their on-fill ink, which is meant for text on the solid status
  colour, not on the pale tint, and read poorly in several themes. The icon and title keep their
  status colour.
- dafb2cc: `@cascivo/react/styles.css` no longer ships CSS comments: 60.0 → 48.3 KB gzip (398 → 366 KB raw), with no rule changed. The token and theme sources it inlines carried 10.5 KB gzip of explanatory prose, and every component sheet still had a bundler marker. Apps that import components through a bundler were never affected; this is the single-file `<link>` / CDN path.
- dafb2cc: Contrast fixes from a workbench axe sweep across all twelve themes: 101 findings in 7 themes before, 0 of 3060 checks after. Lightness only; hue and chroma are unchanged.

  - **Text on a fill:** pastel `--cascivo-color-primary-fg`, `--cascivo-color-accent-foreground` and `--cascivo-color-info-content`, midnight `--cascivo-color-accent-foreground` were white on a light fill (2.9–3.2:1); now dark ink. Primary buttons and info Badges in pastel, and Calendar's selected day in midnight, were the visible cases.
  - **Secondary text:** `--cascivo-color-foreground-muted` (and `--cascivo-color-text-subtle`, which points at it) darkened in pastel and minimal, so card, table, alert and form help text clears AA on every surface.
  - **Status ink:** `--cascivo-color-success-foreground` darkened in arcade, brutalist and flat (Badge, Alert titles); `--cascivo-color-destructive` darkened in pastel and lightened in cyberpunk, since 47 component rules use it as text.
  - **Code syntax:** `--cascivo-editor-syntax-keyword` and `-tag`, and CodeSnippet's keyword colour, read `--cascivo-color-accent-text` instead of the raw accent, which in warm, brutalist and pastel is a fill hue (1.4–2.9:1 as text).

  `accent-text-contrast` now holds every one of these token pairs to AA in every theme.

  `@cascivo/email`'s generated palettes follow the theme values.

- Updated dependencies [dafb2cc]
- Updated dependencies [dafb2cc]
  - @cascivo/themes@1.0.3
  - @cascivo/core@1.9.0
  - @cascivo/i18n@1.9.0

## 1.8.0

### Patch Changes

- @cascivo/core@1.8.0
- @cascivo/i18n@1.8.0

## 1.7.0

### Minor Changes

- db3f056: AI agent progress components. `ChainOfThought` lists the steps an agent takes. Each step has a
  status from the shared `Progress` vocabulary (`pending | active | complete | error`, the same
  one Timeline and Steps use), which is spoken as text after the title, and can have
  collapsible detail. The list is `aria-busy` while a step is active. `ToolCall` is a card for
  one tool invocation. It shows the tool name and a status badge for the AI SDK lifecycle
  (`pending`, `running`, `awaiting-approval`, `complete`, `error`, `denied`), and puts the input
  and output in a native disclosure that opens itself on error. It has an always-visible
  `actions` slot for approval. Both server-render with no client JS. New
  `builtin.chainOfThought` and `builtin.toolCall` messages (en, de).
  `@cascivo/eslint-plugin`'s vocabulary maps `ThoughtChain`, `AgentSteps`, `Tool` and
  `FunctionCall` to them.
- db3f056: AI components for work in progress. `AiStatus` names what an AI is doing (thinking,
  generating, done, failed, stopped), with a shimmering label and an optional Stop button. It
  announces each phase change once and never announces streamed tokens. `ShimmerText` is the
  "Thinking…" text sweep. `TypingIndicator` is the three-dot placeholder for a reply. `Reasoning`
  is a native `<details>` panel that opens and shimmers while the model reasons, then closes and
  reads "Thought for N seconds". `AiBadge` is the "AI" provenance marker, with an optional
  toggletip explanation. `Skeleton` gains `ai`, which gives a placeholder the AI tint (Carbon's AI
  skeleton). New semantic tokens `--cascivo-color-ai`, `-ai-subtle`, `-ai-border` and `-ai-sheen`
  are derived from each theme's own colours, so every theme gets them. New keyframe
  `cascivo-text-shimmer`. New `builtin.aiStatus`, `builtin.reasoning`, `builtin.aiBadge` and
  `builtin.typingIndicator` messages (en, de). Every loop stops under
  `prefers-reduced-motion`. `@cascivo/eslint-plugin`'s vocabulary maps the foreign names `AILabel`,
  `AISkeleton`, `TextShimmer`, `ThinkingBar` and `TypingDots` to them.
- db3f056: AI conversation layer.

  - **`announce(message, { politeness, batchId })`** (`@cascivo/core`, re-exported from
    `@cascivo/react`) speaks to screen-reader users through one shared live region. A
    `batchId` collapses a burst of announcements into the last one. It is SSR-safe.
  - **New registry components:**
    - `MessageActions`: copy, good/bad as `aria-pressed` toggle buttons that announce
      "Thanks for your feedback", and regenerate.
    - `PromptSuggestions`: starter prompts as pill buttons, with `onSelect(prompt)`.
    - `ContextMeter`: a `role="meter"` showing tokens used out of a context window. It warns
      at 80% and turns destructive at 95%.
  - **`StreamingText` and `Terminal` are now registry components**, also in `@cascivo/react`.
    `@cascivo/ai` re-exports the same implementations.
  - **`Terminal` changes:**
    - It is no longer a live region. The full script is visually hidden text from the first
      render, so screen readers are no longer fed per-character fragments.
    - It follows the editor tokens, so it matches the theme. Set `--cascivo-terminal-bg` /
      `-fg` for an always-dark look.
    - `loop` now really replays. It used to stop on an empty first line.
  - **`AiChat` changes:**
    - Its log is no longer a live region, so a streamed reply is not read out token by token;
      the finished reply is announced once.
    - It shows a `TypingIndicator` until the first token arrives.
    - A new optional `onStop` shows an `AiStatus` with a Stop button.
  - **Deprecation:** `AiLabel` is deprecated in favour of `AiStatus` (since 1.7.0, removed in
    2.0.0).
  - **Messages:** new `builtin.messageActions`, `builtin.promptSuggestions`,
    `builtin.contextMeter` and `builtin.terminal` messages (en, de).

- db3f056: AI presence and provenance.

  - **AI presence:** `Card` and `Modal` take `ai` (`true` or `'generating'`). `Input` and
    `Textarea` take `ai`. `true` gives an AI-tinted edge and a soft aura. `'generating'` adds a
    pulsing inner glow, which stops under reduced motion. The treatment is visual only, so pair
    it with `AiBadge`.
  - **`AiBadge` revert:** new `edited` and `onRevert` props. Once a person edits AI output, the
    mark becomes a "Revert to AI suggestion" button, or disappears when there is no way back.
    `AiBadge` is now `clientJs: 'enhancement'`.
  - **New components:** `AiDisclaimer` is the quiet "AI-generated content may be incorrect"
    note. `Sources` is a collapsible, numbered "Used N sources" list. `InlineCitation` is a
    numbered citation marker that previews its source in a HoverCard.
  - **Safe links:** both components treat model-supplied URLs as untrusted. Only absolute http(s)
    URLs become links, and the new `sourceHref()` export applies the same rule to your own
    markup.
  - **Messages:** new `builtin.sources`, `builtin.inlineCitation` and `builtin.aiDisclaimer`
    messages, plus `builtin.aiBadge.revert` (en, de).

- 57dc995: `ShareMenu`: a Share button opening each network's own compose link for Bluesky, Mastodon,
  Threads, LinkedIn and X. It also offers copy link, and the system share sheet where the browser
  has one. No account, token or third-party script is involved. The panel is a native popover opened by
  `popovertarget`, so the links work before hydration. On a phone it is a bottom sheet; wider, it
  is anchored to the trigger and flips to stay on screen. Mastodon asks for the reader's server
  and remembers it. `shareIntentUrl(network, { url, text, server })` builds the same links for
  your own markup. New `builtin.shareMenu` messages (en, de).

### Patch Changes

- db3f056: Fixed `DataTable` column and filter menus, which kept a layout box while closed. Their class
  set `display: flex` on `PopoverContent`'s popover element, and that beats the browser rule
  that hides a closed popover. `popover:check` now also follows classes passed to popover-root
  components (`PopoverContent`, `HoverCardContent`), so this cannot come back unseen.
- db3f056: `@cascivo/react` is built with vite-plus 1.0. Its `dist/index.d.ts` now marks each declaration `export` where it is
  written, instead of listing all of them in one trailing `export { … }`. The exported names and
  their types are unchanged. Long component signatures, such as `DataTable`'s, now put one
  parameter on each line so the file stays easy to grep.

  The other packages listed here ship only a README change: the vite-plus 1.0 formatter removes
  a blank line in the header block.

- Updated dependencies [db3f056]
- Updated dependencies [db3f056]
- Updated dependencies [db3f056]
- Updated dependencies [db3f056]
- Updated dependencies [57dc995]
- Updated dependencies [db3f056]
  - @cascivo/i18n@1.7.0
  - @cascivo/core@1.7.0
  - @cascivo/themes@1.0.2

## 1.6.0

### Patch Changes

- 9ffc904: `ProgressCircle`'s track is `--cascivo-color-surface-2`, matching `Progress`, instead of
  `--cascivo-color-border`, which drew a near-black ring in the hard-edged themes.
- Updated dependencies [9ffc904]
  - @cascivo/themes@1.0.1
  - @cascivo/core@1.6.0
  - @cascivo/i18n@1.6.0

## 1.5.0

### Patch Changes

- @cascivo/core@1.5.0
- @cascivo/i18n@1.5.0

## 1.4.0

### Minor Changes

- b2a3d94: New `useSignalState(initial)` — local state as `[signal, setter]`, the React Compiler-safe way
  to hold state in your own components:

  ```tsx
  const [count, setCount] = useSignalState(0)
  // render: count.value · handlers: setCount(next) or setCount((n) => n + 1)
  ```

  Assigning `count.value = …` to a signal a hook returned fails the React Compiler build and is
  reported by `react-hooks/immutability`; calling the setter is neither, so this form compiles,
  stays reactive and lets you keep that lint rule on (checked by `pnpm compiler:check`). The
  setter is stable for the component's life, and the hook subscribes the component itself. Also
  exported from `@cascivo/react`. The docs, `llms.txt` and the AI rules now teach this form;
  existing `.value` assignments keep working at runtime.

### Patch Changes

- 15caa11: `OtpInput`'s cells shrink to share a narrow container instead of overflowing it. Each cell
  was a fixed 2.75rem, so six cells and their gaps (304px) overflowed a padded card on a 320px
  screen. They keep that size wherever it fits.
- Updated dependencies [15caa11]
- Updated dependencies [b2a3d94]
  - @cascivo/core@1.4.0
  - @cascivo/i18n@1.4.0

## 1.3.1

### Patch Changes

- 265e976: Fix SSR'd Astro islands rendering unstyled, and the same latent bug in every Vite-based SSR
  framework.

  Export conditions match in declaration order, and these packages listed their CSS-free
  `node` twin ahead of `import`. A Vite-based SSR framework (Astro, Nuxt, SvelteKit) resolves
  with `node` active and `react-server` inactive, so its **server** module graph got the
  CSS-free build — and a framework that collects a page's CSS by walking that graph emits
  none. That is why Astro's `client:load` / `client:visible` islands rendered with hashed
  class names and no matching rules for two majors, while `client:only` (client graph only)
  worked, and why it read as an upstream Astro bug.

  A `module` condition now sits ahead of `node`. Bundlers match it and get the CSS-bearing
  build; Node's ESM resolver does not implement `module`, so bare Node still falls through to
  the twin and the `ERR_UNKNOWN_FILE_EXTENSION` guarantee that twin exists for is unchanged.

  This is **necessary but not sufficient** for Astro. Vite also externalizes `node_modules`
  packages in its server build, so an adopter installing from npm additionally needs
  `vite.resolve.noExternal: [/^@cascivo\//]` in `astro.config.mjs` (note `resolve.`, not
  `ssr.` — Astro's prerender environment does not read `ssr.*`). With both in place every
  client directive server-renders and styles correctly, verified against packed tarballs
  outside the monorepo. `cascivo create --framework astro` emits that config wired up.

  `pnpm css-contract:check` enforces the condition ordering across every package shipping a
  `node` twin, and `apps/examples/astro-islands` now fails on regression rather than
  reporting and exiting 0 — though note that fixture uses a `workspace:*` link and so covers
  only the export-condition half.

  - @cascivo/core@1.3.1
  - @cascivo/i18n@1.3.1

## 1.3.0

### Patch Changes

- @cascivo/core@1.3.0
- @cascivo/i18n@1.3.0

## 1.2.0

### Minor Changes

- 00c1a9e: Enforce the styling contract: a `--cascivo-*` token or `data-cascivo-*` hook that does not
  exist is now reported instead of silently doing nothing.

  CSS drops an unknown custom property without a word, and a selector that matches nothing is
  not an error either — so a misspelled token had no diagnostic anywhere in the toolchain. It
  found `--cascivo-button-bg`, taught as the worked example of the override ladder's first rung
  in four guides and defined by no stylesheet in the repo.

  - **`@cascivo/eslint-plugin`** adds `cascivo/token-values`, which reports an unknown
    `--cascivo-*` custom property in a JSX `style` prop (through the `as CSSProperties` cast
    React forces) and names the token that exists, including when the words are in the wrong
    order (`--cascivo-text-color` → `--cascivo-color-text`).
  - **`@cascivo/eslint-config`** enables it at `warn` as `cascivoTokenValues`.
  - **`@cascivo/tokens`** publishes `./style-contract` and `./style-contract.json`:
    `CascivoComponentToken`, `CascivoAnyToken`, `CascivoStyleHook`, and `CascivoTokenStyle` for
    `satisfies`-checking an inline style before the cast erases the name.
  - **`cascivo`** adds the `unknown-token` and `unknown-style-hook` audit rules at error level,
    covering CSS files as well as TSX.

  All four read one generated name set, so they cannot disagree with each other or with the
  shipped CSS.

  **Button gains the per-variant background tokens the docs had been promising.**
  `--cascivo-button-{primary,secondary,ghost,destructive}-bg`, plus `-bg-hover` for each and
  `-bg-active` for primary, each falling back to the semantic default it replaced — so nothing
  changes until you set one. This is the rung-1 lever for restyling one button family without
  moving `--cascivo-color-primary` under every other primary surface in the subtree. The
  foreground deliberately stays on the semantic tier: a background light enough to need dark
  text still needs `--cascivo-color-primary-fg` set alongside it.

### Patch Changes

- a8292df: Act on the 2026-08-31 deploy-console experience report — a collapsible rail that
  was broken end to end, plus fourteen smaller API and docs fixes.

  **The rail.** `AppShell` and `SideNav` fought over the nav column and `AppShell`
  won. `AppShell` pinned its inner wrapper to `--cascivo-shell-aside-inline-size` and
  stretched the nav back out with `flex: 1 1 auto`, so collapsing to the rail shrank
  the items to icons and left the column at its full width — measured 288px → 288px.
  `AppShellProps`' own docblock promised the two "compose on different axes and never
  fight". The column now follows the nav's `data-state` via `:has()`, full-hide still
  takes precedence over the rail width, and the composition is asserted in a real
  browser by `computed:check`.

  Two defects rode on top of it. Controlling `SideNav.collapsed` — the only workaround
  while the rail was broken — emitted `Cannot update a component while rendering a
different component` on every collapse, with signals or with `useState`, because the
  prop was mirrored into a signal during render. The rail state is read only during
  render, so it now reads the prop directly and the write is gone. And group headings
  kept painting on the 4rem rail, clipped mid-word; they are now hidden there (still
  in the a11y tree) and legible again on hover-expand.

  `SideNav.header` and `SideNav.footer` accept `({ collapsed }) => node`, so a team
  switcher or a "New project" button can shrink to a rail icon — the thing that forced
  the controlled-collapse workaround in the first place.

  **Diagnosability.** The published bundles keep function and class names, so React
  names cascivo components in its warnings instead of `x`. 88.5 KB → 90.5 KB gzip
  across the whole react tree.

  **Linting.** `@cascivo/eslint-config` now ships an oxlint fragment at
  `@cascivo/eslint-config/oxlintrc.json`. `pnpm create vite --template react-ts`
  scaffolds oxlint, not ESLint, and it reports the mandatory `signal.value = next`
  idiom as `react(immutability)` — the documented remedy was ESLint-only and did not
  apply to the most common way to start a project.

  **API.**

  - `FlexItem` (`size`, `basis`, `truncate`) — the counterpart to `GridItem`. Every raw
    `style={}` escape in the reported app was a missing flex item prop.
  - `DataListItem` is a component. The pair shape is now `DataListEntry`;
    `DataListItem` stays as a deprecated type alias so existing annotations compile.
  - `LogLine.timestamp` renders in its own dimmed, column-aligned gutter, excluded from
    the built-in search and from the copy button. Formatting a clock into `text` made
    `08:59` match every line.
  - `SegmentedControl` accepts `ariaLabel` / `label`, like the rest of the catalog.
  - `AreaChart`/`LineChart` thread the `x` accessor's return type into `format`, so a
    `Date` series gets `format: (value: Date) => string` with no `instanceof` guard.
  - `@cascivo/icons` exports the familiar names from other sets — `Rocket`,
    `LayoutDashboard`, `MagnifyingGlass`, `Gear`, `Bolt` and ~35 more — as real
    exports, minus the five that would collide with a component, chart or icon.
  - `cascivo init` / `cascivo add` pin exact versions, in each package manager's own
    spelling of the flag.

  **Docs.** `Search.ariaLabel` no longer claims `label` is visible (on `Search` both
  names are invisible; they differ in mechanism). Every framed chart documents that
  `height` tracks its container. `@cascivo/react`'s `.d.ts` carries `@cascivo/core`'s
  docblocks for the 56 names it re-exports, so it stays grep-complete on the path where
  `node_modules/@cascivo/core` does not exist. The react↔icons collision list is
  generated into `RECIPE-DASHBOARD.md` and enforced. Getting-started opens with the
  docspack index rather than a 2,000-line linear read.

  - @cascivo/core@1.2.0
  - @cascivo/i18n@1.2.0

## 1.1.0

### Minor Changes

- 2050fe5: `ColorPicker`'s picking area returned a colour different from the one under the pointer. All
  existing props keep their shape.

  **The area computed in HSL against an HSV gradient.** The CSS paints the classic
  `linear-gradient(to top, #000, transparent)` over `linear-gradient(to right, #fff,
transparent)` on a pure-hue ground — saturation on x, _value_ on y. Every calculation used
  HSL: the pointer mapped y to lightness, and the thumb was positioned at `100 - hsl.l`. So
  clicking the visibly pure hue at the top-right returned `hsl(h, 100%, 100%)`, which is
  `#ffffff` for every hue, and the thumb for `#ff0000` sat halfway down the square rather than
  on the colour it names. The maths is now HSV throughout and matches what the area draws.

  **HSVA is the stored state.** Hex is 8-bit, so the previous hex→HSL→RGB→hex round-trip on
  every interaction meant nudging the hue repeatedly bled saturation away. The component keeps
  HSVA between edits and derives the output only on the way out.

  **The area is no longer an invalid slider.** It was one `role="slider"` with no
  `aria-valuenow`, `aria-valuemin` or `aria-valuemax` — a slider cannot describe two dimensions.
  It is now a `role="group"` holding one native `<input type="range">` per axis, which carries
  real slider semantics and brings arrow stepping, Home/End and PageUp/PageDown with it instead
  of the four-arrow hand-rolled switch (the missing Home/End would have failed
  `apgPattern: 'slider'`, which is why the manifest could never declare one).

  Also fixed:

  - **The preset swatches were labelled "Saturation and lightness"** — the group reused the
    colour area's string because no `presets` key existed — and their arrow keys changed the
    _value_ instead of moving focus. They are a correctly named group with roving focus now.
  - **`aria-pressed` on a preset used string equality,** so `#FFF` never matched a selected
    `#ffffff`. Comparison resolves both sides to 8-bit RGBA.
  - **The hex field committed every keystroke,** and `parseHex` fell back to black on anything
    unparseable, so typing `#3b82f6` fired `onValueChange` with `#`, `#3`, `#3b`… and thrashed
    the area to black in between. It keeps a draft and commits on blur, Enter or a valid paste;
    Escape abandons it; unparseable input is rejected rather than coerced.
  - **The eyedropper caused a hydration mismatch.** `window.EyeDropper` was read during render,
    so the server emitted no button and the first client render emitted one. It is detected in
    an effect.
  - **Alpha silently vanished at full opacity.** `toHex` dropped the alpha pair whenever
    `a >= 1`, so the emitted string flipped between 7 and 9 characters as the user dragged.
    With `alpha` on the width is now fixed.
  - Both range inputs carried a visually-hidden `<label>` _and_ an `aria-label`; the label lost
    and was dead markup.

  New: `format` (`'hex' | 'rgb' | 'hsl'`) and `name` for native form submission. A polite live
  region reports the current colour, mounted before the first change so that change is
  announced too.

  Styling: added the `@media (pointer: coarse)` block (there was none — swatches were 24px, the
  eyedropper 28px and the tracks 12px) and a reduced-motion block.

  `@cascivo/i18n` adds `saturation`, `brightness`, `presets`, `hex` and `value`, and corrects
  `colorArea` to "Saturation and brightness" — the axis it has always painted.

  Tests go from 3 to 56, including a pure unit suite for the conversion and parsing functions,
  which had none at all.

- 58c165e: `DataTable` grows the toolbar-level features every adopter app was hand-rolling around it,
  and a single switch for server-driven data. All additive; nothing existing changes shape.

  - **Per-column filters with facets.** `Column.filter: 'text' | 'select' | 'range'` puts a
    filter row under the header: a substring input, a faceted checklist of the column's
    distinct values with counts (computed on first open, one pass over the rows), or a
    numeric min/max pair with the column's extent as placeholders. Filters AND together and
    combine with the global search; `filters` / `defaultFilters` / `onFiltersChange` expose
    the map, which is plain JSON and round-trips through a URL. A "Clear filters" button
    appears while any is active, and `noResultsState` distinguishes "nothing matches" from
    "no data".
  - **`toolbar` slot and `rowActions`.** Extra controls render next to the search box; a
    `rowActions(row)` function renders a trailing "⋯" overflow-menu column whose entries
    receive the row on select.
  - **Column visibility.** `columnSettings={{ visibility: true }}` adds a "Columns" menu to
    the toolbar; `columnState` / `defaultColumnState` / `onColumnStateChange` carry the
    hidden keys (the last visible column cannot be hidden). Search and the fixed-layout rule
    see only visible columns.
  - **Server mode.** `server={{ totalItems, onQueryChange }}` renders `rows` as the current
    page verbatim and reports `{ sort, search, filters, page, pageSize }` whenever any of them
    changes (not on mount). One switch turns client sort, search, filters and paging off
    together; `pagination.page` / `onPageChange` make the page controllable.

  `@cascivo/i18n` adds the built-in strings behind these (`columns`, `actions`, `noResults`,
  `clearFilters`, `filterColumn`, `min`, `max`, `all`) in English and German.

  Published surface: new exported types `RowAction`, `TableQuery`, `DataTableServer`,
  `ColumnState`, `ColumnSettings`; new optional props and label keys — a minor change.

- 2050fe5: `FileUploader`'s announcements, identity and touch targets. Every prop keeps its shape; the
  only API addition is the new `cascade.fileUploader.status` catalog message.

  **The first upload was always silent.** The `aria-live` region was the file list itself, which
  is mounted in the same commit as its first file — a live region only announces content added
  _after_ it exists, so the very announcement that matters most never fired. A single polite
  region is now mounted unconditionally and reports the count plus the list-wide state
  (`1 file: Uploading`, `2 files: Upload complete`), pluralised through the catalog rather than
  by string concatenation.

  **Per-file status never reached a screen reader.** "Upload complete" and "Upload failed" were
  `aria-label` on a roleless `<span>`, where `aria-label` is not honoured, so the tick and the
  cross announced nothing at all. Both carry `role="img"` now, and a failed file's message is a
  `role="alert"`.

  **Two uploaders on one page collided.** Ids were a slug of the resolved label — which defaults
  to the same string for every instance — so `aria-describedby` on the second uploader resolved
  to the first one's text, and a non-ASCII label produced ids containing arbitrary characters.
  Ids come from `useId`.

  **The zone announced the wrong name.** The visible label was wired as a _description_, so every
  uploader was named by its generic "Drag and drop files here…" text instead of by the field. The
  label names the zone (`aria-labelledby`, or `ariaLabel` when given) and the hint describes it.

  Also fixed:

  - **`aria-hidden` on the focusable file input.** The input is programmatically `.click()`ed and
    is a focusable node, which makes `aria-hidden` on it the canonical `aria-hidden-focus`
    violation. Removed; it stays out of the tab order via `tabIndex={-1}`. Taking it off puts a
    real form control back in the accessibility tree, so it is named by the field's label —
    without that it is a critical `label` failure instead, which is the trade the first version
    of this change missed.
  - **`disabled` did not reach the remove buttons**, so a disabled uploader could still have its
    files removed.
  - **File sizes were hardcoded English.** `"2.5 MB"` reads wrong in every comma-decimal locale.
    Sizes now go through `Intl.NumberFormat`'s `unit` style in the current locale.
  - **The drag-over state flickered off mid-drag**, because `dragleave` fires on the zone every
    time the pointer crosses onto a descendant. Guarded with `relatedTarget` containment, plus
    `pointer-events: none` on the zone text for the browsers that report a null `relatedTarget`.
  - **`labels.remove` replaced only the first `{name}`**; it replaces every occurrence now.
  - **Remove buttons were roughly 20px**, below WCAG 2.2 SC 2.5.8's floor, with no coarse-pointer
    block in the stylesheet at all. They meet the 44px target now.
  - **Drag-over, disabled and error were colour-only**, which forced-colors flattens away
    entirely; each has a forced-colors treatment.
  - The drop zone sets `dropEffect = 'copy'` so the cursor matches what will happen.

- 58c165e: `DataTable` becomes a full data grid: column layout the user controls, a real keyboard
  model, editing, grouping and export. All additive; every existing prop keeps its shape.

  - **Resize, reorder, pin.** `columnSettings={{ resizable, reorderable, pinnable }}` adds a
    drag handle to each header (arrow keys nudge, Home resets, double-click too) and a
    per-column menu with sort, move left/right (RTL-aware), pin start/end and hide.
    `ColumnState` now carries `order`, `widths` and `pinned` next to `hidden`; pinned
    columns stick with measured insets, and the leading control cells stick with them.
  - **`stateKey`.** Remembers the user's column layout and sort in local storage under the
    key; controlled props still win, and tables sharing a key share the preference.
  - **`multiSort`.** Shift-click adds a tie-breaker (`SortState.thenBy`); sorted headers show
    their level. `sortRowsBy` ranks all levels in one pass.
  - **`keyboardNavigation="grid"`.** The APG data-grid pattern: the table is one Tab stop,
    arrows move a focused cell, Home/End within the row, Ctrl+Home/End to the corners,
    PageUp/PageDown by a screenful, Enter or F2 into the cell's control, Escape back out.
    A row outside the virtualized window is scrolled to first (`scrollTopForRow` inverts the
    capped canvas mapping). Controls inside cells leave the Tab order; `OverflowMenu` gained
    a `tabIndex` prop for this.
  - **Inline editing.** `Column.editable` plus `onCellEdit(row, key, value)` render each cell
    as an `Editable`; Enter/F2 opens it in grid mode. `Editable` itself now focuses and
    selects its input when editing starts (its focus effect ran before the input existed)
    and puts `aria-label`/`tabIndex` on the control rather than the wrapper.
  - **Grouping and aggregation.** `groupBy` (one key or several) interleaves collapsible
    group rows showing the value, the row count and every `Column.aggregate` (`sum`, `avg`,
    `min`, `max`, `count`, or a function of the rows). Leaves keep the sort; selection walks
    leaves only. `totals` adds a sticky totals row over everything the filters pass.
  - **`pinnedRows` and `columnGroups`.** Rows kept in view above and below the body,
    outside sort, filters, paging and the window; and bands of columns under a shared
    header row, with sticky-header offsets measured to match.
  - **`exportable`.** An "Export CSV" toolbar button: the filtered rows in the current sort,
    visible columns as headers, raw values as fields, RFC 4180 with a UTF-8 byte-order mark.

  `@cascivo/i18n` adds the strings behind these (`columnMenu`, `sortAscending`,
  `sortDescending`, `clearSort`, `moveLeft`, `moveRight`, `pinStart`, `pinEnd`, `unpin`,
  `hideColumn`, `resizeColumn`, `editCell`, `totals`, `exportCsv`) in English and German.

  Published surface: new exported types `SortKey`, `PinSide`, `AggregateKind`,
  `ColumnGroup`, the widened `ColumnState`, and new optional props — a minor change.

- 2050fe5: `Combobox` is rebuilt on the two APG combobox patterns, fixing a configuration that no
  keyboard could operate and an ARIA contract that announced nothing. All existing props keep
  their shape and meaning.

  **`searchable={false}` was completely keyboard-inoperable.** Every navigation key lived in a
  handler bound to the search `<input>`, and that input only rendered while
  `searchable && isOpen`. With search off there was no element to receive a key: `open()`
  focused a null ref, focus stayed on the trigger, and the trigger's own handler mapped
  Enter/Space/ArrowDown to "open" — which it already was. There was no way to move the active
  option, select, or close. This repo's own `apps/examples/track` assignee picker ships that
  configuration.

  **`aria-activedescendant` sat on an element that did not have focus.** It was on the trigger
  button while `open()` moved focus into the search input, so a screen reader was told nothing
  as the arrows moved. The manifest's `a11yRationale` asserted that this mechanism worked, and
  that text propagates into `registry.json`, `llms/*.md` and `context/*.md`.

  The field is now the combobox in both variants, and it keeps DOM focus:

  - **`searchable` (default) → the APG editable combobox.** The field is
    `<input role="combobox" aria-autocomplete="list">` that filters as the user types. The
    separate in-popup search input is gone; closed, the field shows the selected label, open it
    shows the query.
  - **`searchable={false}` → the APG select-only combobox.** The field is
    `<button role="combobox">`, and printable characters type-to-select via the shared
    `useTypeahead` primitive.

  Also fixed:

  - **The listbox owns only `option` and `group` children.** A text input and the empty-state
    `<div>` were inside `role="listbox"`; the loading and no-results messages are now siblings
    of it, as `role="status"`.
  - **The active option can no longer be a disabled one.** `activeIndex` was seeded to a bare
    `0` in three places, so a list whose first option was disabled put the highlight on a row
    Enter silently ignored.
  - **The active option is scrolled into view.** The listbox scrolls at `16rem` and nothing ever
    called `scrollIntoView`, so arrowing past the eighth row of a long list moved the highlight
    off-screen — on exactly the long lists the component exists to serve.
  - **Dismissal moved to the shared `DismissableLayer`,** replacing a hand-rolled
    `document.addEventListener('mousedown')` that located its own root with `getElementById`.
    Combobox leaves the `primitive-adoption` allowlist, whose deferral was justified by
    dismissal tests that did not exist; there are now two.
  - **`clear()` left the component mid-state** — the listbox open, the query stale and focus on
    a button that had just been unmounted. It now resets the query and returns focus to the
    field.
  - **Full APG keyboard model:** Home/End (select-only variant only — in the editable one they
    belong to the text caret), PageUp/PageDown, `Alt+ArrowDown` to open without moving the
    active option, `Alt+ArrowUp` to close keeping the value, and Escape returning focus to the
    field. Opening now lands on the selected option rather than the top of the list.
  - A dead ternary whose two branches were byte-identical, and the hardcoded `✕` glyph, are
    gone. `aria-label` on the listbox read the raw `label` prop, ignoring `ariaLabel` and
    `aria-labelledby`.

  New capabilities: `loading` (marks the list `aria-busy`), `onSearchChange` and `filter` for
  server-driven lists, `ComboboxOption.group` for labelled `role="group"` headings, `creatable`
  with `onCreate`, `name` for native form submission, `required`, and controlled
  `open`/`defaultOpen`/`onOpenChange`. The default matcher folds diacritics (`zurich` matches
  `Zürich`) and searches label then value, and the matched run is marked in the rendered label.

  Styling: added the `@media (pointer: coarse)` block (there was none — `sm` and `md` were 32px
  and 40px, and a comment on the clear button cited WCAG 2.5.8's 24px floor to justify missing
  the repo's 44px rule), the `forced-colors` block (there was none, and both selection and the
  active row were encoded purely as a `color-mix` background that forced-colors flattens away),
  and a reduced-motion block.

  `ComboboxLabels.search` is removed along with the input it named, and the unused
  `combobox.search` catalog key with it. `@cascivo/i18n` adds `loading`, `create` and
  `resultCount` in English and German.

  Tests go from 12 to 103, including pure unit suites for the filtering and navigation helpers.
  Those helpers are deliberately not shared with `MultiSelect`'s equivalents: a registry
  component is copied into an adopter's project as a self-contained folder, so a
  cross-component import would make `cascivo add combobox` drag in a sibling's files.

- 2050fe5: `DatePicker` is rebuilt as a typed field plus a composed `Calendar`, replacing a weaker
  hand-rolled copy of the grid. All existing props keep their shape.

  **It could not be typed into.** The field was a `<button>`, so a date already known could
  only be reached by paging a grid — something the manifest itself listed as a reason _not_ to
  use the component. The field is an `<input role="combobox">` that parses ISO and the locale's
  numeric form (`18/03/2026`, `03/18/2026`, `18.03.26`), commits on Enter or blur, and rejects
  unreadable or out-of-bounds input rather than coercing it.

  **Arrow keys did nothing until a value was set.** `handleGridKeyDown` opened with
  `if (!current) return`, and the active date seeded from the selection, so on a fresh
  `<DatePicker />` every arrow key was inert.

  **The popup neither took nor returned focus.** Opening left focus on the trigger, so the grid
  was unreachable without tabbing into it; closing dropped focus on `<body>` (WCAG 2.4.3).

  **The grid was a second copy of Calendar.** `getWeekStart` and `getMonthGrid` were duplicated
  byte-for-byte and the whole month table re-implemented, so every fix had to be made twice and
  in practice was not: this copy had no real focus movement, no min/max clamping on the
  keyboard, no disabled-day skipping, `aria-pressed` on day buttons instead of `aria-selected`,
  no explicit `role="gridcell"`/`role="row"`, and its `role="dialog"` was permanently mounted
  with all thirty day buttons in the DOM while closed. It now renders `<Calendar>` and inherits
  every one of those behaviours.

  Also fixed: `ArrowDown` opens the popup (the combobox pattern's required key, listed in the
  old manifest but never implemented); dismissal moved to the shared `DismissableLayer`,
  replacing a raw `document.addEventListener('mousedown')` — DatePicker leaves the
  `primitive-adoption` allowlist; the 📅 and ✕ literal glyphs became masked icons.

  New: `typeable` (set false for the previous button-only trigger, which then supports
  Delete/Backspace to clear — impossible before), `disabledDate` for rejecting individual dates
  the bounds allow, `format` for the displayed value, `showToday`, `name` for native form
  submission, `required`, and controlled `open`/`onOpenChange`.

  Styling: added the `@media (pointer: coarse)` block (there was none — the field, clear and
  open buttons were all under 44px), reduced-motion and forced-colors blocks.

  Date parsing moves to a pure `parse-date.ts` with 16 unit tests covering locale component
  order, two-digit years and impossible dates like 30 February, which `Date.UTC` otherwise
  rolls silently into March. Component tests go from 13 to 55.

- 2050fe5: `Carousel` stops hiding focusable content from assistive technology, and honours the
  reduced-motion preference it claimed to. All existing props keep their shape.

  **Inactive slides were `aria-hidden` while still being tabbable.** They stay in the layout and
  remain scroll-reachable, so `aria-hidden` declared them non-existent to a screen reader while
  every link and button inside them was still in the tab order — the canonical
  `aria-hidden-focus` violation (WCAG 4.1.2, and 2.4.3 for the focus order). They use `inert`
  now, which removes exposure and focusability together. The manifest claimed
  `wcag: '2.2-AA'` throughout.

  **Reduced motion was never honoured.** The stylesheet had a
  `@media (prefers-reduced-motion: reduce) { .track { scroll-behavior: auto } }` rule, but the
  paging call passed `behavior: 'smooth'` to `scrollTo`, and a JS scroll option overrides CSS —
  so the rule could not take effect, and it was overriding a property `.track` never set in the
  first place. The preference is read directly now.

  Also fixed:

  - **`NaN` index on a zero-width track.** `Math.round(scrollLeft / clientWidth)` is `0/0` in
    jsdom, during hydration before layout, and inside a `display: none` ancestor. The `NaN`
    propagated into `onIndexChange` and every `i === active.value` comparison.
  - **A mapped child list collapsed into a single slide.**
    `<Carousel><Intro />{items.map(…)}</Carousel>` arrives as `[<Intro/>, [...]]`, and the
    `Array.isArray` check made the entire mapped list one slide. It uses `Children.toArray`.
  - **Arrow keys moved only the roving tabindex,** leaving the displayed slide behind, although
    the manifest has always listed them. They move the slide.
  - **The region and the indicator group had the same name** ("Carousel"); the indicators are
    named separately, as APG specifies.
  - A controlled `index` never reached the roving tabindex, so the tabbable indicator stayed on
    slide 0.
  - `slideRefs` was populated every render and never read.

  New: `autoplay` (milliseconds between advances). It always renders a play/pause control — APG
  requires one for anything that rotates by itself — and additionally pauses on hover, on focus
  within the carousel, while the tab is hidden, and under `prefers-reduced-motion`. The track is
  `aria-live="polite"` while the user drives it and `"off"` while it rotates, so an
  auto-advancing region does not talk over itself.

  Styling: added the `@media (pointer: coarse)` block (there was none). The indicator hit area
  reaches the target minimum through a pseudo-element, so the 10px visual mark — which failed
  WCAG 2.2 SC 2.5.8's 24px floor outright — is unchanged while the target is not.

  Tests go from 3 to 20.

- 2050fe5: `MultiSelect` gets a keyboard model that works, an ARIA contract that is true, and the
  features that distinguish a multi-select from a checkbox list. Every existing prop keeps its
  shape; `value`/`onValueChange` become optional.

  - **The keyboard was entirely dead.** The keydown listener was attached to the listbox while
    focus went to the search field — a _sibling_ inside the panel — so events bubbled input →
    search row → panel and never through the listener's node. Nothing else in the panel was
    focusable, so there was no path in which any arrow, Enter, Space or Escape ran. Handling
    now lives on the element that holds focus, and `ArrowUp`/`ArrowDown` (skipping disabled
    rows and wrapping), `Home`/`End`, `PageUp`/`PageDown`, `Enter`, `Space` (list-focused
    only, so it still types in the search field), `Backspace` (removes the last chip from an
    empty search) and `Escape` all work. The `a11yRationale` had been asserting this behaviour
    to every generated doc surface.
  - **`aria-activedescendant` now exists, on the focused element.** The active row was tracked
    only as a `data-active` attribute, so assistive technology had no way to follow arrow
    navigation. The search field carries `role="combobox"` with `aria-expanded`,
    `aria-controls` and `aria-autocomplete="list"`, and owns `aria-activedescendant`; with
    `searchable={false}` the listbox itself takes focus and the same wiring. The trigger gained
    the `aria-controls` it never had.
  - **The listbox owns only `option` and `group` children.** The search field, the select-all
    row and the loading / no-results message were inside `role="listbox"`; they are now
    siblings of it, and the message is a `role="status"`.
  - **Focus returns to the trigger on close.** `usePopover` shows the panel imperatively, so the
    browser restores nothing: Escape and light-dismiss both left focus on `<body>` (WCAG 2.4.3).
  - **Two latent bugs behind the dead handler.** `toggleOption` closed over the `value` prop from
    the render that installed the listener, so the second keyboard toggle would have computed
    from a stale array; and `filteredOptions` was a `useComputed` over a non-signal `options`
    prop, which caches until a _signal_ dependency changes — a parent swapping options after a
    remote response kept rendering the previous list. Both are now plain render-time
    derivations, and both have regression tests.
  - **Selection is reachable by pointer, keyboard and AT.** Rows bound selection to
    `onMouseDown` only, so an assistive technology's activate gesture — which synthesises
    `click` — did nothing.

  New capabilities:

  - **Uncontrolled mode.** `value` and `onValueChange` are optional; `defaultValue` lets the
    component own the selection through `useControllableSignal`.
  - **`display="chips"`.** One removable chip per value, each a real sibling `<button>` — a
    remove control inside the trigger button would be invalid HTML and unfocusable.
  - **`clearable`, `selectAll`, `max`.** A clear-all control, a select/clear-all row that
    respects disabled options and stops at the limit, and a cap that marks unreachable options
    `aria-disabled` while leaving selected ones toggleable.
  - **Grouping.** `MultiSelectOption.group` renders labelled `role="group"` headings. The
    filtered list is _stored_ in render order (`orderByGroup`), so ArrowDown lands on the row
    the eye is on rather than on the first array element.
  - **Remote search.** `onSearchChange` reports each keystroke and `loading` marks the list
    `aria-busy` with a loading row; pair with `filter={() => true}` to hand filtering to the
    server. `filter` otherwise replaces the built-in matcher, which folds diacritics
    (`zurich` matches `Zürich`) and searches label then value, and the matched run is marked
    in the rendered label.
  - **`creatable` + `onCreate`.** Offers the typed text as a new option when no label matches.
  - **`name`.** One hidden input per value, so the control participates in a native form submit.
  - **`label`, `ariaLabel`, `hint`, `error`, `size`.** Field-level parity with `Combobox` and
    `Select`, including `aria-invalid`, merged `aria-describedby` and a `role="alert"` error.

  Styling: every control reaches the coarse-pointer target minimum (there was no
  `@media (pointer: coarse)` block at all), selection / active row / focus each gained a
  non-colour channel under `forced-colors` (there was no block at all, and all three were
  encoded purely as background colour), and a reduced-motion block was added. The selected
  count rendered in muted placeholder colour because of an empty CSS rule left behind with a
  "will be set to text when selected" comment; it now reads at full contrast. The manifest's
  `tokens` list was four names wrong and eight names short.

  `@cascivo/i18n` adds the strings behind these (`loading`, `clear`, `remove`, `selectAll`,
  `clearAll`, `create`, `selectionChanged`, `maxReached`) in English and German.

- 2050fe5: `TreeView` could become entirely untabbable, and its collapsed branches were rendered anyway.
  All existing props keep their shape; `onSelectChange` is deprecated in favour of
  `onValueChange` rather than removed.

  **The whole widget could drop out of the tab order.** The single tabbable node was
  `focusedId ?? firstSelected ?? firstVisible`, and `focusedId` was never invalidated when the
  node it named stopped being visible. Expand a branch, click a child, collapse the branch: the
  only `tabIndex=0` is now on a node that is not rendered, and Tab skips the tree entirely. The
  same happened whenever the `items` prop changed identity. Each candidate is validated against
  the visible set now.

  **Collapsed subtrees were fully rendered.** Recursion ran on `hasChildren` alone and CSS
  merely hid the result, so a 10,000-node tree mounted 10,000 `<li>` on first paint and every
  collapsed subtree stayed in the accessibility tree. The manifest justified
  `clientJs: 'required'` with "Collapsed branches are not rendered" — which was simply untrue,
  and which also made every jsdom test asserting a collapsed child "is in the document" vacuous.

  **An expanded node's accessible name absorbed its entire subtree.** The `<li role="treeitem">`
  also contains the child `<ul>`, so name computation walked the lot. Each item is named by
  `aria-labelledby` pointing at its own label.

  Also fixed:

  - **Enter and Space disagreed with click.** Click toggled expansion _and_ selected; the keys
    only selected, so a branch behaved differently depending on how it was activated. APG's
    default action for a parent node is the toggle.
  - **Type-to-select silently did nothing for JSX labels.** The hand-rolled key buffer matched
    `typeof label === 'string'`, so any node rendering an icon beside its text — the common case
    — was unreachable by typing. It uses the shared `useTypeahead` primitive (which CLAUDE.md
    requires and which the file's own `TODO` acknowledged) and matches a new `textValue`.
  - **Multi-select was unannounced**: no `aria-multiselectable` on the tree.
  - The `role="group"` sat inside a plain `<div>` rather than being owned by the `treeitem`;
    the wrapper is `role="presentation"`.

  New: `TreeNode.disabled` (skipped by arrows, Home/End, type-to-select and selection),
  `TreeNode.textValue`, `onValueChange`, and `*` to expand every sibling at the current level.

  Styling: added the `@media (pointer: coarse)` block — rows were roughly 34px with none at all.

  Tests go from 9 to 28.

- 2050fe5: `Calendar`'s keyboard navigation never moved focus. All existing props keep their shape.

  **Arrow keys only rotated a roving `tabIndex`.** Real DOM focus stayed on the
  previously-focused button, and the moment a key crossed a month boundary that button
  unmounted and focus fell to `<body>` — the user was ejected from the widget mid-navigation.
  Every key in the manifest was in that position: the whole keyboard model was inert for anyone
  relying on focus.

  Fixing it surfaced a second problem. React reuses the day buttons positionally across months,
  so simply leaving focus alone is not neutral either: the focused node survives the re-render
  and now shows a different date. Paging from 18 March put focus on **22 April** — the same
  grid slot. The focus move is therefore deferred a task (Preact signal effects run
  synchronously on write, before React commits) and re-queried by date.

  Also fixed:

  - **Navigation was unbounded.** Arrows and PageUp/PageDown walked straight past `min`/`max`
    into months where every day was `aria-disabled`, and could park the cursor on a day Enter
    silently ignores. Movement is clamped, skips disabled days in the direction of travel, and
    the prev/next buttons disable at the bounds.
  - **`aria-selected` sat on the `<td>`** while focus landed on the inner `<button>`, so the
    selected state was never announced. It is on the button now, and omitted rather than
    serialised as `"false"` on the other thirty cells.
  - **"Today" could be a day early.** `new Date()` is an instant, and it was compared through
    `getUTC*` getters, so east of UTC+12 `aria-current="date"` marked yesterday. Today is read
    from the local calendar.
  - **The month label was itself the live region** _and_ the grid's `aria-label`, so paging
    mutated the accessible name of the container focus sits inside. The announcement moved to a
    separate visually-hidden status region.
  - **A changed controlled `value` did not move the view.** The view seeded once at mount, so
    `<Calendar value={september} />` after rendering June stayed on June with the selection
    off-screen.
  - Clicking a day left the roving cursor behind, so a subsequent arrow continued from wherever
    it had been rather than from the click.
  - `addMonths` rolled 31 January into 3 March instead of clamping to 28/29 February.

  New: `showToday` (a button that jumps the view and focuses today — which finally uses the
  `calendar.today` catalog string, dead since it was added), `showWeekNumbers` (ISO-8601), and
  `ariaLabel`/`label` for naming the grid.

  Styling: added the `@media (pointer: coarse)` block (there was none — day cells were 36px and
  nav buttons 32px), a reduced-motion block, and forced-colors rules for selection, today and
  disabled days.

  The date arithmetic moves to a pure `calendar-date.ts` with 33 unit tests covering month
  boundaries, leap years, locale week starts, clamping and disabled-day skipping. Component
  tests go from 10 to 36.

### Patch Changes

- 2050fe5: The published chunks are actually minified now, which takes the whole library from 102.4 KB
  to 86.8 KB gzip — 15% off every consumer's bundle, with no source change.

  They were mangled but still carried every newline, every level of indentation and rolldown's
  own `//#region` markers: `data-table.js` alone was 38.6 KB of which 12 KB was whitespace.
  Gzip hides most of that, not all of it. `DataTable`, the largest component in the library,
  drops from 10.8 → 9.2 KB, and its full dependency closure from 17.9 → 15.2 KB.

  The knob is `rollupOptions.output.minify.codegen.removeWhitespace` on the rolldown output.
  `build.minify: true` is already the default and does not reach codegen — setting it produces
  a byte-identical build.

  The one thing this gives up is the `@__PURE__` annotations, which oxc cannot place without
  whitespace. Of the 1093 in the previous output, 1088 sat inside function bodies (`jsx(...)`
  calls), where a purity annotation buys a downstream bundler nothing; the 5 at module scope
  were `new Map()`/`new Set()` caches that every consumer of those files uses anyway.

- 2050fe5: `scripts/tsdoc/generate.ts` now searches only inside `export interface …Props` blocks, which
  is what its own contract has always claimed ("Only `…Props` interfaces").

  It was a whole-file `findIndex` on the member name, so whenever a sibling interface declared
  _above_ the props one happened to share a member name, the sibling won. Two effects, both
  shipped:

  - **Wrong docs on a public type.** The boolean `loading` prop's `@defaultValue false` block
    landed on `ComboboxLabels.loading` and `MultiSelectLabels.loading`; the boolean `selectAll`
    prop's on `MultiSelectLabels.selectAll`; and the boolean `alpha` prop's "When true, enables
    alpha (opacity) selection / @defaultValue true" on `ColorPickerLabels.alpha` — all four are
    strings naming a control. That text feeds the generated props tables, `llms/*.md` and
    `context/*.md`, so the docs were stating a default that does not exist for the field it was
    attached to.
  - **Missing docs on the real prop.** Whenever an item/option interface declaring the same
    member sat above the props one, the props member never received its block at all and
    rendered `—` for its default. `OverflowMenu`, `SegmentedControl`, `ToggleGroup`, `MenuButton`,
    `CommandMenu`, `ColorPicker`, `Candlestick` and `ScatterChart` are documented now.

  The four wrongly-placed blocks are removed from source in the same change.

- 58c165e: `DataTable` handles a million rows: reachable to the last row, measured row height,
  and search/sort/selection that no longer scale with the row count per render.

  Measured at 1,000,000 rows in Chromium before this change: the scroller's height hit
  the browser's element clamp (33.5M px in Chromium), so rows past 838,871 could never
  be scrolled to; the window math assumed 40 px rows while the density presets render
  36/48/60 px plus a border; a sort by a text column froze the page for ~4 s; each
  search keystroke was a 500–850 ms task (the filtered set was re-sorted per key); and
  with every row selected each render spent ~300 ms on `includes` checks.

  Now the virtual canvas is capped and the scroll position is mapped onto the row space by
  ratio (the technique the large grids use), so the bottom of the scrollbar is the last row
  at any count; row height and viewport are measured (`rowHeight` and `windowSize` become
  overrides rather than defaults); rows are sorted once and the sorted rows are filtered per
  keystroke through a per-row lower-cased haystack that is primed in idle time and narrowed
  from the previous result; text columns sort by ranked distinct values through one
  `Intl.Collator`; and selection membership is a `Set` rebuilt only when the selection
  changes.

  Measured after, same page: the last row is reachable, wheel scrolling stays at 60 fps
  with no long tasks, a search keystroke is ~200 ms in the worst case (a query every row
  matches) and ~40 ms of that is the filter itself, a numeric sort is ~300 ms and a text
  column with hundreds of distinct values ~450 ms. A million _distinct_ strings still take
  ~2.8 s to collate — that is the collator's floor, so use `sortMode: 'server'` there.

- Updated dependencies [2050fe5]
- Updated dependencies [58c165e]
- Updated dependencies [2050fe5]
- Updated dependencies [58c165e]
- Updated dependencies [2050fe5]
- Updated dependencies [2050fe5]
- Updated dependencies [2050fe5]
- Updated dependencies [2050fe5]
- Updated dependencies [2050fe5]
- Updated dependencies [2050fe5]
  - @cascivo/i18n@1.1.0
  - @cascivo/core@1.1.0

## 1.0.0

### Major Changes

- f1c8292: Remove the deprecated surfaces the 1.0 contract clears, and give deprecation an expiry.

  **Eleven removals.** Each has had a replacement shipping for at least one minor, each was
  struck through in your editor, and `docs/RECIPE-DASHBOARD.md` already told adopters the
  charts alias was "removed at 1.0".

  - **A value-carrying `onChange` is gone from eight components** — `Combobox`, `DatePicker`,
    `Filter`, `NumberInput`, `Search`, `Swap`, `TimePicker`, `Toggle`. Use `onValueChange`; it
    receives exactly the same argument, and both have been accepted since the alias was added.
    This is the catalog's handler-naming rule (`onValueChange` carries a value, `onChange`
    carries a DOM `ChangeEvent`) applied to the components that predate it.

    `Toggle`, `NumberInput` and `TimePicker` extend an HTML element's attributes, and they keep
    `Omit<…, 'onChange'>` deliberately: dropping the Omit as well would let the native
    `ChangeEventHandler` take the name back, so an adopter passing a value-carrying handler
    would compile and then be called with an event — a silent break. The other five are plain
    interfaces with no HTML base, so `onChange` is simply not a prop. Either way, passing it is
    a compile error that names the fix.

  - **`@cascivo/charts` no longer exports `Text` / `TextProps`** — use `ChartText` /
    `ChartTextProps`. This alias collided with `@cascivo/react`'s typography component and the
    wrong resolution was silent: the SVG primitive rendered where a paragraph was meant and
    nothing errored.

  - **`BarChart` drops `xTicks` / `yTicks`** — use `valueAxisTicks` / `categoryAxisTicks`. The
    removed pair was named for where an axis is _drawn_, so its meaning swapped with
    `orientation`: `yTicks={1}` silently did nothing on a horizontal chart while `xTicks={1}`
    worked, and `xLabelEvery` did not swap at all (2026-07-28 report C17b). The role-named
    props mean the same thing on both orientations. `ScatterChart` keeps `xTicks`/`yTicks` —
    both of its axes are value axes, so screen-position naming is correct there.

  - **`Dropdown` drops the `separator: true` flag on a row** — use a separate
    `{ kind: 'separator' }` entry. The flag marked the row _as_ a rule rather than drawing one
    above it, discarding its `label`, `value` and `icon`; an adopter lost a "Log out" item to it
    and only noticed because a smoke test counted rows (2026-08-22 report item 9). The dev-only
    warning that existed to catch that goes with it.

  **`Presence`'s return type is now declared, not inferred.** It was inferred as
  `ReactElement<…, JSXElementConstructor<any>> | null`, which leaked React's internal `any`
  into cascivo's published `.d.ts` — the only such leak the surface had that was cascivo's own
  to fix. It is now `ReactNode`. Rendering `<Presence>` is unaffected; the only code this can
  break is a direct call whose result is assigned to a `ReactElement`, which is why it rides
  this major rather than a minor.

  **`OverflowMenu` is NOT removed.** Its manifest promised removal "in v4", not at 1.0, and
  breaking a published promise early is the same defect as letting one slip. It now carries
  `removeIn: '2.0.0'`, keeps working for the whole `1.x` line, and `Menu` remains the
  replacement.

  **Deprecation gains an expiry.** `ComponentDeprecation` requires `removeIn` — the major that
  removes the old name — alongside `since`. It renders on every surface the manifest feeds, so
  the expiry is discoverable before you adopt the old name rather than after it disappears, and
  `deprecation-surfaces` fails the build if a deprecation names no major or is still shipping in
  the major it promised to leave. Both failure modes were verified by mutation. Before this,
  `overflow-menu` carried "removed in v4" as free prose in a `note` — a version that exists on
  no cascivo package — and nothing could tell whether it was overdue.

### Minor Changes

- 82423c6: One accessible-name spelling that always works, plus foreign component names that resolve.

  `ariaLabel` and `label` are now two spellings of one idea: every component that takes an
  invisible accessible name takes both, enforced by a new guard rather than documented and
  hoped for. `<OverflowMenu label=…>`, `<SideNav label=…>`, `<Switcher ariaLabel=…>` and
  `<CommandMenu ariaLabel=…>` all compile. `Fab` joins `IconButton` in typing its required
  name as an XOR of the two.

  `DataTable` gains `ariaLabel`, so a table without a visible `title` can be named at all; it
  dev-warns when it has neither. `Field` accepts `hint` as an alias of `description` — the name
  the eight form controls already use for the same text — and warns when a Field and its child
  control both supply it.

  `packages/components/aliases.json` maps the names peer systems use onto cascivo components:
  `cascivo add switch` installs `toggle` and says so, the MCP `get_component("Dialog")` returns
  `modal`, `llms.txt` lists the mappings, and `import { Switch } from '@cascivo/react'`
  compiles.

  `PropMeta` gains `nameVisibility`, which every `label`/`ariaLabel` prop must declare — the
  generated prop tables derive "Rendered on screen." / "Not rendered — screen readers only."
  from it, so a description can no longer contradict the behaviour.

- 5c89efa: Four silent-output defects fixed, and the guards that let them ship.

  **`Dropdown` separators no longer eat the item.** `{ label, value, separator: true }` renders
  only a rule — the label, value and icon are discarded, with no type error and no warning. An
  adopter lost a "Log out" entry to it and found out only because a smoke test counted rows.
  There is now a `{ kind: 'separator' }` union member that cannot carry data. The legacy flag
  renders exactly as before (no silent behaviour change on a minor) and dev-warns when it is
  combined with a non-empty label, which is the one unambiguous case.

  **`CalendarHeatmap` no longer crops its own grid.** Cell size came from the container width
  while height was a constant that never consulted it, so 119 days in a 1054px card drew 434px
  of grid inside a 160px viewBox and cut off rows 3–7 — output that reads as "this heatmap has
  three rows of data". Cells are clamped to the height budget, which changes the rendering _if
  and only if_ it was already clipping: a year-length range is untouched. New `maxCellSize` caps
  cells further and is opt-in with no default, because a fixed default would have shrunk ranges
  that render correctly today.

  **`Field` now names the control it wraps.** `TagsInput` hardcoded `aria-label="Tags"` on its
  inner input, and `aria-label` outranks a `<label for>` association — so `<Field
label="Production domains">` produced a control named "Tags" with its hint never announced, a
  WCAG 1.3.1/4.1.2 failure in the composition the guides prescribe. `Field` now also passes
  `aria-labelledby` pointing at its own `<Label>`, so a control drops its built-in fallback name
  only when something really is naming it, and a standalone control keeps its name. A new guard
  sweeps every form control through a `Field` and found four more with the same defect:
  `Search` (built-in label concatenated with the Field's), `Combobox` and `DatePicker` (own
  hint/error ids replaced the Field's instead of merging), `ColorPicker` and `Editable` (never
  took the wiring at all — `Editable` put it on a wrapper `div`, not the focusable element).

  **`DataTable` measures its own overflow** and dev-warns with the real `scrollWidth` /
  `clientWidth` and the sized columns to change. The sizing arithmetic depends on a container
  width the adopter cannot see, so a paragraph of rules of thumb could never be enough; three
  passes were reported. In production, where the warning is stripped, pure-CSS scrolling shadows
  mark the cut edge.

  **Line/AreaChart warn on epoch-millisecond x values.** `x` is typed `number | Date` and the
  scale is picked from the runtime type, so returning `Date.now()`-shaped numbers labels the axis
  `1,787,250,000,000`. The warning names the `Date` fix. The scale is deliberately _not_ inferred
  from magnitude: that would break genuinely numeric series with no opt-out, trading a visible
  wrong output for an invisible one.

  **One name, one meaning.** The 14 form controls with a visible `label` now also declare
  `ariaLabel`, so the invisible name is discoverable beside the visible one instead of arriving
  only through an undocumented spread `aria-label`. `Toggle.label` was already documented as
  visible on every surface — source TSDoc, manifest, `registry.json`, `llms.txt`, the site props
  table — and an adopter still got the text twice, because a doc only reaches someone who
  suspects they need it. `Filter` accepts `multiple` alongside `multi`, and `Steps` accepts
  `items` alongside `steps`: you cannot read the doc comment of a prop you do not know exists.

  **`ChartText` replaces `Text` in `@cascivo/charts`** — the last cross-package name collision,
  and the one whose wrong resolution was silent (the SVG primitive renders where a paragraph was
  meant). `Text` remains as a deprecated alias until 1.0.

  **The published `.d.ts` is greppable.** Import and export specifier lists are one name per
  line: the longest line drops from 7190 to 259 characters, `grep ThemeProviderProps` finds it
  (it previously matched nothing despite the name being present), and a component-name grep no
  longer dumps a 7.2 kB export list. `llms.txt`'s "self-contained" claim is corrected to state
  what is actually true — the vocabulary types come from `@cascivo/react/types`, because
  inlining them makes the dts bundler alias every prop to `ToneInput$1`.

  **Quick-starts recommend `@cascivo/themes/light-dark.css`.** They recommended `all.css` while
  describing it as "light & dark", which had been wrong since 0.14.0 — it is all twelve themes —
  so every new adopter was handed roughly twice the CSS they needed.

  `Step`, `ActionSheetAction`, `DateRangePreset`, `ProgressStep` and `SideNavGroup` gain `id`
  and are keyed on it, so reordering or inserting entries no longer re-uses the wrong DOM node.

### Patch Changes

- f1c8292: Two invariants that were documented and not enforced are now guarded.

  **The public API surface is snapshotted.** `api-surface.json` records every exported name,
  its kind, and its normalized type text across the nine packages on the `1.x` line, extracted
  from the built `.d.ts` an adopter installs. `pnpm api:check` compares built against committed
  on every CI run. A diff is a semver decision rather than a defect — name added, optional prop
  added or type widened is a minor; a removal, a prop made required or a narrowed type is a
  major — and the failure message says so. This closes the gap where a dropped export or a
  quietly-required prop could reach `main` with every other check green.

  **RTL is verified rather than asserted.** `pnpm rtl:check` fails on any physical inline
  property in shipped CSS (one allowlisted case: `ContextMenu` positions from the pointer's
  viewport x), and separately mounts components in real Chromium under `dir="ltr"` and
  `dir="rtl"`, requiring every asymmetric inline box to swap. `docs/COMPATIBILITY.md` documents
  the guarantee and its two exclusions.

  No runtime behaviour changes.

- 82423c6: Rewrote 44 prop descriptions that restated the prop name and said nothing else.

  Six boilerplate sentences — "Layout orientation of the component.", "Selects the visual style
  variant.", "Placement relative to the trigger.", "Position of the component.", "The HTML
  element to render as.", "Edge the component is anchored to." — were the entire published
  documentation for 38 props, and each is a sentence a reader could have written from the prop
  name alone. They shipped in the manifests, `registry.json`, `llms.txt`, the docs site and the
  `.d.ts`.

  `Separator.orientation` now says a `horizontal` separator draws a full-width line;
  `BarChart.orientation` says `vertical` grows bars upward from categories on the x-axis and
  `horizontal` grows them rightward (the better choice for long labels); `Resizable` says which
  way you drag. `Badge`, `Tag` and `Notification` keep — and now spell out — their alias
  mapping onto the canonical `Tone` vocabulary; `Alert` and `Toast` say plainly that theirs is
  a private union and the canonical `danger`/`neutral` spellings are not accepted.

  No API change; documentation only.

- a0bb1cf: Release every published package.

  This changeset names all twenty published packages so the next release cuts a version for each
  of them, including the four that no other pending changeset touches (`@cascivo/docs`,
  `@cascivo/docspack`, `@cascivo/eslint-plugin`, `@cascivo/vite-plugin`).

  The bump is `patch` everywhere; where another pending changeset asks for a `minor` or `major`,
  that higher bump still wins.

- Updated dependencies [82423c6]
- Updated dependencies [5c89efa]
- Updated dependencies [f1c8292]
- Updated dependencies [a0bb1cf]
- Updated dependencies [f1c8292]
  - @cascivo/core@1.0.0
  - @cascivo/themes@1.0.0
  - @cascivo/i18n@1.0.0

## 0.18.0

### Minor Changes

- d009502: Fixes for the 2026-08-14 adopter report (a Vercel-style dashboard on Vite +
  React Router).

  ## New: the vocabulary types are importable on the prebuilt path

  `Status.status` and `Badge.variant` are typed `ToneInput`, and every layout
  `gap` is a `SpaceStep` — but those types live in `@cascivo/core`, which is a
  _transitive_ dependency on the prebuilt path that the docs tell you not to
  install. So the first thing a typed dashboard writes had no supported import.

  ```ts
  import type { Tone } from '@cascivo/react/types'

  const DEPLOY_TONE: Record<DeployState, Tone> = {
    ready: 'success',
    error: 'danger',
  }
  ```

  `@cascivo/react/types` exports `Tone`, `ToneAlias`, `ToneInput`, `Progress`,
  `ProgressAlias`, `ProgressInput`, `SpaceStep` and `RovingOrientation`. On the
  copy-paste path keep importing from `@cascivo/core`. **Do not** add
  `@cascivo/core` to a prebuilt app to reach these — it is transitive there.

  They ship from a subpath rather than the main entry for a mechanical reason:
  component sources already import those names from core, so re-exporting them
  from `@cascivo/react` makes the dts bundler emit `ToneInput as ToneInput$1`
  and every prop switches to the aliased name.

  ## The router guide is now published

  `docs/USING-WITH-A-ROUTER.md` existed and was referenced from `Link`, `Tabs`
  and `setLinkComponent`, but was never published — so those pointers 404'd.
  It is now at <https://cascivo.com/docs/using-with-a-router.md> and in
  `npx @cascivo/docs`, along with three other guides that were also unpublished:
  `testing`, `css-layers-pitfall` and `third-party-css` (the last two cited by
  `@cascivo/react`'s own README and by `cascivo audit`).

  `setLinkComponent` gains a React Router recipe — its `to` is required, so the
  disabled-item case needs a fallback:

  ```tsx
  setLinkComponent(({ href, ...rest }: LinkComponentProps) => <Link to={href ?? '#'} {...rest} />)
  ```

  ## Components
  - `PageHeader.title` and `.description` accept `ReactNode`, not just `string`,
    so a page title can carry a status badge or a linked domain.
  - `CodeSnippet` accepts children as an alias for `code`
    (`<CodeSnippet>npm i foo</CodeSnippet>`). It stays a string — the content is
    tokenized for highlighting and handed to the clipboard.
  - `BreadcrumbItem` and `DockItem` gain the `id` escape hatch the other
    link-shaped item types already had. `Dock` previously keyed on the array
    index.
  - `Sparkline`'s documented default was 80 while the code applied 120; the docs
    now say 120 and that it is **fixed-width**, correcting a dashboard-recipe
    claim that it shrinks to fit.
  - `Stat` and `Kpi` now document the choice between them: `<Stat card>` matches
    `Kpi`'s chrome but **not** its layout, so pick one per app.
  - `label` visibility is now stated per component. It renders on screen for most
    components and is an invisible accessible name for a few (`Sparkline`,
    `Spinner`, `Fab`, …); nothing said which, and `<Toggle label>` duplicating a
    settings row's own heading is what the ambiguity cost.

  ## Charts

  `@cascivo/charts/styles.css` is **not** required on a bundler build — the entry
  imports its own stylesheet. It is required with no bundler, and on an SSR setup
  that externalises dependencies, where the CSS-free `node` twin loads. Several
  docs still called it unconditionally required. Also documents 13 chart and flow
  prop defaults that no generated table had ever shown.

  ## CLI
  - `cascivo create` emits the app shell as its own `src/Shell.tsx` with a
    `children` slot, so adding a router means deleting `App.tsx` and
    `src/sections/` rather than re-deriving the shell wiring.
  - The scaffold no longer imports the ~273 kB aggregate `@cascivo/react/styles.css`;
    per-component CSS auto-includes and tree-shakes on a bundler. A generated app
    now emits **39.65 kB** of entry CSS (6.90 kB gzip).
  - `create` inside an existing workspace detects the package manager from the
    surrounding lock file instead of always reporting npm under `npx`.
  - The browser tab title is title-cased rather than the raw directory name.

- b16cb6c: Fix: server-rendered components lost their CSS under RSC, forcing every SSR app onto the
  328 KB aggregate stylesheet.

  `@cascivo/react` ships two copies of the module graph: `dist/` with a `.css` side-effect
  import beside each component, and a CSS-free `dist/node/` twin behind the `node` export
  condition so a bare Node/workerd ESM loader can import the package at all. React Server
  Components resolve `react-server` and then `node` — and there was no `react-server` entry,
  so RSC got the CSS-free build. Components carrying `'use client'` were fine (the client
  bundler re-resolves them under browser conditions), but every component **without** the
  directive — exactly the `clientJs: 'none'` ones — rendered on the server from a build with
  no CSS edges, and its stylesheet was never collected.

  The symptom was size, not breakage, because the docs worked around it by telling every SSR
  adopter to import the full-catalog aggregate. Measured on the repo's own examples:

  | Example                           | CSS before | CSS after |
  | --------------------------------- | ---------- | --------- |
  | `react-next` (Next 16 App Router) | 384 KB     | 34 KB     |
  | `react-vite-ssr` (Vite SSR)       | 357 KB     | 29 KB     |

  Adding a `react-server` condition ahead of `node`, pointing at the CSS-bearing build, makes
  per-component CSS tree-shaking work under SSR and RSC exactly as it does in an SPA. RSC
  always runs through a bundler, so the `.css` imports are processed; bare-Node and workerd
  SSR still resolve `node` and still get the CSS-free twin.

  **If you followed the old SSR recipe, delete `import '@cascivo/react/styles.css'` from your
  root layout/route and keep only your theme import.** The aggregate remains correct and
  supported for setups where no bundler walks the module graph (CDN `<link>`, Astro islands).

  Also in this release: `Spinner`, `Breadcrumb`, `Header`, `QrCode` and `Switcher` now declare
  `clientJs: 'enhancement'` — their markup is fully server-rendered and the client boundary
  only re-resolves the default label on a locale change.

### Patch Changes

- b16cb6c: Every component now declares `clientJs`, so `registry.json` can answer "does this hydrate?"
  for the whole catalog.

  96 of 209 manifests (46%) declared nothing — including `DataTable`, `Calendar`, `Form`,
  `Toast` and every chart. `client-js-parity.test.ts` only ever validated manifests that _did_
  declare the field, so a missing value looked exactly like a value under no rule. Coverage is
  now **74 `none` · 72 `enhancement` · 63 `required`**, and
  `scripts/checks/client-js-coverage.test.ts` fails on any manifest that omits it.

  The labels are derived from what components actually emit. Charts were server-rendered
  through `renderToString` — every one emits the SVG _and_ the accessible `<table>` fallback
  with real data points, so charts read with JS off (`enhancement`); `Stream` is the exception,
  since a live feed frozen at one frame is not the component. Components and blocks were
  rendered from their own manifest examples in an SSR harness, recording native inputs, anchors
  and JS-only buttons: that is what separates `TimePicker` (native `<input type="time">` →
  `enhancement`) from `RatingGroup` (buttons with `role="radio"` → `required`), and `Toc` (real
  anchors) from `Pagination` (buttons plus a select that navigate nothing). Each declaration
  carries a one-line reason in its manifest.

  **The `'enhancement'` vs `'required'` definition is now fixed, and it changed.** The guard
  previously described the split as content-based ("is content merely hidden or genuinely
  unreachable") while also saying `clientJs` records what a component needs "to be correct".
  Those disagree on ~30 components: `Calendar` server-renders a complete 32-button month grid
  and cannot pick a date; `Tabs` renders one panel and cannot reach the others. The definition
  is now **function-based** — `'required'` whenever the component's primary job needs JS, even
  when its markup is all present. If you read `clientJs` to decide what can render from a
  Server Component, this is the answer you wanted; the content-based reading would have told
  you to ship a dead Calendar.

  The `llms/<name>.md` "Client JavaScript" wording was updated to match.

- b16cb6c: Fix: `clientJs: 'none'` components crashed a React Server Components build.

  Rendering `<Label>` from a Server Component failed the Next 16 build outright:

  ```
  Error: Failed to collect page data for /
    [cause]: Attempted to call signal() from the server but signal is on the client.
  ```

  `@cascivo/core`'s bundle carries a `'use client'` banner (its directive-carrying modules
  collapse into one chunk, so the banner is load-bearing), and `@cascivo/core/pure` is the
  server-safe subset that exists for exactly this reason. Three components reached past it —
  transitively, which is why no per-file check saw it:

  - `Label`, `AvatarGroup`, `InlineLoading` resolved their default text through
    `@cascivo/i18n`, which took `signal` from `@cascivo/core` — one hop too far.
    `@cascivo/i18n` now imports `signal` from `@preact/signals-react`, its actual origin and
    already a declared peer. Same module instance, no client boundary.
  - `LargeTitleHeader` imported `cn` from `@cascivo/core`; it now uses `@cascivo/core/pure`.
  - `Swap` called `useControllableSignal()` and `useSignals()` with no `'use client'` directive
    at all, so RSC ran React hooks on the server. It now declares the directive, and
    `clientJs: 'required'`.

  `scripts/checks/rsc-boundary.test.ts` walks the published module graph and fails on any edge
  that pulls a non-component binding out of a `'use client'` module, so this class of defect
  cannot ship again. Rendering a client component from a Server Component stays legal and is
  not flagged.

- 00b74e9: Run the release train so the stranded 0.17.0 reaches npm and the recovery path
  gets exercised on a real release.

  No package source changed in this PR — the fixes are the Tag visual baselines
  and `release.yml`'s new `Publish any stranded versions` step. But `release.yml`
  only triggers on pushes that touch `.changeset/**`, so without a changeset
  merging it would not start a release at all, and the step meant to unstrand
  0.17.0 would sit unverified until some unrelated changeset happened to land.

  Bumping the whole published set matches the 2026-08-11 changeset it lands
  beside: npm is behind `main` on every package, not just the ones whose source
  moved, and a partial bump would leave the rest still disagreeing.

- Updated dependencies [d009502]
- Updated dependencies [b16cb6c]
- Updated dependencies [00b74e9]
  - @cascivo/core@0.18.0
  - @cascivo/i18n@0.18.0
  - @cascivo/themes@0.4.13

## 0.17.1

### Patch Changes

- 3fcf3f1: Bump every published package so the next release run publishes the whole set.

  The 0.17.0 bump landed on `main` but never reached npm: the release job's build
  died inside `changesets/action` with `Failed to spawn process: Resource
temporarily unavailable (os error 11)` — an `EAGAIN` write to that action's
  stdout pipe, not a build failure. This changeset re-cuts the whole set on top of
  the workflow fix, so every package publishes from a release that runs its build
  in a runner-owned step.

- Updated dependencies [3fcf3f1]
  - @cascivo/core@0.17.1
  - @cascivo/i18n@0.17.1
  - @cascivo/themes@0.4.12

## 0.17.0

### Minor Changes

- b59146f: Fixes for the 2026-08-08 adopter pair (two Vercel-style dashboards, TanStack Start and React Router).

  ## ⚠ One behaviour change to check before upgrading

  **`AppShell` now insets its content by default** (`padding` defaults to space step `6`).
  `<main>` shipped with `padding: 0` for three releases, so every adopter wrote the same wrapper
  `<div>` — the reports say so explicitly, and the CLI's own generated dashboard did it too. If
  your app has one, you will now get **double** padding. Remove your wrapper, or pass
  `padding="none"` to keep owning the inset yourself:

  ```tsx
  <AppShell padding="none" header={…}>{…}</AppShell>
  ```

  ## Correctness
  - **`DataTable` controlled selection** no longer logs "Cannot update a component while
    rendering a different component" under React 19. The documented controlled API was unusable
    without console noise, and under concurrent rendering the render-phase write was a real
    hazard, not just a warning. Eleven other components carrying the same shape are migrated.
  - **`timeScale` returns a usable number of ticks for sub-day domains.** A "last 24 hours"
    chart — the canonical dashboard panel — rendered a single date tick and ignored `xTicks`
    entirely. Separately, `TimeScale.tickFormat()` was never called by anything, so a time axis
    fell through to `toLocaleDateString()` and would have repeated the same date on every tick
    even once the ticks were right. Both fixed; `AreaChart`/`LineChart` axes now format
    sub-day ticks as times.

  ## Layout and interaction
  - **`Card` is `position: relative`.** The stretched-link pattern (`<a>` with
    `::after { inset: 0 }`, what every dashboard project grid uses) resolved its overlay against
    the viewport and swallowed every click in the app, with nothing on screen to explain why.
  - **`Checkbox`'s decoration no longer intercepts pointer events**, so
    `getByRole('checkbox').check()` works in Playwright without `{ force: true }`. This affected
    every `DataTable` row-selection test in every adopter's suite.
  - **`DataTable` zebra striping is visible.** It was painted with `--cascivo-color-bg-subtle`,
    which every theme aliases to `--cascivo-color-surface` — so striping a table on a surface
    repainted each row its own colour, in all three themes rather than only dark.
  - **An icon composed next to a label inside a `Button` gets the button's `gap`** instead of
    rendering flush against it.
  - **A `Card` inside a spanning `GridItem` fills the row height** instead of leaving a hole, and
    **`Field`s in a `Grid` row keep their inputs aligned** when one of them has a `description`.

  ## New API
  - **`AppShell.padding`** — `SpaceStep | 'none'`, default `6`. See the note above.
  - **`SwitcherLink.id`** — stable React key. Sibling entries pointing at the same `href` (three
    teams that all link to `/`, placeholder `#` links) produced duplicate-key warnings on every
    render, fixable only by distorting the data.
  - **`AreaChartSeries.type`** — `'area' | 'line'`. A dual-axis requests-vs-errors chart was not
    expressible: two opaque fills hid each other, `fill` is chart-level, and `ComboChart` is
    bar+line rather than area+line.
  - **`BadgeShape` is renamed `BadgeVariant`** (internal type, surfaced in the `.d.ts`). It typed
    the `variant` prop while reading as the type of a `shape` prop that does not exist.

  ## Documentation
  - **39 previously undocumented props and 114 missing type definitions** across `@cascivo/charts`,
    `@cascivo/flow` and `@cascivo/editor` now reach `registry.json`, `llms.txt`, the `.d.ts` and
    the docs site. Both parity guards had been resolving source through the registry's `files[]`,
    which is empty for npm-shipped packages, so 37 entries had never been checked. `AreaChart.format`
    was the visible casualty — real, documented in TSDoc, invisible to every generated surface,
    and the fix for the tick bug above.
  - **A published prop-name vocabulary** (`items` vs `rows`, `variant` vs `shape`, `kind` as the
    discriminated-union tag, and the numeric `gap={4}`) in `AI-RULES.md`, `llms.txt` and
    `CLAUDE.md`. Nine wrong prop-name guesses in one small dashboard was the largest single
    friction reported.
  - Router active-item **prefix matching**, `Card padding="none"` semantics, `DataTable` density
    and column sizing, `Button`'s inner-`<span>` DOM shape, checkbox testing, and the
    sparkline/code-splitting trade-off are documented on every surface that should carry them.

  ## CLI
  - **`cascivo create` scaffolds a project whose `lint` actually inspects TypeScript.** It
    previously exited 0 having checked **zero files**: the flat config registered no TS parser and
    no `files` pattern, so ESLint 9 skipped every `.ts`/`.tsx`.
  - The scaffold now ships Prettier, and its generated pages no longer use the inline styles its
    own `AGENTS.md` forbids — they use `Flex` with a numeric `gap`, modelling the space-scale
    convention instead of contradicting it.

### Patch Changes

- Updated dependencies [b59146f]
  - @cascivo/core@0.17.0
  - @cascivo/i18n@0.17.0

## 0.16.1

### Patch Changes

- 66b251d: Bump every published package so the next release run publishes the whole set.
  Packages that carried no substantive change of their own have fallen behind the
  rest of the workspace; this gives each of them a real new version so the
  published set stays in lockstep.
- Updated dependencies [66b251d]
  - @cascivo/core@0.16.1
  - @cascivo/i18n@0.16.1
  - @cascivo/themes@0.4.11

## 0.16.0

### Minor Changes

- dc2d9e7: Record each component's client-JavaScript cost in its manifest, and stop shipping `'use client'` from components that do not need it.

  `ComponentMeta` and `BlockMeta` gain an optional `clientJs: 'none' | 'enhancement' | 'required'`:

  - **`none`** — no client-only React API, no signal primitive, no DOM handler of its own. The
    server-rendered HTML is complete, and the component can render from a React Server
    Component without ever hydrating. Native-control wrappers land here even though they are
    interactive, because the platform supplies the interaction: `Slider` is an
    `<input type="range">`, `NativeSelect` a `<select>`, `Progress` a `<progress>`.
  - **`enhancement`** — the server HTML is correct and **no content is unreachable** with JS
    off; client JS adds interaction on top.
  - **`required`** — without client JS the component renders nothing useful, or a shell whose
    content is unreachable.

  It flows into `registry.json` and each `llms/<name>.md` automatically, so an agent choosing
  components can finally weigh their runtime cost. Nothing before this recorded it: an agent
  reading the registry could not tell that `Badge` is free while `CommandMenu` brings a dialog,
  a focus trap, a typeahead, and hydration.

  **68 components are `none`, 11 `enhancement`, 24 `required`.** The remaining 101 are
  deliberately left unclassified rather than guessed. `enhancement` versus `required` turns on
  whether content is merely hidden or genuinely unreachable, which no static scan can decide —
  a first mechanical pass cheerfully classified `Tabs`, `Carousel` and `Toast` as
  `enhancement`, and all three are wrong. Absent means unclassified, not `required`.

  `none` is derived from source and enforced in both directions by a new `client-js-parity`
  guard (in `pnpm meta:check`): a manifest cannot claim `none` while using a client-only API,
  and a clean component cannot understate itself as `enhancement`/`required` and quietly forfeit
  the RSC win. The guard also fails a `none` component that ships `'use client'`.

  **76 redundant `'use client'` directives were removed** across `@cascivo/react`'s components,
  `@cascivo/charts` (`Kpi`, `Meter`, `Sparkline`, and six internal chrome modules) and
  `@cascivo/flow` (`FlowBackground`, `FlowHandle`, `FlowPanel`). Those files use no
  client-only React API at all. On the copy-paste path the CLI writes registry sources
  verbatim, so the directive was landing in adopter projects and making purely static
  components a client boundary for nothing.

  No usage regresses. A Server Component passing `onClick` to `<Card>` already failed with the
  directive present, because functions cannot cross the boundary in either direction.

  The allowed-on-the-server API set was verified against React rather than assumed:
  `forwardRef`, `memo`, `useId` and `use` **are** exported under the `react-server` condition;
  `useState`, `useRef` and `createContext` are not.

- dc2d9e7: Add `@cascivo/core/pure`, and stop stamping `'use client'` on every `@cascivo/react` chunk.

  `@cascivo/react` previously applied a blanket `'use client'` banner to **every** emitted
  chunk, and hardcoded it into both flat entries. All 272 chunks carried it, `badge.js`
  included, and `dist/index.js` was `'use client'; export * from …` — so
  `import { Badge } from '@cascivo/react'` inside a Server Component crossed a client boundary
  at the barrel, no matter what the source said. The banner is now gone and the entries are
  bare re-exports: 86 of 272 chunks carry the directive, and the components that need no
  client JS render on the server without hydrating.

  That change was attempted once and reverted, because removing the banner broke RSC
  prerendering outright:

  ```
  Attempted to call cn() from the server but cn is on the client.
  ```

  `@cascivo/core` builds as a **single bundled chunk** whose own `'use client'` banner is
  load-bearing — the bundler collapses its 23 directive-carrying modules into one file and
  drops their per-module directives, so without it Next.js treats every hook and
  `Portal`/`Presence` as a Server Component. The side effect is that _everything_ in
  `@cascivo/core` sits behind a client boundary, including helpers that need no browser at all.

  **`@cascivo/core/pure`** is the fix: the same sources built without the banner, exporting
  exactly the transitively-pure surface — `cn`, `composeRefs`, `mergeProps`, `Slot`,
  `normalizeTone`, `normalizeProgress`, `sentimentOf`, `useId`, and their types. The subpath is
  small because it was measured, not guessed: the components that need it import only a
  handful of distinct symbols between them.

  ```tsx
  import { cn, Slot, normalizeTone } from '@cascivo/core/pure'
  ```

  **Nothing existing breaks.** `@cascivo/core` still exports every one of these, so client
  components keep their single import and no API is removed. Reach for `/pure` only from a
  component that must render on the server — exactly the set `clientJs: 'none'` names.
  **Type-only imports never need it**: they are erased at compile time, so they create no
  runtime edge, and routing a type through both specifiers makes the published `.d.ts` alias it.

  `packages/core`'s banner is untouched and must stay. Only `@cascivo/react`'s was redundant,
  because `preserveModules` keeps its chunks one-to-one with sources.

  `@cascivo/charts`, `@cascivo/flow`, `@cascivo/editor` and `@cascivo/ai` get subpath-aware
  externals (`/^@cascivo\/core($|\/)/` instead of the exact string). An exact string does not
  match `@cascivo/core/pure`, which silently bundles a second copy of `cn`/`Slot` into each
  package and duplicates their types in the published declarations — the same class of bug
  `@cascivo/core`'s own externals comment already warned about.

- dc2d9e7: Rebuild `Accordion` and `Collapsible` on native `<details>`/`<summary>`.

  Both were hand-rolled signal state machines: a `<button>` carrying `aria-expanded` and
  `aria-controls`, next to a panel CSS collapsed to zero height. With JavaScript disabled the
  panels were in the DOM but could never be opened — the content was unreachable. Both are now
  `clientJs: 'enhancement'`: the open panel renders at first paint, the disclosure works with
  JS off, and find-in-page expands a collapsed section for free.

  The button role, the expanded state, and Enter/Space activation now come from the platform
  rather than from ARIA. `role="region"` and `aria-labelledby` on the panel stay — they are
  additive and do not collide with native semantics.

  **Breaking — the rendered DOM changed.** The public component API is unchanged, so no markup
  you write needs editing, but anything reaching _into_ these components does:

  | Before                                       | After                                 |
  | -------------------------------------------- | ------------------------------------- |
  | `<div class="item">` wrapping the pair       | `<details class="item">`              |
  | `<h3><button class="trigger">`               | `<summary class="trigger"><h3>`       |
  | `aria-expanded` on the trigger               | native; the attribute is gone         |
  | `AccordionTrigger` ref → `HTMLButtonElement` | ref → `HTMLElement` (the `<summary>`) |
  - **Tests** querying `getByRole('button', { name })` or asserting `aria-expanded` must read
    `details.open` instead. Note that jsdom exposes neither the button role nor `aria-expanded`
    for a `<summary>`, and does not activate one on Enter/Space — all three are jsdom gaps, not
    behaviour changes; real browsers do all of it.
  - **CSS** selecting `.trigger` or `[data-state]` still works — both are preserved — but a
    selector written against the `<button>`/`<div>` element names needs updating.
  - `Collapsible`'s `disabled` is now enforced in the enhancement layer (`aria-disabled` plus a
    cancelled click), because `<details>` has no native disabled state. With JS off, a disabled
    `Collapsible` is still operable. That is an honest degradation of a prop that never had a
    platform equivalent.

  `type="single"` additionally emits `<details name>`, so exclusivity survives with JS off. The
  JS exclusivity logic is retained rather than delegated to the browser, since it is what
  actually drives state once hydrated.

  Open/close animates via `::details-content` (Baseline since September 2025) with
  `content-visibility` sequenced by `transition-behavior: allow-discrete`; `calc-size()` layers
  on as a Chromium-only enhancement behind a static fallback, so Firefox and Safari snap open
  instead of sliding.

  The platform behaviour is covered by a new browser canary (`pnpm no-js:check`) that mounts
  server HTML, never hydrates it, and drives it with a real keyboard — proving the base layer
  works with no JavaScript at all, which no jsdom test structurally can.

### Patch Changes

- 97da94e: Repair the two CI gates failing on `main`, and refresh the generated registry artifacts.

  No package's runtime code changes here — every bump in this release is version-only.

  **`drift`** — `clientJs` reached the component manifests, but the 103 generated
  per-component files under `apps/site/public/r/` came from a branch cut before it, so merging
  the two left every one of them a field short. Regenerated; no other artifact moved.

  **`verify`** — `isolated:check`, the canary that type-checks packed tarballs in a strict,
  non-hoisted consumer workspace, was dying in `pnpm install` rather than in the type check it
  exists to run:

  ```
  ERR_PNPM_NO_MATCHING_VERSION  No matching version found for
  @cascivo/core@^0.15.0 while fetching it from https://registry.npmjs.org/
  ```

  `pnpm pack` rewrites `workspace:^` to `^<version>`, so the packed `@cascivo/react` asked the
  registry for a version that does not exist until release day — the fixture broke on every
  version bump that landed ahead of a publish, which is exactly what happened. Every
  inter-cascivo edge is now pinned to the tarball built from the commit under test, via
  `overrides` in the fixture's `pnpm-workspace.yaml`. The location matters: pnpm 10+ no longer
  reads the `pnpm` field from `package.json` and only warns about it, so the `pnpm.overrides`
  spelling silently does nothing.

  That also closes a quieter hole. Even when the versions did resolve, the fixture type-checked
  the freshly-built `@cascivo/react` against the last **published** `@cascivo/core` rather than
  the one just built — a mix, not the build under test.

  A new guard fails the fixture if any `@cascivo/*` dependency falls outside its `PACKAGES`
  list, since such an edge would slip back to registry resolution unnoticed — the silent-skip
  failure mode a canary must never have.

- Updated dependencies [dc2d9e7]
- Updated dependencies [dc2d9e7]
- Updated dependencies [97da94e]
  - @cascivo/core@0.16.0
  - @cascivo/i18n@0.16.0
  - @cascivo/themes@0.4.10

## 0.15.0

### Minor Changes

- 9841d27: Converge the accessible-name prop on `ariaLabel`, and give `DataTable` sized columns a
  content floor.

  Ten components accepted only the DOM spelling `aria-label`, so `label` meant visible text
  on some components, an invisible name on others, and was not accepted at all on a third
  group. Every one now also accepts `ariaLabel`: `Menubar`, `NavigationMenu`, `TreeView`,
  `Swap`, `RadialProgress`, `MenuTrigger`, `SplitView` and `StatsBand` join the three that
  already did. Where the name is required (`Menubar`), an XOR union enforces that exactly one
  spelling is present, so the accessibility guarantee survives the alias. No existing code
  breaks — these are additive.

  `DataTable` columns with a `width` no longer shrink below their own longest word, so a
  sized column can't render `Buildin` / `g`; `minWidth` is now only for raising the floor
  above the content. The scroller reserves its gutter, so a table that overflows says so
  rather than appearing to have dropped columns.

### Patch Changes

- Updated dependencies [9841d27]
- Updated dependencies [9841d27]
  - @cascivo/core@0.15.0
  - @cascivo/i18n@0.15.0

## 0.14.0

### Minor Changes

- 4488d6f: Two additive props from the 2026-07-31 incident-console adopter report.

  `Timeline` items take an optional `tone` (the catalog-wide `Tone` vocabulary),
  independent of `status` and overriding it on the marker. `status` answers "where is
  this in the sequence", which is right for a tracker and wrong for the activity feed
  the manifest's `whenToUse` lists first: in a feed every entry is equally done, and
  what separates them is what produced them. There was no escape hatch — `icon` sets
  the marker's contents, not its colour, and `TimelineItem` has no `className` or
  `data-*` passthrough — so the adopter hand-rolled the component and lost the
  `<ol>`/`<li>` semantics and connector line with it.

  `ShellHeader` takes an optional `center` node, rendered between the nav and the
  right-hand cluster in a wrapper that takes the header's spare width. This is where a
  command-palette trigger belongs; `nav` accepts links only, `actions` accepts icon
  buttons only, and `end` sits after the spacer so it can neither centre nor grow. The
  only way to reach the position was to select the brand's hashed CSS-module class,
  which is the shape that broke when internal nesting last changed.

  Both are additive: existing callers are unaffected, `status` keeps its meaning, and
  the header keeps its spacer when `center` is absent.

## 0.13.1

### Patch Changes

- 3ec6aaf: Minor fixes
- Updated dependencies [3ec6aaf]
  - @cascivo/themes@0.4.9
  - @cascivo/core@0.7.1
  - @cascivo/i18n@0.2.14

## 0.13.0

### Minor Changes

- 6f318dd: Fix the 2026-07-26 adopter pair — two same-day dashboard reports on published 0.12.0.

  **The manifest's prose now reaches the shipped `.d.ts`.** Two agents built the same dashboard
  against the same version; the one who read `llms.txt` was saved by the ⚠ on `Flex`'s
  `direction` default, the one who read `@cascivo/react/dist/index.d.ts` hit it three times.
  `pnpm regen` now republishes every documented default and warning as TSDoc on the TypeScript
  member (124 components), and `tsdoc-parity` fails a PR that lets the two drift.

  **Router links have a supported styling path.** `Link` gains `asChild`, so an in-content
  router link can carry cascivo's styling without a hand-rolled copy of its CSS.
  `Button`/`IconButton`/`Item`/`Tile` set `text-decoration: none` (the UA anchor underline
  survived onto `asChild` buttons) and style `[aria-disabled='true']` like `:disabled` (an `<a>`
  can never match `:disabled`). `--cascivo-link-color` is now a declared, catalogued token.
  New guide: `docs/USING-WITH-A-ROUTER.md`.

  **`cascivo audit --ai` no longer fails correct code.** Four independent root causes: duplicate
  display names collapsing in the contract (`AppShell`, `Calendar`), `children` being looked for
  as an attribute, `required` drift the manifests were never checked for, and aliased imports
  resolving to the pre-`as` name (so a router's `<Link to>` was audited against cascivo's
  contract). A realistic router dashboard is now audited in CI and must report zero errors.

  **Charts: axis chrome and `ComboChart`.** `Axis` gains `orientation="y-right"` — a right axis
  used to draw its labels inside the plot. `rightMarginForLabels` reserves room for a right axis
  and for the final x-label's overhang (`7/26/2026` → `7/26/202`). `ComboChart` now sizes its
  margins, strides crowded category labels, ships a legend, includes the line series in its
  screen-reader table (a WCAG 2.2-AA defect), and warns on index-misaligned or wildly-mismatched
  series. Overlapping `AreaChart` fills drop opacity so the plot stops contradicting its legend.
  Every chart's `width` prop now documents that **omitting it** is the responsive mode.

  **One vocabulary for status and progress.** `Tone` (`neutral | info | success | warning |
danger`) and `Progress` (`pending | active | complete | error`) in `@cascivo/core`; `Badge`,
  `Tag`, `Status`, `Notification`, `Steps` and `Timeline` accept them plus every historical
  spelling. `Filter`/`StructuredList`/`Progress` accept `ariaLabel` alongside `aria-label`;
  `OverflowMenu` items accept `id` alongside `value`. All additive.

  **Also:** `Card padding="none"` no longer strips padding from `CardHeader`/`CardContent`;
  11 field components and the chart frame shrink correctly inside a grid/flex track; `Kpi`'s
  chrome moved from inline styles into a layered stylesheet (it was un-overridable);
  `Stat` gains `card` so it matches `Kpi`; `AppShell` extends `HTMLAttributes` so its documented
  tokens have an application point; `PieChart` gains `tooltip`; `DataTable` only uses a fixed
  layout when every column is sized, and gains `Column.minWidth`; `PageHeader` is exported.

  **Card padding no longer doubles.** A card and its `CardHeader`/`CardContent` both applied the
  padding, so a default `<Card><CardHeader>` sat its title 48px from the border. The
  subcomponents now own the inset when they are present. Found by a new computed-style canary
  that renders the shipped `dist` in headless Chromium — the class of defect (an `asChild`
  button's UA underline, a card's resolved padding) that jsdom cannot see and a stylesheet grep
  cannot prove.

### Patch Changes

- Updated dependencies [6f318dd]
  - @cascivo/core@0.7.0
  - @cascivo/themes@0.4.8
  - @cascivo/i18n@0.2.13

## 0.12.0

### Minor Changes

- 254a1a9: Fix the reactivity contract, SSR ids, and the audit's reachability (2026-07-25 adopter report)

  **`useSignal` / `useComputed` now make your component reactive.** They were raw re-exports of
  `@preact/signals-react`, so without the Babel signals transform — which no consumer app runs
  — a component reading `signal.value` in render never re-rendered. The failure was silent:
  handlers fired, signals updated, the UI froze. `docs/HEADLESS.md` had always promised these
  subscribe for you; now they do, and the promise is machine-checked rather than prose. The
  rule that survives: `useSignals()` is still required for a signal you did **not** get from a
  cascivo hook (a module-level `signal()`, a signal passed as a prop, `currentLocale()`).

  **Every reactivity primitive is now importable from `@cascivo/react`.** The prebuilt path had
  no legal move: the reactivity contract said "use `useSignal`", the SSR guide said never depend
  on `@cascivo/core`, and `useSignal` lived only in core. `useSignal`, `useComputed`,
  `useSignalEffect`, `useSignals`, `signal`, `computed`, `effect`, `batch`,
  `useControllableSignal`, `useEffectPropSignal`, `useDisclosure`, `useMachine`, `useScope`,
  `useId`, `useMediaQuery`, `useRovingFocus`, `useTypeahead`, `useAnchorPosition`,
  `DismissableLayer`, `Presence`, `Slot`, `VisuallyHidden` and more now ship from
  `@cascivo/react`. Import the `Signal`/`ReadonlySignal` **types** from `@preact/signals-react`
  (a declared peer you already have).

  **New `useEffectPropSignal`** for a controlled prop whose signal is read only inside
  `useSignalEffect`. Preact runs effects synchronously on write, so the previously documented
  `s.value = prop` idiom executed effect bodies inside React's render phase — `showModal()`,
  listener registration against a pre-commit ref, parent `setState` calls. Fourteen sites across
  `Modal`, `Sheet`, `Dropdown`, `AlertDialog`, `CommandMenu`, `HeaderPanel`, `Checkbox`,
  `Presence`, `useDraggable`, `useInfiniteScroll`, `useResizeObserver` and flow are migrated.
  `useControllableSignal` keeps its synchronous mirror, which is correct for a signal read in
  render.

  Behavioral note: effect work driven by a controlled prop now lands one microtask after the
  commit, where it always belonged. If you assert on it synchronously in a test, await the
  settle (`await act(async () => …)`).

  **`Search` and `usePopover` no longer break SSR hydration.** Both built DOM identifiers from a
  module-scoped counter that kept incrementing for the life of the server process, so it
  diverged from a freshly-loaded client on essentially every request — a mismatch React does not
  patch up, which can leave `<label for>` pointing at nothing. Both use `useId` now.

  **`cascivo audit --ai` runs in your project.** It previously searched for `apps/site/public/`,
  a directory that only exists in the cascivo monorepo, and died with "token catalog not found"
  everywhere else. The contract now ships inside the CLI (~100 KB), with `--contract <path>`,
  `--verbose`, and a cached network fallback. No setup, no network required.

  **`Kpi` gained `deltaFormat`** (`'number' | 'percent' | (delta) => string`), so a percentage
  delta renders as `+25.6%`; values are locale-formatted. **`CardHeader` gained `actions`** for
  the title-left / menu-right dashboard card, which the column default made awkward.
  **`IconButton` and `Sparkline`** now accept `ariaLabel` as an alias for `label`; exactly one
  remains required.

### Patch Changes

- 4172611: Bump every published package so the next release run publishes the whole set. The
  release drift gate had been failing on non-reproducible `regen` output (see PR #179),
  so packages carrying no substantive change of their own were left behind at versions
  older than the rest of the workspace. This changeset gives each of them a real new
  version, keeping the published set in lockstep.
- Updated dependencies [4172611]
- Updated dependencies [254a1a9]
  - @cascivo/core@0.6.0
  - @cascivo/i18n@0.2.12
  - @cascivo/themes@0.4.7

## 0.11.1

### Patch Changes

- dfc24e4: Documentation updates
- db4fa0d: Docs
- Updated dependencies [dfc24e4]
- Updated dependencies [db4fa0d]
  - @cascivo/core@0.5.3
  - @cascivo/i18n@0.2.11
  - @cascivo/themes@0.4.6

## 0.11.0

### Minor Changes

- 5c55ba7: Make the prebuilt path impossible to ship grayscale, and put the quickstart where offline/AI adopters actually read it.

  - `@cascivo/react/styles.css` now bundles the design tokens **and** the light & dark themes, not just component structure. Importing that one file yields a fully-colored app — no separate `@cascivo/themes` import required for the no-bundler path. (Size grows ~30 KB to ~305 KB / ~40 KB gzip; the other 10 themes stay opt-in via `@cascivo/themes`.)
  - `@cascivo/themes` is now a real **dependency** of `@cascivo/react`, so it installs automatically. You still import its CSS once on the bundler path (per-component CSS + one theme import), but there is no second `pnpm add` and no pnpm phantom-dependency error.
  - `ThemeProvider` emits a one-time **dev-mode** `console.warn` when it sets a `data-theme` for which no `--cascivo-color-*` token resolves — i.e. you forgot the theme CSS import and every component would render grayscale. The message names the exact fix. Production is unaffected (dead-code-eliminated).
  - The published `dist/index.d.ts` now opens with a quickstart banner (themes import, the sibling `@cascivo/charts`/`@cascivo/icons` packages, the `useSignals()` rule, and the offline `npx @cascivo/docs` docs channel) — the declaration file is the primary documentation for adopters who can't reach npmjs.com or cascivo.com.
  - Package descriptions cross-reference the family and the offline docs package.

- 5c55ba7: `useTheme()` now returns the theme **name as a plain string**, not a signal.

  `const [theme, setTheme] = useTheme()` — `theme` is a `string` you read directly (`theme === 'dark'`), and the component re-renders on change with no signal handling. Previously the first tuple element was a `Signal<string>` whose `.value` you had to read, which repeatedly led React adopters (no signals transform) to mirror the theme in `useState` — the exact anti-pattern cascivo bans.

  **Breaking:** if you read `theme.value`, drop the `.value` — `theme` is already the string (TypeScript flags this: `.value` on a `string` is an error). Code that needs the underlying signal (`computed()`, `effect()`, Preact) can get it from the new `themeSignal()` export.

  Also: the spacing-scale type used by layout `gap` props is now exported as `SpaceStep` (a single shared declaration), so compiler errors name `SpaceStep` instead of the bundler's `SpaceStep$3`/`$4` aliases.

### Patch Changes

- Updated dependencies [5c55ba7]
  - @cascivo/themes@0.4.5

## 0.10.1

### Patch Changes

- 0b6b44e: Force a version bump across every published package to verify the changesets
  publish patch fix (see the release workflow fix in PR #168): several packages
  had been stuck re-publishing their already-released version on every release
  run and failing with a spurious E403, because the "already published" error
  detection missed pnpm's actual error shape. This changeset gives every
  package a real new version so the next release run exercises a genuine
  publish for all of them, not just the ones with substantive changes.
- Updated dependencies [0b6b44e]
  - @cascivo/core@0.5.2
  - @cascivo/i18n@0.2.10

## 0.10.0

### Minor Changes

- e81a0a7: SSR now works with zero Vite config — `@cascivo/react` ships a CSS-free server build.

  The published bundle shipped per-component CSS as static side-effect imports
  (`import './button.css'`), which a bare server-side ESM loader (Node's native loader,
  workerd) cannot resolve — so every externalized Vite SSR framework (TanStack Start,
  Remix, vite-ssr) threw `Unknown file extension ".css"` on the first request unless the
  adopter added `ssr: { noExternal: [/^@cascivo\//] }`. Three adopter reports hit this.

  The build now also emits a CSS-free twin under `dist/node/`, selected by the `node`
  export condition. A bare Node loader imports it cleanly; client bundles still reach the
  CSS-bearing build via `import`/`browser`, so per-component CSS tree-shaking is unchanged.
  Import `@cascivo/react/styles.css` once for the server-rendered first paint (the server
  build carries no per-component CSS by design). `cascivoSsr()` / `ssr.noExternal` are no
  longer required (they remain harmless, and stay documented for pinned versions < 0.10).

- e81a0a7: A controlled `<ThemeProvider value={…}>` is now SSR-safe on its own.

  Previously the provider wrote `data-theme` only in a client effect, so a controlled
  provider emitted no theme attribute during SSR and the first paint was unthemed until
  hydration (a FOUC). When the theme is decided by server state, the provider now renders a
  tiny inline script that sets `data-theme` during HTML parsing — themed first paint, no
  hydration mismatch (the same markup renders on both sides; the client effect owns every
  update after hydration). Values are escaped against `</script>` breakout, and a new
  `nonce` prop forwards a CSP nonce to the script. The uncontrolled/persisted flow still
  uses `themePreloadScript()` in `<head>`, and `target`-scoped providers are unchanged.

### Patch Changes

- e81a0a7: `Field` warns in dev when it and its child control both define a `label`.

  Wrapping a labelled control (`<Field label="Email"><Input label="Email" /></Field>`)
  renders two `<label>` elements for the same control. Dev builds now emit a one-time
  `console.warn` naming the collision; production is unaffected. The fix is to omit the
  child's `label` inside a `Field` — the `Field` owns it. Docs and the `Field`/`Input`/
  `Textarea` manifests now call this out.

- e81a0a7: `setLinkComponent` now infers `LinkComponentProps` for an inline adapter.

  An inline router adapter like `setLinkComponent(({ href, ...rest }) => <Link to={href}
{...rest} />)` previously got no parameter types (the parameter was `ElementType`), so
  `href` was untyped — the exact seam where a router integration is most error-prone. An
  added overload contextually types an inline function adapter as `LinkComponentProps`, so
  `href` is inferred with no annotation. Every existing call still compiles (`'a'`, a
  Next.js `Link`, a class component) via the `ElementType` fallback overload.

- Updated dependencies [e81a0a7]
  - @cascivo/core@0.5.1

## 0.9.0

### Minor Changes

- 21e7ddb: Standardize change-handler naming on `onValueChange` for value-carrying callbacks.

  cascivo now documents one rule (in `docs/AI-RULES.md`, `CLAUDE.md`, and llms.txt): a
  handler that receives the component's **value** is `onValueChange`; one that receives a
  raw DOM `ChangeEvent` is `onChange`; item activation is `onSelect`. This makes the prop
  predictable instead of a per-component guess (2026-07-20 report, #7).

  Eight components that exposed a value-carrying `onChange` gain an `onValueChange` prop and
  mark `onChange` `@deprecated` (it still works, and takes lower precedence than
  `onValueChange`): `Toggle`, `Swap`, `Search`, `TimePicker`, `NumberInput`, `Combobox`,
  `DatePicker`, `Filter`. No behavior change for existing code; migrate to `onValueChange`
  before the deprecated alias is removed in a future major.

- 21e7ddb: Theme: an explicit `defaultTheme` now wins over the visitor's OS `prefers-color-scheme`.

  Previously both `ThemeProvider` and `themePreloadScript()` resolved the initial theme as
  `persisted > OS preference > defaultTheme`, so a "dark by default" (`defaultTheme="dark"`)
  app rendered _light_ for a light-OS visitor, and a custom `defaultTheme="midnight"` was
  replaced by `'light'`/`'dark'` from the OS (2026-07-20 adopter report). The precedence is
  now **persisted value > `defaultTheme` (if you passed one) > OS `prefers-color-scheme` >
  `'light'`**. Omit `defaultTheme` to keep the old OS-following behavior.

  `themePreloadScript()`'s JSDoc and the theming docs now spell out that the script sets
  `data-theme` before hydration — add `suppressHydrationWarning` to the `<html>` it writes
  to, or React 19 logs a hydration mismatch.

  Migration: if you passed `defaultTheme` AND relied on the OS overriding it, drop
  `defaultTheme` to follow the OS. Apps that passed nothing are unaffected.

### Patch Changes

- 21e7ddb: Expose the router-link contract as a named, documented type.

  `setLinkComponent` shipped, but the prop bag it hands a custom link was an opaque
  `ElementType` — an adopter reading the shipped `.d.ts` as documentation couldn't see
  `href`/`aria-current`/`onClick`/… or the `href → to` mapping idiom (2026-07-20 report, #6).
  `@cascivo/core` now exports a JSDoc'd `LinkComponentProps` interface, re-exported from
  `@cascivo/react`, and `setLinkComponent`'s docs show the TanStack adapter inline.

  `SideNavLinkProps.onClick` is now optional: cascivo always provides it and it only
  `preventDefault`s a disabled item, so it composes cleanly when spread onto a router
  `<Link>` (which keeps middle-click / open-in-new-tab).

- 21e7ddb: Fix the `exports` map so `import` and `types` resolve to parallel, top-level files.

  `preserveModulesRoot` pushed the real entry to `dist/react/src/index.js` — a subtree
  that didn't parallel the flat `dist/index.d.ts`, which `publint`/`arethetypeswrong`
  flag (2026-07-20 report, #8). The build now emits a one-line re-export at
  `dist/index.js`, and `exports["."]` points `import`/`default`/`types` at parallel
  top-level files. A new `pack:check` release gate (publint + attw) guards against
  exports-map regressions across all published packages.

- 21e7ddb: Raise the `@preact/signals-react` peer floor from `>=2.0.0` to `>=3.0.0`.

  React 19 removed the internal export that signals-react 2.x imports, so a 2.x
  runtime fails to load under React 19 (`SyntaxError: … '__SECRET_INTERNALS…'`). The
  old `>=2` floor let a resolver pick that broken build. signals-react 3.x still
  supports React 16.14+/17/18, so the new floor costs React-18 users nothing.

  If a lockfile carried over from an earlier install pins signals-react 2.x, run
  `cascivo doctor` — it now flags the mismatch (error on React 19, warning on React 18)
  with the exact upgrade command.

- Updated dependencies [21e7ddb]
- Updated dependencies [21e7ddb]
  - @cascivo/core@0.5.0
  - @cascivo/i18n@0.2.9

## 0.8.0

### Minor Changes

- 958fd6f: `Avatar` accepts a `name` prop and derives initials from it (grapheme-safe, first +
  last word), so `<Avatar name="Ada Lovelace" />` renders "AL" and is labeled "Ada
  Lovelace" — no need to pre-compute `fallback`. Explicit `fallback` still wins, and
  `name` also supplies the image `alt` when `src` is set without an explicit `alt`. The
  `User` composite forwards its string `name` to the Avatar automatically.
- 958fd6f: Re-export the router-link API (`setLinkComponent`, `getLinkComponent`, and the
  `LinkComponent` type) from `@cascivo/react`. Prebuilt-package (Path B) users can now
  register their framework's router `<Link>` without adding `@cascivo/core` as a direct
  dependency — importing it directly was a phantom-dependency error under pnpm, since
  `@cascivo/core` is only a transitive dep. Copied-source (Path A) projects can still
  import it from `@cascivo/core`; both resolve the same module singleton.

### Patch Changes

- Updated dependencies [958fd6f]
- Updated dependencies [958fd6f]
  - @cascivo/core@0.4.1
  - @cascivo/i18n@0.2.8

## 0.7.1

### Patch Changes

- 0a3d756: DataTable: adjacent auto-width columns no longer visually touch. Long unbroken
  cell content (commit hashes, branch names) now wraps inside its cell instead of
  spilling past the padding into the next column under `table-layout: fixed`
  (paginated tables), and the inter-column gutter is exposed as an overridable
  `--cascivo-data-table-cell-gap` component token.
- 0a3d756: Component source hygiene so vendored/copied source stays clean under strict host
  ESLint configs (e.g. `@tanstack/eslint-config`) without adopters inheriting lint
  failures in code they didn't write: inline type specifiers converted to
  top-level `import type`, provably-unnecessary type assertions removed,
  `prefer-const` applied, and stale `eslint-disable` directives dropped.
  Behavior-neutral — all component tests pass unchanged. A `pnpm lint:host-strict`
  CI guard (oxlint, no ESLint dependency) keeps the objective classes clean, and
  docs/USING-WITH-STRICT-ESLINT.md documents scoping the remaining stylistic rules
  off your components directory.

## 0.7.0

### Minor Changes

- 357ba46: Fixes from the TanStack Start dashboard adopter report (SSR + framework integration):

  - **core:** new `setLinkComponent()` / `getLinkComponent()` (and the `LinkComponent`
    type) — register your router's `Link` once at app start so cascivo's config-driven
    nav components render real router links (preserving `href`, `aria-current`, and
    active `data-state`) instead of plain `<a>`, with no `onClick` interception. See
    docs/HEADLESS.md. Also: the signal-returning hooks `useControllableSignal`,
    `useMediaQuery`, `useDisclosure`, `useMachine`, `useRovingFocus`, `useStreamBuffer`,
    and `useScope` now call `useSignals()` internally, so a plain React consumer that
    reads their signal in render stays reactive without calling `useSignals()` itself
    (matching `useTheme`/`useForm`).
  - **react:** `SideNav`, `ShellHeader`, `Header`, `Breadcrumb`, `Switcher`, `Dock`, and
    `NavigationMenu` route their links through the registered link component (above);
    `SideNavItem.render` now receives the computed icon/label node and the anchor prop
    bag so a per-item hatch no longer discards layout. `RelativeTime` is now
    hydration-safe under SSR by default (server text is kept and corrected on the
    client) — pass a fixed `now` for byte-deterministic output.
  - **charts:** `PieChart` (and the whole trig family — donut, gauge, meter, radial-bar,
    radar, sunburst, polar) now emit quantized arc/polar coordinates, so they hydrate
    cleanly under SSR instead of throwing away the server markup on cross-engine
    floating-point differences. Also quieted the shared chart `ResizeObserver` loop.

  Note for reviewers: the responsive `Grid`/`Columns`/`SettingsLayout` container fix and
  the `Fork` → git-branch icon alias ship through the copy-paste registry (private
  `@cascivo/layouts`) and the regenerated site icon catalog respectively, so they are not
  versioned here.

### Patch Changes

- Updated dependencies [357ba46]
  - @cascivo/core@0.4.0
  - @cascivo/i18n@0.2.7

## 0.6.4

### Patch Changes

- 2945720: Adopter-friction fixes (TanStack Start / Vite SSR report):

  - **vite-plugin:** new `cascivoSsr()` plugin sets `ssr.noExternal` for every
    `@cascivo/*` package, so Vite SSR / TanStack Start / workerd no longer throw
    `Unknown file extension ".css"`. See docs/USING-WITH-VITE-SSR.md.
  - **registry:** page blocks are now projected into `/r/<name>.json` and
    `/r/shadcn/block-<name>.json` (was: components only), so blocks install via the
    shadcn CLI and appear in every machine-readable surface.
  - **mcp:** new `search_icons` tool resolves an icon by intent or foreign name
    (LayoutDashboard→Dashboard, Rocket→Spaceship), backed by the icon catalog.
  - **icons:** added `GitBranch`/`GitCommit`/`GitMerge`/`GitPullRequest`, plus an
    alias layer so familiar Lucide/Radix names resolve to the cascivo export
    (surfaced as an `aliases` field in icons.catalog.json).
  - **charts:** area-chart solid-fill opacity is now the `--cascivo-chart-fill-opacity`
    token (default 0.25), raised on dark themes so fills keep their hue instead of
    muddying into the dark surface.
  - **themes:** new `--cascivo-chart-fill-opacity` token (0.4 on dark-surface themes,
    0.25 elsewhere).

## 0.6.3

### Patch Changes

- 6cb3327: Shadcn compat registry, llms-full.txt

## 0.6.2

### Patch Changes

- 2aba8dc: Layout fixes
- Updated dependencies [3b784e1]
  - @cascivo/i18n@0.2.6

## 0.6.1

### Patch Changes

- 62a02e6: DX improvements

## 0.6.0

### Minor Changes

- c335ed5: Layer order: add a declared `cascivo.blocks` slot to the canonical `@layer`
  statement (between `cascivo.theme` and `cascivo.override`), and fold the
  `@function` helpers from the undeclared `cascivo.functions` layer into
  `cascivo.tokens`.

  Previously the shipped composite blocks (`@layer cascivo.blocks.<name>`) and the
  `@function` helpers used layer names that no order statement declared, so they were
  appended **above** `cascivo.override` and silently beat the consumer escape hatch.
  They now sit in their intended slots: blocks just above themes, functions with the
  tokens.

  Migration: if you relied on a shipped block's CSS beating your
  `@layer cascivo.override { … }` rules, that was the bug this fixes — move those
  overrides to win as intended. The `cascivo create` scaffold and example apps now
  emit the 7-layer canonical statement.

## 0.5.1

### Patch Changes

- 810b8ba: Minor improvements
- Updated dependencies [810b8ba]
  - @cascivo/core@0.3.1
  - @cascivo/i18n@0.2.5

## 0.5.0

### Minor Changes

- dd05e9b: Ship one canonical CSS `@layer` order and a real override escape hatch.

  The layer order was previously restated in several places that disagreed on whether
  `theme` or `component` wins, so overriding tokens behaved differently depending on
  which stylesheet loaded first. Now a single authoritative statement —
  `@layer cascivo.reset, cascivo.base, cascivo.tokens, cascivo.component, cascivo.theme, cascivo.override;`
  — ships from `@cascivo/tokens/layers.css` and is emitted first by every entry path
  (`@cascivo/tokens`, `@cascivo/themes/all`, and the `@cascivo/react` aggregate
  `styles.css`).

  - New top-most `cascivo.override` layer: put brand/one-off overrides in
    `@layer cascivo.override { … }` and they beat tokens, components, and themes with
    no `:root:not([data-theme])` specificity fight.
  - New export `@cascivo/tokens/layers.css`.
  - The CLI scaffold (`cascivo create`) now emits the canonical order (adds
    `cascivo.base` and `cascivo.override`).

  Behavior note: the `@cascivo/themes/all` bundle now makes `theme > component`
  explicit (previously implied `component > theme` via import order). This only affects
  a consumer who relied on a component redefining a semantic token in
  `@layer cascivo.component` and winning over the active theme — an anti-pattern under
  cascade's "themes own the semantic tier" model. No token values changed.

### Patch Changes

- 483e30a: Minor improvements
- dd05e9b: Add `useTypeahead` and fix duplicate-aria-id bugs in overlay components.

  - **`@cascivo/core`:** new `useTypeahead` primitive — type-to-select buffer for
    menus/listboxes. Accumulates printable keypresses, resets after an inactivity
    window, and calls `onMatch(query)` so the consumer focuses the matching item.
    Signal/ref-based, SSR-safe, no `useEffect`.
  - **Modal / Tooltip / AlertDialog:** replaced hardcoded static aria ids (Modal,
    AlertDialog) and a `Math.random()` id (Tooltip) with `useId()`. Two of the same
    component on one page no longer emit duplicate ids, so their `aria-labelledby` /
    `aria-describedby` references resolve correctly; Tooltip ids are now stable
    (SSR-safe) and colon-free (valid in the CSS anchor name).
  - **Menu:** keyboard navigation moved off per-item `nextElementSibling` walking onto
    panel-level roving focus + `useTypeahead`, so disabled items and separators are
    skipped and Home/End, arrow-wrap, and type-to-select work.

- Updated dependencies [483e30a]
- Updated dependencies [dd05e9b]
  - @cascivo/core@0.3.0
  - @cascivo/i18n@0.2.4

## 0.4.3

### Patch Changes

- e29ad6e: Re-release: publish the packages held back when the previous release run failed its generated-docs gate.
- Updated dependencies [e29ad6e]
  - @cascivo/core@0.2.6
  - @cascivo/i18n@0.2.3

## 0.4.2

### Patch Changes

- b49e0ba: Fixed red flags.
- 6ee2f91: Experience fixes
- Updated dependencies [b49e0ba]
- Updated dependencies [1d7599a]
- Updated dependencies [6ee2f91]
  - @cascivo/core@0.2.5
  - @cascivo/i18n@0.2.2

## 0.4.1

### Patch Changes

- fc61671: Minor improvements
- Updated dependencies [fc61671]
  - @cascivo/core@0.2.4
  - @cascivo/i18n@0.2.1

## 0.4.0

### Minor Changes

- 5bafdb6: Adoption-audit fixes (waves 1–2):

  - CLI: per-command `--help` for every command (short-circuits before any prompt, fetch, or install); real `--version` (was hardcoded `0.0.0`); `init --theme <name>` / `--yes` with non-TTY defaulting; theme prompts and `theme add` now offer all 12 themes; `add` prints the `@cascivo/themes` wiring when the project doesn't import tokens yet; `add` is transactional (fetch-all-then-write — a failed fetch never leaves a partial component or a stale lockfile entry) and mixed bare + registry specs install both; registry fetches retry with backoff and fall back to the last cached copy when offline; first-party templates (`dashboard`, `auth`, `landing`) install by bare name; `@cascivo/<name>` namespace added (`@cascade/<name>` remains as a legacy alias); `doctor` no longer false-positives on hook names in comments; lockfile renamed `cascade.lock` → `cascivo.lock` (legacy file read and migrated automatically); HTTP cache moved to `~/.cascivo/cache`.
  - Registry: entries carry the real library version and per-file sha256 hashes; `cascivo update --check` diffs hashes instead of the previously inert version compare.
  - MCP: real server version (was `0.0.0`); `cascivo-mcp` bin added (`cascade-mcp` kept as a legacy alias).
  - i18n/react: `Combobox` search input, `DataTable` pagination buttons, `Dock` nav, and `Steps` list now source their aria-labels from the built-in catalog (with `labels`/`ariaLabel` prop overrides) instead of hardcoded English.

### Patch Changes

- 5bafdb6: Documentation pass (audit waves 4–5): package READMEs rewritten or corrected —
  `@cascivo/react` doc links now absolute (they dead-ended on npmjs.com),
  `@cascivo/registry` documents its real exports and consumers, and
  `@cascivo/themes` lists all 12 themes and import options. (The private
  render package's wrong ViewConfig example was also fixed.)
- Updated dependencies [5bafdb6]
  - @cascivo/i18n@0.2.0

## 0.3.8

### Patch Changes

- 6b50710: Addition chart types, and general chart improvements
- bb3c77e: Templates and further improvements
- Updated dependencies [6b50710]
- Updated dependencies [bb3c77e]
  - @cascivo/i18n@0.1.11
  - @cascivo/core@0.2.3

## 0.3.7

### Patch Changes

- f0b5654: Fixes
- Updated dependencies [f0b5654]
  - @cascivo/core@0.2.2
  - @cascivo/i18n@0.1.10

## 0.3.6

### Patch Changes

- 2458391: Improvements
- 52c08b6: Improvements
- Updated dependencies [2458391]
- Updated dependencies [52c08b6]
  - @cascivo/core@0.2.1
  - @cascivo/i18n@0.1.9

## 0.3.5

### Patch Changes

- 0c2a9f7: Tree-shakeable css

## 0.3.4

### Patch Changes

- Updated dependencies [4554af1]
  - @cascivo/core@0.2.0
  - @cascivo/i18n@0.1.8

## 0.3.3

### Patch Changes

- aa3c6f3: Introduce Editor
- Updated dependencies [aa3c6f3]
  - @cascivo/i18n@0.1.5

## 0.3.2

### Patch Changes

- 8ecc7a2: Introduce Flow
- Updated dependencies [8ecc7a2]
  - @cascivo/i18n@0.1.4

## 0.3.1

### Patch Changes

- fa55081: SideNav improvements
- Updated dependencies [fa55081]
  - @cascivo/core@0.1.3
  - @cascivo/i18n@0.1.3

## 0.3.0

### Minor Changes

- a8822a8: Integration-feedback fixes (from the bpmn-kit and pagome migrations):

  - **tokens:** `@function` helpers (`--cascivo-step`/`--cascivo-scale`) are no longer
    auto-imported from the main token CSS — they are now opt-in via the new
    `@cascivo/tokens/functions.css` export. This removes the `@import must precede all
other statements` warning and the lightningcss / Tailwind v4 `Unknown at rule:
@function` break for every consumer. Every call site already ships a static
    fallback, so default output is unchanged. Also adds the missing
    `--cascivo-text-4xl` (+ `-fluid`) type-scale token.
  - **react:** `Button` now supports `asChild` (render button styling on a real
    `<a href>`); `Sheet`'s `title` is now optional and `ReactNode`-typed (labels the
    dialog via `aria-labelledby`). Adds the conventional `"./package.json"` export.
  - **themes:** tightens the `@cascivo/tokens` peer-dependency range to `>=0.2.0`.

### Patch Changes

- a8822a8: Improvements
- 72d0086: New location
- Updated dependencies [72d0086]
  - @cascivo/core@0.1.2
  - @cascivo/i18n@0.1.2

## 0.2.1

### Patch Changes

- e9998ab: Further improvements
- Updated dependencies [e9998ab]
  - @cascivo/core@0.1.1
  - @cascivo/i18n@0.1.1

## 0.2.0

### Minor Changes

- 3454ec6: v37 migration hardening — fixes from the boringtools migration feedback.

  **Fixed (#1):** `@cascivo/react`'s `exports["./styles.css"]` pointed at a
  non-existent `./dist/cascade.css`; it now resolves to the emitted
  `./dist/cascivo.css`. Strict bundlers (Vite 6 and any tool that enforces the
  `exports` map) no longer need a `patch-package` patch to import the stylesheet.

  **BREAKING (#2/#5):** the shipped CSS `@layer` namespace was renamed from
  `cascade.*` to `cascivo.*` (`cascivo.base`, `cascivo.theme`, `cascivo.component`,
  …). Any consumer that referenced the old `@layer cascade.*` names in their own
  `@layer` ordering must rename them to `cascivo.*`. The brand is `cascivo`; the
  old name leaked into consumers' stylesheets. See `docs/CSS-LAYERS-PITFALL.md` for
  the recommended ordering (`cascivo.base < cascivo.theme < cascivo.component`).

  A `brand:check` guard (`scripts/brand-guard.mjs`) now fails CI if the old
  `cascade` brand reappears in shipped CSS layer names, package descriptions, or
  the published `@cascivo/react` entry JSDoc.

## 0.1.0

### Minor Changes

- b23575c: Initial public release of the cascivo design system. Includes:
  - `@cascivo/core` — signal/FSM runtime (Preact Signals integration)
  - `@cascivo/tokens` — CSS design tokens (primitive → semantic → component)
  - `@cascivo/themes` — light, dark, and warm first-party themes
  - `@cascivo/icons` — SVG icon component set
  - `@cascivo/i18n` — signal-driven locale store with typed catalogs
  - `@cascivo/storage` — persisted signals over localStorage/IndexedDB
  - `@cascivo/react` — prebuilt npm distribution of all components
  - `@cascivo/mcp` — MCP server exposing the component registry to AI agents
  - `@cascivo/registry` — component registry runtime (CLI dependency)
  - `cascivo` — CLI for `npx cascivo init / add / list / update`

### Patch Changes

- Updated dependencies [b23575c]
  - @cascivo/core@0.1.0
  - @cascivo/i18n@0.1.0
