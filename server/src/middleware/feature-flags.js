const { getLDClient } = require('../launchdarkly');
const { buildLDContext } = require('../utils/context-builder');
const { FLAG_KEYS } = require('../../../shared/flag-keys');

/**
 * Express middleware that evaluates all registered flags for the current user
 * and attaches the results to `req.flags`.
 *
 * Downstream route handlers can read `req.flags[FLAG_KEYS.KYC_GATE]` etc.
 * without making their own SDK calls.
 */
async function evaluateFlags(req, res, next) {
  try {
    const client = getLDClient();
    const context = buildLDContext(req);

    const entries = await Promise.all(
      Object.entries(FLAG_KEYS).map(async ([name, key]) => {
        const value = await client.variation(key, context, false);
        return [key, value];
      })
    );

    req.flags = Object.fromEntries(entries);
    next();
  } catch (err) {
    console.error('Flag evaluation failed:', err);
    req.flags = {};
    next();
  }
}

module.exports = { evaluateFlags };
