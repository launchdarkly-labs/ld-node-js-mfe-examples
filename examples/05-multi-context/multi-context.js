/**
 * MULTI-CONTEXT SETUP (Node SDK)
 *
 * Use `kind: 'multi'` when targeting rules need to evaluate attributes
 * from more than one entity (e.g., both the user and their account).
 *
 * Each "kind" must have its own unique `key`.
 */
const LaunchDarkly = require('@launchdarkly/node-server-sdk');

const client = LaunchDarkly.init(process.env.LD_SDK_KEY);

async function evaluateWithMultiContext() {
  await client.waitForInitialization({ timeout: 10 });

  const context = {
    kind: 'multi',

    // User-level targeting (e.g., role-based rollouts)
    user: {
      key: 'user-123',
      custom: {
        role: 'admin',
      },
      // Only send attributes that targeting rules reference.
      // If no rule uses "name", don't include it.
    },

    // Account-level targeting (e.g., by account type or tier)
    account: {
      key: 'acct-789',
      custom: {
        type: 'brokerage',
        tier: 'premium',
      },
    },
  };

  const value = await client.variation('acctOpn.step4.enabled', context, false);
  console.log('acctOpn.step4.enabled =', value);

  // Both context kinds are available in targeting rules:
  //   "If user.role is 'admin' AND account.type is 'brokerage' → serve true"
}

evaluateWithMultiContext();
