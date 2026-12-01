import { SESSION_ARMS, SESSION_TASKS, renderPrompt } from './kit.ts'

const [arm, task, nRaw] = process.argv.slice(2)
const n = Number(nRaw)
if (
  arm === undefined ||
  task === undefined ||
  nRaw === undefined ||
  !Number.isInteger(n) ||
  n < 1
) {
  console.error(
    `usage: render-cli.ts <${SESSION_ARMS.join('|')}> <${SESSION_TASKS.join('|')}> <attempt>=1..`,
  )
  process.exit(2)
}
try {
  process.stdout.write(renderPrompt(arm, task, n))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(2)
}
