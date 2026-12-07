/**
 * Q14 — Session replay + observability in a micro-frontend host.
 *
 * Minimal pattern; the full version lives in host-app/src/observability/plugins.js.
 */
import React from 'react';
import { withLDProvider } from 'launchdarkly-react-client-sdk';
import Observability, { LDObserve } from '@launchdarkly/observability';
import SessionReplay, { LDRecord } from '@launchdarkly/session-replay';

// 1. Create plugins ONCE (module scope). Re-using them across LD client
//    rebuilds keeps a single continuous session.
const plugins = [
  new Observability({
    serviceName: 'mfe-host-app',
    tracingOrigins: ['api.example.com'], // backend calls get `traceparent`
    networkRecording: {
      enabled: true,
      recordHeadersAndBody: true,
      networkHeadersToRedact: ['authorization', 'x-user-id', 'x-account-id'],
      networkBodyKeysToRedact: ['ssn', 'email', 'dateOfBirth', 'accountNumber'],
    },
    // What the Sessions list shows (and `identifier=` searches)
    contextFriendlyName: (ctx) => ctx?.user?.key,
  }),
  new SessionReplay({
    serviceName: 'mfe-host-app',
    privacySetting: 'strict', // regulated app: mask all text, inputs, images
    maskAllInputs: true,
  }),
];

// 2. Register on the host's LD client — the remotes never initialize one.
export function createHostProvider(clientSideID, context) {
  return withLDProvider({
    clientSideID,
    context,
    options: { plugins },
  });
}

// 3. Searchable custom events + handled errors, callable from host OR remotes
//    (LDRecord / LDObserve are global singletons attached by the host's plugins).
export function trackStep(step) {
  LDRecord.track('account_opening_step_viewed', { step });
}

export function reportFailure(err) {
  LDObserve.recordError(err, 'Funding source parse failed', { component: 'FundingStep' });
}

// 4. PII containers stay masked whatever the privacy setting; buttons get ids
//    so clicks are searchable as span(span_name="click" event.id="submit-transfer").
export function CustomerCard({ customer, onSubmit }) {
  return (
    <div>
      <table className="highlight-mask">
        <tbody>
          <tr><td>SSN</td><td>{customer.ssn}</td></tr>
        </tbody>
      </table>
      <button id="submit-transfer" onClick={onSubmit}>Submit transfer</button>
    </div>
  );
}
