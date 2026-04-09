/**
 * SERVER-SIDE ENFORCEMENT (source of truth)
 *
 * The server evaluates security-sensitive flags before executing the action.
 * This is the real security boundary — the client-side gating is just UX.
 */
const express = require('express');
const LaunchDarkly = require('@launchdarkly/node-server-sdk');

const client = LaunchDarkly.init(process.env.LD_SDK_KEY);
const router = express.Router();

router.post('/api/fund-account', async (req, res) => {
  const context = {
    kind: 'multi',
    user: { key: req.user.userId, custom: { role: req.user.role } },
    account: { key: req.user.accountId, custom: { type: req.user.accountType } },
  };

  const kycPassed = await client.variation('sec.kyc.gate', context, false);
  if (!kycPassed) {
    return res.status(403).json({ error: 'KYC verification required' });
  }

  const fundingEnabled = await client.variation('sec.fundingSrc.enabled', context, false);
  if (!fundingEnabled) {
    return res.status(403).json({ error: 'Funding not available for this account' });
  }

  // Both gates passed — proceed with the sensitive action
  // ... actual funding logic ...

  res.json({ success: true });
});

module.exports = router;
