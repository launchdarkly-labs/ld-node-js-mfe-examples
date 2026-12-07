# Q5 — Client Data (Context) Minimization & Multi-Context Setup

Shows how to construct a multi-context object whose targeting rules can span four orthogonal kinds — **user**, **account**, **location**, and **language** — while keeping the payload minimal and PII-free.

## Files

- `multi-context.js` — Building a `kind: 'multi'` context on the server.
- `multi-context-react.jsx` — Passing the same multi-context to the React SDK.

## Context kinds in this demo

| Kind | Purpose | Example targeting rule |
|------|---------|-----------------------|
| `user` | Identity, role, KYC status | `user.role is "admin"` |
| `account` | Account-level attributes | `account.type is "brokerage"` |
| `location` | Country, region, state, city, timezone | `location.city is "Chicago"` |
| `language` | BCP-47 locale, primary language, country | `language.primary is "es"` |

## Key practices

1. **Keys are opaque**, not raw PII (`loc-us-il-chicago`, not a street address).
2. **Only attributes referenced by targeting rules** are included — every extra attribute is one more thing LaunchDarkly stores in its events.
3. **Browser-local location**: the host uses `Intl.DateTimeFormat().resolvedOptions().timeZone` and maps common US IANA zones to region/state/city, then forwards those fields (plus `navigator.language`) on the `/flags` bootstrap request so the Node SDK evaluates with the same context as the React SDK. In production, validate or enrich with IP geolocation or CRM before trusting client hints for regulated targeting.
4. **Client and server contexts must mirror each other** — otherwise client-side React SDK evaluations and server-side Node SDK evaluations can disagree, producing UI flicker and bug reports.
