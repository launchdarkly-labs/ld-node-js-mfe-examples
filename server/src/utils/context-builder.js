const { CUSTOMERS, ACCOUNTS } = require('../../../shared/demo-data');

/**
 * Build a LaunchDarkly evaluation context from a request.
 *
 * PII strategy:
 *  - Keys are opaque IDs (user-123, acct-789), never real PII
 *  - Only attributes needed for targeting rules are included
 *  - email is marked as a private attribute: used for eval, never stored in LD
 *  - SSN, phone, name, DOB, full account numbers are NEVER sent to LD
 */
function buildLDContext(req) {
  const { userId, accountId, role, accountType, email } = req.user || {};

  return {
    kind: 'multi',
    user: {
      key: userId,
      custom: {
        role,
      },
      _meta: {
        privateAttributes: ['email'],
      },
      ...(email && { email }),
    },
    account: {
      key: accountId,
      custom: {
        type: accountType,
      },
    },
  };
}

/**
 * Returns a summary of what LD sees vs what the app has.
 * Used by the PII demo panel in the frontend.
 */
function buildContextAudit(req) {
  const { userId, accountId } = req.user || {};
  const customer = CUSTOMERS[userId];
  const account = ACCOUNTS[accountId];
  const ldContext = buildLDContext(req);

  return {
    appHas: {
      userId,
      firstName: customer?.firstName,
      lastName: customer?.lastName,
      email: customer?.email,
      phone: customer?.phone,
      ssn: customer?.ssnFull,
      dateOfBirth: customer?.dateOfBirth,
      accountId,
      accountNumber: account?.accountNumberFull,
      accountType: account?.type,
      role: customer?.role,
    },
    sentToLD: ldContext,
    redactedFields: ['email'],
    neverSentFields: ['firstName', 'lastName', 'phone', 'ssn', 'dateOfBirth', 'accountNumber'],
    sdkLevelProtections: {
      globalPrivateAttributes: ['email', 'ssn', 'phoneNumber', 'dateOfBirth', 'accountNumber'],
      useReport: true,
      serverOnlyFlags: ['sec.kyc.gate', 'sec.nppi.access', 'sec.fundingSrc.enabled'],
    },
  };
}

module.exports = { buildLDContext, buildContextAudit };
