/**
 * PER-CONTEXT ATTRIBUTE REDACTION
 *
 * Instead of (or in addition to) global redaction, you can mark attributes
 * as private on a per-context basis using `_meta.privateAttributes`.
 *
 * This is useful when an attribute is private for some context kinds but
 * not others.
 */
const LaunchDarkly = require('@launchdarkly/node-server-sdk');

const client = LaunchDarkly.init(process.env.LD_SDK_KEY);

async function demo() {
  await client.waitForInitialization({ timeout: 10 });

  const context = {
    kind: 'multi',
    user: {
      key: 'user-123',
      email: 'jane@example.com',
      custom: { role: 'admin' },
      _meta: {
        // Only redact "email" for the user kind — "role" is still public
        privateAttributes: ['email'],
      },
    },
    account: {
      key: 'acct-789',
      custom: {
        type: 'brokerage',
        internalId: 'INT-9876', // sensitive internal reference
      },
      _meta: {
        privateAttributes: ['/custom/internalId'],
        // JSON pointer syntax for nested attributes
      },
    },
  };

  const value = await client.variation('acctOpn.step4.enabled', context, false);
  console.log(value);
}

demo();
