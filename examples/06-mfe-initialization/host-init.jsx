/**
 * HOST APP — single LD initialization point.
 *
 * The host:
 *  1. Initializes the LD React SDK (one streaming connection).
 *  2. Reads flags via useFlags().
 *  3. Exposes them through a FlagContext.Provider so every remote MFE
 *     loaded via Module Federation can read flags without its own SDK.
 */
import React from 'react';
import { withLDProvider, useFlags } from 'launchdarkly-react-client-sdk';

const FlagContext = React.createContext({});

function ShellApp({ children }) {
  const flags = useFlags();

  return (
    <FlagContext.Provider value={flags}>
      <nav>Host Navigation</nav>
      <main>{children}</main>
    </FlagContext.Provider>
  );
}

const LDWrappedShell = withLDProvider({
  clientSideID: process.env.REACT_APP_LD_CLIENT_ID,
  context: {
    kind: 'multi',
    user: { key: 'user-123', custom: { role: 'admin' } },
    account: { key: 'acct-789' },
  },
  options: { streaming: true },
})(ShellApp);

export { FlagContext };
export default LDWrappedShell;
