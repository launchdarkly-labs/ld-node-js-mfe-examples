# Q8 — Security of Client SDK & Tampering

Demonstrates the risks of client-side flag exposure and how to defend against tampering by re-validating flags on the server.

## Files

- `server-revalidation.js` — Express middleware that re-evaluates a flag server-side before trusting a client-claimed value.
