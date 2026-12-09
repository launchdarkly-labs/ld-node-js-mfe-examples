/**
 * Simulated sensitive customer records. Server-only: nothing under shared/
 * imports this file, so it never reaches the browser bundle.
 *
 * Responses expose only the masked forms (ssn, accountNumber in
 * shared/demo-data.js). The full values exist to show that the app holds data
 * that LaunchDarkly never receives.
 */

const CUSTOMER_PII = {
  'user-123': {
    email: 'jane.morgan@example.com',
    phone: '(212) 555-0147',
    ssn: '***-**-6789',
    ssnFull: '123-45-6789',
    dateOfBirth: '1985-03-14',
  },
  'user-456': {
    email: 'robert.chen@example.com',
    phone: '(415) 555-0293',
    ssn: '***-**-4321',
    ssnFull: '987-65-4321',
    dateOfBirth: '1990-07-22',
  },
  'user-789': {
    email: 'maria.lopez@example.com',
    phone: '(310) 555-0168',
    ssn: '***-**-2468',
    ssnFull: '456-78-2468',
    dateOfBirth: '1978-11-02',
  },
};

const ACCOUNT_NUMBERS_FULL = {
  'acct-789': '8291-0047-7234',
  'acct-102': '4410-0091-1028',
  'acct-334': '5520-0033-3340',
  'acct-555': '7730-0012-5519',
};

/** Customer fields safe to return to the browser (masked SSN, no full values). */
function getCustomerProfile(customer) {
  if (!customer) return customer;
  const { ssnFull, ...pii } = CUSTOMER_PII[customer.userId] || {};
  return { ...customer, ...pii };
}

module.exports = { CUSTOMER_PII, ACCOUNT_NUMBERS_FULL, getCustomerProfile };
