# Traffic generator

[Session replay](https://launchdarkly.com/docs/home/observability/session-replay?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) records real browsers, so this package drives headless Chromium with Playwright. Each simulated session:

1. Opens a new browser context, which starts a new LaunchDarkly session.
2. Loads the app with `?utm_source=traffic-gen&utm_medium=<device>&utm_campaign=<journey>`. The observability plugin records UTM parameters as attributes, so synthetic sessions can be filtered.
3. Selects a persona and location in the app's **Demo context** menus. This changes the LaunchDarkly context and re-evaluates flags.
4. Runs a journey on a device profile.
5. Waits for the SDK to send its final data, then closes.

## Setup

Start `server` and `host-app` first (see the main README).

```bash
cd traffic
npm install
npx playwright install chromium
```

## Usage

```bash
npm run traffic:smoke    # 2 short sessions
npm run traffic:demo     # 20 sessions, 4 in parallel, 25% issue journeys
node run-traffic.js --sessions 10 --headed
node run-traffic.js --journey frustrated --persona user-456 --device pixel-7 --sessions 5
node run-traffic.js --loop --concurrency 2
```

| Option | Default | Description |
|---|---|---|
| `--url` | `http://localhost:3000` | Host app URL |
| `--sessions` | `10` | Number of sessions |
| `--concurrency` | `3` | Parallel browsers |
| `--error-rate` | `0.2` | Share of sessions that run an issue journey |
| `--journey` | random | One journey for every session |
| `--persona` | random | `user-123`, `user-456` or `user-789` |
| `--location` | random | `browser`, `chicago`, `sf` or `nyc` |
| `--device` | random | `desktop-chrome`, `desktop-small`, `pixel-7` or `iphone-14` |
| `--headed` | off | Show the browsers |
| `--fast` | off | Quarter-length waits. Replays are harder to follow. |
| `--loop` | off | Run until Ctrl+C |

## Journeys

Defined in [`journeys/index.js`](./journeys/index.js).

| Journey | Weight | Steps | Signals |
|---|---|---|---|
| `browse` | 4 | Dashboard, accounts, portfolio, sometimes flags | `tab_viewed` |
| `account-opening` | 3 | Steps 1 to 3, then step 4, often retried when locked | `account_opening_step_viewed`, `account_opening_blocked` |
| `abandon-opening` | 1 | Steps 1 to 3, then leaves | Click on `opening-step-3` with no click on `opening-step-4` |
| `pii-audit` | 2 | PII / Context Audit tab for at least 22 seconds, scrolling every 3 seconds | Masked PII, `active_length` over 20 seconds |
| `secure-action` | 2 | `POST /secure-action` once or twice | `secure_action_granted` or `secure_action_denied` |
| `marathon` | 1 | Every tab for about 70 seconds | `active_length` and `length` over 1 minute |
| `frustrated` (issue) | 1 | Rage clicks on "Submit transfer", then a 500 and a 3.5-second request | `has_rage_clicks`, 5xx span, slow span |
| `erroring` (issue) | 1 | Handled error, often an unhandled error, then a 500 | `has_errors`, error groups |

The persona decides several outcomes (targeting in `scripts/setup-targeting.sh`):

| Persona | Step 4 | KYC gate | Result |
|---|---|---|---|
| `user-123` | unlocked | allowed | `account_opening_step_viewed` for step 4, `secure_action_granted` |
| `user-456` | locked | denied | `account_opening_blocked`, `secure_action_denied` (HTTP 403) |
| `user-789` | locked | denied | `account_opening_blocked`, `secure_action_denied` (HTTP 403) |

## Tests

| Command | Requires | Checks |
|---|---|---|
| `npm test` | nothing | Every Sessions query in `docs/session-replay/*.md` has an entry in [`scenarios.js`](./scenarios.js), and every entry still appears in the docs |
| `npm run test:coverage` | server and host app running | Records one session per run in `scenarios.js` (11 sessions, about 2 minutes) and checks that each documented query has matching traffic |

`test:coverage` checks what the browser did and sent: clicks, track events, requests, errors and evaluated flag values. It does not query LaunchDarkly, so it confirms the traffic exists, not that indexing has finished. Results are written to `coverage-report.json`.

To add a query to the docs, add a matching scenario to `scenarios.js`. If no existing run produces it, add a run, or a journey option in `journeys/index.js`. Queries that the docs show as incorrect belong in `ANTI_PATTERNS`.

## Notes

- In development, Vite shows an error overlay for build and HMR errors (not for runtime errors). The generator removes any dev-server error overlay before each click. Production builds have no overlay.
- Sessions appear as completed in LaunchDarkly one to two minutes after they end. Search `completed=false` to see sessions in progress.
- Each session counts toward the project's session quota. Use a sandbox project for large or `--loop` runs.
