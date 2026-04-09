/**
 * ANTI-PATTERN: Evaluating security-sensitive flags in the browser.
 *
 * Problems:
 *  - The flag key "sec.kyc.gate" is visible in the JS bundle.
 *  - An end-user can open DevTools → Application → localStorage and see
 *    all cached flags, including security-related ones.
 *  - A user can call the LD streaming endpoint directly with the public
 *    client-side SDK key and enumerate every flag configured for their context.
 *  - localStorage values can be tampered with — setting a flag to `true`
 *    would bypass the client-side gate (though the server should still block).
 */
import React from 'react';
import { useFlags } from 'launchdarkly-react-client-sdk';

export default function KycGateBrowserRisk() {
  const flags = useFlags();

  // This value can be spoofed by editing localStorage
  if (!flags['sec.kyc.gate']) {
    return <p>KYC verification required.</p>;
  }

  return <p>Access granted — but only because the CLIENT says so.</p>;
}
