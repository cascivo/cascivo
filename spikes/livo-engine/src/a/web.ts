// moduleName target for Engine A. The DOM half (template, insert, spread, delegateEvents,
// attribute helpers, reconcile) is dom-expressions' generic client runtime; its reactive
// imports ("rxcore") resolve to ./core.ts through a bundler alias.
export * from 'dom-expressions/src/client.js'
