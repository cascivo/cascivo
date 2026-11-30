// The agent replaces this handler. Keep the Worker shape: a pure `fetch(Request) => Response`.
export default {
  async fetch(_request: Request): Promise<Response> {
    return Response.json({ error: 'not found' }, { status: 404 })
  },
}
