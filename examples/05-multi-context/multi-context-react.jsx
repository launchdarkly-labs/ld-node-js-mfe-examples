/**
 * MULTI-CONTEXT IN THE REACT SDK
 *
 * The same multi-context shape works with the React SDK's `context` prop.
 * The host app builds this from the authenticated user's session +
 * browser locale + browser-derived location (Intl timezone).
 *
 * The shape MUST mirror what the server sends in its `buildLDContext` so
 * that client-side and server-side flag evaluations reach the same result.
 */
import React from 'react';
import { withLDProvider, useFlags } from 'launchdarkly-react-client-sdk';

function Dashboard() {
  const flags = useFlags();
  return <pre>{JSON.stringify(flags, null, 2)}</pre>;
}

// Browser-local location: IANA timezone from Intl (e.g. America/Chicago).
// Map to city/state for targeting; in production validate server-side.
const tz =
  typeof Intl !== 'undefined' && Intl.DateTimeFormat
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : 'America/Chicago';

const US_TZ = {
  'America/Chicago': { country: 'US', region: 'US-IL', state: 'Illinois', city: 'Chicago' },
};

const loc = US_TZ[tz] || {
  country: 'US',
  region: 'US',
  state: 'Unknown',
  city: 'Unknown',
};

const ldContext = {
  kind: 'multi',
  user: {
    key: 'user-123',
    role: 'admin',
  },
  account: {
    key: 'acct-789',
    type: 'brokerage',
  },
  location: {
    key: `loc-${[loc.country, loc.region, loc.city].join('-').toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`,
    country: loc.country,
    region: loc.region,
    state: loc.state,
    city: loc.city,
    timezone: tz,
  },
  language: {
    key: 'lang-en-US',
    code: navigator.language || 'en-US',
    primary: (navigator.language || 'en-US').split('-')[0],
    country: 'US',
  },
};

export default withLDProvider({
  clientSideID: process.env.REACT_APP_LD_CLIENT_ID,
  context: ldContext,
})(Dashboard);
