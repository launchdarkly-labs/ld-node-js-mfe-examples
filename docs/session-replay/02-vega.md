# 02: Investigating sessions with Vega

[Vega](https://launchdarkly.com/docs/home/observability/vega?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) is LaunchDarkly's investigation agent. It can be launched from a session replay, an error, a trace or a log, and it gathers related spans, errors, flag changes and events for the item it was opened from.

Use Vega from the LaunchDarkly UI. To query the same data from an editor, or to combine it with source code, use the MCP server ([04-mcp-querying.md](./04-mcp-querying.md)).

## Prerequisites

- Sessions with issues:

  ```bash
  cd traffic && npm run traffic -- --sessions 12 --error-rate 0.5
  ```

- Sessions blocked at account opening step 4. `acctOpn.step4.enabled` requires `acctOpn.v2.enabled`, which only beta testers (`user-123`) receive, so `user-456` and `user-789` are always blocked:

  ```bash
  npm run traffic -- --journey account-opening --persona user-456 --sessions 4
  ```

## From one session

1. Open **Observability > Sessions** and search:

   ```text
   has_rage_clicks=true service_name=mfe-host-app
   ```

2. Open a session and play it. The timeline shows the rage clicks. The **Network** tab shows the 500 response from `/simulate/error`.
3. Launch Vega from the session and enter a prompt:

| Prompt | Expected answer |
|---|---|
| Summarize what this user did and where they got stuck. | Security tab, repeated clicks on "Submit transfer", then a failed `/simulate/error` request |
| Why did the request to /simulate/error fail? Show the backend trace. | The server span linked by `traceparent`, with the `UpstreamUnavailable` response |
| Which feature flags were evaluated in this session, and with what values? | Flag evaluations for the session's multi-context (user, account, location, language) |
| Was any flag changed shortly before this session? | Matching entries from the flag change history, if a flag was changed |

## Across sessions

| Prompt | Expected answer |
|---|---|
| How many sessions in the last hour had rage clicks on this button? | Count of `frustrated` journey sessions |
| Are users blocked at step 4 of account opening? Which personas? | `account_opening_blocked` events for `user-456` and `user-789` |
| Compare sessions where acctOpn.step4.enabled was true and false. Where do users drop off? | Sessions with the flag off repeat clicks on step 4 and leave the tab |
| Which errors in mfe-host-app are new today, and which sessions hit them? | `TransferLimitError` (unhandled) and `Funding source parse failed` (handled) |
| Is the /simulate/slow request slower on mobile? | Durations grouped by device |

## From an error

1. Open **Observability > Errors** and select `TransferLimitError: order exceeds lim.trade.maxOrderSize`.
2. Launch Vega and enter: *What user action triggers this error, and is it related to a flag?* The linked sessions show the **Unhandled error** click, and the message references `lim.trade.maxOrderSize`.

## Generating a search

Vega can propose a Sessions search for a question. For example, *Write a Sessions search for users who were blocked at step 4 and then hit an error.* Compare the result with this query from the [cheatsheet](./search-cheatsheet.md#queries-for-the-demo):

```text
span(span_name="track" key="account_opening_blocked") THEN span(has_errors=true)
```

## Notes

- Vega explains causes well. For exact counts, use the Sessions list count or `search-aggregations` through MCP.
- With `privacySetting: 'strict'`, Vega sees masked text. It works from DOM ids, track events and network data.
- [Alerts](https://launchdarkly.com/docs/home/observability/alerts?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) can start Vega automatically with **Auto remediation**. An alert on sessions with `has_errors=true` is a possible follow-on demo.
