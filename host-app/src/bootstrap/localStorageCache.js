const CACHE_PREFIX = 'ld-flags-';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Derive a stable cache key from the user context so that different users
 * (or the same user switching accounts) never read each other's cached flags.
 */
function cacheKeyFor(contextKey) {
  return `${CACHE_PREFIX}${contextKey || 'anonymous'}`;
}

/**
 * Read cached flag values from localStorage, but only if they are fresh
 * AND belong to the current user context.
 *
 * Returns null if the cache is missing, expired, context-mismatched, or
 * unparseable. This prevents two staleness vectors:
 *   1. Time-based: a tab left open overnight won't reuse yesterday's values.
 *   2. Context-based: logging in as a different user won't serve stale flags
 *      from the previous session.
 */
function readCachedFlags(contextKey) {
  try {
    const key = cacheKeyFor(contextKey);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    const { timestamp, flags } = JSON.parse(raw);
    const age = Date.now() - timestamp;

    if (age > CACHE_TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }

    return flags;
  } catch {
    return null;
  }
}

/**
 * Returns true if the cache for this context exists and is still within TTL.
 */
function isCacheFresh(contextKey) {
  try {
    const raw = localStorage.getItem(cacheKeyFor(contextKey));
    if (!raw) return false;
    const { timestamp } = JSON.parse(raw);
    return (Date.now() - timestamp) < CACHE_TTL_MS;
  } catch {
    return false;
  }
}

/**
 * Write evaluated flags to localStorage with a timestamp, keyed to the
 * current user context.
 */
function writeCachedFlags(flags, contextKey) {
  try {
    const payload = JSON.stringify({
      timestamp: Date.now(),
      flags,
    });
    localStorage.setItem(cacheKeyFor(contextKey), payload);
  } catch {
    // localStorage may be full or disabled
  }
}

/**
 * Remove cached flags for a specific context, or wipe all ld-flags-* entries.
 */
function clearCachedFlags(contextKey) {
  if (contextKey) {
    localStorage.removeItem(cacheKeyFor(contextKey));
  } else {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  }
}

export { readCachedFlags, writeCachedFlags, clearCachedFlags, isCacheFresh, CACHE_TTL_MS };
