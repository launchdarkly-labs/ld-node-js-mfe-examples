# Q6 — Module Federation: LD Initialization

Demonstrates the recommended pattern: initialize the LaunchDarkly SDK **only** in the host application and distribute flag values to remotes via shared React context.

## Files

- `host-init.jsx` — Host app wraps everything in `<LDProvider>` + `<FlagContext.Provider>`.
- `remote-consumer.jsx` — Remote app reads flags from context. No SDK dependency.
- `webpack-shared-config.js` — Module Federation `shared` configuration ensuring a single React context instance.
