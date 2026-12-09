/**
 * Central registry of all LaunchDarkly flag keys used across micro frontends.
 *
 * Every flag key referenced anywhere in the host, remote, or server should be
 * defined here so there is a single source of truth for key strings. This
 * prevents typos and makes it easy to audit which flags exist.
 *
 * Everything in shared/ is an ES module ("type": "module" in package.json).
 * The browser apps import it through Vite; the Node server loads it with
 * require(), which works for ES modules on Node ^20.19 and >=22.12.
 */

const FLAG_KEYS = {
  // --- Account Opening ---
  ACCOUNT_OPEN_STEP4: 'acctOpn.step4.enabled',
  ACCOUNT_OPEN_V2:    'acctOpn.v2.enabled',

  // --- Account Funding ---
  ACCOUNT_FUND_GUARD: 'acctFund.guard.v2',

  // --- Security / Access Control (evaluate server-side) ---
  KYC_GATE:           'sec.kyc.gate',
  NPPI_ACCESS:        'sec.nppi.access',
  FUNDING_SOURCE:     'sec.fundingSrc.enabled',

  // --- Feature Releases ---
  NEW_DASHBOARD:      'rel.dashboard.v3',
  PORTFOLIO_REDESIGN: 'rel.portfolio.redesign',

  // --- Experiments ---
  CHECKOUT_VARIANT:   'exp.checkout.variant',
  ONBOARDING_FLOW:    'exp.onboarding.flow',

  // --- Configuration (multivariate: JSON / number / string) ---
  DASHBOARD_LAYOUT:   'cfg.dashboard.layout',     // JSON   — widget set + density, targeted by segment
  TRADE_LIMIT:        'lim.trade.maxOrderSize',   // number — per account type / role
  DISCLOSURE_VARIANT: 'ui.disclosure.variant',    // string — regulatory notice by location.region
};

export { FLAG_KEYS };
