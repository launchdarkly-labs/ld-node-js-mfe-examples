# 01: Session replay setup

The host app uses the [React Web SDK](https://launchdarkly.com/docs/sdk/client-side/react/react-web?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) with the observability and session replay plugins described in [React Web SDK observability reference](https://launchdarkly.com/docs/sdk/observability/react-web?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples). The plugins require React Web SDK 3.7 or later. This app uses 3.9.4.

## Files changed

| File | Change |
|---|---|
| `host-app/package.json` | `launchdarkly-react-client-sdk` ^3.9.4, `@launchdarkly/observability`, `@launchdarkly/session-replay` |
| `host-app/src/observability/plugins.js` | Creates both plugins once. Exports `trackEvent`, `recordError` and `setSessionAttributes`. |
| `host-app/src/providers/LaunchDarklyProvider.jsx` | Passes `plugins: getObservabilityPlugins()` to `withLDProvider`. Sets persona attributes on each context change. |
| `host-app/src/App.jsx` | Track events for tabs, account opening and the secure action. `id` and `data-testid` attributes on interactive elements. `highlight-mask` on PII. |
| `host-app/src/observability/IssueSimulator.jsx` | **Simulate Issues** panel on the **Server-Side Gates** tab |
| `server/src/routes/simulate.js` | `GET /simulate/error` (500) and `GET /simulate/slow?ms=` |
| `host-app/src/styles.css` | On narrow screens the sidebar becomes a horizontal tab strip |

## Plugin configuration

Abridged from `host-app/src/observability/plugins.js`:

```js
import Observability from '@launchdarkly/observability';
import SessionReplay from '@launchdarkly/session-replay';

const common = {
  serviceName: 'mfe-host-app',
  tracingOrigins: [LD_SERVER_URL, 'localhost'],
  networkRecording: {
    enabled: true,
    recordHeadersAndBody: true,
    networkHeadersToRedact: REDACTED_HEADERS,
    networkBodyKeysToRedact: REDACTED_BODY_KEYS,
  },
  contextFriendlyName: (context) => context?.user?.key || context?.key,
};

new Observability(common);
new SessionReplay({ ...common, privacySetting: PRIVACY, maskAllInputs: true });
```

```js
// LaunchDarklyProvider.jsx
withLDProvider({ clientSideID, context, options: { ...options, plugins: getObservabilityPlugins() } });
```

- `networkRecording` is set on both plugins. On the observability plugin it attaches headers and bodies to traces; on the session replay plugin it shows them in the replay's **Network** tab. See [Configuration for session replay](https://launchdarkly.com/docs/sdk/features/session-replay-config?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples).
- `tracingOrigins` adds a `traceparent` header to requests to the Node server, which links backend spans to the session. See [Configuration for client-side observability](https://launchdarkly.com/docs/sdk/features/observability-config-client-side?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples).
- `contextFriendlyName` sets the session identifier shown in the Sessions list and matched by `identifier=`. See [Session replay](https://launchdarkly.com/docs/home/observability/session-replay?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples).
- The plugin instances are module-scoped. `LaunchDarklyProvider` rebuilds the LaunchDarkly client when the demo context changes, and passing the same instances keeps one recording per browser tab.

## Environment variables

Set in `host-app/.env`. Restart `npm start` after a change.

| Variable | Default | Purpose |
|---|---|---|
| `REACT_APP_LD_SESSION_REPLAY` | `true` | `false` disables both plugins |
| `REACT_APP_LD_REPLAY_PRIVACY` | `default` | `default`, `strict` or `none` |
| `REACT_APP_LD_OBS_ENVIRONMENT` | `development` | Environment label on sessions |
| `REACT_APP_VERSION` | `dev` | Reported as `service_version` |
| `REACT_APP_LD_OBS_BACKEND_URL`, `REACT_APP_LD_OTLP_ENDPOINT` | unset | Endpoint overrides for proxies and non-production instances |

The server reads `SIMULATE_ROUTES=false` to disable the `/simulate` routes.

## Privacy

The [privacy options](https://launchdarkly.com/docs/sdk/features/session-replay-config?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples#privacy) are applied in the browser, so masked data is not sent to LaunchDarkly.

| Setting | Effect | Use in this demo |
|---|---|---|
| `default` (this demo) | Masks text that looks like PII (email, phone, SSN, card numbers) | Readable replays. Names and the customer data table carry the `highlight-mask` class, so they stay masked. |
| `strict` (SDK default) | Masks all text, inputs and images | When no on-screen text may be recorded. Replays show layout and clicks only. |
| `none` | Masks only elements with `highlight-mask` or `highlight-block` | Internal debugging only |

Under `strict`, click text is masked too. Every interactive element in the app has a DOM `id`, so clicks are searchable with `event.id` regardless of the setting.

Context attributes are handled separately, with [private attributes](https://launchdarkly.com/docs/sdk/features/private-attributes?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples). See `docs/pii-and-node-sdk-patterns.md`.

## Network redaction

Redacted request headers: `authorization`, `cookie`, `x-user-id`, `x-account-id`, `x-user-city`, `x-user-state`, `x-user-timezone`.

Redacted body keys: `ssn`, `ssnFull`, `email`, `phone`, `dateOfBirth`, `firstName`, `lastName`, `owner`, `accountNumber`, `accountNumberFull`, `routingNumber`.

The server never returns a full SSN or full account number; responses carry only the masked forms. The full values live in `server/src/data/customer-pii.js`, which the browser apps never import.

## Verify the setup

1. Start the server and the host app, then open <http://localhost:3000>.
2. In browser DevTools, open **Network** and filter by `observability`. Requests to `pub.observability.app.launchdarkly.com` (replay data) and `otel.observability.app.launchdarkly.com/v1/traces` return 200.
3. On **Server-Side Gates**, click **Slow request (3.5s)**. The `/simulate/slow` request includes a `traceparent` header.
4. In LaunchDarkly, open **Observability > Sessions**. Completed sessions appear one to two minutes after the tab goes idle or closes. Search `completed=false` to see sessions in progress.
5. Open the session and confirm the PII / Context Audit tab is masked.

If no sessions appear, confirm that `REACT_APP_LD_CLIENT_ID` belongs to the project and environment selected in LaunchDarkly.
