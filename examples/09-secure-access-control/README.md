# Q9 — Secure Feature Access Control

Demonstrates the dual-evaluation pattern: the client uses flags for UI gating, but the server is the source of truth for sensitive workflows (KYC, funding, NPPI).

## Files

- `dual-eval-client.jsx` — React component that hides/shows UI based on flags (convenience only).
- `dual-eval-server.js` — Express route that re-evaluates the same flags server-side before executing.
