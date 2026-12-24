import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIXTURES = join(HERE, '..', '__fixtures__', 'a2ui', 'v1_0')
const read = (name: string) => JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')) as object
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false })
ajv.addSchema(read('common_types.json'))
const validate = ajv.compile(read('renderer_to_agent.json'))

export function officialRendererErrors(message: unknown): string[] {
  if (validate(message)) return []
  return (validate.errors ?? []).map(
    (error) => `${error.instancePath} ${error.message ?? 'Invalid renderer message'}`,
  )
}
