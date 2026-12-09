/**
 * LaunchDarkly Observability + Session Replay plugins for the host app.
 *
 * Both plugins attach to the LaunchDarkly JS client through the React SDK's
 * `options.plugins`. They share the client's context, so every session in
 * LaunchDarkly is tied to the multi-context (user / account / location /
 * language) that evaluated the flags.
 *
 * The instances are created ONCE at module scope. LaunchDarklyProvider
 * rebuilds the LD client whenever the demo context switches; reusing the same
 * plugin instances keeps one continuous recording instead of starting a second
 * recorder per client.
 *
 * Env vars (all optional):
 *   REACT_APP_LD_SESSION_REPLAY   'false' disables both plugins (default: on)
 *   REACT_APP_LD_REPLAY_PRIVACY   strict | default | none (default: default)
 *   REACT_APP_LD_OBS_ENVIRONMENT  environment label on sessions (default: development)
 *   REACT_APP_LD_OBS_BACKEND_URL  override for non-prod LD instances
 *   REACT_APP_LD_OTLP_ENDPOINT    override for non-prod LD instances
 *   REACT_APP_VERSION             app version shown on sessions
 */
import Observability, { LDObserve } from '@launchdarkly/observability';
import SessionReplay, { LDRecord } from '@launchdarkly/session-replay';

const ENABLED = import.meta.env.REACT_APP_LD_SESSION_REPLAY !== 'false';
const PRIVACY = import.meta.env.REACT_APP_LD_REPLAY_PRIVACY || 'default';
const LD_SERVER_URL = import.meta.env.REACT_APP_LD_SERVER_URL || 'http://localhost:3001';

// Headers built by utils/contextHeaders.js carry user/account/location
// identifiers. Never record them in network captures.
const REDACTED_HEADERS = [
  'authorization',
  'cookie',
  'x-user-id',
  'x-account-id',
  'x-user-city',
  'x-user-state',
  'x-user-timezone',
];
const REDACTED_BODY_KEYS = [
  'ssn', 'ssnFull', 'email', 'phone', 'dateOfBirth',
  'firstName', 'lastName', 'owner',
  'accountNumber', 'accountNumberFull', 'routingNumber',
];

const common = {
  serviceName: 'mfe-host-app',
  version: import.meta.env.REACT_APP_VERSION || 'dev',
  environment: import.meta.env.REACT_APP_LD_OBS_ENVIRONMENT || 'development',
  // Fetches to the Node SDK server carry a traceparent header so backend
  // spans/errors link back to the session.
  tracingOrigins: [LD_SERVER_URL, 'localhost'],
  networkRecording: {
    enabled: true,
    recordHeadersAndBody: true,
    networkHeadersToRedact: REDACTED_HEADERS,
    networkBodyKeysToRedact: REDACTED_BODY_KEYS,
  },
  // Show a friendly name in the Sessions list instead of a context hash.
  contextFriendlyName: (context) => context?.user?.key || context?.key,
  ...(import.meta.env.REACT_APP_LD_OBS_BACKEND_URL && {
    backendUrl: import.meta.env.REACT_APP_LD_OBS_BACKEND_URL,
  }),
  ...(import.meta.env.REACT_APP_LD_OTLP_ENDPOINT && {
    otel: { otlpEndpoint: import.meta.env.REACT_APP_LD_OTLP_ENDPOINT },
  }),
};

let plugins = null;

/**
 * Local mirror of what this module sends to LaunchDarkly, so the traffic
 * generator's coverage test (traffic/coverage.js) can assert that every
 * documented search query has matching traffic. Bounded; no PII is recorded
 * here beyond what the track calls themselves carry.
 */
function mirror(kind, payload) {
  if (typeof window === 'undefined') return;
  const log = (window.__ldDemoSignals = window.__ldDemoSignals || []);
  if (log.length < 1000) log.push({ kind, t: Date.now(), ...payload });
}

export function getObservabilityPlugins() {
  if (!ENABLED) return [];
  if (!plugins) {
    plugins = [
      new Observability(common),
      new SessionReplay({
        ...common,
        // default — PII-looking text masked (emails, phones, SSNs, card numbers); the rest of
        //           the UI stays readable. Names and the customer data table carry the
        //           "highlight-mask" class, so they are masked under every setting.
        // strict  — all text, inputs and images masked; use when no on-screen text may be recorded
        // none    — nothing masked except "highlight-mask" / "highlight-block" elements
        privacySetting: PRIVACY,
        maskAllInputs: true,
      }),
    ];
  }
  return plugins;
}

/**
 * Tag every span/log/error/session event recorded from now on. Call when the
 * demo context changes so sessions are searchable by persona and location.
 */
export function setSessionAttributes(attrs) {
  if (!ENABLED) return;
  mirror('attributes', { attrs });
  try {
    LDObserve.setAttributes(attrs);
  } catch (e) {
    // Observability must never break the app.
  }
}

/**
 * Record a named custom event on the session timeline. Searchable in
 * LaunchDarkly Sessions as a track event (see docs/session-replay).
 */
export function trackEvent(name, properties = {}) {
  if (!ENABLED) return;
  mirror('track', { name, properties });
  try {
    LDRecord.track(name, properties);
  } catch (e) {
    // no-op
  }
}

/** Report a handled error to LaunchDarkly Observability. */
export function recordError(error, message, payload) {
  if (!ENABLED) return;
  mirror('error', { message: error?.message, note: message });
  try {
    LDObserve.recordError(error, message, payload);
  } catch (e) {
    // no-op
  }
}

export const sessionReplayEnabled = ENABLED;
export const sessionReplayPrivacy = PRIVACY;
