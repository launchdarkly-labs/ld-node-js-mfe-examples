/**
 * MULTI-CONTEXT SETUP (Node SDK)
 *
 * Use `kind: 'multi'` when targeting rules need to evaluate attributes
 * from more than one entity (e.g., user + account + location + language).
 *
 * Each "kind" must have its own unique `key`. Keep keys opaque (no PII)
 * and stable so flag evaluation results don't churn between requests.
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
      role: 'admin',
      // Only send attributes that targeting rules reference.
      // If no rule uses "name", don't include it.
    },

    // Account-level targeting (e.g., by account type or tier)
    account: {
      key: 'acct-789',
      type: 'brokerage',
      tier: 'premium',
    },

    // Geographic targeting — country, state/region, city, timezone.
    // In the host app, `timezone` comes from the browser via
    // `Intl.DateTimeFormat().resolvedOptions().timeZone` (e.g. America/Chicago)
    // and is mapped heuristically to city/state for US zones.
    location: {
      key: 'loc-us-il-chicago',
      country: 'US',
      region: 'US-IL',
      state: 'Illinois',
      city: 'Chicago',
      timezone: 'America/Chicago',
    },

    // Language targeting using a BCP-47 tag (e.g. en-US, es-MX, fr-CA).
    // Drives use cases like:
    //   - Localized variant of a flag's string value
    //   - Region+language combos ("enable for es-* in US-CA only")
    language: {
      key: 'lang-en-US',
      code: 'en-US',
      primary: 'en',
      country: 'US',
    },
  };

  const value = await client.variation('acctOpn.step4.enabled', context, false);
  console.log('acctOpn.step4.enabled =', value);

  // Targeting rule examples enabled by this context:
  //   "If user.role is 'admin' AND account.type is 'brokerage' → serve true"
  //   "If location.state is one of [Illinois, New York]            → serve true"
  //   "If language.primary is 'es'                                 → serve 'es-variant'"
}

evaluateWithMultiContext();
