/**
 * CLIENT-SIDE EVALUATION (React SDK in browser)
 *
 * The browser SDK opens its own streaming connection to LaunchDarkly's
 * edge servers. On first load it must:
 *   1. Download the JS SDK bundle
 *   2. Open a streaming/polling connection
 *   3. Receive the initial flag payload
 *
 * After initialization, evaluations are local (similar to server-side),
 * but the *initial* latency is higher due to SDK download + connection setup.
 *
 *   Browser (React SDK) ──stream──▶ LaunchDarkly edge
 *
 * Each isolated SDK instance (e.g., per MFE remote) opens its own connection.
 * Centralizing in the host avoids N duplicate connections.
 */
import React from 'react';
import { useFlags, useLDClient } from 'launchdarkly-react-client-sdk';

export default function ClientEvalExample() {
  const flags = useFlags();
  const ldClient = useLDClient();

  // After initialization, this is a synchronous local read — fast.
  const showDashboard = flags['rel.dashboard.v3'];

  return (
    <div>
      <h2>Client-side evaluation</h2>
      <p>rel.dashboard.v3 = {String(showDashboard)}</p>
      <p>
        SDK initialized: {ldClient ? 'yes' : 'no'}
      </p>
    </div>
  );
}
