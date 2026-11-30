// Local measurements against `wrangler dev` (workerd on this machine, local D1 = SQLite file).
// NOT production numbers. Usage: node bench.mjs [http://localhost:8787] [writes]
const origin = process.argv[2] ?? 'http://localhost:8787'
const N = Number(process.argv[3] ?? 500)
const run = Date.now()
const ms = (t) => Number((performance.now() - t).toFixed(1))
const median = (xs) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)]

async function put(base, id, version, data) {
  const r = await fetch(`${base}/records/${id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version, data }),
  })
  const body = await r.json()
  if (r.status !== 200) throw new Error(`${r.status} ${JSON.stringify(body)}`)
  return body.record.version
}

const out = {}
let t = performance.now()
await fetch(`${origin}/`).then((r) => r.text())
out.firstRequestMs = ms(t) // isolate + wasm instantiate if this is the first request after start

// Warm entry Worker alone (no Durable Object hop): the local dev request floor.
const page = []
for (let i = 0; i < 20; i++) {
  t = performance.now()
  await fetch(`${origin}/`).then((r) => r.text())
  page.push(ms(t))
}
out.warmPageMedianMs = median(page)

// First request to a room that has never existed (DO create + D1 load) vs the same room warm.
const cold = []
const warm = []
for (let i = 0; i < 20; i++) {
  const base = `${origin}/t/cold${run}x${i}/r/tasks`
  t = performance.now()
  await fetch(`${base}/snapshot`).then((r) => r.json())
  cold.push(ms(t))
  t = performance.now()
  await fetch(`${base}/snapshot`).then((r) => r.json())
  warm.push(ms(t))
}
out.newRoomFirstSnapshotMedianMs = median(cold)
out.warmSnapshotMedianMs = median(warm)

// One writer, one record, N sequential versioned writes (each waits for the previous commit).
let base = `${origin}/t/seq${run}/r/tasks`
let v = await put(base, 'r', null, { title: '0' })
t = performance.now()
for (let i = 1; i <= N; i++) v = await put(base, 'r', v, { title: String(i) })
out.sequentialWritesPerSec = Math.round(N / ((performance.now() - t) / 1000))

// 16 writers on 16 records in the same room: the room serialises them.
base = `${origin}/t/par${run}/r/tasks`
const per = Math.ceil(N / 16)
t = performance.now()
await Promise.all(
  Array.from({ length: 16 }, async (_, w) => {
    let ver = await put(base, `r${w}`, null, { title: '0' })
    for (let i = 1; i < per; i++) ver = await put(base, `r${w}`, ver, { title: String(i) })
  }),
)
out.oneRoom16WritersWritesPerSec = Math.round((per * 16) / ((performance.now() - t) / 1000))

// 16 writers in 16 rooms (tenants): shows whether the room or the host is the limit.
t = performance.now()
await Promise.all(
  Array.from({ length: 16 }, async (_, w) => {
    const b = `${origin}/t/multi${run}x${w}/r/tasks`
    let ver = await put(b, 'r', null, { title: '0' })
    for (let i = 1; i < per; i++) ver = await put(b, 'r', ver, { title: String(i) })
  }),
)
out.sixteenRoomsWritesPerSec = Math.round((per * 16) / ((performance.now() - t) / 1000))

console.log(JSON.stringify(out, null, 2))
