import { z } from 'zod'

export function parsePayload<T>(schema: z.ZodType<unknown>, raw: unknown, source: string): T {
  const result = schema.safeParse(raw)
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ')
    throw new Error(`Invalid ${source}: ${details}`)
  }
  return result.data as T
}

export async function parseResponsePayload<T>(
  schema: z.ZodType<unknown>,
  response: Response,
  source: string,
): Promise<T> {
  return parsePayload(schema, await response.json(), source)
}
