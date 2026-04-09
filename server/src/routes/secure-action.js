const express = require('express');
const { getLDClient } = require('../launchdarkly');
const { buildLDContext } = require('../utils/context-builder');
const { FLAG_KEYS } = require('../../../shared/flag-keys');

const router = express.Router();

/**
 * POST /secure-action
 *
 * Example of a server-gated endpoint. The server evaluates security-sensitive
 * flags (KYC gate, NPPI access) on the server — never trusting a value the
 * client might have cached or tampered with in localStorage.
 *
 * Even if the client-side SDK says "KYC_GATE = true", this endpoint
 * re-evaluates the flag server-side before proceeding.
 */
router.post('/secure-action', async (req, res) => {
  try {
    const client = getLDClient();
    const context = buildLDContext(req);

    const kycAllowed = await client.variation(FLAG_KEYS.KYC_GATE, context, false);
    if (!kycAllowed) {
      return res.status(403).json({
        error: 'Access denied',
        reason: 'KYC gate is not enabled for this user',
      });
    }

    const nppiAccess = await client.variation(FLAG_KEYS.NPPI_ACCESS, context, false);
    if (!nppiAccess) {
      return res.status(403).json({
        error: 'Access denied',
        reason: 'NPPI access is not enabled for this account',
      });
    }

    // --- proceed with the sensitive action ---
    res.json({ success: true, message: 'Secure action completed' });
  } catch (err) {
    console.error('POST /secure-action failed:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
