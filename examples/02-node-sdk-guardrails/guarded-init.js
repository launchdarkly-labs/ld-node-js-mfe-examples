/**
 * NODE SDK WITH DATA GUARDRAILS
 *
 * Two layers of protection:
 *
 * 1. SDK-level: `privateAttributes` on the client config marks attributes
 *    that are used for evaluation but NEVER sent to the LD dashboard/events.
 *
 * 2. Context-level: only include attributes that targeting rules actually
 *    reference. If no rule uses "email", don't send it.
 */
const LaunchDarkly = require('@launchdarkly/node-server-sdk');

const client = LaunchDarkly.init(process.env.LD_SDK_KEY, {
  // Global private attributes — these will never be sent to LD events
  // regardless of which context includes them.
  privateAttributes: ['email', 'ssn', 'phoneNumber'],
});

async function evaluate(userId, email, role) {
  await client.waitForInitialization({ timeout: 10 });

  // Minimal context: only "key" and attributes needed by targeting rules.
  // "email" is included for evaluation only — the SDK strips it from
  // events because it's in the global privateAttributes list above.
  const context = {
    kind: 'user',
    key: userId,
    email,
    custom: { role },
  };

  const value = await client.variation('sec.kyc.gate', context, false);
  console.log('sec.kyc.gate =', value);
}

evaluate('user-123', 'jane@example.com', 'admin');
