# LaunchDarkly Micro-Frontend Architecture — Code Examples

Reference implementation and code examples for integrating LaunchDarkly into a **micro-frontend (MFE) architecture** using the Node SDK Pattern (Express server with the LD Node Server SDK) and React (host + remote apps with the LaunchDarkly React SDK).

Each code example maps directly to a numbered question in [`arch-questions.md`](./arch-questions.md), and a comprehensive deep-dive on PII handling lives in [`docs/pii-and-node-sdk-patterns.md`](./docs/pii-and-node-sdk-patterns.md).

---

## Table of Contents

- [Repository Structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Architecture Overview](#architecture-overview)
- [Key Concepts](#key-concepts)
- [Code Examples](#code-examples)
- [Environment Variables](#environment-variables)
- [Flag Setup](#flag-setup)
- [Documentation](#documentation)
- [License](#license)

---

## Repository Structure

```text
├── server/               Node.js Express server — LD Node Server SDK
│   ├── src/
│   │   ├── index.js              Server entry point
│   │   ├── launchdarkly.js       LD client singleton (init, config)
│   │   ├── middleware/
│   │   │   └── feature-flags.js  Flag evaluation middleware
│   │   ├── routes/
│   │   │   ├── flags.js          Bootstrap endpoint (GET /flags)
│   │   │   ├── secure-action.js  Server-side gated endpoint
│   │   │   └── user-profile.js   User profile with PII redaction
│   │   └── utils/
│   │       └── context-builder.js  Multi-context builder with redaction
│   └── .env.example
│
├── host-app/             React host application — centralizes LD initialization
│   ├── src/
│   │   ├── App.jsx               Main application UI
│   │   ├── index.jsx             Entry point
│   │   ├── styles.css            Application styles
│   │   ├── providers/
│   │   │   └── LaunchDarklyProvider.jsx   LD SDK wrapper with bootstrap
│   │   ├── context/
│   │   │   └── FlagContext.jsx    React context for sharing flags
│   │   ├── bootstrap/
│   │   │   └── localStorageCache.js  TTL-guarded flag cache
│   │   └── shared → ../shared/   Symlink to shared package
│   ├── index.html            Vite HTML entry
│   ├── vite.config.js        Vite config (ports, REACT_APP_ env prefix)
│   └── .env.example
│
├── remote-app/           React remote MFE — consumes flags from host via shared context
│   ├── src/
│   │   ├── App.jsx
│   │   ├── components/
│   │   │   └── GatedFeature.jsx  Flag-gated feature component
│   │   ├── hooks/
│   │   │   └── useSharedFlags.js Hook to consume shared flag context
│   │   └── shared → ../shared/
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
├── shared/               Shared flag key constants and React context contract (ES modules)
│   ├── index.js
│   ├── FlagContext.js    Shared React context definition
│   ├── flag-keys.js      Central flag key registry (single source of truth)
│   └── demo-data.js      Simulated customer/account data for the demo
│
├── scripts/
│   └── create-flags.sh   Bulk-creates demo flags via the LD API
│
├── examples/             Standalone code snippets for each architecture question
│   ├── 01-latency-topology/
│   ├── 02-node-sdk-guardrails/
│   ├── 03-security-sensitive/
│   ├── 04-bootstrap-staleness/
│   ├── 05-multi-context/
│   ├── 06-mfe-initialization/
│   ├── 07-attribute-redaction/
│   ├── 08-sdk-tampering/
│   ├── 09-secure-access-control/
│   ├── 10-flag-naming/
│   ├── 11-rollouts/
│   ├── 12-experiments/
│   ├── 13-housekeeping/
│   └── 14-session-replay/
│
├── traffic/              Playwright traffic generator for session replay demos
│
└── docs/
    ├── pii-and-node-sdk-patterns.md   Detailed PII handling guide
    └── session-replay/                Session replay, Vega and MCP demo guides
```

---

## Prerequisites

- **Node.js** 24 LTS (22.12 or later is the minimum). The repo root has an `.nvmrc`, so with [nvm](https://github.com/nvm-sh/nvm) run `nvm install` once, then `nvm use` in each new shell.
- **npm** >= 9
- A [LaunchDarkly](https://launchdarkly.com/?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) account with:
  - A **server-side SDK key** (for the Express server)
  - A **client-side ID** (for the React host app)

---

## Quick Start

### 1. Clone and install

```bash
git clone <repo-url> && cd ld-mfe-examples
```

### 2. Configure environment

Copy the example env files and fill in your LaunchDarkly credentials:

```bash
cp server/.env.example server/.env
cp host-app/.env.example host-app/.env
# Edit each .env with your LD SDK key and client-side ID
```

With no endpoint overrides set, both SDKs talk to LaunchDarkly production.
Only set the `*_URI` / `*_URL` overrides for a Relay Proxy or a non-production
LaunchDarkly instance.

### 3. Create demo flags, segments and targeting

Two scripts set up everything the demo expects via the LaunchDarkly REST API.
`create-flags.sh` creates the 13 flags (boolean, string, number and JSON
variations; the `sec.*` flags are created with client-side availability
disabled). `setup-targeting.sh` creates four segments and configures every
flag's rules, individual targets, prerequisites and percentage rollouts. Both
are idempotent.

```bash
export LD_API_TOKEN=api-xxx PROJECT_KEY=your-project ENVIRONMENT_KEY=production
./scripts/create-flags.sh
./scripts/setup-targeting.sh
```

### 4. Start the server

```bash
cd server
npm install
npm run dev    # or: npm start
```

The server starts on `http://127.0.0.1:3001` (configurable via `PORT` and `HOST` in `.env`) and accepts browser requests only from the demo apps' origins.

### 5. Start the host app

```bash
cd host-app
npm install
npm start
```

The Vite dev server runs at `http://localhost:3000`. The host app fetches bootstrap flags from the server, then opens a streaming connection to LaunchDarkly.

### 6. Start the remote app (optional)

The remote app does **not** initialize the LaunchDarkly SDK. It consumes flags from the host via the shared `FlagContext`.

```bash
cd remote-app
npm install
npm start      # serves on http://localhost:3002 so it doesn't collide with the host
```

### 7. Generate session replay traffic (optional)

The host app records [session replays](https://launchdarkly.com/docs/home/observability/session-replay?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) to LaunchDarkly. To generate sessions with Playwright:

```bash
cd traffic
npm install && npx playwright install chromium
npm run traffic:demo
```

See [docs/session-replay](docs/session-replay/README.md) for the session replay, Vega and MCP demo guides. `npm run test:coverage` in `traffic/` checks that every query in those guides has matching traffic.

---

## Architecture Overview

```text
┌─────────────────────────────────────────────────────────┐
│                      Host App (Shell)                   │
│  ┌─────────────────────────────────────────────────┐    │
│  │  LDProvider (single SDK connection)             │    │
│  │  └─ FlagContext.Provider (exposes flags)         │    │
│  │      ├─ Host UI components                      │    │
│  │      └─ Remote App (via Module Federation)      │    │
│  │          └─ useSharedFlags() ← reads context     │    │
│  └─────────────────────────────────────────────────┘    │
└──────────────────────┬──────────────────────────────────┘
                       │ /flags (bootstrap)
                       ▼
              ┌──────────────────────┐
              │  Server (Express)    │
              │  LD Node Server SDK  │──── LaunchDarkly
              │  /flags              │     (streaming)
              │  /secure-action      │
              └──────────────────────┘
```

- The **host app** is the single source of truth for flag values on the client.
- The **server** (Node SDK Pattern) handles server-side evaluation for security-sensitive flags, provides a bootstrap endpoint, and enforces PII redaction on context attributes.
- **Remote apps** never connect to LaunchDarkly directly — they read flags from the shared React context.

---

## Key Concepts

| Concept | Where | Files |
|---------|-------|-------|
| Centralized LD init | Host app | `host-app/src/providers/LaunchDarklyProvider.jsx` |
| Shared flag context | Host → Remote | `shared/FlagContext.js`, `remote-app/src/hooks/useSharedFlags.js` |
| Server-side evaluation | Server | `server/src/routes/flags.js`, `server/src/routes/secure-action.js` |
| Multi-context setup | Server + Host | `server/src/utils/context-builder.js` |
| Bootstrap with TTL | Host app | `host-app/src/bootstrap/localStorageCache.js` |
| Attribute redaction | Server | `server/src/utils/context-builder.js` |
| Experiment tracking | Host app | `examples/12-experiments/experiment-setup.jsx` |

---

## Code Examples

Each example is a self-contained snippet with its own README. They map 1:1 to the architecture questions in [`arch-questions.md`](./arch-questions.md).

| # | Topic | Files | Summary |
|---|-------|-------|---------|
| 01 | [Latency & Topology](./examples/01-latency-topology/) | `server-eval.js`, `client-eval.jsx` | Server-side vs client-side evaluation latency comparison |
| 02 | [Node SDK Guardrails](./examples/02-node-sdk-guardrails/) | `guarded-init.js` | SDK init with `privateAttributes` and minimal context |
| 03 | [Security-Sensitive Flags](./examples/03-security-sensitive/) | `browser-risk.jsx`, `server-gate.js` | Why security flags must be server-evaluated (anti-pattern vs recommended) |
| 04 | [Bootstrap Staleness](./examples/04-bootstrap-staleness/) | `naive-bootstrap.jsx`, `ttl-bootstrap.jsx` | Risks of `localStorage` bootstrap and TTL-guarded mitigation |
| 05 | [Multi-Context](./examples/05-multi-context/) | `multi-context.js`, `multi-context-react.jsx` | Multi-kind context (user + account) for both SDKs |
| 06 | [MFE Initialization](./examples/06-mfe-initialization/) | `host-init.jsx`, `remote-consumer.jsx`, `webpack-shared-config.js` | Single SDK init in host, context-based distribution to remotes |
| 07 | [Attribute Redaction](./examples/07-attribute-redaction/) | `global-redaction.js`, `per-context-redaction.js` | Global and per-context `privateAttributes` usage |
| 08 | [SDK Tampering](./examples/08-sdk-tampering/) | `server-revalidation.js` | Server-side re-validation middleware to prevent client tampering |
| 09 | [Secure Access Control](./examples/09-secure-access-control/) | `dual-eval-client.jsx`, `dual-eval-server.js` | Dual-evaluation pattern: client for UI, server for enforcement |
| 10 | [Flag Naming](./examples/10-flag-naming/) | `flag-naming-convention.js` | Opaque, namespaced key conventions that don't leak business logic |
| 11 | [Rollouts](./examples/11-rollouts/) | `percentage-rollout.jsx`, `kill-switch.jsx`, `flag-prerequisites.js` | Percentage rollouts, kill-switch handling, flag prerequisites |
| 12 | [Experiments](./examples/12-experiments/) | `experiment-setup.jsx`, `stable-assignment.jsx` | Multi-variant experiments with metric tracking and stable assignment |
| 13 | [Housekeeping](./examples/13-housekeeping/) | `flag-registry.js`, `monorepo-strategy.md` | Flag ownership registry and monorepo project strategy |
| 14 | [Session Replay](./examples/14-session-replay/) | `observability-plugins.jsx` | Session replay + observability plugins, PII masking, custom events |

---

## Environment Variables

### Server (`server/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `LD_SDK_KEY` | Yes | LaunchDarkly server-side SDK key |
| `PORT` | No | Server port (default: `3001`) |
| `HOST` | No | Interface to listen on (default: `127.0.0.1`). The server trusts `x-user-*` headers for identity, so keep it on loopback. |
| `CORS_ORIGINS` | No | Comma-separated browser origins allowed to call the server (default: `http://localhost:3000`, `http://localhost:3002` and their `127.0.0.1` forms) |
| `LD_STREAM_URI` | No | Override the LD streaming endpoint (Relay Proxy or non-prod instance) |
| `LD_BASE_URI` | No | Override the LD polling/REST endpoint |
| `LD_EVENTS_URI` | No | Override the LD events endpoint |

### Host App (`host-app/.env`)

The host app is built with [Vite](https://vite.dev). Its config exposes variables prefixed `REACT_APP_` (and `VITE_`) to the browser code as `import.meta.env.REACT_APP_*`. Vite reads `.env` when the dev server starts, so restart `npm start` after editing it.

| Variable | Required | Description |
|----------|----------|-------------|
| `REACT_APP_LD_CLIENT_ID` | Yes | LaunchDarkly client-side ID |
| `REACT_APP_LD_SERVER_URL` | No | Server URL for bootstrap (default: `http://localhost:3001`) |
| `REACT_APP_LD_STREAM_URL` | No | Override the LD streaming endpoint (Relay Proxy or non-prod instance) |
| `REACT_APP_LD_BASE_URL` | No | Override the LD polling/REST endpoint |
| `REACT_APP_LD_EVENTS_URL` | No | Override the LD events endpoint |

### Flag Setup Script

| Variable | Required | Description |
|----------|----------|-------------|
| `LD_API_TOKEN` | Yes | LaunchDarkly API access token |
| `PROJECT_KEY` | Yes | LaunchDarkly project key |
| `ENVIRONMENT_KEY` | No | Target environment (default: `test`) |
| `LD_BASE_URL` | No | Override LD API base URL (default: `https://app.launchdarkly.com`) |

---

## Flag Setup

The demo uses these flag keys (defined in `shared/flag-keys.js`). Targeting is what `scripts/setup-targeting.sh` configures.

| Key | Type | Purpose | Evaluate | Targeting |
|-----|------|---------|----------|-----------|
| `acctOpn.v2.enabled` | Boolean | Account opening v2 master toggle | Client | Segment `beta-testers` → on; default off |
| `acctOpn.step4.enabled` | Boolean | Account opening step 4 gate | Client | Prerequisite: `acctOpn.v2.enabled` = true |
| `acctFund.guard.v2` | Boolean | Account funding guard (kill switch) | Client | On for everyone |
| `sec.kyc.gate` | Boolean | KYC verification gate | **Server only** | Individual target `user-123` |
| `sec.nppi.access` | Boolean | NPPI data access control | **Server only** | Segment `admins` AND segment `brokerage-accounts` |
| `sec.fundingSrc.enabled` | Boolean | Funding source toggle | **Server only** | Segment `california-residents` → off; default on |
| `rel.dashboard.v3` | Boolean | Dashboard v3 redesign rollout | Client | Segment `beta-testers` → on; default 50% rollout by user key |
| `rel.portfolio.redesign` | Boolean | Portfolio redesign rollout | Client | `user.role` = admin → on; default 25% rollout |
| `exp.checkout.variant` | String | Checkout A/B/C experiment | Client | 34/33/33 rollout across 3 variations |
| `exp.onboarding.flow` | String | Onboarding experience experiment | Client | `account.type` = retirement → guided; default 50/50 |
| `cfg.dashboard.layout` | **JSON** | Dashboard widgets + density | Client | `admins` → admin console; `beta-testers` → expanded; default compact |
| `lim.trade.maxOrderSize` | **Number** | Max per-order notional | Client | `admins` → 100000; `account.type` = retirement → 25000; default 5000 |
| `ui.disclosure.variant` | String | Regulatory disclosure copy | Client | `location.region` US-CA → ca-privacy; US-IL → il-fiduciary; default standard |

### Segments

| Segment | Membership |
|---------|------------|
| `beta-testers` | Individually included user keys (`user-123`) |
| `admins` | Rule: `user.role` is `admin` |
| `brokerage-accounts` | Rule: `account.type` is `brokerage` (account context kind) |
| `california-residents` | Rule: `location.region` is `US-CA` (location context kind) |

### Demo users

The host app's top bar has a **Demo context** switcher. Changing the user or
location rebuilds the multi-context, re-bootstraps from the server and
re-initializes the React SDK, so every flag re-evaluates.

| User | Role | Account | Expected |
|------|------|---------|----------|
| Jane Morgan (`user-123`) | admin | brokerage | In `beta-testers` + `admins` + `brokerage-accounts`: v2 on, dashboard v3 on, KYC and NPPI gates pass, admin dashboard layout, $100k order limit |
| Robert Chen (`user-456`) | member | brokerage (pending KYC) | Rollouts only, compact layout, $5k limit, secure action denied |
| Maria Lopez (`user-789`) | member | retirement | Guided onboarding, $25k limit; choose the San Francisco location for the California disclosure and funding source off |

Context attributes are top-level on each context kind (`user.role`,
`account.type`, `location.region`, `language.primary`) so rules and segments
reference them directly. The server (`server/src/utils/context-builder.js`)
and host (`host-app/src/App.jsx` `buildHostContext`) must stay in sync.

---

## Documentation

- **[Session replay, Vega and MCP demo](docs/session-replay/README.md)**: session replay setup, traffic generation, Vega, querying sessions with the LaunchDarkly MCP servers (hosted and [launchdarkly/mcp-server](https://github.com/launchdarkly/mcp-server)), and generating Sessions queries with MCP.
- **[PII Handling & Node SDK Patterns](docs/pii-and-node-sdk-patterns.md)** — 4-layer PII protection model, server-side evaluation patterns, React integration, bootstrap staleness prevention, and a field-by-field flag reference.
- **[Architecture Questions](arch-questions.md)** — Detailed answers to 13 architecture questions with code examples and best-practice recommendations.

---

## License

MIT
