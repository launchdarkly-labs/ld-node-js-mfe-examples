# PII Handling & Node SDK Patterns with LaunchDarkly in React

This guide explains how this demo application handles personally identifiable information (PII) when using LaunchDarkly feature flags, why a server-side Node SDK evaluation layer is central to the architecture, and how everything is wired together in React.

**Reference links:**
- [LaunchDarkly User Data Guide](https://launchdarkly.com/docs/guides/account/user-data?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples)
- [PII Best Practices Blog Post](https://launchdarkly.com/blog/using-launchdarkly-to-target-personally-identifiable-information-pii-during-feature-flag-evaluation-without-leaking-sensitive-data/?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples)
- [Relay Proxy Documentation](https://launchdarkly.com/docs/sdk/relay-proxy?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples)

---

## Table of Contents

1. [Why PII Matters in Feature Flagging](#why-pii-matters-in-feature-flagging)
2. [The 4-Layer Protection Model](#the-4-layer-protection-model)
   - [Layer 1: Context Attribute Redaction](#layer-1-context-attribute-redaction)
   - [Layer 2: SDK-Level Configuration](#layer-2-sdk-level-configuration)
   - [Layer 3: Flag Client-Side Availability](#layer-3-flag-client-side-availability)
   - [Layer 4: Infrastructure](#layer-4-infrastructure)
3. [Node SDK Server Use Cases](#node-sdk-server-use-cases)
   - [Bootstrap Endpoint](#bootstrap-endpoint)
   - [Server-Side Security Gates](#server-side-security-gates)
   - [Context Audit Endpoint](#context-audit-endpoint)
4. [React Integration Patterns](#react-integration-patterns)
   - [Provider Setup with Server Bootstrap](#provider-setup-with-server-bootstrap)
   - [Bootstrap Staleness Prevention](#bootstrap-staleness-prevention)
   - [Shared Flag Context for Micro-Frontends](#shared-flag-context-for-micro-frontends)
   - [Consuming Flags in Components](#consuming-flags-in-components)
   - [Remote MFE Flag Consumption (No SDK)](#remote-mfe-flag-consumption-no-sdk)
5. [Field-by-Field PII Breakdown](#field-by-field-pii-breakdown)
6. [Flag Reference](#flag-reference)

---

## Why PII Matters in Feature Flagging

LaunchDarkly evaluates feature flags using **context attributes** — user IDs, roles, account types, email addresses, etc. In financial services, many of these attributes are PII or NPPI (Non-Public Personal Information) subject to regulations like GLBA, SOX, and GDPR.

The risk: if you pass raw PII into the LaunchDarkly SDK as context attributes, that data can end up in:
- LD's event stream and analytics dashboard
- Browser URL parameters (GET requests)
- Proxy and CDN access logs
- Client-side JavaScript (inspectable by end users)

LaunchDarkly has no single "confidential flag" toggle. Instead, PII protection is applied across multiple layers — each independently useful, strongest when combined.

---

## The 4-Layer Protection Model

### Layer 1: Context Attribute Redaction

Control which attributes LD stores in events vs. uses only for evaluation.

#### Per-context `_meta.privateAttributes`

Mark specific attributes as private on each context object. LD uses them for targeting rule evaluation but **never stores them** in events or the dashboard.

From [`server/src/utils/context-builder.js`](../server/src/utils/context-builder.js):

```javascript
function buildLDContext(req) {
  const { userId, accountId, role, accountType, email } = req.user || {};

  return {
    kind: 'multi',
    user: {
      key: userId,           // opaque ID, not PII
      role,                  // needed for role-based targeting (top-level attribute)
      _meta: {
        privateAttributes: ['email'],  // used for eval, never stored
      },
      ...(email && { email }),
    },
    account: {
      key: accountId,        // opaque ID, not PII
      type: accountType,
    },
  };
}
```

Key decisions in this context builder:
- **Keys are opaque IDs** (`user-123`, `acct-789`) — never SSNs, emails, or account numbers.
- **Only targeting-relevant attributes** (`role`, `type`) are included.
- **Email** is included *only* because a targeting rule needs it, but `_meta.privateAttributes` ensures LD never persists it.
- **SSN, phone, name, DOB, full account numbers** are never sent to LD at all — they aren't needed for any targeting rule.

#### Attribute minimization

The most effective PII protection is simply not sending data to LD in the first place. Compare what the app knows vs. what LD receives:

| Data | App Has | Sent to LD | Why |
|------|---------|------------|-----|
| SSN | `123-45-6789` | Never | Not needed for targeting |
| Phone | `(212) 555-0147` | Never | Not needed for targeting |
| Full name | `Jane Morgan` | Never | Not needed for targeting |
| Date of birth | `1985-03-14` | Never | Not needed for targeting |
| Account number | `8291-0047-7234` | Never | Opaque key used instead |
| Email | `jane.morgan@example.com` | Yes, but private | Needed for email-based targeting |
| Role | `admin` | Yes | Needed for role-based targeting |
| User key | `user-123` | Yes | Required for consistent evaluation |

#### `allAttributesPrivate` (nuclear option)

Setting `allAttributesPrivate: true` on the SDK config prevents **all** attributes from being stored in LD events. Not used in this demo because we want `role` and `type` visible in the LD dashboard for debugging, but available for maximum lockdown:

```javascript
const ldClient = LaunchDarkly.init(sdkKey, {
  allAttributesPrivate: true,  // nothing stored in events
});
```

### Layer 2: SDK-Level Configuration

Global SDK settings that act as defense-in-depth — a safety net even if someone accidentally adds PII to a context object.

#### Global `privateAttributes` on SDK init

Both the server (Node SDK) and client SDK are configured with a global list of attributes that should always be stripped from events, regardless of whether individual contexts mark them as private.

From [`server/src/launchdarkly.js`](../server/src/launchdarkly.js) (Node Server SDK):

```javascript
ldClient = LaunchDarkly.init(sdkKey, {
  stream: true,
  privateAttributes: ['email', 'ssn', 'phoneNumber', 'dateOfBirth', 'accountNumber'],
  // ...endpoint config
});
```

From [`host-app/src/providers/LaunchDarklyProvider.jsx`](../host-app/src/providers/LaunchDarklyProvider.jsx) (React/JS Client SDK):

```javascript
export function createLDProvider(userContext, bootstrapFlags) {
  return withLDProvider({
    clientSideID: LD_CLIENT_ID,
    context: userContext,
    options: {
      bootstrap: bootstrapFlags,
      streaming: true,
      useReport: true,
      privateAttributes: ['email', 'ssn', 'phoneNumber', 'dateOfBirth', 'accountNumber'],
      // ...endpoint config
    },
    reactOptions: {
      useCamelCaseFlagKeys: false,
    },
  })(AppShell);
}
```

This means even if a developer accidentally writes `context.user.ssn = '123-45-6789'`, the SDK will strip it before sending any events to LD.

#### `useReport: true` on the client SDK

By default, the JavaScript SDK sends context data as URL query parameters in GET requests. This means context attributes (including any PII) can appear in:
- Browser history
- Server/proxy access logs
- CDN edge logs
- Network monitoring tools

Setting `useReport: true` switches the SDK to use the HTTP `REPORT` method, sending context in the request body instead:

```javascript
options: {
  useReport: true,  // context sent in body, not URL
}
```

This is important for financial services where proxy logs are often retained and audited.

### Layer 3: Flag Client-Side Availability

Security-sensitive flags are restricted from browser SDKs entirely.

#### `clientSideAvailability: false`

Three security flags in this demo have `usingEnvironmentId` set to `false` in LaunchDarkly:

- `sec.kyc.gate` — KYC verification gate
- `sec.nppi.access` — NPPI data access control
- `sec.fundingSrc.enabled` — Funding source toggle

This means the browser SDK **cannot see these flags at all**. They don't appear in the client-side flag payload. They are only evaluated server-side via the Node SDK, and the server proxies the boolean result to the client.

This was done via the LD REST API:

```bash
curl -X PATCH "https://app.launchdarkly.com/api/v2/flags/PROJECT_KEY/sec.kyc.gate" \
  -H "Authorization: YOUR_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '[{
    "op": "replace",
    "path": "/clientSideAvailability/usingEnvironmentId",
    "value": false
  }]'
```

This is the closest thing to a "confidential flag" in LaunchDarkly — a flag whose key, rules, and values are invisible to browser-side code.

#### Server-side-only evaluation

The server evaluates all flags (including the restricted security flags) via the Node SDK and returns the results to the client. The client never independently queries LD for these flags.

From [`server/src/routes/flags.js`](../server/src/routes/flags.js):

```javascript
router.get('/flags', async (req, res) => {
  const client = getLDClient();
  const context = buildLDContext(req);

  const entries = await Promise.all(
    Object.entries(FLAG_KEYS).map(async ([, key]) => {
      const value = await client.variation(key, context, false);
      return [key, value];
    })
  );

  res.json(Object.fromEntries(entries));
});
```

### Layer 4: Infrastructure

#### Server-side bootstrapping (active in this demo)

The React app fetches its initial flag values from the Node SDK server, not directly from LaunchDarkly. The browser never makes the first LD request with the full context — the server does that and returns the evaluated results.

```
Browser  →  GET /flags  →  Server  →  LD Node SDK (server-side eval)  →  LD servers
                                            ↓
Browser  ←  { flags }  ←  Server
```

The React SDK then uses these values as `bootstrap` data, so the first render already has flag values with no flicker.

#### Relay Proxy

For production financial services deployments, a [Relay Proxy](https://launchdarkly.com/docs/sdk/relay-proxy?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) adds network-level controls:

- **Proxy mode (online):** SDKs connect to the Relay Proxy instead of directly to LD. Evaluation happens locally within your network. However, the Relay Proxy still maintains an outbound connection to LD for flag configuration updates and event forwarding — context data (minus private attributes) still reaches LD via event relay.

- **Offline / air-gapped mode:** Flag data is loaded from a local file. No events are sent to LD. Nothing leaves your network. This is the only mode that provides true network isolation.

Not used in this demo, but worth calling out for regulated environments where network isolation is required.

---

## Node SDK Server Use Cases

The Node SDK server (Express + LaunchDarkly Node Server SDK) serves three purposes in this architecture:

### Bootstrap Endpoint

**`GET /flags`** — Evaluates every registered flag server-side and returns the results as a JSON object. The React app uses this to bootstrap the LD client SDK so the first render has flag values immediately.

From [`server/src/routes/flags.js`](../server/src/routes/flags.js):

```javascript
router.get('/flags', async (req, res) => {
  try {
    const client = getLDClient();
    const context = buildLDContext(req);

    const entries = await Promise.all(
      Object.entries(FLAG_KEYS).map(async ([, key]) => {
        const value = await client.variation(key, context, false);
        return [key, value];
      })
    );

    res.json(Object.fromEntries(entries));
  } catch (err) {
    console.error('GET /flags failed:', err);
    res.status(500).json({ error: 'Flag evaluation failed' });
  }
});
```

The response looks like:

```json
{
  "acctOpn.step4.enabled": false,
  "acctOpn.v2.enabled": false,
  "sec.kyc.gate": true,
  "sec.nppi.access": true,
  "rel.dashboard.v3": true,
  "rel.portfolio.redesign": true,
  "exp.checkout.variant": "control"
}
```

Why this matters:
- **Security flags are included** — the server evaluates `sec.*` flags that the client SDK cannot see (because `clientSideAvailability` is disabled).
- **Context is built server-side** — the server constructs the LD context from authenticated session data, not from anything the client sends.
- **No FOUC** — the React app renders immediately with correct flag values instead of waiting for the client SDK to initialize.

### Server-Side Security Gates

**`POST /secure-action`** — Demonstrates server-side enforcement of security-sensitive flags. Even if a client has cached or tampered flag values in localStorage, this endpoint re-evaluates the flag server-side before allowing the action.

From [`server/src/routes/secure-action.js`](../server/src/routes/secure-action.js):

```javascript
router.post('/secure-action', async (req, res) => {
  try {
    const client = getLDClient();
    const context = buildLDContext(req);

    // Server-side evaluation — never trust the client's cached value
    const kycAllowed = await client.variation(FLAG_KEYS.KYC_GATE, context, false);
    if (!kycAllowed) {
      return res.status(403).json({
        error: 'Access denied',
        reason: 'KYC gate is not enabled for this user',
      });
    }

    const nppiAccess = await client.variation(FLAG_KEYS.NPPI_ACCESS, context, false);
    if (!nppiAccess) {
      return res.status(403).json({
        error: 'Access denied',
        reason: 'NPPI access is not enabled for this account',
      });
    }

    res.json({ success: true, message: 'Secure action completed' });
  } catch (err) {
    console.error('POST /secure-action failed:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});
```

This pattern is critical for:
- **KYC verification gates** — should a user be allowed to proceed with account opening?
- **NPPI data access** — should this account type see non-public personal information?
- **Funding source access** — is this funding method enabled for this user?

A client-side flag check is useful for UI gating (hiding a button), but the server-side check is the actual enforcement point. Both should agree, but if they don't, the server wins.

### Context Audit Endpoint

**`GET /context-audit`** — Returns a comparison of what the application has access to vs. what LaunchDarkly receives. Used by the PII Audit page in the UI.

From [`server/src/utils/context-builder.js`](../server/src/utils/context-builder.js):

```javascript
function buildContextAudit(req) {
  const { userId, accountId } = req.user || {};
  // Merges server-only contact details; the full SSN is dropped here.
  const customer = getCustomerProfile(CUSTOMERS[userId]);
  const account = ACCOUNTS[accountId];
  const ldContext = buildLDContext(req);

  return {
    appHas: {
      userId,
      firstName: customer?.firstName,
      lastName: customer?.lastName,
      email: customer?.email,
      phone: customer?.phone,
      ssn: customer?.ssn,            // masked, e.g. ***-**-6789
      dateOfBirth: customer?.dateOfBirth,
      accountId,
      accountNumber: account?.accountNumber, // masked, e.g. ****7234
      accountType: account?.type,
      role: customer?.role,
    },
    sentToLD: ldContext,
    redactedFields: ['email'],
    neverSentFields: ['firstName', 'lastName', 'phone', 'ssn', 'dateOfBirth', 'accountNumber'],
    sdkLevelProtections: {
      globalPrivateAttributes: ['email', 'ssn', 'phoneNumber', 'dateOfBirth', 'accountNumber'],
      useReport: true,
      serverOnlyFlags: ['sec.kyc.gate', 'sec.nppi.access', 'sec.fundingSrc.enabled'],
    },
  };
}
```

---

## React Integration Patterns

### Provider Setup with Server Bootstrap

The host app initializes the LaunchDarkly React SDK once and wraps the entire application. Before initializing, it fetches server-evaluated flags from the Node SDK server to use as bootstrap values.

From [`host-app/src/providers/LaunchDarklyProvider.jsx`](../host-app/src/providers/LaunchDarklyProvider.jsx):

```jsx
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { withLDProvider } from 'launchdarkly-react-client-sdk';
import { FlagProvider } from '../context/FlagContext';
import {
  readCachedFlags, writeCachedFlags, clearCachedFlags, isCacheFresh,
} from '../bootstrap/localStorageCache';

const LD_CLIENT_ID = import.meta.env.REACT_APP_LD_CLIENT_ID;
const LD_SERVER_URL = import.meta.env.REACT_APP_LD_SERVER_URL || 'http://localhost:3001';

// Derive a stable cache key from the multi-context so different
// users / accounts each get their own cache entry
function contextCacheKey(userContext) {
  if (!userContext) return 'anonymous';
  const userKey = userContext.user?.key || userContext.key || '';
  const acctKey = userContext.account?.key || '';
  return `${userKey}:${acctKey}`;
}

// Fetch server-evaluated flags; fall back to context-keyed cache
async function getBootstrapFlags(userContext) {
  const cacheKey = contextCacheKey(userContext);
  const cached = readCachedFlags(cacheKey);

  try {
    const res = await fetch(`${LD_SERVER_URL}/flags`, {
      headers: {
        'x-user-id': userContext.user?.key || userContext.key || '',
        'x-account-id': userContext.account?.key || '',
        'x-user-role': userContext.user?.role || '',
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

// Build the LD-wrapped component
export function createLDProvider(userContext, bootstrapFlags) {
  return withLDProvider({
    clientSideID: LD_CLIENT_ID,
    context: userContext,
    options: {
      bootstrap: bootstrapFlags,
      streaming: true,
      useReport: true,
      privateAttributes: ['email', 'ssn', 'phoneNumber', 'dateOfBirth', 'accountNumber'],
    },
    reactOptions: {
      useCamelCaseFlagKeys: false,
    },
  })(AppShell);
}

// Top-level component with visibility-change re-fetch
export default function LaunchDarklyProvider({ children, userContext }) {
  const [LDApp, setLDApp] = useState(null);
  const contextRef = useRef(userContext);
  contextRef.current = userContext;

  // Re-fetch from server when cache has expired
  const refreshFromServer = useCallback(() => {
    const cacheKey = contextCacheKey(contextRef.current);
    if (!isCacheFresh(cacheKey)) {
      getBootstrapFlags(contextRef.current).then((flags) => {
        writeCachedFlags(flags, cacheKey);
      });
    }
  }, []);

  // Initial bootstrap
  useEffect(() => {
    let cancelled = false;
    getBootstrapFlags(userContext).then((bootstrapFlags) => {
      if (cancelled) return;
      const Provider = createLDProvider(userContext, bootstrapFlags);
      setLDApp(() => Provider);
    });
    return () => { cancelled = true; };
  }, [userContext]);

  // When the tab regains focus with a stale cache, re-fetch
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') refreshFromServer();
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [refreshFromServer]);

  if (!LDApp) return null;
  return <LDApp>{children}</LDApp>;
}
```

The bootstrap flow:

```
1. App mounts LaunchDarklyProvider
2. contextCacheKey() derives "user-123:acct-789" from the multi-context
3. getBootstrapFlags() checks context-keyed cache (5 min TTL)
     → cache miss or expired → fetch from server /flags
     → server unreachable → fall back to cached bootstrap (if any)
4. createLDProvider() wraps AppShell with withLDProvider
     → bootstrap: server-evaluated flags (instant render, no flicker)
     → streaming: true (real-time updates after initial load)
     → useReport: true (context in body, not URL)
     → privateAttributes: [...] (defense-in-depth)
5. SDK initializes, connects to LD streaming, updates flags in real-time
6. Tab goes to background → user returns later → visibilitychange fires
     → isCacheFresh() checks TTL → expired → re-fetches from server
```

### Bootstrap Staleness Prevention

> **Corresponds to [arch-questions.md #4](../arch-questions.md):** "Flags in localStorage can become stale if user changes context or rules are updated in LD and the SDK doesn't re-fetch. Network/hybrid outages may exacerbate."

Stale bootstrap flags are a real risk in financial services — imagine a user seeing the wrong account opening flow because their cached flags came from a previous session. This demo addresses staleness at four levels:

```
┌──────────────────────────────────────────────────────────┐
│                  Staleness Prevention                     │
│                                                          │
│  1. Context-keyed cache                                  │
│     Different users → different cache entries             │
│                                                          │
│  2. TTL expiry (5 min)                                   │
│     Cached flags auto-expire regardless of user          │
│                                                          │
│  3. Visibility-change re-fetch                           │
│     Tab regains focus + stale cache → server re-fetch     │
│                                                          │
│  4. Streaming (real-time)                                │
│     After bootstrap, SDK streams updates in real-time    │
└──────────────────────────────────────────────────────────┘
```

#### 1. Context-keyed localStorage cache

The cache key includes the user and account context so that different users — or the same user switching accounts — never read each other's cached flags.

From [`host-app/src/bootstrap/localStorageCache.js`](../host-app/src/bootstrap/localStorageCache.js):

```javascript
const CACHE_PREFIX = 'ld-flags-';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Cache key includes the user context so different sessions are isolated
function cacheKeyFor(contextKey) {
  return `${CACHE_PREFIX}${contextKey || 'anonymous'}`;
}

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

function writeCachedFlags(flags, contextKey) {
  try {
    localStorage.setItem(cacheKeyFor(contextKey), JSON.stringify({
      timestamp: Date.now(),
      flags,
    }));
  } catch {
    // localStorage may be full or disabled
  }
}

// Clear a specific context's cache, or wipe all ld-flags-* entries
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
```

The context key is derived from the multi-context object in the provider:

```javascript
function contextCacheKey(userContext) {
  if (!userContext) return 'anonymous';
  const userKey = userContext.user?.key || userContext.key || '';
  const acctKey = userContext.account?.key || '';
  return `${userKey}:${acctKey}`;
}
```

This means:
- `user-123:acct-789` and `user-456:acct-334` each have their own cache
- Logging out and logging in as a different user never serves stale flags
- The same user switching accounts also gets a fresh cache

#### 2. TTL expiry

Every cache entry has a 5-minute TTL. If a user leaves a tab open overnight and returns, the expired cache is discarded and the provider fetches fresh flags from the server before rendering.

The TTL is intentionally short (5 minutes) rather than relying on session duration because:
- Flag rules can change at any time in LD
- The server fetches fresh values from the Node SDK (which has a live stream)
- A stale bootstrap only matters for the first render — streaming takes over after

#### 3. Visibility-change re-fetch

When a user switches away from the tab and returns later, the `visibilitychange` event triggers a cache freshness check. If the cache has expired, flags are re-fetched from the server in the background.

From [`host-app/src/providers/LaunchDarklyProvider.jsx`](../host-app/src/providers/LaunchDarklyProvider.jsx):

```jsx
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

  // Initial bootstrap fetch
  useEffect(() => {
    let cancelled = false;

    getBootstrapFlags(userContext).then((bootstrapFlags) => {
      if (cancelled) return;
      const Provider = createLDProvider(userContext, bootstrapFlags);
      setLDApp(() => Provider);
    });

    return () => { cancelled = true; };
  }, [userContext]);

  // Re-fetch when tab regains focus with a stale cache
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
```

The visibility re-fetch is a belt-and-suspenders measure alongside streaming. Streaming handles real-time flag changes while the tab is active, but if the streaming connection dropped while the tab was backgrounded (browsers throttle background tabs), this ensures the cache is refreshed before the user sees anything.

#### 4. Streaming (real-time updates)

After the initial bootstrap, the LD React SDK maintains a streaming connection to LaunchDarkly. Flag changes propagate to the client in real-time without any page reload. This is configured in the provider:

```javascript
options: {
  bootstrap: bootstrapFlags,  // instant first render
  streaming: true,             // real-time updates after
}
```

The four layers together cover every staleness scenario:

| Scenario | Protection |
|----------|-----------|
| Different user logs in | Context-keyed cache (different key) |
| Tab left open for hours | TTL expiry (5 min) + visibility re-fetch |
| Flag changed in LD while tab is active | Streaming (real-time) |
| Flag changed while tab is backgrounded | Visibility re-fetch + streaming reconnect |
| Server is down | Falls back to cached bootstrap (if fresh) |
| First visit (no cache) | Server fetch, then streaming |

### Shared Flag Context for Micro-Frontends

The host app exposes flags to the entire component tree (including remote MFEs) via a React context. This means remote apps never need their own LD SDK connection.

From [`host-app/src/context/FlagContext.jsx`](../host-app/src/context/FlagContext.jsx):

```jsx
import { createContext, useContext, useMemo } from 'react';
import { useFlags } from 'launchdarkly-react-client-sdk';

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
```

The component tree looks like:

```
<LaunchDarklyProvider>          ← initializes LD SDK, fetches bootstrap
  <withLDProvider>              ← LD React SDK HOC (streaming connection)
    <FlagProvider>              ← bridges LD SDK → React context
      <Dashboard>               ← host app UI
        <PortfolioPage>         ← host reads flags via useFlagContext()
        <RemoteApp>             ← loaded via Module Federation
          <GatedFeature>        ← remote reads flags via useSharedFlags()
```

### Consuming Flags in Components

Host app components use the `useFlagContext()` hook with centralized flag key constants.

From [`host-app/src/App.jsx`](../host-app/src/App.jsx):

```jsx
import { useFlagContext } from './context/FlagContext';
import { FLAG_KEYS } from './shared/flag-keys';

function DashboardPage({ profile }) {
  const flags = useFlagContext();
  const showNewDashboard = flags[FLAG_KEYS.NEW_DASHBOARD];

  return (
    <>
      <h1>{showNewDashboard ? 'Dashboard v3' : 'Dashboard'}</h1>
      {showNewDashboard
        ? <RedesignedDashboard profile={profile} />
        : <ClassicDashboard profile={profile} />}
    </>
  );
}
```

Flag keys are defined in a single shared registry to prevent typos and make auditing easy.

From [`shared/flag-keys.js`](../shared/flag-keys.js):

```javascript
const FLAG_KEYS = {
  // Account Opening
  ACCOUNT_OPEN_STEP4: 'acctOpn.step4.enabled',
  ACCOUNT_OPEN_V2:    'acctOpn.v2.enabled',

  // Account Funding
  ACCOUNT_FUND_GUARD: 'acctFund.guard.v2',

  // Security / Access Control (evaluate server-side)
  KYC_GATE:           'sec.kyc.gate',
  NPPI_ACCESS:        'sec.nppi.access',
  FUNDING_SOURCE:     'sec.fundingSrc.enabled',

  // Feature Releases
  NEW_DASHBOARD:      'rel.dashboard.v3',
  PORTFOLIO_REDESIGN: 'rel.portfolio.redesign',

  // Experiments
  CHECKOUT_VARIANT:   'exp.checkout.variant',
  ONBOARDING_FLOW:    'exp.onboarding.flow',
};
```

### Remote MFE Flag Consumption (No SDK)

Remote micro-frontends consume flags from the host via the shared React context. They have **no dependency on the LaunchDarkly SDK** — they just read from the context the host provides.

From [`remote-app/src/hooks/useSharedFlags.js`](../remote-app/src/hooks/useSharedFlags.js):

```javascript
import { useContext } from 'react';
import { FlagContext } from '../shared/FlagContext';

export function useSharedFlags() {
  const flags = useContext(FlagContext);
  if (!flags || Object.keys(flags).length === 0) {
    console.warn(
      'useSharedFlags: FlagContext is empty. ' +
      'Ensure the host app wraps the remote in <FlagContext.Provider>.'
    );
  }
  return flags;
}

export function useSharedFlag(flagKey, defaultValue = false) {
  const flags = useSharedFlags();
  return flags[flagKey] ?? defaultValue;
}
```

Used in a remote component — from [`remote-app/src/components/GatedFeature.jsx`](../remote-app/src/components/GatedFeature.jsx):

```jsx
import { useSharedFlag } from '../hooks/useSharedFlags';
import { FLAG_KEYS } from '../shared/flag-keys';

export default function GatedFeature() {
  const isRedesignEnabled = useSharedFlag(FLAG_KEYS.PORTFOLIO_REDESIGN);
  const positions = PORTFOLIO_POSITIONS['acct-789'] || [];

  return (
    <div>
      {isRedesignEnabled
        ? <RedesignedPortfolio positions={positions} />
        : <ClassicPortfolio positions={positions} />
      }
    </div>
  );
}
```

This pattern means:
- **One SDK connection** for the entire micro-frontend application
- **Remote apps are SDK-agnostic** — they can be developed and tested without LaunchDarkly
- **Flag consistency** — all components see the same flag values at the same time
- **No PII in remote apps** — only the host/server handles context construction

---

## Field-by-Field PII Breakdown

| Field | Sent to LD | Redacted | Used for Targeting | Handling |
|-------|-----------|----------|-------------------|----------|
| `email` | Yes | Yes (private) | Yes | Marked as `privateAttribute` — used for eval, never stored in LD events |
| `ssn` | No | N/A | No | Never sent to LD — not needed for any targeting rule |
| `phone` | No | N/A | No | Never sent to LD — not needed for any targeting rule |
| `dateOfBirth` | No | N/A | No | Never sent to LD — not needed for any targeting rule |
| `accountNumberFull` | No | N/A | No | Never sent to LD — opaque account key used instead |
| `firstName` | No | N/A | No | Never sent to LD — not needed for any targeting rule |
| `lastName` | No | N/A | No | Never sent to LD — not needed for any targeting rule |
| `role` | Yes | No | Yes | Sent as `user.role` — used for role-based targeting |
| `accountType` | Yes | No | Yes | Sent as `account.type` — used for account-type targeting |
| `userId` (key) | Yes | No | Yes | Opaque key, not PII — required for consistent flag evaluation |
| `accountId` (key) | Yes | No | Yes | Opaque key, not PII — required for consistent flag evaluation |

---

## Flag Reference

All flag keys are defined in a single shared registry ([`shared/flag-keys.js`](../shared/flag-keys.js)) used by the server, host app, and remote app. The naming convention uses dot-delimited prefixes that indicate the flag's domain:

| Prefix | Domain | Example |
|--------|--------|---------|
| `acctOpn.*` | Account opening | `acctOpn.v2.enabled` |
| `acctFund.*` | Account funding | `acctFund.guard.v2` |
| `sec.*` | Security / access control | `sec.kyc.gate` |
| `rel.*` | Feature releases | `rel.dashboard.v3` |
| `exp.*` | Experiments | `exp.checkout.variant` |

The `sec.*` prefix is intentionally opaque — it reveals nothing about the feature being gated. Avoid names like `enable_secret_kyc_bypass` that would leak business logic if a flag key were exposed in a client bundle or network request.

### Flag-by-Flag Detail

#### `acctOpn.v2.enabled` — Account Opening v2

| | |
|---|---|
| **Type** | Boolean |
| **Use case** | Master toggle for the redesigned account opening flow. When ON, the host app renders the streamlined v2 UI. When OFF, users see the classic flow. |
| **Evaluated by** | Client (React SDK via `useFlagContext()`) |
| **Client-side available** | Yes |
| **Confidential data** | No — purely a UI toggle, no PII or security implications |
| **Where used** | `host-app/src/App.jsx` → `AccountOpeningPage` |

```jsx
const v2Enabled = flags[FLAG_KEYS.ACCOUNT_OPEN_V2];
// Renders "Account Opening v2" heading and streamlined flow when true
```

#### `acctOpn.step4.enabled` — Account Opening Step 4

| | |
|---|---|
| **Type** | Boolean |
| **Use case** | Gates step 4 ("Review & Submit") of the account opening flow. Can be configured as a prerequisite of `acctOpn.v2.enabled` in LD so step 4 only unlocks when v2 is also enabled. |
| **Evaluated by** | Client (React SDK via `useFlagContext()`) |
| **Client-side available** | Yes |
| **Confidential data** | No — UI step gating only |
| **Where used** | `host-app/src/App.jsx` → `AccountOpeningPage` |

```jsx
const step4Enabled = flags[FLAG_KEYS.ACCOUNT_OPEN_STEP4];
// Step 4 renders as "locked" with a "Flag gated" label when false
```

#### `acctFund.guard.v2` — Account Funding Guard

| | |
|---|---|
| **Type** | Boolean |
| **Use case** | Guards the v2 account funding logic. Intended as a kill-switch — if something goes wrong with the new funding integration, toggle OFF to revert to the previous implementation. |
| **Evaluated by** | Client (React SDK via `useFlagContext()`) |
| **Client-side available** | Yes |
| **Confidential data** | No — feature guard, no PII |
| **Where used** | `host-app/src/App.jsx` → `FlagStatusPage` (displayed in flag status panel) |

#### `sec.kyc.gate` — KYC Verification Gate

| | |
|---|---|
| **Type** | Boolean |
| **Use case** | Controls whether a user has passed Know Your Customer (KYC) verification and is allowed to perform sensitive actions (account submissions, fund transfers). **This is a security enforcement flag, not a UI toggle.** |
| **Evaluated by** | **Server (Node SDK)** — the server evaluates this flag before allowing `POST /secure-action`. The client displays the result but the server is the enforcement point. |
| **Client-side available** | **No** — `clientSideAvailability.usingEnvironmentId` is `false`. The browser SDK cannot see this flag. Its key and value never appear in the client-side flag payload. |
| **Confidential data** | **Yes** — the flag's targeting rules reference user roles and KYC status, which are tied to identity verification. Restricting client-side availability prevents the browser from knowing the evaluation logic. |
| **Where used** | `server/src/routes/secure-action.js` (enforcement), `host-app/src/App.jsx` → `SecurityPage` (display only, value comes from server `/flags` bootstrap) |

```javascript
// Server — server-side enforcement (the real gate)
const kycAllowed = await client.variation(FLAG_KEYS.KYC_GATE, context, false);
if (!kycAllowed) {
  return res.status(403).json({
    error: 'Access denied',
    reason: 'KYC gate is not enabled for this user',
  });
}
```

#### `sec.nppi.access` — NPPI Data Access

| | |
|---|---|
| **Type** | Boolean |
| **Use case** | Controls access to Non-Public Personal Information (NPPI) — Social Security numbers, full account numbers, and other data protected under GLBA. When OFF, the server withholds NPPI fields from API responses. |
| **Evaluated by** | **Server (Node SDK)** — evaluated in `POST /secure-action` as a second gate after KYC. |
| **Client-side available** | **No** — invisible to the browser SDK. |
| **Confidential data** | **Yes** — this flag directly governs access to the most sensitive financial data. Its targeting rules (e.g., account type = brokerage) should not be observable from the client. |
| **Where used** | `server/src/routes/secure-action.js` (enforcement), `host-app/src/App.jsx` → `SecurityPage` (display only) |

```javascript
// Server — server-side enforcement
const nppiAccess = await client.variation(FLAG_KEYS.NPPI_ACCESS, context, false);
if (!nppiAccess) {
  return res.status(403).json({
    error: 'Access denied',
    reason: 'NPPI access is not enabled for this account',
  });
}
```

#### `sec.fundingSrc.enabled` — Funding Source

| | |
|---|---|
| **Type** | Boolean |
| **Use case** | Controls whether a given funding method (ACH, wire, etc.) is enabled for a user. Can be targeted by account type or region. Used to gradually roll out new funding integrations or immediately disable a problematic payment processor. |
| **Evaluated by** | **Server (Node SDK)** — evaluated server-side, result proxied to client via `/flags` bootstrap. |
| **Client-side available** | **No** — invisible to the browser SDK. |
| **Confidential data** | **Yes** — funding method availability may be tied to regulatory status, account verification level, or fraud risk scoring. Targeting rules should not be client-visible. |
| **Where used** | `host-app/src/App.jsx` → `SecurityPage` (display only) |

#### `rel.dashboard.v3` — Dashboard v3 Redesign

| | |
|---|---|
| **Type** | Boolean |
| **Use case** | Progressive rollout of the redesigned dashboard. Can be configured with a percentage rollout (e.g., 25% of users) and gradually increased. Functions as a kill-switch if the redesign has issues. |
| **Evaluated by** | Client (React SDK via `useFlagContext()`) |
| **Client-side available** | Yes |
| **Confidential data** | No — controls a UI redesign, no PII or security implications |
| **Where used** | `host-app/src/App.jsx` → `DashboardPage` |

```jsx
const showNewDashboard = flags[FLAG_KEYS.NEW_DASHBOARD];
// Renders "Dashboard v3" with the redesigned layout when true
```

#### `rel.portfolio.redesign` — Portfolio Redesign

| | |
|---|---|
| **Type** | Boolean |
| **Use case** | Toggles between the classic and redesigned portfolio views. This flag is consumed by both the host app and the remote MFE — demonstrating that a single flag can control UI across micro-frontend boundaries via shared context. |
| **Evaluated by** | Client (React SDK in host, shared via `FlagContext` to the remote MFE) |
| **Client-side available** | Yes |
| **Confidential data** | No — UI toggle only |
| **Where used** | `host-app/src/App.jsx` → `PortfolioPage`, `remote-app/src/components/GatedFeature.jsx` |

```jsx
// Host app
const isRedesign = flags[FLAG_KEYS.PORTFOLIO_REDESIGN];

// Remote MFE — same flag, no SDK dependency
const isRedesignEnabled = useSharedFlag(FLAG_KEYS.PORTFOLIO_REDESIGN);
```

#### `exp.checkout.variant` — Checkout Experiment

| | |
|---|---|
| **Type** | String (`"control"` / `"streamlined"` / `"one-click"`) |
| **Use case** | A/B/C experiment on the checkout flow. Each user is assigned a stable variant. Combined with `client.track('checkout_complete')` to measure conversion. |
| **Evaluated by** | Client (React SDK via `useFlagContext()`) |
| **Client-side available** | Yes |
| **Confidential data** | No — experiment variant assignment is not sensitive |
| **Where used** | `host-app/src/App.jsx` → `FlagStatusPage` (displayed in experiments section) |

#### `exp.onboarding.flow` — Onboarding Flow Experiment

| | |
|---|---|
| **Type** | String (`"default"` / `"guided"` / `"minimal"`) |
| **Use case** | Experiment testing different onboarding experiences for new users. Measures time-to-first-action and completion rate. |
| **Evaluated by** | Client (React SDK via `useFlagContext()`) |
| **Client-side available** | Yes |
| **Confidential data** | No — experiment variant assignment is not sensitive |
| **Where used** | `host-app/src/App.jsx` → `FlagStatusPage` (displayed in experiments section) |

### Summary Table

| Flag Key | Type | Evaluation | Client Available | Confidential | Use Case |
|----------|------|-----------|-----------------|-------------|----------|
| `acctOpn.v2.enabled` | bool | Client | Yes | No | Account opening v2 master toggle |
| `acctOpn.step4.enabled` | bool | Client | Yes | No | Gates step 4 of account opening |
| `acctFund.guard.v2` | bool | Client | Yes | No | Account funding kill-switch |
| `sec.kyc.gate` | bool | **Server** | **No** | **Yes** | KYC verification enforcement |
| `sec.nppi.access` | bool | **Server** | **No** | **Yes** | NPPI data access control |
| `sec.fundingSrc.enabled` | bool | **Server** | **No** | **Yes** | Funding source availability |
| `rel.dashboard.v3` | bool | Client | Yes | No | Dashboard redesign rollout |
| `rel.portfolio.redesign` | bool | Client | Yes | No | Portfolio redesign (host + remote MFE) |
| `exp.checkout.variant` | string | Client | Yes | No | Checkout A/B/C experiment |
| `exp.onboarding.flow` | string | Client | Yes | No | Onboarding experiment |

The three `sec.*` flags are the only flags marked confidential. They share three properties that make them confidential:

1. **`clientSideAvailability.usingEnvironmentId: false`** — the browser SDK cannot see them at all
2. **Server-side evaluation only** — the server evaluates them via the Node SDK and either enforces the result (returning 403) or proxies the boolean to the client via the `/flags` bootstrap response
3. **Opaque key naming** — `sec.kyc.gate` reveals nothing about what the flag actually controls or how it's targeted

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                      Browser (Host App)                         │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  LaunchDarklyProvider                                     │  │
│  │    ├─ useReport: true (context in body, not URL)          │  │
│  │    ├─ privateAttributes: [email, ssn, phone, dob, acct#]  │  │
│  │    ├─ bootstrap: flags from server (no FOUC)               │  │
│  │    │                                                      │  │
│  │    └─ FlagContext.Provider                                │  │
│  │        ├─ Host UI (useFlagContext)                        │  │
│  │        └─ Remote MFE (useSharedFlags — no SDK)            │  │
│  └───────────────────────────────────────────────────────────┘  │
└──────────────────────────┬──────────────────────────────────────┘
                           │
              GET /flags (bootstrap)
              POST /secure-action (enforcement)
              GET /context-audit (PII demo)
                           │
                           ▼
              ┌────────────────────────┐
              │  Server (Express+Node) │
              │                        │
              │  LD Node Server SDK    │
              │    ├─ stream: true     │
              │    ├─ privateAttributes│──── LaunchDarkly
              │    │  [email, ssn...]  │     (streaming)
              │    │                   │
              │  Context Builder       │
              │    ├─ opaque keys only │
              │    ├─ minimal attrs    │
              │    └─ _meta.private    │
              │       Attributes       │
              │                        │
              │  Security Flags        │
              │    sec.kyc.gate        │
              │    sec.nppi.access     │  ← clientSideAvailability: false
              │    sec.fundingSrc.*    │    (invisible to browser SDK)
              └────────────────────────┘
```
