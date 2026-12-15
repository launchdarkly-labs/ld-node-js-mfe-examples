# Session replay, Vega and MCP demo

This demo adds LaunchDarkly [session replay](https://launchdarkly.com/docs/home/observability/session-replay?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) and [observability](https://launchdarkly.com/docs/sdk/observability?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) to the MFE host app, generates traffic with Playwright, and queries the recorded sessions three ways:

| Path | Where it runs | Guide |
|---|---|---|
| [Vega](https://launchdarkly.com/docs/home/observability/vega?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) | LaunchDarkly UI | [02-vega.md](./02-vega.md) |
| LaunchDarkly MCP server | AI client (Claude Code, Cursor, VS Code) | [04-mcp-querying.md](./04-mcp-querying.md) |
| MCP query generation | AI client output, pasted into the Sessions search bar | [05-mcp-query-generation.md](./05-mcp-query-generation.md) |

Reference material:

- [01-setup.md](./01-setup.md): SDK plugins, environment variables, privacy settings, verification
- [03-mcp-setup.md](./03-mcp-setup.md): hosted and local ([launchdarkly/mcp-server](https://github.com/launchdarkly/mcp-server)) MCP servers, client configuration, tool lists
- [search-cheatsheet.md](./search-cheatsheet.md): Sessions search syntax and every signal this app emits
- [../../traffic/README.md](../../traffic/README.md): traffic generator, journeys and the coverage test

LaunchDarkly's guide [When to use session replay, traces, logs, and Vega](https://launchdarkly.com/docs/guides/observability/when-to-use-session-replay-traces-logs?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) explains how these signals relate.

## Run order

1. Start the server:

   ```bash
   cd server && npm install && npm start
   ```

2. Start the host app:

   ```bash
   cd host-app && npm install && npm start
   ```

3. Generate traffic:

   ```bash
   cd traffic && npm install && npx playwright install chromium
   npm run traffic:demo
   ```

4. Optional: confirm that every query in these guides has matching traffic:

   ```bash
   npm run test:coverage
   ```

5. In LaunchDarkly, open **Observability > Sessions**. Sessions appear one to two minutes after a run finishes.

## Signals the app emits

| Signal | Source | Example query |
|---|---|---|
| Persona | `contextFriendlyName` returns the user key | `identifier=user-123` |
| Service | `serviceName` plugin option | `service_name=mfe-host-app` |
| Tab views (the app has no URL routes) | `LDRecord.track('tab_viewed', { tab })` | `span(span_name="track" key="tab_viewed")` |
| Account opening progress | `account_opening_step_viewed`, `account_opening_blocked` | `span(span_name="track" key="account_opening_blocked")` |
| Server-side gate result | `secure_action_granted`, `secure_action_denied` | `span(span_name="track" key="secure_action_denied")` |
| Rage clicks | "Submit transfer" button with no handler | `has_rage_clicks=true` |
| JavaScript errors | `recordError()` and an unhandled throw | `has_errors=true` |
| Failing backend call | `GET /simulate/error` returns 500 | `span(http.url=*/simulate/error* http.status_code>=500)` |
| Slow backend call | `GET /simulate/slow` takes 3.5 s | `span(http.url=*/simulate/slow* duration>3s)` |
| Flag evaluations | React SDK with the observability plugin | `span(feature_flag.key="acctOpn.step4.enabled" feature_flag.result.value="false")` |
| Synthetic traffic marker | `utm_source` and `utm_campaign` query parameters | `utm_source=traffic-gen` |

## Talk track (15 minutes)

1. **Setup, 2 minutes.** Show the `plugins` option in `host-app/src/observability/plugins.js`. The app uses `privacySetting: 'default'`, which masks PII-shaped text such as SSNs and emails, and adds `highlight-mask` to names and the customer data table. Switch to `strict` with `REACT_APP_LD_REPLAY_PRIVACY=strict` to mask all text.
2. **Traffic, 1 minute.** Run `npm run traffic -- --sessions 6 --headed` to show the browsers.
3. **Replay, 3 minutes.** Open a session from the `frustrated` journey. Show the rage clicks on "Submit transfer", the 500 response in the **Network** tab and its linked backend trace, and the masked PII on the PII / Context Audit tab.
4. **Vega, 3 minutes.** Launch Vega from that session. See [02-vega.md](./02-vega.md).
5. **MCP, 4 minutes.** In Claude Code, ask which personas were blocked at account opening step 4 in the last hour. See [04-mcp-querying.md](./04-mcp-querying.md).
6. **Query generation, 2 minutes.** Generate a Sessions query with MCP, open its deep link in the UI, and save the search. See [05-mcp-query-generation.md](./05-mcp-query-generation.md).
