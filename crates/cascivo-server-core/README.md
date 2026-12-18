# cascivo-server-core

The engine-free part of [`cascivo-server`](../cascivo-server): sessions, CSRF and security
headers for any axum app. No minijinja, no `cascivo-web`, no `cascivo-html` in the tree
(`cargo tree -p cascivo-server-core -e normal`).

- `sessions(router, store, SessionConfig)`: id in a `__Host-` cookie, record in a `SessionStore`,
  the `Session` extractor (typed data, flash, CSRF token, `set_user_id`, `rotate_id`, `destroy`).
- `Csrf::apply(router, tokens)`: `Sec-Fetch-Site`/`Origin` check plus the synchronizer token.
- `Headers::layer(router)`: security headers and a CSP with a per-request `Nonce`.
- Stores: `CookieStore` (stateless), `MemoryStore`, `SqliteStore` (feature `sqlite`), `PgStore`
  (feature `postgres`). `SessionStore::delete_user(user)` removes every session of a user
  ("log out everywhere"); `CookieStore` cannot support it and returns an error.

Layer order, outermost first: `Headers::layer` -> `sessions` -> `Csrf::apply` -> routes (apply
them in the reverse order). See `examples/spa_backend.rs`.

```toml
cascivo-server-core = { version = "0.1", features = ["postgres"] }
# PgStore enables no TLS (no OpenSSL). For a TLS database add sqlx's own feature:
sqlx = { version = "0.9", default-features = false, features = ["tls-rustls"] }
```

Features: `native` (default), `workers` (wasm32 without tokio), `sqlite`, `postgres`.

`PgStore` tests run against `CASCIVO_TEST_DATABASE_URL` (skipped with a note when unset).
