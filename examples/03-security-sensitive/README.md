# Q3 — Security-Sensitive Flags

Demonstrates why security-sensitive flags (access control, KYC gates) must be evaluated on the server, not in the browser.

## Files

- `browser-risk.jsx` — Shows the problem: flag keys and values are visible in the browser bundle and can be probed.
- `server-gate.js` — The solution: the server evaluates the flag via the Node SDK and returns only the boolean result to the client.
