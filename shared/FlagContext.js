import { createContext, useContext } from 'react';

/**
 * Shared React context that the host app populates with evaluated flag values.
 * Remote micro frontends import this context to read flags without ever
 * initializing the LaunchDarkly SDK themselves.
 *
 * Shape: { [flagKey: string]: any }
 */
const FlagContext = createContext({});

function useFlagContext() {
  const ctx = useContext(FlagContext);
  if (ctx === undefined) {
    throw new Error('useFlagContext must be used within a FlagContext.Provider (host app)');
  }
  return ctx;
}

export { FlagContext, useFlagContext };
