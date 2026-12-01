export interface Field {
  name: string
  type: 'string' | 'email' | 'number' | 'boolean' | 'date' | 'enum'
  options: string[]
  optional: boolean
}
export function singularOf(resource: string): string
export function parseField(spec: string): Field
export function generate(
  resource: string,
  fieldSpecs: string[],
  options?: { singular?: string },
): Record<string, string>
export function patchIndex(source: string, resource: string): string
export function run(argv: string[], cwd?: string, log?: (line: string) => void): void
