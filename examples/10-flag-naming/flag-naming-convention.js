/**
 * FLAG NAMING CONVENTION
 *
 * Since client-side SDK keys are public and flag keys are visible in the
 * browser bundle, avoid names that reveal business intent or roadmap.
 *
 * Convention:  <domain>.<feature>.<purpose>
 *
 *   domain   = short code for the product area (acctOpn, acctFund, sec, rel, exp)
 *   feature  = opaque or abbreviated feature name
 *   purpose  = enabled, gate, variant, guard, v2, etc.
 *
 * BAD:  "enable_super_secret_crypto_trading"
 *       "show_unreleased_ai_advisor"
 *       "bypass_kyc_for_vips"
 *
 * GOOD: "rel.trading.v2"
 *       "rel.advisor.enabled"
 *       "sec.kyc.gate"
 */

const FLAG_KEYS = {
  // --- Account Opening ---
  ACCOUNT_OPEN_STEP4: 'acctOpn.step4.enabled',
  ACCOUNT_OPEN_V2:    'acctOpn.v2.enabled',

  // --- Account Funding ---
  ACCOUNT_FUND_GUARD: 'acctFund.guard.v2',

  // --- Security / Access Control ---
  KYC_GATE:           'sec.kyc.gate',
  NPPI_ACCESS:        'sec.nppi.access',
  FUNDING_SOURCE:     'sec.fundingSrc.enabled',

  // --- Feature Releases ---
  NEW_DASHBOARD:      'rel.dashboard.v3',
  PORTFOLIO_REDESIGN: 'rel.portfolio.redesign',

  // --- Experiments ---
  CHECKOUT_VARIANT:   'exp.checkout.variant',
  ONBOARDING_FLOW:    'exp.onboarding.flow',
};

// An attacker who sees "rel.dashboard.v3" in the bundle learns very little
// compared to "enable_new_ai_powered_dashboard_for_premium_users".

module.exports = { FLAG_KEYS };
