# Q14: Session replay and observability in an MFE

How to add session replay to the micro-frontend without recording PII, and how to make sessions searchable by user actions.

## Files

- `observability-plugins.jsx`: registers the observability and session replay plugins on the host's LaunchDarkly React SDK client, masks PII, records custom events, and shows how remote MFEs record events without their own SDK.

## Patterns

- **The host registers the plugins.** Remote MFEs call `LDRecord.track()` and `LDObserve.recordError()`, which are global singletons, or use a `track` function from the shared context. Remotes do not start their own recorder.
- **Create plugins once.** If the host rebuilds its LaunchDarkly client, as this app does on every context change, pass the same plugin instances so the session continues.
- **Choose the privacy setting deliberately.** `strict`, the plugin default, masks all text. `default` masks only PII-shaped text, so replays stay readable; this demo app uses it. Either way, add `highlight-mask` to containers of names and other personal data that no pattern can recognize. See [Privacy](https://launchdarkly.com/docs/sdk/features/session-replay-config?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples#privacy).
- **Give interactive elements a DOM `id`.** Under `strict`, button text is masked, and `event.id` is the reliable way to search clicks.
- **Send track events for navigation.** In a single-page MFE without URL changes, `visited-url` does not distinguish screens. Send an event such as `tab_viewed` instead.
- **Set `tracingOrigins`.** Backend requests then carry `traceparent`, and server spans link to the replay. See [Configuration for client-side observability](https://launchdarkly.com/docs/sdk/features/observability-config-client-side?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples).

## References

- [React Web SDK observability reference](https://launchdarkly.com/docs/sdk/observability/react-web?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples)
- [Configuration for session replay](https://launchdarkly.com/docs/sdk/features/session-replay-config?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples)
- Full integration: [`host-app/src/observability/plugins.js`](../../host-app/src/observability/plugins.js)
- Demo guides: [`docs/session-replay`](../../docs/session-replay/README.md)
