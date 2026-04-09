import React, { useEffect, useState, useRef, useCallback } from 'react';
import { withLDProvider } from 'launchdarkly-react-client-sdk';
import { FlagProvider } from '../context/FlagContext';
import { readCachedFlags, writeCachedFlags, clearCachedFlags, isCacheFresh } from '../bootstrap/localStorageCache';

const LD_CLIENT_ID = process.env.REACT_APP_LD_CLIENT_ID;
const LD_SERVER_URL = process.env.REACT_APP_LD_SERVER_URL || 'http://localhost:3001';

/**
 * Derive a stable cache key from the multi-context object so that
 * different users / accounts each get their own cache entry.
 */
function contextCacheKey(userContext) {
  if (!userContext) return 'anonymous';
  const userKey = userContext.user?.key || userContext.key || '';
  const acctKey = userContext.account?.key || '';
  return `${userKey}:${acctKey}`;
}

/**
 * Fetches server-evaluated flags from the Node SDK server to use as
 * bootstrap values. Falls back to a TTL-guarded, context-keyed
 * localStorage cache if the server is unreachable.
 */
async function getBootstrapFlags(userContext) {
  const cacheKey = contextCacheKey(userContext);
  const cached = readCachedFlags(cacheKey);

  try {
    const res = await fetch(`${LD_SERVER_URL}/flags`, {
      headers: {
        'x-user-id': userContext.user?.key || userContext.key || '',
        'x-account-id': userContext.account?.key || userContext.custom?.accountId || '',
        'x-user-role': userContext.user?.custom?.role || userContext.custom?.role || '',
      },
    });

    if (!res.ok) throw new Error(`Server responded ${res.status}`);

    const flags = await res.json();
    writeCachedFlags(flags, cacheKey);
    return flags;
  } catch (err) {
    console.warn('LD server unreachable, using cached bootstrap:', err.message);
    return cached || {};
  }
}

/**
 * Inner component wrapped by withLDProvider. Once the LD React SDK
 * initializes, it renders the FlagProvider which exposes flags to the
 * entire tree (including remote MFEs).
 */
function AppShell({ children }) {
  useEffect(() => {
    return () => clearCachedFlags();
  }, []);

  return <FlagProvider>{children}</FlagProvider>;
}

/**
 * Build the provider-wrapped component. `withLDProvider` connects the
 * React SDK to LaunchDarkly streaming with the given client-side ID.
 *
 * `options.bootstrap` can be:
 *  - 'localStorage' — SDK reads/writes its own cache (simple but no TTL)
 *  - an object       — you supply pre-evaluated values (from the server)
 *
 * We use the server bootstrap approach for tighter control over freshness.
 */
export function createLDProvider(userContext, bootstrapFlags) {
  return withLDProvider({
    clientSideID: LD_CLIENT_ID,
    context: userContext,
    options: {
      bootstrap: bootstrapFlags,
      streaming: true,
      useReport: true,
      privateAttributes: ['email', 'ssn', 'phoneNumber', 'dateOfBirth', 'accountNumber'],
      ...(process.env.REACT_APP_LD_BASE_URL && {
        streamUrl: `${process.env.REACT_APP_LD_BASE_URL}/stream`,
        baseUrl: process.env.REACT_APP_LD_BASE_URL,
        eventsUrl: process.env.REACT_APP_LD_BASE_URL,
      }),
    },
    reactOptions: {
      useCamelCaseFlagKeys: false,
    },
  })(AppShell);
}

/**
 * Top-level component that fetches bootstrap flags from the Node SDK
 * server, then renders the LD-wrapped app shell.
 *
 * Staleness prevention (arch-questions #4):
 *  1. Context-keyed cache — different users can't read each other's flags.
 *  2. TTL expiry — cached flags expire after 5 minutes.
 *  3. Visibility re-fetch — when a background tab regains focus and the
 *     cache has expired, we re-fetch from the server immediately.
 *  4. Streaming — after bootstrap the SDK maintains a live connection
 *     so flag changes propagate in real-time.
 */
export default function LaunchDarklyProvider({ children, userContext }) {
  const [LDApp, setLDApp] = useState(null);
  const contextRef = useRef(userContext);
  contextRef.current = userContext;

  const refreshFromServer = useCallback(() => {
    const cacheKey = contextCacheKey(contextRef.current);
    if (!isCacheFresh(cacheKey)) {
      getBootstrapFlags(contextRef.current).then((flags) => {
        writeCachedFlags(flags, cacheKey);
      });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    getBootstrapFlags(userContext).then((bootstrapFlags) => {
      if (cancelled) return;
      const Provider = createLDProvider(userContext, bootstrapFlags);
      setLDApp(() => Provider);
    });

    return () => { cancelled = true; };
  }, [userContext]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        refreshFromServer();
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [refreshFromServer]);

  if (!LDApp) return null;

  return <LDApp>{children}</LDApp>;
}
