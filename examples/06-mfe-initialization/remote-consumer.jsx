/**
 * REMOTE MFE — consumes flags from the host.
 *
 * This component has ZERO dependency on launchdarkly-react-client-sdk.
 * It reads flags from the shared FlagContext that the host populates.
 */
import React, { useContext } from 'react';

// In Module Federation, this import resolves to the host's shared module.
import { FlagContext } from './host-init'; // resolved via shared singleton

export default function RemoteAccountWidget() {
  const flags = useContext(FlagContext);

  if (flags['acctOpn.v2.enabled']) {
    return <div>Account Opening v2 — new streamlined flow</div>;
  }

  return <div>Account Opening — classic flow</div>;
}
