/**
 * Coverage map: every Sessions search query in docs/session-replay/*.md, the
 * traffic run that produces a match for it, and a check that the run really
 * emitted the signals the query matches on.
 *
 *   npm test               docs ↔ scenarios stay in sync (no browser)
 *   npm run test:coverage  runs every RUN below and checks every SCENARIO
 *
 * Checks run against what the browser did and sent (clicks, track events,
 * requests, errors, flag values for the session's context). They don't query
 * LaunchDarkly, so they prove the traffic exists, not that indexing finished.
 */

// ── Runs: one deterministic session each ────────────────────────────────────
// Personas (scripts/setup-targeting.sh):
//   user-123  beta tester + admin + KYC verified → acctOpn.step4 ON, sec.kyc.gate ON
//   user-456  member, KYC pending                → acctOpn.step4 OFF, sec.kyc.gate OFF
//   user-789  member, retirement                 → acctOpn.step4 OFF, rel.dashboard.v3 ON
const RUNS = {
  blocked: { journey: 'account-opening', persona: 'user-456', location: 'chicago', device: 'desktop-chrome', opts: { retryStep4: true, thenError: true } },
  unlocked: { journey: 'account-opening', persona: 'user-123', location: 'sf', device: 'desktop-chrome', opts: { retryStep4: false, thenAccounts: true } },
  abandon: { journey: 'abandon-opening', persona: 'user-789', location: 'nyc', device: 'desktop-small' },
  frustratedAndroid: { journey: 'frustrated', persona: 'user-123', location: 'chicago', device: 'pixel-7' },
  frustratedIOS: { journey: 'frustrated', persona: 'user-456', location: 'nyc', device: 'iphone-14' },
  erroring: { journey: 'erroring', persona: 'user-456', location: 'chicago', device: 'desktop-chrome', opts: { unhandled: true } },
  secureDenied: { journey: 'secure-action', persona: 'user-456', location: 'nyc', device: 'desktop-chrome', opts: { retrySecureAction: false } },
  secureGranted: { journey: 'secure-action', persona: 'user-123', location: 'chicago', device: 'desktop-chrome', opts: { retrySecureAction: false } },
  pii: { journey: 'pii-audit', persona: 'user-789', location: 'sf', device: 'desktop-chrome', opts: { piiDwellMs: 24000 } },
  marathon: { journey: 'marathon', persona: 'user-123', location: 'chicago', device: 'desktop-chrome', opts: { marathonMs: 70000 } },
  clean: { journey: 'browse', persona: 'user-789', location: 'sf', device: 'desktop-chrome', opts: { includeFlagsTab: true } },
};

// ── Check helpers: return true, or a string saying what is missing ──────────
const ok = (cond, why) => (cond ? true : why);
const tracks = (s, name, props = {}) =>
  s.tracks.filter((t) => t.name === name && Object.entries(props).every(([k, v]) => t.properties?.[k] === v));
const hasTrack = (s, name, props) => ok(tracks(s, name, props).length > 0, `no ${name} event${props ? ` with ${JSON.stringify(props)}` : ''}`);
const clicked = (s, id) => ok(s.clicks.includes(id), `no click on #${id}`);
const reqs = (s, pathRe, pred = () => true) => s.requests.filter((r) => pathRe.test(new URL(r.url).pathname) && pred(r));
const hasReq = (s, pathRe, pred, label) => ok(reqs(s, pathRe, pred).length > 0, `no request ${label || pathRe}`);
const anyError = (s) => ok(s.errors.length + s.pageErrors.length > 0, 'no JS error');
const flag = (s, key, value) => ok(s.flags[key] === value, `${key} was ${JSON.stringify(s.flags[key])}, query needs ${JSON.stringify(value)}`);
const mobile = (s) => ok(['Android', 'iOS'].includes(s.os), `device ${s.device} is not mobile`);
const all = (...results) => results.find((r) => r !== true) ?? true;
const recorded = () => true;

// ── Scenarios: one per documented query (exact string as in the docs) ───────
const SCENARIOS = [
  // Session-level keys
  { query: 'service_name=mfe-host-app', run: 'clean', check: recorded },
  { query: 'completed=false', run: 'clean', check: recorded, note: 'matches while the session is live or still processing' },
  { query: 'viewed_by_anyone=false', run: 'clean', check: recorded, note: 'true for every new session until someone opens it' },
  { query: 'identifier=user-123', run: 'unlocked', check: (s) => ok(s.persona === 'user-123', 'persona') },
  { query: 'identifier=user-456', run: 'erroring', check: (s) => ok(s.persona === 'user-456', 'persona') },
  { query: 'identifier=user-*', run: 'clean', check: (s) => ok(s.persona.startsWith('user-'), 'persona') },
  { query: 'identifier=(user-123 OR user-456)', run: 'unlocked', check: (s) => ok(['user-123', 'user-456'].includes(s.persona), 'persona') },
  { query: 'has_errors=true', run: 'erroring', check: anyError },
  { query: 'has_rage_clicks=true', run: 'frustratedAndroid', check: (s) => ok(s.rageClicks.length > 0, 'no rage click') },
  { query: 'has_rage_clicks=true service_name=mfe-host-app', run: 'frustratedAndroid', check: (s) => ok(s.rageClicks.length > 0, 'no rage click') },
  { query: 'os_name=(Android OR iOS)', run: 'frustratedIOS', check: mobile },
  { query: 'active_length>30s', run: 'marathon', check: (s) => ok(s.durationMs > 30000, `session ${s.durationMs} ms`) },
  { query: 'active_length>1m', run: 'marathon', check: (s) => ok(s.durationMs > 60000, `session ${s.durationMs} ms`) },
  { query: 'length>1m', run: 'marathon', check: (s) => ok(s.durationMs > 60000, `session ${s.durationMs} ms`) },
  { query: 'identifier=user-456 has_errors=true', run: 'erroring', check: (s) => all(ok(s.persona === 'user-456', 'persona'), anyError(s)) },
  { query: 'service_name=mfe-host-app has_errors=true viewed_by_anyone=false', run: 'erroring', check: anyError },
  { query: 'utm_source=traffic-gen', run: 'clean', check: (s) => ok(s.utm.utm_source === 'traffic-gen', 'utm_source') },

  // Click text (readable only with privacySetting default/none)
  { query: 'clickTextContent="Submit transfer"', run: 'frustratedAndroid', check: (s) => clicked(s, 'sim-dead-button'), note: 'text is masked under privacySetting strict' },
  { query: 'clickTextContent=/submit.*/i', run: 'frustratedAndroid', check: (s) => clicked(s, 'sim-dead-button'), note: 'text is masked under privacySetting strict' },

  // Track events
  { query: 'span(span_name="track" key="tab_viewed")', run: 'clean', check: (s) => hasTrack(s, 'tab_viewed') },
  { query: 'span(span_name="track" key="tab_viewed" events.attributes.tab=opening)', run: 'blocked', check: (s) => hasTrack(s, 'tab_viewed', { tab: 'opening' }) },
  { query: 'events.attributes.tab=security', run: 'secureDenied', check: (s) => hasTrack(s, 'tab_viewed', { tab: 'security' }) },
  { query: 'events.attributes.tab=pii', run: 'pii', check: (s) => hasTrack(s, 'tab_viewed', { tab: 'pii' }) },
  { query: 'events.attributes.step=4', run: 'blocked', check: (s) => hasTrack(s, 'account_opening_blocked', { step: 4 }) },
  { query: 'event=account_opening_blocked', run: 'blocked', check: (s) => hasTrack(s, 'account_opening_blocked') },
  { query: 'span(span_name="track" key="account_opening_blocked")', run: 'blocked', check: (s) => hasTrack(s, 'account_opening_blocked') },
  { query: 'service_name=mfe-host-app span(span_name="track" key="account_opening_blocked")', run: 'blocked', check: (s) => hasTrack(s, 'account_opening_blocked') },
  {
    query: 'span(span_name="track" key="account_opening_blocked") THEN span(span_name="track" key="account_opening_blocked")',
    run: 'blocked',
    check: (s) => ok(tracks(s, 'account_opening_blocked').length >= 2, `${tracks(s, 'account_opening_blocked').length} blocked events, needs 2+`),
  },
  {
    query: 'span(span_name="track" key="account_opening_blocked") THEN span(has_errors=true)',
    run: 'blocked',
    check: (s) => all(hasTrack(s, 'account_opening_blocked'), anyError(s)),
  },
  { query: 'span(span_name="track" key="secure_action_denied")', run: 'secureDenied', check: (s) => hasTrack(s, 'secure_action_denied') },
  {
    query: 'active_length>20s span(span_name="track" key="tab_viewed" events.attributes.tab=pii)',
    run: 'pii',
    check: (s) => all(hasTrack(s, 'tab_viewed', { tab: 'pii' }), ok((s.tabDwellMs.pii || 0) > 20000, `pii dwell ${s.tabDwellMs.pii} ms`)),
  },

  // Clicks
  { query: 'span(span_name="click" event.id="sim-dead-button")', run: 'frustratedAndroid', check: (s) => clicked(s, 'sim-dead-button') },
  {
    query: 'span(span_name="click" event.id="opening-step-3") THEN no_span(span_name="click" event.id="opening-step-4")',
    run: 'abandon',
    check: (s) => all(clicked(s, 'opening-step-3'), ok(!s.clicks.includes('opening-step-4'), 'clicked step 4')),
  },
  {
    query: 'has_rage_clicks=true span(span_name="click" event.id="sim-dead-button") THEN span(http.status_code>=500)',
    run: 'frustratedAndroid',
    check: (s) => all(ok(s.rageClicks.includes('sim-dead-button'), 'no rage click'), hasReq(s, /./, (r) => r.status >= 500, 'with status >= 500')),
  },

  // Network
  { query: 'span(http.url=*/simulate/error* http.status_code>=500)', run: 'erroring', check: (s) => hasReq(s, /\/simulate\/error/, (r) => r.status >= 500) },
  { query: 'span(http.url=*/simulate/slow* duration>3s)', run: 'frustratedAndroid', check: (s) => hasReq(s, /\/simulate\/slow/, (r) => r.durationMs > 3000, '/simulate/slow > 3s') },
  { query: 'span(http.url=*simulate*)', run: 'frustratedAndroid', check: (s) => hasReq(s, /simulate/) },
  { query: 'span(duration>3500ms)', run: 'frustratedAndroid', check: (s) => hasReq(s, /./, (r) => r.durationMs > 3500, 'over 3500 ms') },
  { query: 'os_name=(Android OR iOS) span(http.url=*/simulate/slow* duration>3s)', run: 'frustratedIOS', check: (s) => all(mobile(s), hasReq(s, /\/simulate\/slow/, (r) => r.durationMs > 3000, '/simulate/slow > 3s')) },
  { query: 'span(http.method=POST http.url=*/secure-action* http.status_code=403)', run: 'secureDenied', check: (s) => hasReq(s, /\/secure-action/, (r) => r.method === 'POST' && r.status === 403, 'POST /secure-action 403') },
  { query: 'span(http.url=*/flags*)', run: 'clean', check: (s) => hasReq(s, /^\/flags$/) },

  // Flag evaluations
  { query: 'span(feature_flag.key="acctOpn.step4.enabled" feature_flag.result.value="false")', run: 'blocked', check: (s) => flag(s, 'acctOpn.step4.enabled', false) },
  { query: 'span(feature_flag.key="acctOpn.step4.enabled" feature_flag.result.value="false") has_errors=true', run: 'erroring', check: (s) => all(flag(s, 'acctOpn.step4.enabled', false), anyError(s)) },
  { query: 'has_errors=true span(feature_flag.key="acctOpn.step4.enabled" feature_flag.result.value="false")', run: 'erroring', check: (s) => all(flag(s, 'acctOpn.step4.enabled', false), anyError(s)) },
  { query: 'span(feature_flag.key="rel.dashboard.v3" feature_flag.result.value="true")', run: 'unlocked', check: (s) => flag(s, 'rel.dashboard.v3', true) },
  { query: 'span(feature_flag.key="exp.checkout.variant" feature_flag.result.value=*streamlined*)', run: 'blocked', check: (s) => flag(s, 'exp.checkout.variant', 'streamlined') },

  // Attributes set by the app / traffic generator
  { query: 'span(utm_source=traffic-gen)', run: 'clean', check: (s) => ok(s.utm.utm_source === 'traffic-gen', 'utm_source') },
  { query: 'span(utm_campaign=frustrated)', run: 'frustratedAndroid', check: (s) => ok(s.utm.utm_campaign === 'frustrated', 'utm_campaign') },
  { query: 'span(demo.role=admin)', run: 'unlocked', check: (s) => ok(s.attributes['demo.role'] === 'admin', `demo.role=${s.attributes['demo.role']}`) },
  { query: 'span(demo.region=US-CA)', run: 'unlocked', check: (s) => ok(s.attributes['demo.region'] === 'US-CA', `demo.region=${s.attributes['demo.region']}`) },

  // Absence
  { query: 'no_span(has_errors=true)', run: 'clean', check: (s) => all(ok(s.errors.length + s.pageErrors.length === 0, 'session had JS errors'), ok(!reqs(s, /./, (r) => r.status >= 500).length, 'session had 5xx')) },
];

/**
 * Queries the docs show on purpose as WRONG (05-mcp-query-generation.md,
 * "Common fixes"). They are excluded from coverage.
 */
const ANTI_PATTERNS = [
  'span(event="account_opening_blocked")',
  'span(clickTextContent="Submit transfer")',
  'NOT span(has_errors=true)',
  'span(http.url="*simulate*")',
  'span(duration>3.5s)',
  'visited-url=*opening*',
];

module.exports = { RUNS, SCENARIOS, ANTI_PATTERNS };
