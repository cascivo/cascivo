import { createServer } from 'node:http'
import worker from './worker.ts'

// Adapts the Worker-style handler to node:http, so the same file could later run on Workers.
createServer(async (req, res) => {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const body = Buffer.concat(chunks)
  const response = await worker.fetch(
    new Request(new URL(req.url ?? '/', 'http://localhost'), {
      method: req.method ?? 'GET',
      headers: req.headers as Record<string, string>,
      ...(body.length > 0 ? { body } : {}),
    }),
  )
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
}).listen(Number(process.env['PORT'] ?? 8787))
