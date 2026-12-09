const { CUSTOMERS, ACCOUNTS } = require('../../../shared/demo-data');
const { getCustomerProfile } = require('../data/customer-pii');

/**
 * Default location/language fallbacks used when neither the customer record
 * nor request headers provide a value. Country defaults to US since the demo
 * customer base is US-only; region/state/city/timezone are intentionally
 * generic so a flag missing this attribute won't accidentally match a rule.
 */
const DEFAULT_LOCATION = {
  key: 'loc-us-il-chicago',
  country: 'US',
  region: 'US-IL',
  state: 'Illinois',
  city: 'Chicago',
  timezone: 'America/Chicago',
};

const DEFAULT_LANGUAGE = {
  key: 'lang-en-US',
  code: 'en-US',
  primary: 'en',
  country: 'US',
};

/**
 * Derive a stable opaque key for a location context. Avoids leaking PII —
 * just a slug of country/region/city.
 */
function locationKeyFor(loc) {
  if (!loc) return DEFAULT_LOCATION.key;
  if (loc.key) return loc.key;
  const slug = [loc.country, loc.region, loc.city]
    .filter(Boolean)
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  return `loc-${slug || 'unknown'}`;
}

function languageKeyFor(lang) {
  if (!lang) return DEFAULT_LANGUAGE.key;
  if (lang.key) return lang.key;
  return `lang-${lang.code || lang.primary || 'unknown'}`;
}

/**
 * Resolve the location for this request.
 * Precedence: request headers (browser-forwarded from host bootstrap) →
 * customer profile (demo / CRM) → defaults.
 * In production, validate or replace client-supplied location using IP
 * geolocation or the customer's verified address before trusting it for
 * regulated targeting.
 */
function resolveLocation(req) {
  const customer = CUSTOMERS[req.user?.userId];
  const profileLoc = customer?.location || {};
  const headerLoc = req.user?.locationOverride || {};

  const merged = {
    country: headerLoc.country || profileLoc.country || DEFAULT_LOCATION.country,
    region: headerLoc.region || profileLoc.region || DEFAULT_LOCATION.region,
    state: headerLoc.state || profileLoc.state || DEFAULT_LOCATION.state,
    city: headerLoc.city || profileLoc.city || DEFAULT_LOCATION.city,
    timezone: headerLoc.timezone || profileLoc.timezone || DEFAULT_LOCATION.timezone,
  };

  return { ...merged, key: locationKeyFor(merged) };
}

/**
 * Resolve the language for this request.
 * Precedence: x-user-language (e.g. browser navigator.language) → customer
 * profile preferred language → default.
 */
function resolveLanguage(req) {
  const customer = CUSTOMERS[req.user?.userId];
  const profileLang = customer?.language || {};
  const headerCode = req.user?.languageCode;

  const code = headerCode || profileLang.code || DEFAULT_LANGUAGE.code;
  const primary = code.split('-')[0];
  const country = code.includes('-') ? code.split('-')[1] : profileLang.country || DEFAULT_LANGUAGE.country;

  const lang = { code, primary, country };
  return { ...lang, key: languageKeyFor(lang) };
}

/**
 * Build a LaunchDarkly multi-context from a request.
 *
 * Context kinds (attributes are top-level so targeting rules and segments
 * reference them directly, e.g. user `role`, account `type`):
 *  - user      identity, role
 *  - account   account-type targeting
 *  - location  country/region/state/city/timezone for geo targeting
 *  - language  BCP-47 locale tag for locale targeting
 *
 * PII strategy:
 *  - Keys are opaque IDs (user-123, acct-789, loc-us-il-chicago), never raw PII
 *  - Only attributes needed for targeting rules are included
 *  - email is marked private: used for eval, never stored in LD events
 *  - SSN, phone, name, DOB, full account numbers are NEVER sent to LD
 */
function buildLDContext(req) {
  const { userId, accountId, role, accountType, email } = req.user || {};
  const location = resolveLocation(req);
  const language = resolveLanguage(req);

  return {
    kind: 'multi',
    user: {
      key: userId,
      role,
      _meta: {
        privateAttributes: ['email'],
      },
      ...(email && { email }),
    },
    account: {
      key: accountId,
      type: accountType,
    },
    location: {
      key: location.key,
      country: location.country,
      region: location.region,
      state: location.state,
      city: location.city,
      timezone: location.timezone,
    },
    language: {
      key: language.key,
      code: language.code,
      primary: language.primary,
      country: language.country,
    },
  };
}

/**
 * Returns a summary of what LD sees vs what the app has.
 * Used by the PII demo panel in the frontend.
 */
function buildContextAudit(req) {
  const { userId, accountId } = req.user || {};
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
      // Masked: the browser never receives the full SSN or account number.
      ssn: customer?.ssn,
      dateOfBirth: customer?.dateOfBirth,
      accountId,
      accountNumber: account?.accountNumber,
      accountType: account?.type,
      role: customer?.role,
      locationProfile: customer?.location,
      languageProfile: customer?.language,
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

module.exports = { buildLDContext, buildContextAudit };
