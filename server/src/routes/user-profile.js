const express = require('express');
const { CUSTOMERS, ACCOUNTS, PORTFOLIO_POSITIONS, RECENT_TRANSACTIONS } = require('../../../shared/demo-data');
const { buildContextAudit } = require('../utils/context-builder');
const { getCustomerProfile } = require('../data/customer-pii');

const router = express.Router();

router.get('/user-profile', (req, res) => {
  const { userId, accountId } = req.user;
  const customer = CUSTOMERS[userId] || CUSTOMERS['user-123'];
  const accountIds = customer.accounts || [accountId];

  const accounts = accountIds
    .map((id) => ACCOUNTS[id])
    .filter(Boolean);

  const positions = {};
  for (const id of accountIds) {
    if (PORTFOLIO_POSITIONS[id]) {
      positions[id] = PORTFOLIO_POSITIONS[id];
    }
  }

  const transactions = RECENT_TRANSACTIONS
    .filter((t) => accountIds.includes(t.account))
    .slice(0, 10);

  res.json({
    // Masked SSN only; full SSN and full account numbers stay server-side.
    customer: getCustomerProfile(customer),
    accounts,
    positions,
    transactions,
  });
});

router.get('/context-audit', (req, res) => {
  const audit = buildContextAudit(req);
  res.json(audit);
});

module.exports = router;
