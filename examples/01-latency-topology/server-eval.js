/**
 * SERVER-SIDE EVALUATION (Node SDK)
 *
 * The Node SDK maintains a persistent streaming connection to LaunchDarkly.
 * Flag rules are cached in memory, so evaluation is a local lookup — no
 * network call per request. Typical evaluation time: < 1 ms.
 *
 *   Client  ──HTTP──▶  Server (Node SDK evaluates locally)  ──stream──▶  LD
 *
 * Latency = network round-trip to server only. Flag eval itself is near-zero.
 */
const express = require('express');
const LaunchDarkly = require('@launchdarkly/node-server-sdk');

const app = express();
const client = LaunchDarkly.init(process.env.LD_SDK_KEY);

app.get('/feature-status', async (req, res) => {
  const context = { kind: 'user', key: req.query.userId || 'anonymous' };

  const startTime = performance.now();
  const value = await client.variation('rel.dashboard.v3', context, false);
  const evalMs = (performance.now() - startTime).toFixed(2);

  res.json({ flag: 'rel.dashboard.v3', value, evalMs });
  // evalMs will typically be < 1 ms because rules are already in memory
});

app.listen(3001);
