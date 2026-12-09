import React, { useEffect, useState, useRef, useCallback } from 'react';
import { withLDProvider } from 'launchdarkly-react-client-sdk';
import { FlagProvider } from '../context/FlagContext';
import { readCachedFlags, writeCachedFlags, clearCachedFlags, isCacheFresh } from '../bootstrap/localStorageCache';
import { contextHeaders } from '../utils/contextHeaders';
import { getObservabilityPlugins, setSessionAttributes } from '../observability/plugins';

const LD_CLIENT_ID = import.meta.env.REACT_APP_LD_CLIENT_ID;
const LD_SERVER_URL = import.meta.env.REACT_APP_LD_SERVER_URL || 'http://localhost:3001';

/**
 * Derive a stable cache key from the multi-context object so that
 * different users / accounts / locations / languages each get their
 * own cache entry. Critical for staleness prevention — a user changing
 * location or language must not receive another user's cached flags.
 */
function contextCacheKey(userContext) {
  if (!userContext) return 'anonymous';
  const userKey = userContext.user?.key || userContext.key || '';
  const acctKey = userContext.account?.key || '';
  const locKey = userContext.location?.key || '';
  const langKey = userContext.language?.key || userContext.language?.code || '';
  return `${userKey}:${acctKey}:${locKey}:${langKey}`;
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
      headers: contextHeaders(userContext),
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
function AppShell({ children, serverFlags }) {
  useEffect(() => {
    return () => clearCachedFlags();
  }, []);

  return <FlagProvider serverFlags={serverFlags}>{children}</FlagProvider>;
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
      // Session replay + observability (see observability/plugins.js).
      // Same instances every rebuild, so a context switch continues one session.
      plugins: getObservabilityPlugins(),
      ...(import.meta.env.REACT_APP_LD_STREAM_URL && {
        streamUrl: import.meta.env.REACT_APP_LD_STREAM_URL,
      }),
      ...(import.meta.env.REACT_APP_LD_BASE_URL && {
        baseUrl: import.meta.env.REACT_APP_LD_BASE_URL,
      }),
      ...(import.meta.env.REACT_APP_LD_EVENTS_URL && {
        eventsUrl: import.meta.env.REACT_APP_LD_EVENTS_URL,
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
  // Latest server-evaluated payload; keeps server-only (sec.*) flag values
  // available to the tree after the browser SDK takes over client flags.
  const [serverFlags, setServerFlags] = useState(null);
  const contextRef = useRef(userContext);
  contextRef.current = userContext;

  const refreshFromServer = useCallback(() => {
    const cacheKey = contextCacheKey(contextRef.current);
    if (!isCacheFresh(cacheKey)) {
      getBootstrapFlags(contextRef.current).then((flags) => {
        writeCachedFlags(flags, cacheKey);
        setServerFlags(flags);
      });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    // Non-PII persona attributes make sessions filterable in LaunchDarkly
    // (e.g. demo.role=admin, demo.region=US-CA).
    setSessionAttributes({
      'demo.user': userContext?.user?.key,
      'demo.role': userContext?.user?.role || userContext?.user?.custom?.role,
      'demo.account_type': userContext?.account?.type || userContext?.account?.custom?.type,
      'demo.region': userContext?.location?.region,
      'demo.language': userContext?.language?.code,
    });

    getBootstrapFlags(userContext).then((bootstrapFlags) => {
      if (cancelled) return;
      setServerFlags(bootstrapFlags);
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

  return <LDApp serverFlags={serverFlags}>{children}</LDApp>;
}
