/**
 * RECOMMENDED: Evaluate security-sensitive flags on the server (Node SDK).
 *
 * The client never sees the flag key or rule logic. It only receives
 * a boolean (or a claim in a JWT, or a header) indicating whether
 * the user is allowed to proceed.
 */
const express = require('express');
const { getLDClient } = require('../../server/src/launchdarkly');
const { buildLDContext } = require('../../server/src/utils/context-builder');

const router = express.Router();

router.get('/kyc-status', async (req, res) => {
  const client = getLDClient();
  const context = buildLDContext(req);

  const kycPassed = await client.variation('sec.kyc.gate', context, false);

  // Only the result is sent — the client has no knowledge of the
  // flag key, targeting rules, or other flags in the project.
  res.json({ kycPassed });
});

module.exports = router;
