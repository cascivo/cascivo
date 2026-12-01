import { mkdirSync, writeFileSync } from 'node:fs'
import { SESSION_ARMS, SESSION_TASKS, buildTemplate, templateFile } from './kit.ts'

// Templates are generated, not hand-edited, so the arms cannot drift apart.
mkdirSync(new URL('./prompts/', import.meta.url), { recursive: true })
for (const task of SESSION_TASKS) {
  for (const arm of SESSION_ARMS) writeFileSync(templateFile(arm, task), buildTemplate(arm, task))
}
console.log(`wrote ${SESSION_TASKS.length * SESSION_ARMS.length} templates`)
