/**
 * NAIVE BOOTSTRAP: using the SDK's built-in localStorage mode.
 *
 * withLDProvider({ ..., options: { bootstrap: 'localStorage' } })
 *
 * How it works:
 *  - On first load, the SDK fetches flags from LD and writes them to localStorage.
 *  - On subsequent loads, it reads localStorage immediately (fast first render),
 *    then opens a stream to get updates.
 *
 * Risks:
 *  1. No TTL — flags stay in localStorage indefinitely. If a user leaves a tab
 *     open or returns days later, the first render uses stale values.
 *  2. Context drift — if the user's targeting attributes change (role, account)
 *     the cached flags may be for a different context.
 *  3. Tampering — anyone can edit localStorage in DevTools.
 *  4. Offline/hybrid — if the stream fails to connect, stale values persist
 *     for the entire session.
 */
import React from 'react';
import { withLDProvider } from 'launchdarkly-react-client-sdk';

function App() {
  return <div>App content</div>;
}

export default withLDProvider({
  clientSideID: process.env.REACT_APP_LD_CLIENT_ID,
  context: { kind: 'user', key: 'user-123' },
  options: {
    bootstrap: 'localStorage', // <-- simple but risky
  },
})(App);
