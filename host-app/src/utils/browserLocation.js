/**
 * Build `location` context attributes from browser-local signals (no GPS).
 *
 * Uses `Intl.DateTimeFormat().resolvedOptions().timeZone` (IANA, e.g.
 * `America/Chicago`) and maps common US zones to region/state/city for
 * LaunchDarkly targeting. Unknown zones still send `timezone` for rules
 * that key off IANA IDs.
 */

function slugKey(parts) {
  const slug = parts
    .filter(Boolean)
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  return `loc-${slug || 'unknown'}`;
}

/** US IANA time zones → coarse geography for flag targeting (demo / heuristic). */
const IANA_US_HINT = {
  'America/Chicago': { country: 'US', region: 'US-IL', state: 'Illinois', city: 'Chicago' },
  'America/Denver': { country: 'US', region: 'US-CO', state: 'Colorado', city: 'Denver' },
  'America/Los_Angeles': { country: 'US', region: 'US-CA', state: 'California', city: 'Los Angeles' },
  'America/New_York': { country: 'US', region: 'US-NY', state: 'New York', city: 'New York' },
  'America/Phoenix': { country: 'US', region: 'US-AZ', state: 'Arizona', city: 'Phoenix' },
  'America/Anchorage': { country: 'US', region: 'US-AK', state: 'Alaska', city: 'Anchorage' },
  'Pacific/Honolulu': { country: 'US', region: 'US-HI', state: 'Hawaii', city: 'Honolulu' },
};

/**
 * @returns {{ key: string, country: string, region: string, state: string, city: string, timezone: string }}
 */
export function getBrowserDerivedLocation() {
  let timezone = 'America/Chicago';
  try {
    if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || timezone;
    }
  } catch {
    // ignore
  }

  const mapped = IANA_US_HINT[timezone];
  if (mapped) {
    return {
      key: slugKey([mapped.country, mapped.region, mapped.city]),
      timezone,
      ...mapped,
    };
  }

  const tzSlug = timezone.replace(/\//g, '-');
  return {
    key: slugKey(['us', 'tz', tzSlug]),
    country: 'US',
    region: 'US',
    state: 'Unknown',
    city: 'Unknown',
    timezone,
  };
}
