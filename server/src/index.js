require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initLDClient } = require('./launchdarkly');
const flagsRouter = require('./routes/flags');
const secureActionRouter = require('./routes/secure-action');
const userProfileRouter = require('./routes/user-profile');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

/**
 * Simulated auth middleware — in production this would verify a JWT or
 * session and populate req.user from your identity provider.
 */
app.use((req, _res, next) => {
  req.user = {
    userId: req.headers['x-user-id'] || 'user-123',
    accountId: req.headers['x-account-id'] || 'acct-789',
    role: req.headers['x-user-role'] || 'member',
    accountType: req.headers['x-account-type'] || 'brokerage',
    email: req.headers['x-user-email'] || undefined,
  };
  next();
});

app.use(flagsRouter);
app.use(secureActionRouter);
app.use(userProfileRouter);

async function start() {
  await initLDClient();
  app.listen(PORT, () => {
    console.log(`LD Server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
