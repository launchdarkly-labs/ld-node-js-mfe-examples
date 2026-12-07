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

/**
 * `serverFlags` is the latest `GET /flags` payload from the Node server.
 * Flags that are NOT client-side available (the `sec.*` gates) only exist
 * there: the browser SDK drops them from its flag set as soon as it syncs
 * with LaunchDarkly, so without this merge they would read `undefined`
 * after the first stream/poll. SDK values always win for flags it knows.
 */
export function FlagProvider({ children, serverFlags }) {
  const sdkFlags = useFlags();

  const value = useMemo(() => {
    const merged = { ...sdkFlags };
    for (const [key, val] of Object.entries(serverFlags || {})) {
      if (key.startsWith('$')) continue; // $flagsState / $valid metadata
      if (merged[key] === undefined) merged[key] = val;
    }
    return merged;
  }, [sdkFlags, serverFlags]);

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
