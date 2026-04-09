/**
 * SERVER-SIDE RE-VALIDATION
 *
 * Even if the client SDK tells the user a flag is true, the server must
 * never trust that claim for security-critical actions. This middleware
 * re-evaluates the flag using the Node SDK (source of truth) before
 * allowing the request to proceed.
 *
 * Scenario: The client sends a request to perform a sensitive action.
 * The request includes the user's claimed flag value (or implies it by
 * attempting the action). The server ignores the claim and evaluates fresh.
 */
const LaunchDarkly = require('@launchdarkly/node-server-sdk');

const client = LaunchDarkly.init(process.env.LD_SDK_KEY);

/**
 * Middleware factory: creates a guard that blocks the request unless
 * the given flag evaluates to `true` on the server.
 */
function requireFlag(flagKey) {
  return async (req, res, next) => {
    const context = {
      kind: 'user',
      key: req.user?.userId || 'anonymous',
      custom: { role: req.user?.role },
    };

    const serverValue = await client.variation(flagKey, context, false);

    if (!serverValue) {
      return res.status(403).json({
        error: 'Forbidden',
        detail: `Server-side evaluation of flag denied access`,
      });
    }

    next();
  };
}

// Usage in an Express app:
// app.post('/transfer-funds', requireFlag('sec.fundingSrc.enabled'), transferHandler);

module.exports = { requireFlag };
