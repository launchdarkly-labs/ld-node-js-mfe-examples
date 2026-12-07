/**
 * Simulated customer data for the MFE demo.
 * In production these would come from your identity provider and core banking APIs.
 */

const CUSTOMERS = {
  'user-123': {
    userId: 'user-123',
    firstName: 'Jane',
    lastName: 'Morgan',
    email: 'jane.morgan@example.com',
    phone: '(212) 555-0147',
    ssn: '***-**-6789',
    ssnFull: '123-45-6789',
    dateOfBirth: '1985-03-14',
    role: 'admin',
    kycStatus: 'verified',
    accounts: ['acct-789', 'acct-102'],
    location: {
      key: 'loc-us-il-chicago',
      country: 'US',
      region: 'US-IL',
      state: 'Illinois',
      city: 'Chicago',
      timezone: 'America/Chicago',
    },
    language: {
      key: 'lang-en-US',
      code: 'en-US',
      primary: 'en',
      country: 'US',
    },
  },
  'user-456': {
    userId: 'user-456',
    firstName: 'Robert',
    lastName: 'Chen',
    email: 'robert.chen@example.com',
    phone: '(415) 555-0293',
    ssn: '***-**-4321',
    ssnFull: '987-65-4321',
    dateOfBirth: '1990-07-22',
    role: 'member',
    kycStatus: 'pending',
    accounts: ['acct-334'],
    location: {
      key: 'loc-us-ca-sf',
      country: 'US',
      region: 'US-CA',
      state: 'California',
      city: 'San Francisco',
      timezone: 'America/Los_Angeles',
    },
    language: {
      key: 'lang-en-US',
      code: 'en-US',
      primary: 'en',
      country: 'US',
    },
  },
  'user-789': {
    userId: 'user-789',
    firstName: 'Maria',
    lastName: 'Lopez',
    email: 'maria.lopez@example.com',
    phone: '(310) 555-0168',
    ssn: '***-**-2468',
    ssnFull: '456-78-2468',
    dateOfBirth: '1978-11-02',
    role: 'member',
    kycStatus: 'verified',
    accounts: ['acct-555'],
    location: {
      key: 'loc-us-ca-la',
      country: 'US',
      region: 'US-CA',
      state: 'California',
      city: 'Los Angeles',
      timezone: 'America/Los_Angeles',
    },
    language: {
      key: 'lang-es-US',
      code: 'es-US',
      primary: 'es',
      country: 'US',
    },
  },
};

/**
 * Location presets for the host app's demo context switcher. `location: null`
 * means "derive from the browser's IANA timezone" (the default).
 */
const DEMO_LOCATIONS = [
  { id: 'browser', label: 'Browser timezone', location: null },
  { id: 'chicago', label: 'Chicago, IL',       location: { key: 'loc-us-il-chicago', country: 'US', region: 'US-IL', state: 'Illinois',   city: 'Chicago',       timezone: 'America/Chicago' } },
  { id: 'sf',      label: 'San Francisco, CA', location: { key: 'loc-us-ca-sf',      country: 'US', region: 'US-CA', state: 'California', city: 'San Francisco', timezone: 'America/Los_Angeles' } },
  { id: 'nyc',     label: 'New York, NY',      location: { key: 'loc-us-ny-nyc',     country: 'US', region: 'US-NY', state: 'New York',   city: 'New York',      timezone: 'America/New_York' } },
];

const ACCOUNTS = {
  'acct-789': {
    accountId: 'acct-789',
    accountNumber: '****7234',
    accountNumberFull: '8291-0047-7234',
    name: 'Individual Brokerage',
    type: 'brokerage',
    status: 'active',
    balance: 247831.56,
    owner: 'user-123',
  },
  'acct-102': {
    accountId: 'acct-102',
    accountNumber: '****1028',
    accountNumberFull: '4410-0091-1028',
    name: 'Roth IRA',
    type: 'retirement',
    status: 'active',
    balance: 89412.33,
    owner: 'user-123',
  },
  'acct-334': {
    accountId: 'acct-334',
    accountNumber: '****3340',
    accountNumberFull: '5520-0033-3340',
    name: 'Individual Brokerage',
    type: 'brokerage',
    status: 'pending_kyc',
    balance: 0,
    owner: 'user-456',
  },
  'acct-555': {
    accountId: 'acct-555',
    accountNumber: '****5519',
    accountNumberFull: '7730-0012-5519',
    name: 'Traditional IRA',
    type: 'retirement',
    status: 'active',
    balance: 156204.78,
    owner: 'user-789',
  },
};

const PORTFOLIO_POSITIONS = {
  'acct-789': [
    { symbol: 'VTI',   name: 'Vanguard Total Stock Market ETF', shares: 312, price: 268.45, costBasis: 241.20 },
    { symbol: 'VXUS',  name: 'Vanguard Total Intl Stock ETF',   shares: 485, price: 59.87,  costBasis: 54.30 },
    { symbol: 'BND',   name: 'Vanguard Total Bond Market ETF',  shares: 220, price: 72.15,  costBasis: 74.80 },
    { symbol: 'VGT',   name: 'Vanguard Info Tech ETF',          shares: 45,  price: 532.10, costBasis: 478.60 },
    { symbol: 'AAPL',  name: 'Apple Inc.',                      shares: 100, price: 198.50, costBasis: 152.30 },
    { symbol: 'MSFT',  name: 'Microsoft Corp.',                 shares: 75,  price: 425.80, costBasis: 310.50 },
  ],
  'acct-102': [
    { symbol: 'VFIAX', name: 'Vanguard 500 Index Fund',         shares: 145, price: 412.30, costBasis: 365.00 },
    { symbol: 'VBTLX', name: 'Vanguard Total Bond Mkt Index',   shares: 310, price: 10.21,  costBasis: 10.85 },
    { symbol: 'VTIAX', name: 'Vanguard Total Intl Stock Index',  shares: 200, price: 32.45,  costBasis: 29.10 },
  ],
  'acct-555': [
    { symbol: 'VTSAX', name: 'Vanguard Total Stock Mkt Index',   shares: 620, price: 131.20, costBasis: 98.40 },
    { symbol: 'VBTLX', name: 'Vanguard Total Bond Mkt Index',   shares: 1450, price: 10.21, costBasis: 10.60 },
    { symbol: 'VWELX', name: 'Vanguard Wellington Fund',        shares: 980, price: 46.30,  costBasis: 41.75 },
  ],
};

const RECENT_TRANSACTIONS = [
  { date: '2026-04-07', type: 'BUY',      symbol: 'VTI',  shares: 12, amount: 3221.40, account: 'acct-789' },
  { date: '2026-04-04', type: 'DIVIDEND',  symbol: 'AAPL', shares: 0,  amount: 96.00,   account: 'acct-789' },
  { date: '2026-04-02', type: 'SELL',      symbol: 'BND',  shares: 30, amount: 2164.50, account: 'acct-789' },
  { date: '2026-03-28', type: 'TRANSFER',  symbol: '',     shares: 0,  amount: 5000.00, account: 'acct-102' },
  { date: '2026-03-25', type: 'BUY',       symbol: 'VFIAX', shares: 8, amount: 3298.40, account: 'acct-102' },
  { date: '2026-04-06', type: 'BUY',       symbol: 'VTSAX', shares: 20, amount: 2624.00, account: 'acct-555' },
  { date: '2026-04-01', type: 'DIVIDEND',  symbol: 'VWELX', shares: 0,  amount: 312.50,  account: 'acct-555' },
  { date: '2026-03-20', type: 'TRANSFER',  symbol: '',     shares: 0,  amount: 7000.00, account: 'acct-555' },
];

/**
 * PII fields and how they map to LD context attributes.
 * Used by the demo panel to show what is sent vs redacted.
 */
const PII_FIELD_MAP = [
  { field: 'email',             sentToLD: true,  redacted: true,  usedForTargeting: true,  reason: 'Marked as privateAttribute — used for eval, never stored in LD events' },
  { field: 'ssn',               sentToLD: false, redacted: true,  usedForTargeting: false, reason: 'Never sent to LD — not needed for any targeting rule' },
  { field: 'phone',             sentToLD: false, redacted: true,  usedForTargeting: false, reason: 'Never sent to LD — not needed for any targeting rule' },
  { field: 'dateOfBirth',       sentToLD: false, redacted: true,  usedForTargeting: false, reason: 'Never sent to LD — not needed for any targeting rule' },
  { field: 'accountNumberFull', sentToLD: false, redacted: true,  usedForTargeting: false, reason: 'Never sent to LD — opaque account key used instead' },
  { field: 'firstName',         sentToLD: false, redacted: true,  usedForTargeting: false, reason: 'Never sent to LD — not needed for any targeting rule' },
  { field: 'lastName',          sentToLD: false, redacted: true,  usedForTargeting: false, reason: 'Never sent to LD — not needed for any targeting rule' },
  { field: 'role',              sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Sent as user.role — used for role-based targeting (e.g. the "admins" segment)' },
  { field: 'accountType',       sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Sent as account.type — used for account-type targeting (e.g. retirement trade limits)' },
  { field: 'userId (key)',      sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Opaque key, not PII — required for consistent flag evaluation' },
  { field: 'accountId (key)',   sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Opaque key, not PII — required for consistent flag evaluation' },
  { field: 'location.country',  sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Sent on the location context kind — supports country/region targeting (e.g. regulated features)' },
  { field: 'location.region',   sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Sent on the location context kind — ISO 3166-2 region (e.g. US-IL) for state-level targeting' },
  { field: 'location.state',    sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Sent on the location context kind — human-readable state name for U.S. state targeting rules' },
  { field: 'location.city',     sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Sent on the location context kind — city-level targeting (use sparingly: high cardinality)' },
  { field: 'location.timezone', sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Sent on the location context kind — IANA tz from the browser (e.g. America/Chicago) for time-window targeting' },
  { field: 'language.code',     sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Sent on the language context kind — BCP-47 tag (e.g. en-US) for locale targeting' },
  { field: 'language.primary',  sentToLD: true,  redacted: false, usedForTargeting: true,  reason: 'Sent on the language context kind — primary language subtag (e.g. en) for broad-language targeting' },
];

/**
 * Four-layer PII protection model aligned with LD best practices.
 * See: https://launchdarkly.com/docs/guides/account/user-data
 * See: https://launchdarkly.com/blog/using-launchdarkly-to-target-personally-identifiable-information-pii-during-feature-flag-evaluation-without-leaking-sensitive-data/
 */
const PROTECTION_LAYERS = [
  {
    id: 'context-attributes',
    layer: 1,
    title: 'Context Attribute Redaction',
    description: 'Control which attributes LD stores in events vs uses only for evaluation.',
    techniques: [
      {
        name: '_meta.privateAttributes (per-context)',
        status: 'active',
        detail: 'email is marked private on the user context — LD uses it for targeting but never stores it in events or the dashboard.',
      },
      {
        name: 'Attribute minimization',
        status: 'active',
        detail: 'SSN, phone, name, DOB, and full account numbers are never sent to LD at all — only opaque keys and targeting attributes are included.',
      },
      {
        name: 'allAttributesPrivate (nuclear option)',
        status: 'available',
        detail: 'Setting allAttributesPrivate: true on the SDK config prevents ALL attributes from being stored. Not used here because we want role and account type visible in the dashboard for debugging.',
      },
    ],
    docsUrl: 'https://launchdarkly.com/docs/guides/account/user-data',
  },
  {
    id: 'sdk-config',
    layer: 2,
    title: 'SDK-Level Configuration',
    description: 'Global SDK settings that act as defense-in-depth against accidental PII exposure.',
    techniques: [
      {
        name: 'Global privateAttributes on SDK init',
        status: 'active',
        detail: 'Both the server (Node SDK) and client (JS SDK) are configured with privateAttributes: [\'email\', \'ssn\', \'phoneNumber\', \'dateOfBirth\', \'accountNumber\']. Even if someone accidentally adds these attributes to a context, the SDK strips them from events.',
      },
      {
        name: 'useReport: true (client SDK)',
        status: 'active',
        detail: 'The JS SDK sends context data via HTTP REPORT body instead of GET URL parameters. This prevents PII from appearing in proxy logs, browser history, or server access logs.',
      },
    ],
    docsUrl: 'https://launchdarkly.com/docs/guides/account/user-data',
  },
  {
    id: 'flag-availability',
    layer: 3,
    title: 'Flag Client-Side Availability',
    description: 'Security-sensitive flags are restricted from browser SDKs entirely.',
    techniques: [
      {
        name: 'clientSideAvailability: false',
        status: 'active',
        detail: 'sec.kyc.gate, sec.nppi.access, and sec.fundingSrc.enabled have usingEnvironmentId set to false — the browser SDK cannot see these flags at all. They are only evaluated server-side via the Node SDK.',
      },
      {
        name: 'Server-side-only evaluation',
        status: 'active',
        detail: 'The server evaluates security flags via the Node SDK and proxies only the boolean result to the client. Flag keys and targeting rules never reach the browser.',
      },
    ],
    docsUrl: 'https://launchdarkly.com/docs/guides/account/user-data',
  },
  {
    id: 'infrastructure',
    layer: 4,
    title: 'Infrastructure',
    description: 'Network-level protections to control where evaluation and event traffic flows.',
    techniques: [
      {
        name: 'Server-side bootstrapping',
        status: 'active',
        detail: 'Initial flag values come from the Node SDK server, not directly from LD. The browser never makes the first LD request with the full context.',
      },
      {
        name: 'Relay Proxy (proxy mode)',
        status: 'available',
        detail: 'In proxy mode, SDKs connect to the Relay Proxy instead of directly to LD. Evaluation happens locally, but the Relay Proxy still maintains an outbound connection to LD for flag config updates and event forwarding. Context data (minus private attributes) still reaches LD via event relay.',
      },
      {
        name: 'Relay Proxy (offline / air-gapped mode)',
        status: 'available',
        detail: 'In offline mode, flag data is loaded from a local file and no events are sent to LD. Nothing leaves your network. This is the only mode that provides true network isolation — recommended for air-gapped financial services environments.',
      },
    ],
    docsUrl: 'https://launchdarkly.com/docs/home/relay-proxy',
  },
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CUSTOMERS, ACCOUNTS, DEMO_LOCATIONS, PORTFOLIO_POSITIONS, RECENT_TRANSACTIONS, PII_FIELD_MAP, PROTECTION_LAYERS };
}

export { CUSTOMERS, ACCOUNTS, DEMO_LOCATIONS, PORTFOLIO_POSITIONS, RECENT_TRANSACTIONS, PII_FIELD_MAP, PROTECTION_LAYERS };
