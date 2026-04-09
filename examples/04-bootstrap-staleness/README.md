# Q4 — Bootstrap & LocalStorage Staleness

Shows the risks of relying on `bootstrap: 'localStorage'` and how to mitigate staleness with a TTL cache and streaming.

## Files

- `naive-bootstrap.jsx` — The default `bootstrap: 'localStorage'` approach and its risks.
- `ttl-bootstrap.jsx` — Improved approach: server-fetched bootstrap with a TTL-guarded localStorage cache.
