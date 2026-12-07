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
 * Response shape mirrors allFlagsState().toJSON() — flag values plus the
 * `$flagsState` metadata the React SDK needs to send evaluation events:
 *   { "acctOpn.step4.enabled": true, ..., "$flagsState": { ... }, "$valid": true }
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

    // Metadata only for client-side-available flags; server-only flags (sec.*)
    // are proxied as bare values so the browser SDK never tracks them.
    const { $flagsState = {}, $valid } = (
      await client.allFlagsState(context, { clientSideOnly: true })
    ).toJSON();
    const metadata = Object.fromEntries(
      entries.filter(([key]) => key in $flagsState).map(([key]) => [key, $flagsState[key]])
    );

    res.json({ ...Object.fromEntries(entries), $flagsState: metadata, $valid });
  } catch (err) {
    console.error('GET /flags failed:', err);
    res.status(500).json({ error: 'Flag evaluation failed' });
  }
});

module.exports = router;
