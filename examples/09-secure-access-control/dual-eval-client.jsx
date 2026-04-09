/**
 * CLIENT-SIDE UI GATING (convenience, not security)
 *
 * The client uses flag values to show or hide UI elements. This improves
 * UX by not showing buttons the user can't use — but it is NOT a security
 * boundary. A determined user could bypass this.
 *
 * The actual security enforcement happens on the server (see dual-eval-server.js).
 */
import React from 'react';
import { useFlags } from 'launchdarkly-react-client-sdk';

export default function FundingPage() {
  const flags = useFlags();

  const kycPassed = flags['sec.kyc.gate'];
  const fundingEnabled = flags['sec.fundingSrc.enabled'];

  return (
    <div>
      <h1>Account Funding</h1>

      {!kycPassed && (
        <p>Please complete KYC verification before funding your account.</p>
      )}

      {kycPassed && !fundingEnabled && (
        <p>Funding is temporarily unavailable for your account type.</p>
      )}

      {kycPassed && fundingEnabled && (
        <button onClick={() => submitFundingRequest()}>
          Fund Account
        </button>
      )}
    </div>
  );
}

async function submitFundingRequest() {
  // The server re-evaluates both flags before processing.
  // Even if the user manipulated the client flags, the server blocks them.
  const res = await fetch('/api/fund-account', { method: 'POST' });
  const data = await res.json();

  if (!res.ok) {
    alert(data.error);
  }
}
