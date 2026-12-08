import { defineBuiltin } from './messages'

/*
 * Built-in strings for cascivo components, one export per component namespace. Components
 * call `t(builtin.<component>.<key>)` as the default and accept a `labels` prop override; en
 * values are the message defaults and de ships first-party, registered with its namespace.
 *
 * `index.ts` re-exports this module as the `builtin` namespace, and every export is a
 * `@__PURE__` call with no other module-scope statement. Together those let an
 * adopter's bundler keep only the namespaces their components read: one shared object, with
 * de registered by separate module-scope calls, put every component's strings (6.8 KB gz)
 * into every bundle. The colocated test pins the shape.
 */

export const pagination = /* @__PURE__ */ defineBuiltin(
  'cascade.pagination',
  {
    itemsPerPage: 'Items per page',
    pageOf: 'Page {page} of {total}',
    range: '{start}–{end} of {total} items',
    previous: 'Previous page',
    next: 'Next page',
    nav: 'Pagination',
  },
  {
    de: {
      itemsPerPage: 'Einträge pro Seite',
      pageOf: 'Seite {page} von {total}',
      range: '{start}–{end} von {total} Einträgen',
      previous: 'Vorherige Seite',
      next: 'Nächste Seite',
      nav: 'Seitennummerierung',
    },
  },
)

export const brightnessControl = /* @__PURE__ */ defineBuiltin(
  'cascade.brightnessControl',
  {
    label: 'Brightness',
    /** Spoken value of the slider, e.g. "70 percent". */
    valueText: '{value} percent',
  },
  {
    de: {
      label: 'Helligkeit',
      valueText: '{value} Prozent',
    },
  },
)

export const toast = /* @__PURE__ */ defineBuiltin(
  'cascade.toast',
  {
    dismiss: 'Dismiss notification',
    region: 'Notifications',
  },
  {
    de: {
      dismiss: 'Benachrichtigung schließen',
      region: 'Benachrichtigungen',
    },
  },
)

export const modal = /* @__PURE__ */ defineBuiltin(
  'cascade.modal',
  {
    close: 'Close modal',
  },
  {
    de: {
      close: 'Dialog schließen',
    },
  },
)

export const alert = /* @__PURE__ */ defineBuiltin(
  'cascade.alert',
  {
    dismiss: 'Dismiss',
  },
  {
    de: {
      dismiss: 'Schließen',
    },
  },
)

export const header = /* @__PURE__ */ defineBuiltin(
  'cascade.header',
  {
    nav: 'Main',
  },
  {
    de: {
      nav: 'Hauptnavigation',
    },
  },
)

export const search = /* @__PURE__ */ defineBuiltin(
  'cascade.search',
  {
    label: 'Search',
    placeholder: 'Search',
    clear: 'Clear search',
  },
  {
    de: {
      label: 'Suche',
      placeholder: 'Suchen',
      clear: 'Suche löschen',
    },
  },
)

export const commandMenu = /* @__PURE__ */ defineBuiltin(
  'cascade.commandMenu',
  {
    label: 'Command menu',
    placeholder: 'Type a command or search…',
    empty: 'No results found',
    back: 'Back',
    loading: 'Loading…',
    matches: '{count} matches',
    scopeLabel: 'Scope',
    clearScope: 'Clear scope',
  },
  {
    de: {
      label: 'Befehlsmenü',
      placeholder: 'Befehl oder Suche eingeben…',
      empty: 'Keine Ergebnisse',
      back: 'Zurück',
      loading: 'Wird geladen…',
      matches: '{count} Treffer',
      scopeLabel: 'Bereich',
      clearScope: 'Bereich löschen',
    },
  },
)

export const breadcrumb = /* @__PURE__ */ defineBuiltin(
  'cascade.breadcrumb',
  {
    nav: 'Breadcrumb',
  },
  {
    de: {
      nav: 'Navigationspfad',
    },
  },
)

export const toc = /* @__PURE__ */ defineBuiltin(
  'cascade.toc',
  {
    nav: 'On this page',
  },
  {
    de: {
      nav: 'Auf dieser Seite',
    },
  },
)

export const datePicker = /* @__PURE__ */ defineBuiltin(
  'cascade.datePicker',
  {
    placeholder: 'Select a date',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    clear: 'Clear date',
    open: 'Open calendar',
  },
  {
    de: {
      placeholder: 'Datum auswählen',
      previousMonth: 'Vorheriger Monat',
      nextMonth: 'Nächster Monat',
      clear: 'Datum löschen',
      open: 'Kalender öffnen',
    },
  },
)

export const combobox = /* @__PURE__ */ defineBuiltin(
  'cascade.combobox',
  {
    placeholder: 'Select an option',
    empty: 'No options found',
    clear: 'Clear selection',
    loading: 'Loading options…',
    create: 'Add “{label}”',
    resultCount: '{count} options available',
  },
  {
    de: {
      placeholder: 'Option auswählen',
      empty: 'Keine Optionen gefunden',
      clear: 'Auswahl löschen',
      loading: 'Optionen werden geladen…',
      create: '„{label}“ hinzufügen',
      resultCount: '{count} Optionen verfügbar',
    },
  },
)

export const dataTable = /* @__PURE__ */ defineBuiltin(
  'cascade.dataTable',
  {
    search: 'Search',
    empty: 'No data',
    selectAll: 'Select all rows',
    selectRow: 'Select row',
    itemsSelected: '{count} selected',
    expandRow: 'Expand row',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    columns: 'Columns',
    actions: 'Actions',
    noResults: 'No matching rows',
    clearFilters: 'Clear filters',
    filterColumn: 'Filter {column}',
    min: 'Min',
    max: 'Max',
    all: 'All',
    columnMenu: 'Options for {column}',
    sortAscending: 'Sort ascending',
    sortDescending: 'Sort descending',
    clearSort: 'Clear sort',
    moveLeft: 'Move left',
    moveRight: 'Move right',
    pinStart: 'Pin to start',
    pinEnd: 'Pin to end',
    unpin: 'Unpin',
    hideColumn: 'Hide column',
    resizeColumn: 'Resize {column}',
    editCell: 'Edit {column}',
    totals: 'Total',
    exportCsv: 'Export CSV',
  },
  {
    de: {
      search: 'Suchen',
      empty: 'Keine Daten',
      selectAll: 'Alle Zeilen auswählen',
      selectRow: 'Zeile auswählen',
      itemsSelected: '{count} ausgewählt',
      expandRow: 'Zeile aufklappen',
      previousPage: 'Vorherige Seite',
      nextPage: 'Nächste Seite',
      columns: 'Spalten',
      actions: 'Aktionen',
      noResults: 'Keine passenden Zeilen',
      clearFilters: 'Filter zurücksetzen',
      filterColumn: '{column} filtern',
      min: 'Min',
      max: 'Max',
      all: 'Alle',
      columnMenu: 'Optionen für {column}',
      sortAscending: 'Aufsteigend sortieren',
      sortDescending: 'Absteigend sortieren',
      clearSort: 'Sortierung aufheben',
      moveLeft: 'Nach links verschieben',
      moveRight: 'Nach rechts verschieben',
      pinStart: 'Am Anfang fixieren',
      pinEnd: 'Am Ende fixieren',
      unpin: 'Fixierung aufheben',
      hideColumn: 'Spalte ausblenden',
      resizeColumn: '{column} in der Breite ändern',
      editCell: '{column} bearbeiten',
      totals: 'Gesamt',
      exportCsv: 'CSV exportieren',
    },
  },
)

export const dock = /* @__PURE__ */ defineBuiltin(
  'cascade.dock',
  {
    nav: 'Main navigation',
  },
  {
    de: {
      nav: 'Hauptnavigation',
    },
  },
)

export const steps = /* @__PURE__ */ defineBuiltin(
  'cascade.steps',
  {
    label: 'Steps',
  },
  {
    de: {
      label: 'Schritte',
    },
  },
)

export const overflowMenu = /* @__PURE__ */ defineBuiltin(
  'cascade.overflowMenu',
  {
    trigger: 'More actions',
  },
  {
    de: {
      trigger: 'Weitere Aktionen',
    },
  },
)

export const sideNav = /* @__PURE__ */ defineBuiltin(
  'cascade.sideNav',
  {
    nav: 'Side navigation',
    collapse: 'Collapse navigation',
    expand: 'Expand navigation',
  },
  {
    de: {
      nav: 'Seitennavigation',
      collapse: 'Navigation einklappen',
      expand: 'Navigation ausklappen',
    },
  },
)

export const spinner = /* @__PURE__ */ defineBuiltin(
  'cascade.spinner',
  {
    label: 'Loading',
  },
  {
    de: {
      label: 'Wird geladen',
    },
  },
)

export const numberInput = /* @__PURE__ */ defineBuiltin(
  'cascade.numberInput',
  {
    increment: 'Increment',
    decrement: 'Decrement',
  },
  {
    de: {
      increment: 'Erhöhen',
      decrement: 'Verringern',
    },
  },
)

export const tag = /* @__PURE__ */ defineBuiltin(
  'cascade.tag',
  {
    dismiss: 'Remove',
  },
  {
    de: {
      dismiss: 'Entfernen',
    },
  },
)

export const appShell = /* @__PURE__ */ defineBuiltin(
  'cascade.appShell',
  {
    collapse: 'Collapse navigation',
    expand: 'Expand navigation',
    dismissError: 'Dismiss error',
  },
  {
    de: {
      collapse: 'Navigation einklappen',
      expand: 'Navigation ausklappen',
      dismissError: 'Fehler schließen',
    },
  },
)

export const charts = /* @__PURE__ */ defineBuiltin(
  'cascade.charts',
  {
    legendToggle: 'Toggle series {name}',
    noData: 'No data',
    resetZoom: 'Reset zoom',
    exportPng: 'Export PNG',
    exportSvg: 'Export SVG',
    dataView: 'Data view',
    restore: 'Restore',
  },
  {
    de: {
      legendToggle: 'Reihe {name} umschalten',
      noData: 'Keine Daten',
      resetZoom: 'Zoom zurücksetzen',
      exportPng: 'PNG exportieren',
      exportSvg: 'SVG exportieren',
      dataView: 'Datenansicht',
      restore: 'Zurücksetzen',
    },
  },
)

export const alertDialog = /* @__PURE__ */ defineBuiltin(
  'cascade.alertDialog',
  {
    confirm: 'Confirm',
    cancel: 'Cancel',
  },
  {
    de: {
      confirm: 'Bestätigen',
      cancel: 'Abbrechen',
    },
  },
)

export const sheet = /* @__PURE__ */ defineBuiltin(
  'cascade.sheet',
  {
    close: 'Close panel',
  },
  {
    de: {
      close: 'Bereich schließen',
    },
  },
)

export const bottomSheet = /* @__PURE__ */ defineBuiltin(
  'cascade.bottomSheet',
  {
    close: 'Close',
    handle: 'Drag to resize',
  },
  {
    de: {
      close: 'Schließen',
      handle: 'Zum Anpassen ziehen',
    },
  },
)

export const actionSheet = /* @__PURE__ */ defineBuiltin(
  'cascade.actionSheet',
  {
    label: 'Actions',
    cancel: 'Cancel',
  },
  {
    de: {
      label: 'Aktionen',
      cancel: 'Abbrechen',
    },
  },
)

export const reorderList = /* @__PURE__ */ defineBuiltin(
  'cascade.reorderList',
  {
    handle: 'Reorder {name}',
    grabbed: 'Picked up {name}. Position {position} of {total}.',
    moved: 'Moved {name} to position {position} of {total}.',
    dropped: 'Dropped {name} at position {position} of {total}.',
    cancelled: 'Reordering cancelled. {name} returned to its original position.',
  },
  {
    de: {
      handle: '{name} neu anordnen',
      grabbed: '{name} aufgenommen. Position {position} von {total}.',
      moved: '{name} auf Position {position} von {total} verschoben.',
      dropped: '{name} auf Position {position} von {total} abgelegt.',
      cancelled: 'Neuanordnung abgebrochen. {name} an der ursprünglichen Position.',
    },
  },
)

export const infiniteScroll = /* @__PURE__ */ defineBuiltin(
  'cascade.infiniteScroll',
  {
    loadMore: 'Load more',
    loading: 'Loading more',
  },
  {
    de: {
      loadMore: 'Mehr laden',
      loading: 'Weitere werden geladen',
    },
  },
)

export const pullToRefresh = /* @__PURE__ */ defineBuiltin(
  'cascade.pullToRefresh',
  {
    pull: 'Pull to refresh',
    release: 'Release to refresh',
    refreshing: 'Refreshing',
  },
  {
    de: {
      pull: 'Zum Aktualisieren ziehen',
      release: 'Zum Aktualisieren loslassen',
      refreshing: 'Wird aktualisiert',
    },
  },
)

export const fileUploader = /* @__PURE__ */ defineBuiltin(
  'cascade.fileUploader',
  {
    label: 'Upload files',
    drop: 'Drag and drop files here or click to upload',
    remove: 'Remove {name}',
    uploading: 'Uploading',
    complete: 'Upload complete',
    error: 'Upload failed',
    status: { one: '{count} file: {state}', other: '{count} files: {state}' },
  },
  {
    de: {
      label: 'Dateien hochladen',
      drop: 'Dateien hier ablegen oder klicken zum Hochladen',
      remove: '{name} entfernen',
      uploading: 'Wird hochgeladen',
      complete: 'Hochladen abgeschlossen',
      error: 'Hochladen fehlgeschlagen',
      status: { one: '{count} Datei: {state}', other: '{count} Dateien: {state}' },
    },
  },
)

export const passwordInput = /* @__PURE__ */ defineBuiltin(
  'cascade.passwordInput',
  {
    reveal: 'Show password',
    hide: 'Hide password',
    strengthWeak: 'weak',
    strengthFair: 'fair',
    strengthGood: 'good',
    strengthStrong: 'strong',
    strengthLabel: 'Password strength: {level}',
  },
  {
    de: {
      reveal: 'Passwort anzeigen',
      hide: 'Passwort verbergen',
      strengthWeak: 'schwach',
      strengthFair: 'mäßig',
      strengthGood: 'gut',
      strengthStrong: 'stark',
      strengthLabel: 'Passwortstärke: {level}',
    },
  },
)

export const multiSelect = /* @__PURE__ */ defineBuiltin(
  'cascade.multiSelect',
  {
    label: 'Options',
    placeholder: 'Select options',
    selected: '{count} selected',
    search: 'Search options',
    noResults: 'No options found',
    loading: 'Loading options…',
    clear: 'Clear selection',
    remove: 'Remove {label}',
    selectAll: 'Select all',
    clearAll: 'Clear all',
    create: 'Add “{label}”',
    selectionChanged: '{count} of {total} selected',
    maxReached: 'Maximum of {max} selected',
  },
  {
    de: {
      label: 'Optionen',
      placeholder: 'Optionen auswählen',
      selected: '{count} ausgewählt',
      search: 'Optionen durchsuchen',
      noResults: 'Keine Optionen gefunden',
      loading: 'Optionen werden geladen…',
      clear: 'Auswahl löschen',
      remove: '{label} entfernen',
      selectAll: 'Alle auswählen',
      clearAll: 'Alle entfernen',
      create: '„{label}“ hinzufügen',
      selectionChanged: '{count} von {total} ausgewählt',
      maxReached: 'Maximal {max} ausgewählt',
    },
  },
)

export const tagsInput = /* @__PURE__ */ defineBuiltin(
  'cascade.tagsInput',
  {
    label: 'Tags',
    remove: 'Remove {tag}',
    placeholder: 'Add tag…',
  },
  {
    de: {
      label: 'Schlagwörter',
      remove: '{tag} entfernen',
      placeholder: 'Tag hinzufügen…',
    },
  },
)

export const otpInput = /* @__PURE__ */ defineBuiltin(
  'cascade.otpInput',
  {
    label: 'One-time code',
    digit: 'Digit {n}',
  },
  {
    de: {
      label: 'Einmalcode',
      digit: 'Ziffer {n}',
    },
  },
)

export const ai = /* @__PURE__ */ defineBuiltin(
  'cascade.ai',
  {
    generating: 'Generating…',
    done: 'Done',
    error: 'Error',
    send: 'Send',
    placeholder: 'Type a message…',
    you: 'You',
    assistant: 'Assistant',
  },
  {
    de: {
      generating: 'Wird generiert…',
      done: 'Fertig',
      error: 'Fehler',
      send: 'Senden',
      placeholder: 'Nachricht eingeben…',
      you: 'Du',
      assistant: 'Assistent',
    },
  },
)

export const typingIndicator = /* @__PURE__ */ defineBuiltin(
  'cascade.typingIndicator',
  {
    label: 'Assistant is typing',
  },
  {
    de: {
      label: 'Assistent schreibt',
    },
  },
)

export const aiStatus = /* @__PURE__ */ defineBuiltin(
  'cascade.aiStatus',
  {
    thinking: 'Thinking…',
    generating: 'Generating a response…',
    complete: 'Done',
    error: 'Something went wrong',
    stopped: 'Stopped',
    stop: 'Stop',
  },
  {
    de: {
      thinking: 'Denkt nach…',
      generating: 'Antwort wird generiert…',
      complete: 'Fertig',
      error: 'Etwas ist schiefgelaufen',
      stopped: 'Angehalten',
      stop: 'Anhalten',
    },
  },
)

export const reasoning = /* @__PURE__ */ defineBuiltin(
  'cascade.reasoning',
  {
    thinking: 'Thinking…',
    thoughtFor: { one: 'Thought for {count} second', other: 'Thought for {count} seconds' },
    label: 'Reasoning',
  },
  {
    de: {
      thinking: 'Denkt nach…',
      thoughtFor: { one: '{count} Sekunde nachgedacht', other: '{count} Sekunden nachgedacht' },
      label: 'Gedankengang',
    },
  },
)

export const aiBadge = /* @__PURE__ */ defineBuiltin(
  'cascade.aiBadge',
  {
    text: 'AI',
    explain: 'Show information',
    description: 'AI-generated',
    revert: 'Revert to AI suggestion',
  },
  {
    de: {
      text: 'KI',
      explain: 'Informationen anzeigen',
      description: 'KI-generiert',
      revert: 'KI-Vorschlag wiederherstellen',
    },
  },
)

export const chainOfThought = /* @__PURE__ */ defineBuiltin(
  'cascade.chainOfThought',
  {
    pending: 'Pending',
    active: 'In progress',
    complete: 'Done',
    error: 'Failed',
  },
  {
    de: {
      pending: 'Ausstehend',
      active: 'In Bearbeitung',
      complete: 'Erledigt',
      error: 'Fehlgeschlagen',
    },
  },
)

export const toolCall = /* @__PURE__ */ defineBuiltin(
  'cascade.toolCall',
  {
    pending: 'Pending',
    running: 'Running',
    awaitingApproval: 'Awaiting approval',
    complete: 'Completed',
    error: 'Error',
    denied: 'Denied',
    input: 'Input',
    output: 'Output',
    errorHeading: 'Error',
  },
  {
    de: {
      pending: 'Ausstehend',
      running: 'Läuft',
      awaitingApproval: 'Wartet auf Freigabe',
      complete: 'Abgeschlossen',
      error: 'Fehler',
      denied: 'Abgelehnt',
      input: 'Eingabe',
      output: 'Ausgabe',
      errorHeading: 'Fehler',
    },
  },
)

export const sources = /* @__PURE__ */ defineBuiltin(
  'cascade.sources',
  {
    summary: { one: 'Used {count} source', other: 'Used {count} sources' },
  },
  {
    de: {
      summary: { one: '{count} Quelle verwendet', other: '{count} Quellen verwendet' },
    },
  },
)

export const inlineCitation = /* @__PURE__ */ defineBuiltin(
  'cascade.inlineCitation',
  {
    source: 'Source {index}',
  },
  {
    de: {
      source: 'Quelle {index}',
    },
  },
)

export const aiDisclaimer = /* @__PURE__ */ defineBuiltin(
  'cascade.aiDisclaimer',
  {
    text: 'AI-generated content may be incorrect.',
  },
  {
    de: {
      text: 'KI-generierte Inhalte können fehlerhaft sein.',
    },
  },
)

export const messageActions = /* @__PURE__ */ defineBuiltin(
  'cascade.messageActions',
  {
    group: 'Message actions',
    good: 'Good response',
    bad: 'Bad response',
    regenerate: 'Regenerate',
    recorded: 'Thanks for your feedback',
  },
  {
    de: {
      group: 'Nachrichtenaktionen',
      good: 'Gute Antwort',
      bad: 'Schlechte Antwort',
      regenerate: 'Neu generieren',
      recorded: 'Danke für dein Feedback',
    },
  },
)

export const promptSuggestions = /* @__PURE__ */ defineBuiltin(
  'cascade.promptSuggestions',
  {
    group: 'Suggested prompts',
  },
  {
    de: {
      group: 'Vorgeschlagene Prompts',
    },
  },
)

export const contextMeter = /* @__PURE__ */ defineBuiltin(
  'cascade.contextMeter',
  {
    label: 'Context',
    usage: '{used} of {max} tokens used ({percent})',
  },
  {
    de: {
      label: 'Kontext',
      usage: '{used} von {max} Tokens verwendet ({percent})',
    },
  },
)

export const terminal = /* @__PURE__ */ defineBuiltin(
  'cascade.terminal',
  {
    label: 'Terminal',
  },
  {
    de: {
      label: 'Terminal',
    },
  },
)

export const shellHeader = /* @__PURE__ */ defineBuiltin(
  'cascade.shellHeader',
  {
    skipToContent: 'Skip to main content',
    nav: 'Main',
    openMenu: 'Open navigation',
    closeMenu: 'Close navigation',
  },
  {
    de: {
      skipToContent: 'Zum Hauptinhalt springen',
      nav: 'Hauptnavigation',
      openMenu: 'Navigation öffnen',
      closeMenu: 'Navigation schließen',
    },
  },
)

export const headerPanel = /* @__PURE__ */ defineBuiltin(
  'cascade.headerPanel',
  {
    close: 'Close panel',
  },
  {
    de: {
      close: 'Panel schließen',
    },
  },
)

export const switcher = /* @__PURE__ */ defineBuiltin(
  'cascade.switcher',
  {
    label: 'Switch application',
  },
  {
    de: {
      label: 'Anwendung wechseln',
    },
  },
)

export const copyButton = /* @__PURE__ */ defineBuiltin(
  'cascade.copyButton',
  {
    copy: 'Copy',
    copied: 'Copied',
  },
  {
    de: {
      copy: 'Kopieren',
      copied: 'Kopiert',
    },
  },
)

export const shareMenu = /* @__PURE__ */ defineBuiltin(
  'cascade.shareMenu',
  {
    share: 'Share',
    copyLink: 'Copy link',
    copied: 'Link copied',
    more: 'More options…',
    server: 'Your Mastodon server',
    shareOn: 'Share on {network}',
  },
  {
    de: {
      share: 'Teilen',
      copyLink: 'Link kopieren',
      copied: 'Link kopiert',
      more: 'Weitere Optionen…',
      server: 'Dein Mastodon-Server',
      shareOn: 'Auf {network} teilen',
    },
  },
)

export const skipNav = /* @__PURE__ */ defineBuiltin(
  'cascade.skipNav',
  {
    label: 'Skip to content',
  },
  {
    de: {
      label: 'Zum Inhalt springen',
    },
  },
)

export const form = /* @__PURE__ */ defineBuiltin(
  'cascade.form',
  {
    required: 'Required',
    invalid: 'Invalid value',
  },
  {
    de: {
      required: 'Pflichtfeld',
      invalid: 'Ungültiger Wert',
    },
  },
)

export const label = /* @__PURE__ */ defineBuiltin(
  'cascade.label',
  {
    required: 'Required',
  },
  {
    de: {
      required: 'Erforderlich',
    },
  },
)

export const inlineLoading = /* @__PURE__ */ defineBuiltin(
  'cascade.inlineLoading',
  {
    active: 'Loading',
    finished: 'Loaded',
    error: 'Error',
  },
  {
    de: {
      active: 'Wird geladen',
      finished: 'Geladen',
      error: 'Fehler',
    },
  },
)

export const notification = /* @__PURE__ */ defineBuiltin(
  'cascade.notification',
  {
    dismiss: 'Dismiss',
  },
  {
    de: {
      dismiss: 'Schließen',
    },
  },
)

export const treeView = /* @__PURE__ */ defineBuiltin(
  'cascade.treeView',
  {
    loading: 'Loading…',
    expand: 'Expand',
    collapse: 'Collapse',
  },
  {
    de: {
      loading: 'Wird geladen…',
      expand: 'Aufklappen',
      collapse: 'Zuklappen',
    },
  },
)

export const carousel = /* @__PURE__ */ defineBuiltin(
  'cascade.carousel',
  {
    region: 'Carousel',
    previous: 'Previous slide',
    next: 'Next slide',
    slide: '{n} of {total}',
    goTo: 'Go to slide {n}',
    choose: 'Choose slide to display',
    play: 'Start automatic slide show',
    pause: 'Stop automatic slide show',
  },
  {
    de: {
      region: 'Karussell',
      previous: 'Vorherige Folie',
      next: 'Nächste Folie',
      slide: '{n} von {total}',
      goTo: 'Zu Folie {n}',
      choose: 'Anzuzeigende Folie wählen',
      play: 'Automatische Diashow starten',
      pause: 'Automatische Diashow anhalten',
    },
  },
)

export const calendar = /* @__PURE__ */ defineBuiltin(
  'cascade.calendar',
  {
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    today: 'Today',
    weekNumber: 'Week',
  },
  {
    de: {
      previousMonth: 'Vorheriger Monat',
      nextMonth: 'Nächster Monat',
      today: 'Heute',
      weekNumber: 'Woche',
    },
  },
)

export const colorPicker = /* @__PURE__ */ defineBuiltin(
  'cascade.colorPicker',
  {
    hue: 'Hue',
    alpha: 'Alpha',
    colorArea: 'Saturation and brightness',
    saturation: 'Saturation',
    brightness: 'Brightness',
    eyedropper: 'Pick a color from the screen',
    presets: 'Preset colors',
    hex: 'Color value',
    value: 'Selected color {color}',
  },
  {
    de: {
      hue: 'Farbton',
      alpha: 'Alpha',
      colorArea: 'Sättigung und Helligkeit',
      saturation: 'Sättigung',
      brightness: 'Helligkeit',
      eyedropper: 'Farbe vom Bildschirm wählen',
      presets: 'Vordefinierte Farben',
      hex: 'Farbwert',
      value: 'Ausgewählte Farbe {color}',
    },
  },
)

export const drawer = /* @__PURE__ */ defineBuiltin(
  'cascade.drawer',
  {
    close: 'Close',
  },
  {
    de: {
      close: 'Schließen',
    },
  },
)

export const menuButton = /* @__PURE__ */ defineBuiltin(
  'cascade.menuButton',
  {
    open: 'Open menu',
  },
  {
    de: {
      open: 'Menü öffnen',
    },
  },
)

export const resizable = /* @__PURE__ */ defineBuiltin(
  'cascade.resizable',
  {
    handle: 'Resize panels',
  },
  {
    de: {
      handle: 'Bereiche anpassen',
    },
  },
)

export const codeSnippet = /* @__PURE__ */ defineBuiltin(
  'cascade.codeSnippet',
  {
    copy: 'Copy code',
    copied: 'Copied',
  },
  {
    de: {
      copy: 'Code kopieren',
      copied: 'Kopiert',
    },
  },
)

export const dateRangePicker = /* @__PURE__ */ defineBuiltin(
  'cascade.dateRangePicker',
  {
    label: 'Date range',
    placeholder: 'Select a date range',
    start: 'Start date',
    end: 'End date',
    apply: 'Apply',
    clear: 'Clear',
  },
  {
    de: {
      label: 'Zeitraum',
      placeholder: 'Zeitraum auswählen',
      start: 'Startdatum',
      end: 'Enddatum',
      apply: 'Anwenden',
      clear: 'Löschen',
    },
  },
)

export const toggletip = /* @__PURE__ */ defineBuiltin(
  'cascade.toggletip',
  {
    label: 'More information',
  },
  {
    de: {
      label: 'Weitere Informationen',
    },
  },
)

export const avatarGroup = /* @__PURE__ */ defineBuiltin(
  'cascade.avatarGroup',
  {
    more: '{count} more',
  },
  {
    de: {
      more: '{count} weitere',
    },
  },
)

export const comparison = /* @__PURE__ */ defineBuiltin(
  'cascade.comparison',
  {
    label: 'Comparison slider',
  },
  {
    de: {
      label: 'Vergleichsregler',
    },
  },
)

export const qrCode = /* @__PURE__ */ defineBuiltin(
  'cascade.qrCode',
  {
    label: 'QR code',
  },
  {
    de: {
      label: 'QR-Code',
    },
  },
)

export const flow = /* @__PURE__ */ defineBuiltin(
  'cascade.flow',
  {
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    fitView: 'Fit view',
    minimap: 'Minimap',
    play: 'Play',
    pause: 'Pause',
    next: 'Next step',
    previous: 'Previous step',
    restart: 'Restart',
    step: 'Step {current} of {total}',
  },
  {
    de: {
      zoomIn: 'Vergrößern',
      zoomOut: 'Verkleinern',
      fitView: 'Ansicht anpassen',
      minimap: 'Übersichtskarte',
      play: 'Abspielen',
      pause: 'Pause',
      next: 'Nächster Schritt',
      previous: 'Vorheriger Schritt',
      restart: 'Neu starten',
      step: 'Schritt {current} von {total}',
    },
  },
)

export const logViewer = /* @__PURE__ */ defineBuiltin(
  'cascade.logViewer',
  {
    label: 'Log output',
    search: 'Search log',
    follow: 'Following',
    paused: 'Jump to latest',
    copy: 'Copy',
    copied: 'Copied',
    empty: 'No log output',
    matches: '{count} matches',
    lines: '{count} lines',
  },
  {
    de: {
      label: 'Protokollausgabe',
      search: 'Protokoll durchsuchen',
      follow: 'Folgt',
      paused: 'Zum Neuesten springen',
      copy: 'Kopieren',
      copied: 'Kopiert',
      empty: 'Keine Protokollausgabe',
      matches: '{count} Treffer',
      lines: '{count} Zeilen',
    },
  },
)

export const editor = /* @__PURE__ */ defineBuiltin(
  'cascade.editor',
  {
    label: 'Code editor',
    code: 'Code',
    find: 'Find',
    replace: 'Replace',
    findPlaceholder: 'Find',
    replacePlaceholder: 'Replace with',
    next: 'Next match',
    previous: 'Previous match',
    replaceOne: 'Replace',
    replaceAll: 'Replace all',
    close: 'Close',
    matchCase: 'Match case',
    toggleReplace: 'Toggle replace',
    noMatches: 'No results',
    findCount: '{current} of {total}',
    commandMenu: 'Command menu',
    commandMenuEmpty: 'No commands',
  },
  {
    de: {
      label: 'Code-Editor',
      code: 'Code',
      find: 'Suchen',
      replace: 'Ersetzen',
      findPlaceholder: 'Suchen',
      replacePlaceholder: 'Ersetzen durch',
      next: 'Nächster Treffer',
      previous: 'Vorheriger Treffer',
      replaceOne: 'Ersetzen',
      replaceAll: 'Alle ersetzen',
      close: 'Schließen',
      matchCase: 'Groß-/Kleinschreibung',
      toggleReplace: 'Ersetzen umschalten',
      noMatches: 'Keine Treffer',
      findCount: '{current} von {total}',
      commandMenu: 'Befehlsmenü',
      commandMenuEmpty: 'Keine Befehle',
    },
  },
)

export const alerts = /* @__PURE__ */ defineBuiltin(
  'cascade.alerts',
  {
    listLabel: 'Alerts',
    empty: 'No active alerts',
    acknowledge: 'Acknowledge',
    acknowledgeNamed: 'Acknowledge {title}',
    unacknowledged: 'Unacknowledged',
    acknowledged: 'Acknowledged',
    critical: 'Critical',
    high: 'High',
    medium: 'Medium',
    low: 'Low',
    diagnostic: 'Diagnostic',
    summary: {
      one: '{count} alert, {unacked} unacknowledged',
      other: '{count} alerts, {unacked} unacknowledged',
    },
    summaryNone: 'No alerts',
    severityCount: '{count} {severity}',
  },
  {
    de: {
      listLabel: 'Alarme',
      empty: 'Keine aktiven Alarme',
      acknowledge: 'Quittieren',
      acknowledgeNamed: '{title} quittieren',
      unacknowledged: 'Nicht quittiert',
      acknowledged: 'Quittiert',
      critical: 'Kritisch',
      high: 'Hoch',
      medium: 'Mittel',
      low: 'Niedrig',
      diagnostic: 'Diagnose',
      summary: {
        one: '{count} Alarm, {unacked} nicht quittiert',
        other: '{count} Alarme, {unacked} nicht quittiert',
      },
      summaryNone: 'Keine Alarme',
      severityCount: '{count} {severity}',
    },
  },
)

export const a2ui = /* @__PURE__ */ defineBuiltin(
  'cascade.a2ui',
  {
    openMedia: 'Open media',
    invalid: 'Invalid value',
    dialog: 'Dialog',
    /** Placeholder of a single-choice picker with nothing selected. */
    choose: 'Choose…',
    /** Names the time half of a date-and-time input, after its label. */
    time: 'Time',
  },
  {
    de: {
      openMedia: 'Medien öffnen',
      invalid: 'Ungültiger Wert',
      dialog: 'Dialog',
      choose: 'Bitte wählen…',
      time: 'Uhrzeit',
    },
  },
)
