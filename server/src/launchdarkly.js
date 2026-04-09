const LaunchDarkly = require('@launchdarkly/node-server-sdk');

let ldClient = null;

/**
 * Initialize the LaunchDarkly Node Server SDK as a singleton.
 * Call once at server startup; all subsequent imports get the same client.
 */
async function initLDClient() {
  if (ldClient) return ldClient;

  const sdkKey = process.env.LD_SDK_KEY;
  if (!sdkKey) {
    throw new Error('LD_SDK_KEY environment variable is required');
  }

  const options = {
    stream: true,
    privateAttributes: ['email', 'ssn', 'phoneNumber', 'dateOfBirth', 'accountNumber'],
  };

  if (process.env.LD_BASE_URL) {
    options.streamUri = `${process.env.LD_BASE_URL}/stream`;
    options.baseUri = process.env.LD_BASE_URL;
    options.eventsUri = `${process.env.LD_BASE_URL}/api/events`;
  }

  ldClient = LaunchDarkly.init(sdkKey, options);

  await ldClient.waitForInitialization({ timeout: 10 });
  console.log('LaunchDarkly Node SDK initialized');
  return ldClient;
}

function getLDClient() {
  if (!ldClient) {
    throw new Error('LaunchDarkly client not initialized — call initLDClient() first');
  }
  return ldClient;
}

module.exports = { initLDClient, getLDClient };
