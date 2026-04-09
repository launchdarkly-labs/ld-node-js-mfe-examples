/**
 * GLOBAL ATTRIBUTE REDACTION
 *
 * Attributes listed in the SDK configuration's `privateAttributes` array
 * are stripped from ALL analytics events sent to LaunchDarkly. They are
 * still used for targeting evaluation — they just never appear in the
 * LD dashboard or get stored in LD's event pipeline.
 */
const LaunchDarkly = require('@launchdarkly/node-server-sdk');

const client = LaunchDarkly.init(process.env.LD_SDK_KEY, {
  privateAttributes: [
    'email',
    'ssn',
    'phoneNumber',
    'dateOfBirth',
  ],
});

async function demo() {
  await client.waitForInitialization({ timeout: 10 });

  const context = {
    kind: 'user',
    key: 'user-123',
    email: 'jane@example.com',     // used for targeting, NOT sent to LD events
    ssn: '123-45-6789',            // used for targeting, NOT sent to LD events
    custom: { role: 'admin' },     // "role" is NOT in privateAttributes → sent normally
  };

  const value = await client.variation('sec.kyc.gate', context, false);
  console.log(value);
}

demo();
