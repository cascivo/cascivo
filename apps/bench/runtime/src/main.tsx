import { createRoot } from 'react-dom/client'
import '@cascivo/themes/light'
import { SCENARIOS } from './scenarios'

const id = new URLSearchParams(window.location.search).get('scenario') ?? ''
const scenario = SCENARIOS[id]
const body = document.body

function errorMessage(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error)
}

if (!scenario) {
  body.dataset.benchError = `unknown scenario "${id}"; one of: ${Object.keys(SCENARIOS).join(', ')}`
  body.dataset.benchReady = '1'
} else {
  const View = scenario()
  // A component that throws (LineChart at 150k points) is a result to record, not a crash:
  // the harness reads `benchError` and reports "throws".
  const root = createRoot(document.getElementById('root')!, {
    onUncaughtError: (error) => {
      body.dataset.benchError = errorMessage(error)
    },
  })
  const start = performance.now()
  root.render(<View />)
  // Two frames: the first runs after React's commit, the second after that frame painted.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      body.dataset.benchMountMs = String(performance.now() - start)
      body.dataset.benchReady = '1'
    }),
  )
}
