# 04: Querying session replay data with MCP

This guide queries recorded sessions from an AI client through the LaunchDarkly MCP servers configured in [03-mcp-setup.md](./03-mcp-setup.md). Session, error, trace and log data comes from the hosted server. Flag configuration and audit history come from either server; the tables below name tools from the local server ([launchdarkly/mcp-server](https://github.com/launchdarkly/mcp-server)) where it provides them.

For example prompts from LaunchDarkly, see [Use the MCP server](https://launchdarkly.com/docs/home/getting-started/mcp?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples).

## Session context prompt

Send this first, so the client applies the right filters and checks keys before it queries:

```markdown
Use the LaunchDarkly MCP server. Session replay data for this repository uses service_name=mfe-host-app.
Load the observability querying-patterns skill before writing queries.
Confirm every key with get-keys before filtering on it.
The app's track events are listed in docs/session-replay/search-cheatsheet.md.
```

## Prompts

The **Tools** column lists the tools a correct answer uses.

### Overview

| Prompt | Tools |
|---|---|
| Which LaunchDarkly project has observability data for mfe-host-app? | `find-o11y-project` |
| How many sessions did mfe-host-app record in the last hour, by identifier and by OS? | `search-aggregations` (product type sessions, group by `identifier` and `os_name`) |
| Which custom track events does this app send? | `get-keys`. Expected: `tab_viewed`, `account_opening_step_viewed`, `account_opening_blocked`, `secure_action_granted`, `secure_action_denied`, `simulated_issue` |

### Funnel and drop-off

| Prompt | Tools |
|---|---|
| How many sessions viewed the opening tab, and how many of those were blocked at step 4? | `query-funnel` or `search-aggregations` over `tab_viewed` events with `tab` set to `opening`, then `account_opening_blocked` |
| For sessions blocked at step 4, what were the values of acctOpn.step4.enabled and acctOpn.v2.enabled? | `search-sessions`, then `search-flag-evaluations` |
| Why is acctOpn.step4.enabled off for user-456? | `get-feature-flag` (local) shows the prerequisite on `acctOpn.v2.enabled`, which targets the `beta-testers` segment. See [Flag prerequisites](https://launchdarkly.com/docs/home/flags/prereqs?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples). |

### Frustration and errors

| Prompt | Tools |
|---|---|
| List the 5 most recent sessions with rage clicks, with a link to each. | `search-sessions` with `has_rage_clicks=true` |
| For the most recent rage-click session, describe the user's actions in order. | `get-session-details`, `search-timeline-events` |
| Which error groups are linked to mfe-host-app sessions today, and which button triggers each? Find the code in this repository. | `search-error-groups`, `get-error-group`, then a read of `host-app/src/observability/IssueSimulator.jsx` |
| Find sessions where /simulate/error returned 500 and show the backend trace for one. | `search-sessions` with `span(http.url=*/simulate/error* http.status_code>=500)`, then `search-traces` or `get-trace` |

### Performance

| Prompt | Tools |
|---|---|
| What are the p50 and p95 durations of /simulate/slow requests, mobile compared with desktop? | `search-aggregations` over traces, grouped by device |
| Do sessions with a slow backend call end sooner than sessions without one? | `search-aggregations` on session `length` for both queries |

### Flags and sessions

| Prompt | Tools |
|---|---|
| Compare error rate and active length for sessions with rel.dashboard.v3 true and false. | `search-flag-evaluations`, `search-aggregations` |
| Which sessions received the ca-privacy variation of ui.disclosure.variant, and did any have errors? | `search-flag-evaluations`, then `search-sessions` with `has_errors=true` |
| Was any flag in this project changed in the last day? | `get-audit-log-entries` (local) |
| Is acctOpn.step4.enabled the same in every environment? | `get-flag-status-across-environments` (local) |
| Should the targeting for acctOpn.step4.enabled change? Summarize the session evidence. | Flag tools and session tools together. Both servers are read-only in this configuration, so the answer is a recommendation. |

### Synthetic and real traffic

| Prompt | Tools |
|---|---|
| Exclude sessions from the traffic generator (utm_source=traffic-gen). Did any other sessions have errors? | `get-keys` with `search: "utm"` to find how the UTM attributes are stored, then `search-sessions` |

## Accuracy

- **Aggregate first.** Use `search-aggregations` for counts. `search-sessions` returns at most 50 rows per page; use it for examples and links.
- **Check keys.** An unknown key is dropped from the query without an error, which widens the results. If a count is higher than expected, ask the client to re-check each key with `get-keys`.
- **Give a time window.** Each tool has its own default window. State one in the prompt, such as "in the last 2 hours".
- **Ask for links.** The tools return explorer URLs. Deep links use the format in [Session replay: deep linking](https://launchdarkly.com/docs/home/observability/session-replay?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples#deep-linking-to-search-queries).
- **Filter clicks by id.** With `privacySetting: 'strict'`, click text is masked. Every button in this app has an `id`, which `event.id` matches.
