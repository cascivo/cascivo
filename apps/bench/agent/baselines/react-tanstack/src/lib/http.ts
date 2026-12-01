/** A non-2xx answer. `body` is the parsed JSON when there was any, so a 409 or 422 keeps its detail. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`HTTP ${status}`)
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...init.headers },
  })
  const text = await res.text()
  const body: unknown = text === '' ? undefined : JSON.parse(text)
  if (!res.ok) throw new HttpError(res.status, body)
  return body as T
}
