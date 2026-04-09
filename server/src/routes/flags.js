const express = require('express');
const { getLDClient } = require('../launchdarkly');
const { buildLDContext } = require('../utils/context-builder');
const { FLAG_KEYS } = require('../../../shared/flag-keys');

const router = express.Router();

/**
 * GET /flags
 *
 * Evaluates every registered flag for the authenticated user's context and
 * returns the results as JSON. The host app uses this response to bootstrap
 * the React SDK so the first render already has flag values — no flicker.
 *
 * Response shape: { "acctOpn.step4.enabled": true, "sec.kyc.gate": false, ... }
 */
router.get('/flags', async (req, res) => {
  try {
    const client = getLDClient();
    const context = buildLDContext(req);

    const entries = await Promise.all(
      Object.entries(FLAG_KEYS).map(async ([, key]) => {
        const value = await client.variation(key, context, false);
        return [key, value];
      })
    );

    res.json(Object.fromEntries(entries));
  } catch (err) {
    console.error('GET /flags failed:', err);
    res.status(500).json({ error: 'Flag evaluation failed' });
  }
});

module.exports = router;
