# Q1 — Latency and Module Federation Topology

Compares **server-side** (Node SDK) vs **client-side** (React SDK in browser) flag evaluation to illustrate where latency comes from in each model.

## Files

- `server-eval.js` — Express route that evaluates a flag on the server (Node SDK) and returns the result to the client.
- `client-eval.jsx` — React component that evaluates the same flag in the browser via the LD React SDK.
