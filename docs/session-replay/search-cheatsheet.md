# Sessions search cheatsheet

Syntax and keys for searching this app's sessions in **Observability > Sessions**, in MCP tools such as `search-sessions`, and in deep links.

References:

- [Search specification](https://launchdarkly.com/docs/home/observability/search?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples): operators, query builder and syntax
- [Session replay: search attribute reference](https://launchdarkly.com/docs/home/observability/session-replay?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples#search-attribute-reference): every session-level key
- [Observability settings](https://launchdarkly.com/docs/home/observability/settings?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples): rage click thresholds

Unknown keys are dropped from a query without an error, which widens the results. Confirm keys with the query builder's suggestions or the MCP `get-keys` tool.

All queries in this file are covered by `npm run test:coverage` in `traffic/`.

## Syntax

| Purpose | Syntax |
|---|---|
| Equals, not equals | `key=value`, `key!=value` (`:` is an alias for `=`) |
| Numbers and durations | `active_length>30s`, `length>1m`. Units: `ms`, `s`, `m`, `h`. Whole numbers only. |
| Exists | `key EXISTS`, `key NOT EXISTS` |
| Wildcard (unquoted) | `identifier=user-*` |
| Exact text with spaces | `clickTextContent="Submit transfer"` |
| Regular expression | `clickTextContent=/submit.*/i` |
| Value group | `identifier=(user-123 OR user-456)` |
| Logic | `AND` (or a space), `OR`, `NOT`, parentheses |

The two `clickTextContent` examples match only when `privacySetting` is `default` or `none`. Under `strict`, click text is masked.

### Session keys and span keys

Session-level keys go outside `span()`. Span keys go inside it. A session-level key inside `span()` matches nothing.

| Session-level key | Span key, inside `span()` |
|---|---|
| `clickTextContent` | `span_name="click" event.text=...` |
| `clickSelector` | `span_name="click" event.id=...` (also `event.classname`, `event.xpath`) |
| `visited-url` | `url.full=...` |
| `event` (track event name) | `span_name="track" key="<name>"` |

### Relationship search

| Form | Meaning |
|---|---|
| `span(A) THEN span(B)` | B occurred after A |
| `span(A) THEN no_span(B)` | A occurred and B did not occur after it. Must be the last step. |
| `no_span(B)` | B did not occur in the session |

- Put every condition for one event inside one `span()`.
- Use `no_span(...)` instead of `NOT span(...)`.
- `log(...)` and `no_log(...)` work the same way against the session's logs.

## Signals in this app

### Session-level keys

| Question | Query |
|---|---|
| Sessions from this app | `service_name=mfe-host-app` |
| One persona (`contextFriendlyName` returns the user key) | `identifier=user-456` |
| Sessions with JavaScript errors | `has_errors=true` |
| Sessions with rage clicks | `has_rage_clicks=true` |
| Mobile sessions | `os_name=(Android OR iOS)` |
| Sessions in progress or still processing | `completed=false` |
| Sessions with more than a minute of activity | `active_length>1m` |
| Sessions nobody has viewed | `viewed_by_anyone=false` |

The app does not change the URL between tabs, so `visited-url` and `view_name` are always `/`. Use the `tab_viewed` track event.

### Track events

Sent with `LDRecord.track()` from `host-app/src/observability/plugins.js`.

| Event | Properties | Sent when |
|---|---|---|
| `tab_viewed` | `tab`: `dashboard`, `accounts`, `opening`, `portfolio`, `flags`, `pii` or `security` | A sidebar item is clicked |
| `account_opening_step_viewed` | `step`, `label`, `v2`, `step4Enabled` | An unlocked step is clicked |
| `account_opening_blocked` | Same as above | Step 4 is clicked while `acctOpn.step4.enabled` is off |
| `secure_action_granted`, `secure_action_denied` | `status` | `POST /secure-action` responds |
| `simulated_issue` | `kind`: `handled_error`, `unhandled_error`, `server_error` or `slow_request` | An issue simulator button is clicked |

```text
span(span_name="track" key="account_opening_blocked")
event=account_opening_blocked
events.attributes.tab=security
events.attributes.step=4
```

Track event properties are flattened into `events.attributes.<property>`. See [Search by track event properties](https://launchdarkly.com/docs/home/observability/session-replay?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples#search-by-track-event-properties).

### Clicks

DOM ids match under every privacy setting.

| Element | `event.id` |
|---|---|
| Sidebar items | `nav-dashboard`, `nav-accounts`, `nav-opening`, `nav-portfolio`, `nav-flags`, `nav-pii`, `nav-security` |
| Account opening steps | `opening-step-1` to `opening-step-4` |
| Secure action button | `secure-action-btn` |
| "Submit transfer" (no handler) | `sim-dead-button` |
| Issue simulator buttons | `sim-handled-error`, `sim-unhandled-error`, `sim-server-error`, `sim-slow-request` |

### Network requests

```text
span(http.url=*/simulate/error* http.status_code>=500)
span(http.url=*/simulate/slow* duration>3s)
span(http.method=POST http.url=*/secure-action* http.status_code=403)
span(http.url=*/flags*)
```

### Flag evaluations

Values are JSON-encoded: booleans are `"true"` and `"false"`, and string variations need an unquoted wildcard because the stored value includes quotes.

```text
span(feature_flag.key="acctOpn.step4.enabled" feature_flag.result.value="false")
span(feature_flag.key="rel.dashboard.v3" feature_flag.result.value="true")
span(feature_flag.key="exp.checkout.variant" feature_flag.result.value=*streamlined*)
```

Values for each persona come from `scripts/setup-targeting.sh`:

| Flag | `user-123` | `user-456` | `user-789` |
|---|---|---|---|
| `acctOpn.step4.enabled` | `true` | `false` | `false` |
| `rel.dashboard.v3` | `true` | 50% rollout | 50% rollout |
| `exp.checkout.variant` | rollout | rollout | rollout |
| `sec.kyc.gate` (server-side only) | `true` | `false` | `false` |

The coverage test reads the evaluated values for each recorded session and reports which persona a query needs.

### Synthetic traffic

The traffic generator opens each session with `?utm_source=traffic-gen&utm_medium=<device>&utm_campaign=<journey>`. The observability plugin adds UTM parameters as attributes on every span, log and error. Confirm how they are stored in your project with `get-keys` (`search: "utm"`) before relying on them:

```text
span(utm_source=traffic-gen)
span(utm_campaign=frustrated)
```

The persona attributes from `setSessionAttributes()` are stored the same way. Confirm with `get-keys` (`search: "demo"`):

```text
span(demo.role=admin)
span(demo.region=US-CA)
```

## Queries for the demo

| Question | Query |
|---|---|
| Users blocked at step 4 | `service_name=mfe-host-app span(span_name="track" key="account_opening_blocked")` |
| Users who retried step 4 at least twice | `span(span_name="track" key="account_opening_blocked") THEN span(span_name="track" key="account_opening_blocked")` |
| Users who reached step 3 but never tried step 4 | `span(span_name="click" event.id="opening-step-3") THEN no_span(span_name="click" event.id="opening-step-4")` |
| Rage clicks followed by a server error | `has_rage_clicks=true span(span_name="click" event.id="sim-dead-button") THEN span(http.status_code>=500)` |
| Secure action denied by the KYC gate | `span(span_name="track" key="secure_action_denied")` |
| Step 4 disabled and a JavaScript error | `span(feature_flag.key="acctOpn.step4.enabled" feature_flag.result.value="false") has_errors=true` |
| Mobile sessions with a slow backend call | `os_name=(Android OR iOS) span(http.url=*/simulate/slow* duration>3s)` |
| Sessions with errors that nobody has viewed | `service_name=mfe-host-app has_errors=true viewed_by_anyone=false` |
| Sessions without errors | `no_span(has_errors=true)` |

## Deep links

```text
https://app.launchdarkly.com/projects/<project-key>/sessions?query=<url-encoded query>
```

Encode spaces as `%20`, for example `?query=has_rage_clicks=true%20service_name=mfe-host-app`. See [Deep linking to search queries](https://launchdarkly.com/docs/home/observability/session-replay?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples#deep-linking-to-search-queries).
