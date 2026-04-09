/**
 * FLAG PREREQUISITES
 *
 * LaunchDarkly supports flag prerequisites: flag B can depend on flag A.
 * If the prerequisite flag (A) does not evaluate to the required variation,
 * the dependent flag (B) returns its off value regardless of its own rules.
 *
 * This is configured in the LD dashboard, not in code. But your code
 * should handle the case where a flag returns its off value because a
 * prerequisite wasn't met.
 *
 * Example:
 *   Flag A: "acctOpn.v2.enabled" (prerequisite — must be true)
 *   Flag B: "acctOpn.step4.enabled" (depends on A)
 *
 *   If A is false → B automatically returns false, even if B's rules
 *   would otherwise return true for this context.
 */
const LaunchDarkly = require('@launchdarkly/node-server-sdk');

const client = LaunchDarkly.init(process.env.LD_SDK_KEY);

async function demo() {
  await client.waitForInitialization({ timeout: 10 });

  const context = { kind: 'user', key: 'user-123' };

  // If acctOpn.v2.enabled is false, step4 will also be false
  // regardless of its own targeting rules.
  const v2Enabled = await client.variation('acctOpn.v2.enabled', context, false);
  const step4Enabled = await client.variation('acctOpn.step4.enabled', context, false);

  console.log('v2:', v2Enabled, '→ step4:', step4Enabled);
  // When v2 is false: "v2: false → step4: false"
  // When v2 is true:  "v2: true → step4: <evaluated per step4's own rules>"
}

demo();
