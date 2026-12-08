import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import tsx from 'shiki/langs/tsx.mjs'
import bash from 'shiki/langs/bash.mjs'
import githubDark from 'shiki/themes/github-dark.mjs'

/** Only the langs/theme the docs use: no per-grammar chunks, no wasm engine. */
export function createHighlighter(): Promise<HighlighterCore> {
  return createHighlighterCore({
    themes: [githubDark],
    langs: [tsx, bash],
    engine: createJavaScriptRegexEngine(),
  })
}
