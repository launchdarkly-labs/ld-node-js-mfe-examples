/**
 * IMPROVED BOOTSTRAP: Server-fetched flags with TTL-guarded localStorage cache.
 *
 * Strategy:
 *  1. On page load, check localStorage for cached flags.
 *  2. If cache exists and is < TTL (e.g., 5 min), use it for instant first render.
 *  3. Simultaneously fetch fresh flags from the server.
 *  4. Pass the best-available flags as `bootstrap` to withLDProvider.
 *  5. The SDK still opens a stream, so any in-session changes propagate in real time.
 *
 * This avoids the "stale forever" problem of plain `bootstrap: 'localStorage'`.
 */
import React, { useEffect, useState } from 'react';
import { withLDProvider } from 'launchdarkly-react-client-sdk';

const CACHE_KEY = 'ld-flags-cache';
const CACHE_TTL_MS = 5 * 60 * 1000;

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { timestamp, flags } = JSON.parse(raw);
    if (Date.now() - timestamp > CACHE_TTL_MS) {
      localStorage.removeItem(CACHE_KEY);
      return null;
    }
    return flags;
  } catch {
    return null;
  }
}

function writeCache(flags) {
  localStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp: Date.now(), flags }));
}

async function fetchBootstrap() {
  const cached = readCache();
  try {
    const res = await fetch('/flags');
    const flags = await res.json();
    writeCache(flags);
    return flags;
  } catch {
    return cached || {};
  }
}

function AppContent() {
  return <div>App with fresh bootstrap</div>;
}

export default function BootstrappedApp() {
  const [WrappedApp, setWrappedApp] = useState(null);

  useEffect(() => {
    fetchBootstrap().then((bootstrap) => {
      const Provider = withLDProvider({
        clientSideID: process.env.REACT_APP_LD_CLIENT_ID,
        context: { kind: 'user', key: 'user-123' },
        options: {
          bootstrap,     // pre-evaluated values — instant first render
          streaming: true, // real-time updates after init
        },
      })(AppContent);

      setWrappedApp(() => Provider);
    });
  }, []);

  if (!WrappedApp) return <div>Loading flags...</div>;
  return <WrappedApp />;
}
