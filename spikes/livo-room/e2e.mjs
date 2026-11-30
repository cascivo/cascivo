// End-to-end check of the room against `wrangler dev` (see RESULT.md). Node 22+.
// Usage: node e2e.mjs [http://localhost:8787]
import assert from 'node:assert/strict'

const origin = process.argv[2] ?? 'http://localhost:8787'
const tenant = `e2e${Date.now()}`
const base = `${origin}/t/${tenant}/r/tasks`

const put = (id, version, data) =>
  fetch(`${base}/records/${id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version, data }),
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))
const del = (id, version) =>
  fetch(`${base}/records/${id}?version=${version}`, { method: 'DELETE' }).then(async (r) => ({
    status: r.status,
    body: await r.json(),
  }))

// A subscriber that queues messages so each step can await the next one.
const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/subscribe`)
const inbox = []
let wake = null
ws.onmessage = (e) => {
  inbox.push(JSON.parse(e.data))
  wake?.()
}
const next = async () => {
  const deadline = Date.now() + 5000
  while (!inbox.length) {
    if (Date.now() > deadline) throw new Error('no WebSocket message within 5 s')
    await new Promise((r) => ((wake = r), setTimeout(r, 200)))
  }
  return inbox.shift()
}
await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)))

let step = 0
const ok = (name) => console.log(`ok ${++step} ${name}`)

assert.deepEqual(await next(), { type: 'snapshot', records: [] })
ok('subscribe gets an empty snapshot')

let r = await put('t1', null, { title: 'Ship', estimate: 3 })
assert.equal(r.status, 200)
assert.equal(r.body.record.version, 1)
let m = await next()
assert.equal(m.type, 'patch')
assert.equal(m.op, 'upsert')
assert.equal(m.record.version, 1)
ok('create is 200 v1 and broadcasts an upsert')

r = await put('t1', 1, { title: 'Ship it', done: true })
assert.equal(r.status, 200)
assert.equal(r.body.record.version, 2)
assert.equal((await next()).record.version, 2)
ok('update with the current version is v2')

r = await put('t1', 1, { title: 'mine' })
assert.equal(r.status, 409)
assert.equal(r.body.error, 'stale')
assert.deepEqual(r.body.current.data, { title: 'Ship it', done: true })
ok('stale version is 409 with the current record')

r = await put('t1', null, { title: 'dup' })
assert.equal(r.status, 409)
ok('create over an existing id is 409')

r = await put('t1', 2, { title: '', estimate: 99, extra: 1 })
assert.equal(r.status, 422)
assert.equal(r.body.errors.title[0].key, 'cascade.form.valueMissing')
assert.equal(r.body.errors.estimate[0].key, 'cascade.form.rangeOverflow')
assert.equal(r.body.errors[''][0].key, 'livo.room.unknownField')
ok('invalid data is 422 in the cascivo-server error shape')

// Keep mine: resubmit against the version the 409 returned.
r = await put('t1', 2, { title: 'mine' })
assert.equal(r.status, 200)
assert.equal(r.body.record.version, 3)
assert.equal((await next()).record.data.title, 'mine')
ok('keep mine after a 409 succeeds at v3')

const racers = await Promise.all(
  Array.from({ length: 20 }, (_, i) => put('t1', 3, { title: `racer ${i}` })),
)
const wins = racers.filter((x) => x.status === 200).length
assert.equal(wins, 1, `exactly one concurrent writer wins, got ${wins}`)
assert.equal(racers.filter((x) => x.status === 409).length, 19)
assert.equal((await next()).record.version, 4)
ok('20 concurrent writers on one version: 1 wins, 19 get 409')

let snap = await fetch(`${base}/snapshot`).then((x) => x.json())
assert.equal(snap.records.length, 1)
assert.equal(snap.records[0].version, 4)
ok('snapshot matches')

assert.equal((await del('t1', 3)).status, 409)
assert.equal((await del('t1', 4)).status, 200)
assert.deepEqual(await next(), { type: 'patch', op: 'delete', id: 't1', version: 4 })
ok('delete needs the current version and broadcasts')

snap = await fetch(`${origin}/t/other${tenant}/r/tasks/snapshot`).then((x) => x.json())
assert.deepEqual(snap.records, [])
ok("another tenant's room is separate")

assert.equal((await fetch(`${origin}/t/${tenant}/r/users/snapshot`)).status, 404)
assert.equal((await fetch(`${origin}/t/bad.tenant/r/tasks/snapshot`)).status, 400)
assert.equal((await put('a.b', null, { title: 'a' })).status, 400)
assert.equal((await put('../x', null, { title: 'a' })).status, 404)
ok('unknown resource 404, bad tenant 400, bad record id 400, traversal never reaches a record')

ws.close()
console.log(`all ${step} passed`)
