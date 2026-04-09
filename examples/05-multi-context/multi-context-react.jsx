/**
 * MULTI-CONTEXT IN THE REACT SDK
 *
 * The same multi-context shape works with the React SDK's `context` prop.
 * The host app builds this from the authenticated user's session.
 */
import React from 'react';
import { withLDProvider, useFlags } from 'launchdarkly-react-client-sdk';

function Dashboard() {
  const flags = useFlags();
  return <pre>{JSON.stringify(flags, null, 2)}</pre>;
}

// Build context from your auth/session layer
const ldContext = {
  kind: 'multi',
  user: {
    key: 'user-123',
    custom: { role: 'admin' },
  },
  account: {
    key: 'acct-789',
    custom: { type: 'brokerage' },
  },
};

export default withLDProvider({
  clientSideID: process.env.REACT_APP_LD_CLIENT_ID,
  context: ldContext,
})(Dashboard);
