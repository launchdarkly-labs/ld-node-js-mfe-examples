require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initLDClient } = require('./launchdarkly');
const flagsRouter = require('./routes/flags');
const secureActionRouter = require('./routes/secure-action');
const userProfileRouter = require('./routes/user-profile');
const simulateRouter = require('./routes/simulate');
const { CUSTOMERS, ACCOUNTS } = require('../../shared/demo-data');

const app = express();
const PORT = process.env.PORT || 3001;
// Loopback by default: identity comes from caller-set x-user-* headers, so the
// server must not be reachable from other machines. Set HOST=0.0.0.0 only on
// a trusted network (e.g. inside a container).
const HOST = process.env.HOST || '127.0.0.1';
// Only the demo's own frontends may call the API from a browser. Override with
// a comma-separated CORS_ORIGINS list.
const CORS_ORIGINS = (process.env.CORS_ORIGINS
  || 'http://localhost:3000,http://localhost:3002,http://127.0.0.1:3000,http://127.0.0.1:3002')
  .split(',').map((o) => o.trim()).filter(Boolean);

app.disable('x-powered-by');
// cors() reflects requested headers, so the browser observability plugin's
// traceparent header is still allowed (links backend calls to sessions).
// Requests with no Origin (curl, server-to-server) are not affected by CORS.
app.use(cors({ origin: CORS_ORIGINS }));
app.use(express.json());

/**
 * Simulated auth middleware — in production this would verify a JWT or
 * session and populate req.user from your identity provider.
 */
app.use((req, _res, next) => {
  // Fall back to the simulated identity-provider record so requests that
  // omit the headers still resolve to the same context the host app uses.
  const userId = req.headers['x-user-id'] || 'user-123';
  const customer = CUSTOMERS[userId];
  const accountId = req.headers['x-account-id'] || customer?.accounts?.[0] || 'acct-789';
  const account = ACCOUNTS[accountId];

  req.user = {
    userId,
    accountId,
    role: req.headers['x-user-role'] || customer?.role || 'member',
    accountType: req.headers['x-account-type'] || account?.type || 'brokerage',
    email: req.headers['x-user-email'] || undefined,
    // Browser-supplied locale (e.g. "en-US") and location (from host bootstrap:
    // Intl timezone + mapped region/state/city). In production, validate or
    // replace with IP geolocation or CRM before regulated targeting.
    languageCode: req.headers['x-user-language'] || undefined,
    locationOverride: {
      country: req.headers['x-user-country'] || undefined,
      region: req.headers['x-user-region'] || undefined,
      state: req.headers['x-user-state'] || undefined,
      city: req.headers['x-user-city'] || undefined,
      timezone: req.headers['x-user-timezone'] || undefined,
    },
  };
  next();
});

app.use(flagsRouter);
app.use(secureActionRouter);
app.use(userProfileRouter);
app.use(simulateRouter);

async function start() {
  await initLDClient();
  app.listen(PORT, HOST, () => {
    console.log(`LD Server listening on http://${HOST}:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
