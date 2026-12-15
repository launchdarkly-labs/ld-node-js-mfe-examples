# 05: Generating Sessions queries with MCP

The Sessions search bar accepts the [search query syntax](https://launchdarkly.com/docs/home/observability/search?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples#search-query-syntax), including relationship search (`span()`, `no_span()`, `THEN`), flag evaluation filters and [track event properties](https://launchdarkly.com/docs/home/observability/session-replay?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples#search-by-track-event-properties). In this workflow, an AI client connected to the hosted MCP server writes a query, runs it against recorded sessions, and returns a query string and deep link for the UI. Saved searches can then be shared with people who don't use MCP.

## Prompt template

```markdown
Write a LaunchDarkly Sessions search query for: <plain-English question>.
Rules:
- Load the observability querying-patterns skill first.
- Confirm with get-keys that every key and value exists for service_name=mfe-host-app.
- Run the query with search-sessions over the last 24 hours and report the match count.
- If the count is 0 or higher than expected, explain why and correct the query.
- Output: the raw query, a deep link of the form
  https://app.launchdarkly.com/projects/<project-key>/sessions?query=<url-encoded query>,
  and one sentence describing what the query matches.
```

Paste the raw query into **Observability > Sessions**. The query builder converts it into editable filters. See [Copy and paste queries](https://launchdarkly.com/docs/home/observability/search?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples#copy-and-paste-queries).

## Reference queries

These are the expected results for this app. `npm run test:coverage` in `traffic/` records a session for each one and fails if any query has no matching traffic.

| Question | Query | Produced by |
|---|---|---|
| Users blocked at step 4 | `service_name=mfe-host-app span(span_name="track" key="account_opening_blocked")` | `account-opening` as `user-456` or `user-789` |
| Users who retried step 4 at least twice | `span(span_name="track" key="account_opening_blocked") THEN span(span_name="track" key="account_opening_blocked")` | `account-opening` with a retry |
| Users who reached step 3 but never tried step 4 | `span(span_name="click" event.id="opening-step-3") THEN no_span(span_name="click" event.id="opening-step-4")` | `abandon-opening` |
| Rage clicks on "Submit transfer" followed by a server error | `has_rage_clicks=true span(span_name="click" event.id="sim-dead-button") THEN span(http.status_code>=500)` | `frustrated` |
| Step 4 disabled and a JavaScript error | `has_errors=true span(feature_flag.key="acctOpn.step4.enabled" feature_flag.result.value="false")` | `erroring` as `user-456` or `user-789` |
| Mobile sessions with a backend call over 3 seconds | `os_name=(Android OR iOS) span(http.url=*/simulate/slow* duration>3s)` | `frustrated` on `pixel-7` or `iphone-14` |
| Secure action denied by the KYC gate | `span(span_name="track" key="secure_action_denied")` | `secure-action` as `user-456` or `user-789` |
| Sessions with errors that nobody has viewed | `service_name=mfe-host-app has_errors=true viewed_by_anyone=false` | `erroring`, `frustrated` |
| Errors for one persona | `identifier=user-456 has_errors=true` | issue journeys as `user-456` |
| More than 20 seconds active with the PII audit tab viewed | `active_length>20s span(span_name="track" key="tab_viewed" events.attributes.tab=pii)` | `pii-audit` |

If `events.attributes.tab` does not resolve inside `span()`, use it as a session-level filter instead: `events.attributes.tab=pii`.

## Demo steps

1. In Claude Code, enter: *Write a Sessions search query for users who were blocked at step 4 of account opening and then hit an error. Follow the rules in docs/session-replay/05-mcp-query-generation.md.*
2. The client calls `get-keys`, then `search-sessions`, and reports a count.
3. Open the deep link. The Sessions page opens with the query applied.
4. Open a matching session and launch Vega ([02-vega.md](./02-vega.md)).
5. Save the search. To show an alert definition without creating it, ask for the alert configuration only; the server is configured with `writes=none`.

## Local server only (Federal and EU)

The local server ([launchdarkly/mcp-server](https://github.com/launchdarkly/mcp-server)) has no observability tools, so it cannot validate queries. On Federal and EU instances, ask the client to build queries from [search-cheatsheet.md](./search-cheatsheet.md) and the [search specification](https://launchdarkly.com/docs/home/observability/search?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples), then verify the count in the Sessions UI.

## Common corrections

| Incorrect | Correct | Reason |
|---|---|---|
| `span(event="account_opening_blocked")` | `span(span_name="track" key="account_opening_blocked")` | `event` is a session-level key and matches nothing inside `span()` |
| `span(clickTextContent="Submit transfer")` | `span(span_name="click" event.id="sim-dead-button")` | `clickTextContent` is session-level, and click text is masked under `strict` |
| `NOT span(has_errors=true)` | `no_span(has_errors=true)` | `NOT` before `span()` is rejected |
| `span(http.url="*simulate*")` | `span(http.url=*simulate*)` | A quoted wildcard is matched literally |
| `span(duration>3.5s)` | `span(duration>3500ms)` | Durations must be whole numbers |
| `visited-url=*opening*` | `span(span_name="track" key="tab_viewed" events.attributes.tab=opening)` | The app does not change the URL between tabs |
