# livo P0a: resource room spike (W2)

Proposal: `docs/proposals/rich-client/PROPOSAL.md` §3.7, §3.8, §5 (P0a row). Run on 2026-11-30.

## What was built

- `crates/cascivo-worker/src/room/` (feature `room`, on by default, additive):
  - `core.rs`, pure and native-tested: `Schema` (reuses `cascivo_server::Rule`, so the 422 body
    uses the same `cascade.form.*` keys as the htmx server), `RoomState::plan` (version check,
    then schema) and `apply`, `Patch` (`upsert` / `delete`, whole-record versions).
  - `mod.rs`: `ResourceRoom` (the Durable Object body), `resource_room!(Class, CONFIG)` (the
    class must live in the Worker's own crate) and `route()` (`/t/{tenant}/r/{resource}/..` to
    the stub named `tenant/resource`; an unknown resource is a 404 before a DO is created).
- Write path: lock the room, plan, conditional D1 write (`UPDATE .. WHERE version = ?`,
  `INSERT .. ON CONFLICT DO NOTHING`), apply in memory, broadcast. A D1 error drops the cache, so
  the next event reloads from D1. Stale version: 409 `{ current }`. Bad data: 422 `{ errors }`.
- Subscribe: a hibernatable WebSocket (`state.accept_web_socket`). The first message is a
  snapshot, then patches. Clients apply an upsert only if its version is newer.
- `spikes/livo-room/`: a Worker with a `tasks` schema, a page with the 409 form flow
  (`GET /`: field diff, keep mine or take theirs, a `changed remotely` flag per field, reconnect),
  `e2e.mjs` (12 checks) and `bench.mjs`.

## How to run (local only; nothing was deployed)

```sh
cargo install worker-build --version 0.9.0 --locked   # once
cd spikes/livo-room
npx wrangler@4 d1 migrations apply DB --local
npx wrangler@4 dev --port 8787                        # runs `worker-build --release`
node e2e.mjs http://localhost:8787                    # second shell
node bench.mjs http://localhost:8787 300
```

A real-account run (owner's OK first): set a real `database_id`, `wrangler deploy` (workers_dev
only), then run both scripts against the `*.workers.dev` URL.

**Tests:** 8 native room tests in `cascivo-worker` plus 1 in the spike. The e2e run against
`wrangler dev` passes **12/12**, including 20 concurrent writers on one version (1 wins, 19 get 409).

## Measurements

**Local only** (wrangler 4.169.1 / workerd in this container, local D1 = SQLite); **not
production**. Two warm bench runs; a run during a cargo build was about 2x slower.

| Metric                                     | Value                         | Limit / note                                    |
| ------------------------------------------ | ----------------------------- | ----------------------------------------------- |
| wasm (wasm-opt, `opt-level="s"`, LTO)      | 503,654 B raw, 210,269 B gzip | Workers: 64 MiB, "no compressed size limit" [L] |
| Upload as wrangler reports it              | 537.75 KiB / gzip 218.63 KiB  | dry run                                         |
| Cold start: `wrangler dev` ready           | 5.3 s                         | dev tooling only                                |
| Cold start: first request after ready      | 54-56 ms (3 restarts)         | startup limit 1 s [L]                           |
| First request to a new room (DO + D1 load) | 8-11 ms median                | warm room snapshot 4.4-5.8 ms                   |
| Warm entry Worker only (no DO hop)         | 4.2-5.2 ms median             | local request floor                             |
| Sequential writes, 1 writer, 1 room        | 116-144 /s                    | each write waits for its D1 round trip          |
| 16 writers, 1 room                         | 275-297 /s                    | serialised by the room                          |
| 16 writers, 16 rooms                       | 357-377 /s                    | host-bound locally, not room-bound              |

## Limits found

1. **The write ceiling is 1 / D1 round trip, not the DO's ~1,000 req/s soft limit** [DL]. The
   lock is held across the D1 call: D1 is a subrequest, not storage, so the input gate does not
   serialise writes. At 10 ms per D1 round trip that is about 100 writes/s per room; at 30 ms it
   is about 33/s. Locally D1 is in-process. **Measure production D1 latency from a DO first.** If
   it binds: make DO SQLite (`storage().sql()`, sub-ms) the room's source of truth and mirror to
   D1 asynchronously, use a location hint near the D1 primary, or shard rooms by record range.
2. The room holds a tenant's whole resource in memory (128 MB isolate [L]); large ones need paging.
3. No record size cap in the library: a text `Rule` without `max_len` accepts any length.
   `livo generate` should require `max_len`, or the room should cap the body.
4. `state.id().name()` is not guaranteed inside the object, so the room reads tenant and
   resource from the forwarded path and fails closed if a present name differs.
5. The spike takes the tenant from the URL. Production must derive it from Access identity.

## Cost per tenant (Workers Paid, published prices as fetched 2026-11-30)

Assumed internal-tool tenant: 20 users, 5 resources, 22 workdays a month, 200 writes per user
per day (88k writes a month), 10 page loads per user per day subscribing to 5 rooms (22k
WebSocket upgrades), 1k records per resource.

| Item                                                       | Volume / month | Price                             | Cost       |
| ---------------------------------------------------------- | -------------- | --------------------------------- | ---------- |
| Worker requests                                            | ~110k          | $0.30/M over 10M incl. [W]        | ~$0.03     |
| DO requests (writes + upgrades; outgoing WS messages free) | ~110k          | $0.15/M over 1M incl. [D]         | ~$0.02     |
| D1 rows written (row + PK index, about 2 per write)        | ~176k          | $1.00/M over 50M incl. [D1]       | ~$0.18     |
| D1 rows read (snapshot loads)                              | ~22M at most   | $0.001/M over 25B incl. [D1]      | ~$0.00     |
| DO duration, hibernating, about 1 s active per write       | ~11k GB-s      | $12.50/M GB-s over 400k incl. [D] | ~$0.14     |
| **Total, at list price (before included amounts)**         |                |                                   | **~$0.37** |

The included allowances plus the $5/month account minimum [W] cover roughly 30 such tenants
before any overage. **Hibernation is the cost driver.** With SSE or a non-hibernated `accept()`,
the object is billed for duration while any tab is open [D]: 5 rooms × 8 h × 22 d × 0.125 GB is
about 396k GB-s, or about **$5 per tenant per month**. That is ~15x more, so rooms must use the
Hibernation API. track-lite-htmx's SSE pattern should not be reused for rooms.

Sources: [D] developers.cloudflare.com/durable-objects/platform/pricing/ (modified 2026-11-13;
its SQLite storage billing note still reads "will be enabled January 2026", treated as live);
[DL] /durable-objects/platform/limits/; [D1] /d1/platform/pricing/ (2026-10-30);
[W] /workers/platform/pricing/ (2026-11-18); [L] /workers/platform/limits/ (2026-11-25).

## workers-rs gaps vs the JS runtime (worker 0.9.0)

| Feature                 | workers-rs                                                                                                                   | Effect here                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DO RPC                  | Experimental. A Rust DO cannot expose typed methods without hand-written wasm-bindgen; no class instances or stub forwarding | The room speaks HTTP + JSON through `fetch`. JS would call `stub.write(..)`                                                                                         |
| SQLite storage          | `storage().sql()` (`exec`, cursors) is present                                                                               | Usable for the limit 1 fix. Not used: the proposal names D1                                                                                                         |
| Alarms                  | Supported (`set_alarm`, `alarm()`)                                                                                           | Not needed by the room. track-lite uses them                                                                                                                        |
| Hibernation             | `accept_web_socket`, `get_websockets`, tags, attachments, auto-response all present                                          | Works locally. **The trait's default `websocket_*` handlers panic (`unimplemented!`)**: the macro implements all three. Review caught the missing `websocket_error` |
| `blockConcurrencyWhile` | Needs a `'static` future (no `&self`)                                                                                        | Used a `futures-util` async mutex instead                                                                                                                           |
| `#[durable_object]`     | Must be in the cdylib crate                                                                                                  | Hence `resource_room!`                                                                                                                                              |
| Build                   | `worker-build --release` about 90 s cold; `strip = true` warns (wasm-opt still runs)                                         | Slow agent loop. Native `cargo test` covers the logic in seconds                                                                                                    |

## Go / no-go notes for the P0a language check

- **Go for Rust rooms on `cascivo-worker`.** All needed platform parts work from Rust. The wasm
  is 0.2 MB gzip against a 64 MiB limit, and the local cold first request is about 55 ms against
  a 1 s limit. The pure core is easy to test natively, and `livo generate` only has to emit a
  `Schema` const and one macro line per room.
- **Open before P0b:** (a) production D1 latency from a DO, because it sets the write ceiling
  (limit 1). This needs a real-account run, with the owner's OK. (b) Confirm hibernation in
  production by checking duration in the dashboard with idle open sockets.
- **Agent friction for the language check:** panicking trait defaults, macro boilerplate,
  wasm32-only clippy, slow `worker-build`, no typed RPC. A TS server avoids all five; none blocks.
