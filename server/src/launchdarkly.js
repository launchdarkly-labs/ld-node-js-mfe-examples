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

  // Service endpoint overrides. Each LD service runs on its own host
  // (streaming, polling/REST, events), so they must be set independently.
  // Use these for non-prod LD instances (e.g. staging) or a Relay Proxy
  // (set all three to the same Relay Proxy base URL).
  if (process.env.LD_STREAM_URI) options.streamUri = process.env.LD_STREAM_URI;
  if (process.env.LD_BASE_URI) options.baseUri = process.env.LD_BASE_URI;
  if (process.env.LD_EVENTS_URI) options.eventsUri = process.env.LD_EVENTS_URI;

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
