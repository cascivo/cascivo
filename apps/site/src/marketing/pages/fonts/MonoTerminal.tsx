import type { CSSProperties } from 'react'
import { useId } from 'react'
import { useComputed, useSignal, useSignals } from '@cascivo/core'
import { SegmentedControl } from '@cascivo/components/segmented-control'
import { Toggle } from '@cascivo/components/toggle'
import './mono-terminal.css'

export type TerminalScenario = 'shell' | 'code' | 'tui'
export type TerminalTheme = 'light' | 'dark'
export type TerminalLineTone = 'text' | 'command' | 'muted' | 'success' | 'warning' | 'accent'

export interface TerminalLine {
  text: string
  tone?: TerminalLineTone
}

export const TERMINAL_SAMPLES: Record<
  TerminalScenario,
  { title: string; lines: readonly TerminalLine[] }
> = {
  shell: {
    title: 'git — zsh',
    lines: [
      { text: '$ git switch -c vibe/terminal-demo', tone: 'command' },
      { text: "Switched to a new branch 'vibe/terminal-demo'", tone: 'muted' },
      { text: '' },
      { text: '$ git status --short', tone: 'command' },
      { text: ' M src/terminal.tsx', tone: 'warning' },
      { text: ' M src/terminal.css', tone: 'warning' },
      { text: '' },
      { text: '$ git diff --check', tone: 'command' },
      { text: '✓ no whitespace errors', tone: 'success' },
    ],
  },
  code: {
    title: 'operators — TypeScript',
    lines: [
      { text: 'const isReady = (state: State) =>' },
      { text: "  state !== 'idle' && state !== 'loading'" },
      { text: '' },
      { text: 'const label = (count: number) =>' },
      { text: "  count === 0 ? 'no checks' : `✓ ${count} checks`" },
      { text: '' },
      { text: 'if (count >= 1 && count <= 99) {' },
      { text: '  render(label(count)) // -> ready', tone: 'success' },
      { text: '}' },
    ],
  },
  tui: {
    title: 'deployments — cascivo-tui',
    lines: [
      { text: '┌─ deployments ──────────────────────────┐', tone: 'accent' },
      { text: '│  service       status       latency    │', tone: 'muted' },
      { text: '├────────────────────────────────────────┤', tone: 'accent' },
      { text: '│  api           ✓ live         42 ms    │', tone: 'success' },
      { text: '│  web           ✓ live         68 ms    │', tone: 'success' },
      { text: '│  worker        ✓ live         91 ms    │', tone: 'success' },
      { text: '├────────────────────────────────────────┤', tone: 'accent' },
      { text: '│  requests   ██████████████████░░  92%  │' },
      { text: '│  errors     ██░░░░░░░░░░░░░░░░░░  08%  │', tone: 'warning' },
      { text: '└────────────────────────────────────────┘', tone: 'accent' },
    ],
  },
}

const SCENARIOS: readonly { label: string; value: TerminalScenario }[] = [
  { label: 'Shell', value: 'shell' },
  { label: 'Code', value: 'code' },
  { label: 'TUI', value: 'tui' },
]
const WEIGHTS = [
  { label: 'Regular', value: '400' },
  { label: 'Bold', value: '700' },
]
const THEMES: readonly { label: string; value: TerminalTheme }[] = [
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
]

export function MonoTerminal() {
  useSignals()
  const scenario = useSignal<TerminalScenario>('shell')
  const weight = useSignal<400 | 700>(400)
  const theme = useSignal<TerminalTheme>('dark')
  const ligatures = useSignal(false)
  const sample = useComputed(() => TERMINAL_SAMPLES[scenario.value])
  const baseId = useId()
  const titleId = `${baseId}-title`
  const style: CSSProperties = {
    fontFamily: "'Cascivo Mono', 'Cascivo Mono Fallback', ui-monospace, monospace",
    fontWeight: weight.value,
    fontFeatureSettings: ligatures.value ? '"ss04" 1' : '"ss04" 0',
    fontOpticalSizing: 'auto',
  }

  return (
    <div
      className="cs-mono-terminal"
      data-testid="mono-terminal"
      data-sample={scenario.value}
      data-terminal-theme={theme.value}
      data-weight={weight.value}
      data-ligatures={ligatures.value ? 'on' : 'off'}
      data-theme={theme.value === 'dark' ? 'terminal' : 'light'}
    >
      <p className="cs-terminal-intro">
        One 600-unit advance at every weight. Switch the example, try Bold, then enable{' '}
        <code>ss04</code> to draw operators without moving the cursor’s cell.
      </p>
      <div className="cs-terminal-controls">
        <div className="cs-terminal-control">
          <span className="cs-terminal-control-label">Example</span>
          <SegmentedControl
            ariaLabel="Terminal example"
            className="cs-terminal-segmented"
            size="lg"
            options={SCENARIOS.map((option) => ({ ...option }))}
            value={scenario.value}
            onValueChange={(value) => {
              scenario.value = value as TerminalScenario
            }}
            data-terminal-scenario={scenario.value}
          />
        </div>
        <div className="cs-terminal-control">
          <span className="cs-terminal-control-label">Weight</span>
          <SegmentedControl
            ariaLabel="Terminal font weight"
            className="cs-terminal-segmented"
            size="lg"
            options={WEIGHTS}
            value={String(weight.value)}
            onValueChange={(value) => {
              weight.value = value === '700' ? 700 : 400
            }}
            data-terminal-weight={weight.value}
          />
        </div>
        <div className="cs-terminal-control">
          <span className="cs-terminal-control-label">Terminal</span>
          <SegmentedControl
            ariaLabel="Terminal color theme"
            className="cs-terminal-segmented"
            size="lg"
            options={THEMES.map((option) => ({ ...option }))}
            value={theme.value}
            onValueChange={(value) => {
              theme.value = value === 'light' ? 'light' : 'dark'
            }}
            data-terminal-theme-control={theme.value}
          />
        </div>
        <div className="cs-terminal-control cs-terminal-ligatures" data-terminal-ligatures>
          <Toggle
            label="Drawn ligatures (ss04)"
            checked={ligatures.value}
            onValueChange={(checked) => {
              ligatures.value = checked
            }}
          />
        </div>
      </div>
      <div className="cs-terminal-window">
        <div className="cs-terminal-bar">
          <span className="cs-terminal-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="cs-terminal-title" id={titleId}>
            {sample.value.title}
          </span>
          <span className="cs-terminal-cell">600 / cell</span>
        </div>
        <pre className="cs-terminal-output" style={style} tabIndex={0} aria-labelledby={titleId}>
          <code>
            {sample.value.lines.map((line, index) => (
              <span
                className={`cs-terminal-line cs-terminal-line--${line.tone ?? 'text'}`}
                key={`${scenario.value}-${index}`}
              >
                {line.text || ' '}
              </span>
            ))}
          </code>
        </pre>
      </div>
      <nav className="cs-terminal-shot-links" aria-label="Saved terminal screenshots">
        <span>Saved impressions</span>
        <a href="/screenshots/cascivo-mono/terminal-shell-light.png">Shell · light PNG</a>
        <a href="/screenshots/cascivo-mono/terminal-code-dark.png">Code · dark PNG</a>
        <a href="/screenshots/cascivo-mono/terminal-tui-dark.png">TUI · dark PNG</a>
      </nav>
    </div>
  )
}
