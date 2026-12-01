interface Note {
  id: string;
  title: string;
  body: string;
  version: number;
}

const notes = new Map<string, Note>();

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(data, { status, headers });

const withEtag = (note: Note, status = 200): Response =>
  json(note, status, { ETag: `"${note.version}"` });

const notFound = (): Response => json({ error: "not found" }, 404);

// Reads the optional ?page / ?pageSize integer; returns an error message when invalid.
function intParam(raw: string | null, fallback: number, min: number, max: number): number | string {
  if (raw === null) return fallback;
  if (!/^-?\d+$/.test(raw.trim())) return "must be an integer";
  const n = Number(raw);
  if (n < min || n > max)
    return max === Infinity ? `must be at least ${min}` : `must be ${min} to ${max}`;
  return n;
}

type Validated =
  | { ok: true; title: string; body: string }
  | { ok: false; errors: Record<string, string> };

function validate(input: unknown): Validated {
  const errors: Record<string, string> = {};
  const obj = typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};
  const { title, body } = obj as Record<string, unknown>;
  if (typeof title !== "string") errors["title"] = "must be a string";
  else if (title.length < 1 || title.length > 100) errors["title"] = "must be 1 to 100 characters";
  if (typeof body !== "string") errors["body"] = "must be a string";
  else if (body.length > 2000) errors["body"] = "must be at most 2000 characters";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, title: title as string, body: body as string };
}

async function readBody(request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    return { ok: true, value: JSON.parse(await request.text()) };
  } catch {
    return { ok: false };
  }
}

const badJson = (): Response => json({ error: "bad json" }, 400);

function parseIfMatch(header: string): number | null {
  const m = /^\s*(?:W\/)?"?(\d+)"?\s*$/.exec(header);
  return m ? Number(m[1]) : null;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const method = request.method;
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/notes") {
      if (method === "POST") {
        const parsed = await readBody(request);
        if (!parsed.ok) return badJson();
        const valid = validate(parsed.value);
        if (!valid.ok) return json({ errors: valid.errors }, 422);
        const note: Note = {
          id: crypto.randomUUID(),
          title: valid.title,
          body: valid.body,
          version: 1,
        };
        notes.set(note.id, note);
        return withEtag(note, 201);
      }
      if (method === "GET") {
        const errors: Record<string, string> = {};
        const page = intParam(url.searchParams.get("page"), 1, 1, Infinity);
        const pageSize = intParam(url.searchParams.get("pageSize"), 10, 1, 50);
        if (typeof page === "string") errors["page"] = page;
        if (typeof pageSize === "string") errors["pageSize"] = pageSize;
        if (typeof page === "string" || typeof pageSize === "string") return json({ errors }, 422);
        const all = [...notes.values()];
        const start = (page - 1) * pageSize;
        return json({
          items: all.slice(start, start + pageSize),
          page,
          pageSize,
          total: all.length,
        });
      }
      return json({ error: "method not allowed" }, 405);
    }

    const match = /^\/notes\/([^/]+)$/.exec(path);
    if (!match) return notFound();
    const id = decodeURIComponent(match[1] as string);

    if (method === "GET") {
      const note = notes.get(id);
      return note ? withEtag(note) : notFound();
    }

    if (method === "PUT" || method === "DELETE") {
      const note = notes.get(id);
      if (!note) return notFound();
      const header = request.headers.get("if-match");
      if (header === null) return json({ error: "if-match required" }, 428);
      if (parseIfMatch(header) !== note.version)
        return json({ error: "version conflict", current: note }, 409);
      if (method === "DELETE") {
        notes.delete(id);
        return new Response(null, { status: 204 });
      }
      const parsed = await readBody(request);
      if (!parsed.ok) return badJson();
      const valid = validate(parsed.value);
      if (!valid.ok) return json({ errors: valid.errors }, 422);
      const updated: Note = { id, title: valid.title, body: valid.body, version: note.version + 1 };
      notes.set(id, updated);
      return withEtag(updated);
    }
    return json({ error: "method not allowed" }, 405);
  },
};
