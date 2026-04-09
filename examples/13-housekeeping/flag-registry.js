/**
 * FLAG REGISTRY
 *
 * Maintain a registry of all flags with ownership and lifecycle metadata.
 * This makes it easy to:
 *  - Audit which flags exist and who owns them
 *  - Identify stale flags that should be cleaned up
 *  - Understand which MFE(s) consume each flag
 */

const FLAG_REGISTRY = [
  {
    key: 'acctOpn.step4.enabled',
    owner: 'account-opening-team',
    consumers: ['host-app', 'account-remote'],
    status: 'active',
    created: '2025-09-15',
    description: 'Gates step 4 of the new account opening flow',
  },
  {
    key: 'acctOpn.v2.enabled',
    owner: 'account-opening-team',
    consumers: ['host-app', 'account-remote'],
    status: 'active',
    created: '2025-06-01',
    description: 'Master toggle for account opening v2',
  },
  {
    key: 'sec.kyc.gate',
    owner: 'compliance-team',
    consumers: ['server'],
    evalLocation: 'server-only',
    status: 'permanent',
    created: '2024-11-01',
    description: 'KYC verification gate — always evaluate server-side',
  },
  {
    key: 'rel.dashboard.v3',
    owner: 'dashboard-team',
    consumers: ['host-app'],
    status: 'rolling-out',
    rolloutPercent: 25,
    created: '2026-01-10',
    description: 'Dashboard v3 redesign — currently at 25% rollout',
  },
  {
    key: 'exp.checkout.variant',
    owner: 'growth-team',
    consumers: ['checkout-remote'],
    status: 'experiment',
    created: '2026-03-01',
    experimentEnd: '2026-05-01',
    description: 'Checkout flow A/B/C experiment',
  },
  {
    key: 'rel.portfolio.redesign',
    owner: 'portfolio-team',
    consumers: ['portfolio-remote'],
    status: 'deprecated',
    created: '2025-03-01',
    deprecated: '2026-02-15',
    description: 'Portfolio redesign — fully rolled out, flag pending removal',
  },
];

/**
 * Find flags that are deprecated and should be removed from code.
 */
function getStaleFags() {
  return FLAG_REGISTRY.filter((f) => f.status === 'deprecated');
}

/**
 * Find all flags owned by a specific team.
 */
function getFlagsByOwner(owner) {
  return FLAG_REGISTRY.filter((f) => f.owner === owner);
}

module.exports = { FLAG_REGISTRY, getStaleFags, getFlagsByOwner };
