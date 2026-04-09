import React, { createContext, useContext, useMemo } from 'react';
import { useFlags } from 'launchdarkly-react-client-sdk';

/**
 * Context that exposes the current flag values to the entire component tree,
 * including remote micro frontends loaded via Module Federation.
 *
 * Remote apps import `useFlagContext` from the shared package and read flag
 * values without any direct dependency on the LaunchDarkly SDK.
 */
const FlagContext = createContext({});

export function FlagProvider({ children }) {
  const flags = useFlags();

  const value = useMemo(() => flags, [flags]);

  return (
    <FlagContext.Provider value={value}>
      {children}
    </FlagContext.Provider>
  );
}

export function useFlagContext() {
  const ctx = useContext(FlagContext);
  if (ctx === undefined) {
    throw new Error('useFlagContext must be used inside <FlagProvider>');
  }
  return ctx;
}

export { FlagContext };
