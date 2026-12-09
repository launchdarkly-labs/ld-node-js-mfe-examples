import React, { useMemo, useState, useEffect, useCallback } from 'react';
import LaunchDarklyProvider from './providers/LaunchDarklyProvider';
import { useFlagContext } from './context/FlagContext';
import { FLAG_KEYS } from './shared/flag-keys';
import { PII_FIELD_MAP, PROTECTION_LAYERS, CUSTOMERS, ACCOUNTS, DEMO_LOCATIONS } from './shared/demo-data';
import { getBrowserDerivedLocation } from './utils/browserLocation';
import { contextHeaders } from './utils/contextHeaders';
import { trackEvent, recordError } from './observability/plugins';
import IssueSimulator from './observability/IssueSimulator';
import './styles.css';

const DEMO_USER_ID = 'user-123';

/**
 * Build the LD multi-context the React SDK initializes with.
 * MUST mirror the server's buildLDContext shape so client-side and
 * server-side evaluations reach the same result.
 *
 * Attributes are top-level on each context kind (user.role, account.type,
 * location.region, language.primary) so segments and targeting rules can
 * reference them directly.
 *
 * Sources:
 *  - user/account/role/type: simulated identity from CUSTOMERS / ACCOUNTS
 *  - location: a demo preset, or the browser-local IANA timezone via Intl
 *    (+ heuristic US map); forwarded to the server on every request
 *  - language: the customer's preferred language, else navigator.language
 */
function buildHostContext(userId, locationId = 'browser') {
  const customer = CUSTOMERS[userId] || {};
  const accountId = customer.accounts?.[0] || 'acct-789';
  const account = ACCOUNTS[accountId] || {};

  const browserLocale = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
  const code = customer.language?.code || browserLocale;
  const primary = code.split('-')[0];
  const country = code.includes('-') ? code.split('-')[1] : customer.language?.country || 'US';

  const preset = DEMO_LOCATIONS.find((l) => l.id === locationId);
  const location = preset?.location ? { ...preset.location } : getBrowserDerivedLocation();

  return {
    kind: 'multi',
    user: { key: userId, role: customer.role || 'member' },
    account: { key: accountId, type: account.type || 'brokerage' },
    location,
    language: {
      key: `lang-${code}`,
      code,
      primary,
      country,
    },
  };
}

/** Fallback when cfg.dashboard.layout is unavailable (matches the "compact" variation). */
const DEFAULT_DASHBOARD_LAYOUT = { layout: 'compact', density: 'compact', widgets: ['balances', 'transactions'] };
const DEFAULT_TRADE_LIMIT = 5000;

const DISCLOSURES = {
  standard: {
    title: 'Important Disclosure',
    body: 'Investment products are not FDIC insured, are not bank guaranteed, and may lose value.',
  },
  'ca-privacy': {
    title: 'California Privacy Notice (CCPA)',
    body: 'California residents have the right to know what personal information we collect and to opt out of its sale. Investment products are not FDIC insured and may lose value.',
  },
  'il-fiduciary': {
    title: 'Illinois Fiduciary Disclosure',
    body: 'Advisory services in Illinois are provided under a fiduciary standard. Investment products are not FDIC insured and may lose value.',
  },
};

const LD_SERVER = import.meta.env.REACT_APP_LD_SERVER_URL || 'http://localhost:3001';

function formatCurrency(n) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

function FlagBadge({ value }) {
  if (typeof value === 'boolean') {
    return <span className={`badge ${value ? 'badge--on' : 'badge--off'}`}>{value ? 'ON' : 'OFF'}</span>;
  }
  if (value === undefined || value === null) {
    return <span className="badge badge--caution">unavailable</span>;
  }
  if (typeof value === 'object') {
    return <span className="badge badge--info mono" style={{ fontSize: 10 }}>{JSON.stringify(value)}</span>;
  }
  if (typeof value === 'number') {
    return <span className="badge badge--info">{value.toLocaleString('en-US')}</span>;
  }
  return <span className="badge badge--info">{String(value)}</span>;
}

// ─── Sidebar ────────────────────────────────────────────────
function Sidebar({ activeTab, onTabChange }) {
  const sections = [
    { label: 'Overview', items: [
      { id: 'dashboard',  icon: '◧', name: 'Dashboard' },
      { id: 'accounts',   icon: '◨', name: 'Accounts' },
    ]},
    { label: 'Features', items: [
      { id: 'opening',    icon: '⊕', name: 'Account Opening' },
      { id: 'portfolio',  icon: '◫', name: 'Portfolio (Remote)' },
    ]},
    { label: 'LaunchDarkly Demo', items: [
      { id: 'flags',      icon: '⚑', name: 'Flag Status' },
      { id: 'pii',        icon: '⛨', name: 'PII / Context Audit' },
      { id: 'security',   icon: '⊘', name: 'Server-Side Gates' },
    ]},
  ];

  return (
    <nav className="sidebar">
      {sections.map((s) => (
        <div className="sidebar__section" key={s.label}>
          <div className="sidebar__label">{s.label}</div>
          {s.items.map((item) => (
            <div
              key={item.id}
              className={`sidebar__item ${activeTab === item.id ? 'sidebar__item--active' : ''}`}
              id={`nav-${item.id}`}
              data-testid={`nav-${item.id}`}
              onClick={() => onTabChange(item.id)}
            >
              <span>{item.icon}</span> {item.name}
            </div>
          ))}
        </div>
      ))}
    </nav>
  );
}

// ─── Dashboard Page ─────────────────────────────────────────
function DashboardPage({ profile }) {
  const flags = useFlagContext();
  const showNewDashboard = flags[FLAG_KEYS.NEW_DASHBOARD];
  // JSON multivariate flag: which widgets render and how dense the layout is.
  const layoutFlag = flags[FLAG_KEYS.DASHBOARD_LAYOUT];
  const layout = layoutFlag && typeof layoutFlag === 'object' ? layoutFlag : DEFAULT_DASHBOARD_LAYOUT;
  const widgets = new Set(layout.widgets || []);
  // String multivariate flag targeted by location.region.
  const disclosureKey = flags[FLAG_KEYS.DISCLOSURE_VARIANT];
  const disclosure = DISCLOSURES[disclosureKey] || DISCLOSURES.standard;

  const accounts = profile?.accounts || [];
  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0);
  const positions = Object.values(profile?.positions || {}).flat();
  const marketValue = positions.reduce((s, p) => s + p.shares * p.price, 0);
  const costBasis = positions.reduce((s, p) => s + p.shares * p.costBasis, 0);
  const gain = marketValue - costBasis;

  return (
    <>
      <h1 className="page-title">{showNewDashboard ? 'Dashboard v3' : 'Dashboard'}</h1>
      <p className="page-subtitle">
        {showNewDashboard
          ? 'You are seeing the redesigned dashboard experience.'
          : 'Classic dashboard view.'}
        {' '}<FlagBadge value={showNewDashboard} />
        {' '}&middot; Layout: <span className="badge badge--info">{layout.layout}</span>
        <span className="muted" style={{ fontSize: 12, marginLeft: 6 }}>
          ({(layout.widgets || []).length} widgets via <code>cfg.dashboard.layout</code>)
        </span>
      </p>

      {widgets.has('balances') && (
        <div className="card-grid">
          <div className="card card--primary">
            <div className="card__label">Total Portfolio Value</div>
            <div className="card__value">{formatCurrency(totalBalance)}</div>
            <div className="card__detail">{accounts.length} account{accounts.length !== 1 ? 's' : ''}</div>
          </div>
          {accounts.map((a) => (
            <div className="card card--accent" key={a.accountId}>
              <div className="card__label">{a.name}</div>
              <div className="card__value">{formatCurrency(a.balance)}</div>
              <div className="card__detail">
                Acct # {a.accountNumber} &middot; <span className={`badge ${a.status === 'active' ? 'badge--on' : 'badge--caution'}`}>{a.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {widgets.has('performance') && (
        <div className="card-grid">
          <div className="card card--success">
            <div className="card__label">Market Value</div>
            <div className="card__value">{formatCurrency(marketValue)}</div>
            <div className="card__detail">{positions.length} positions</div>
          </div>
          <div className={`card ${gain >= 0 ? 'card--success' : 'card--danger'}`}>
            <div className="card__label">Unrealized Gain/Loss</div>
            <div className="card__value"><span className={gain >= 0 ? 'gain' : 'loss'}>{formatCurrency(gain)}</span></div>
            <div className="card__detail">{costBasis ? ((gain / costBasis) * 100).toFixed(2) : '0.00'}% vs cost basis</div>
          </div>
        </div>
      )}

      {widgets.has('alerts') && (
        <div className="section">
          <div className="section__title">Alerts</div>
          <ul style={{ marginTop: 10, paddingLeft: 20, fontSize: 13 }}>
            <li>Quarterly statements are available for download.</li>
            <li>Tax documents (1099) will be posted by Feb 15.</li>
            {accounts.some((a) => a.status !== 'active') && <li style={{ color: 'var(--color-warning)' }}>An account is pending KYC verification.</li>}
          </ul>
        </div>
      )}

      {widgets.has('transactions') && <RecentTransactions transactions={profile?.transactions || []} />}

      {widgets.has('audit') && (
        <div className="section">
          <div className="section__title">Admin Audit Trail <span className="badge badge--caution" style={{ marginLeft: 8, fontSize: 10 }}>admins segment</span></div>
          <table className="data-table" style={{ marginTop: 12 }}>
            <thead><tr><th>When</th><th>Actor</th><th>Action</th></tr></thead>
            <tbody>
              <tr><td className="mono">2026-04-07 09:12</td><td>user-123</td><td>Viewed NPPI fields (sec.nppi.access = true)</td></tr>
              <tr><td className="mono">2026-04-06 16:40</td><td>user-123</td><td>Approved funding source change</td></tr>
              <tr><td className="mono">2026-04-05 11:03</td><td>system</td><td>Flag rel.dashboard.v3 rollout increased to 50%</td></tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="section" style={{ borderLeft: '4px solid var(--color-warning)' }}>
        <div className="section__title" style={{ fontSize: 13 }}>
          {disclosure.title}
          <span className="badge badge--info" style={{ marginLeft: 8, fontSize: 10 }}>{disclosureKey || 'standard'}</span>
        </div>
        <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>{disclosure.body}</p>
        <p className="muted" style={{ fontSize: 11, marginTop: 6 }}>
          Variant chosen by <code>ui.disclosure.variant</code> rules on <code>location.region</code>. Change the location in the top bar to see it switch.
        </p>
      </div>
    </>
  );
}

function RecentTransactions({ transactions }) {
  if (!transactions.length) return null;
  return (
    <div className="section">
      <div className="section__title">Recent Transactions</div>
      <table className="data-table" style={{ marginTop: 12 }}>
        <thead>
          <tr><th>Date</th><th>Type</th><th>Symbol</th><th>Shares</th><th style={{ textAlign: 'right' }}>Amount</th></tr>
        </thead>
        <tbody>
          {transactions.map((t, i) => (
            <tr key={i}>
              <td className="muted">{t.date}</td>
              <td><span className={`badge ${t.type === 'BUY' ? 'badge--on' : t.type === 'SELL' ? 'badge--off' : 'badge--info'}`}>{t.type}</span></td>
              <td style={{ fontWeight: 600 }}>{t.symbol || '—'}</td>
              <td>{t.shares || '—'}</td>
              <td style={{ textAlign: 'right', fontWeight: 500 }}>{formatCurrency(t.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Accounts Page ──────────────────────────────────────────
function AccountsPage({ profile }) {
  const flags = useFlagContext();
  const accounts = profile?.accounts || [];
  // Number multivariate flag: per-order ceiling, targeted by account.type and the admins segment.
  const rawLimit = flags[FLAG_KEYS.TRADE_LIMIT];
  const tradeLimit = typeof rawLimit === 'number' ? rawLimit : DEFAULT_TRADE_LIMIT;
  const primary = accounts[0];

  return (
    <>
      <h1 className="page-title">Accounts</h1>
      <p className="page-subtitle">Linked accounts for <span className="highlight-mask">{profile?.customer?.firstName} {profile?.customer?.lastName}</span></p>

      <div className="card-grid">
        <div className="card card--warning">
          <div className="card__label">Max Order Size</div>
          <div className="card__value">{formatCurrency(tradeLimit)}</div>
          <div className="card__detail">
            <code>lim.trade.maxOrderSize</code> for account type <span className="badge badge--accent">{primary?.type || 'brokerage'}</span>
          </div>
        </div>
        <div className="card">
          <div className="card__label">How this limit is chosen</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6, lineHeight: 1.6 }}>
            Rule 1: <strong>admins</strong> segment &rarr; $100,000<br />
            Rule 2: <code>account.type</code> is <code>retirement</code> &rarr; $25,000<br />
            Default: $5,000
          </div>
        </div>
      </div>

      <div className="section">
        <table className="data-table">
          <thead>
            <tr><th>Account</th><th>Number</th><th>Type</th><th>Status</th><th style={{ textAlign: 'right' }}>Balance</th></tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.accountId}>
                <td style={{ fontWeight: 600 }}>{a.name}</td>
                <td className="mono">{a.accountNumber}</td>
                <td><span className="badge badge--accent">{a.type}</span></td>
                <td><span className={`badge ${a.status === 'active' ? 'badge--on' : 'badge--caution'}`}>{a.status}</span></td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatCurrency(a.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ─── Account Opening Page ───────────────────────────────────
function AccountOpeningPage() {
  const flags = useFlagContext();
  const v2Enabled = flags[FLAG_KEYS.ACCOUNT_OPEN_V2];
  const step4Enabled = flags[FLAG_KEYS.ACCOUNT_OPEN_STEP4];

  const onStepClick = (s, i) => {
    trackEvent(s.status === 'locked' ? 'account_opening_blocked' : 'account_opening_step_viewed', {
      step: i + 1,
      label: s.label,
      v2: Boolean(v2Enabled),
      step4Enabled: Boolean(step4Enabled),
    });
  };

  const steps = [
    { label: 'Personal Info', status: 'complete' },
    { label: 'Identity Verification', status: 'complete' },
    { label: 'Funding Source', status: 'active' },
    { label: 'Review & Submit', status: step4Enabled ? 'active' : 'locked' },
  ];

  return (
    <>
      <h1 className="page-title">Account Opening {v2Enabled ? 'v2' : ''}</h1>
      <p className="page-subtitle">
        {v2Enabled
          ? 'Streamlined v2 flow is enabled.'
          : 'Classic account opening flow.'}
        {' '}v2: <FlagBadge value={v2Enabled} /> &middot; Step 4: <FlagBadge value={step4Enabled} />
      </p>

      <div className="section">
        <div className="steps">
          {steps.map((s, i) => (
            <div
              key={i}
              className={`step step--${s.status}`}
              id={`opening-step-${i + 1}`}
              data-testid={`opening-step-${i + 1}`}
              onClick={() => onStepClick(s, i)}
              style={{ cursor: 'pointer' }}
            >
              <strong>Step {i + 1}</strong><br />{s.label}
              {s.status === 'locked' && <div style={{ fontSize: 10, marginTop: 4 }}>Flag gated</div>}
            </div>
          ))}
        </div>
        {!step4Enabled && (
          <p style={{ fontSize: 13, color: 'var(--color-warning)' }}>
            Step 4 is gated by <code>acctOpn.step4.enabled</code>. Toggle it ON in LaunchDarkly to unlock.
            {v2Enabled ? '' : ' Also requires acctOpn.v2.enabled as a prerequisite.'}
          </p>
        )}
      </div>
    </>
  );
}

// ─── Portfolio Page (simulates remote MFE) ──────────────────
function PortfolioPage({ profile }) {
  const flags = useFlagContext();
  const isRedesign = flags[FLAG_KEYS.PORTFOLIO_REDESIGN];
  const primaryAccount = profile?.accounts?.[0];
  const positions = (primaryAccount && profile?.positions?.[primaryAccount.accountId]) || [];
  const totalValue = positions.reduce((s, p) => s + p.shares * p.price, 0);
  const totalCost = positions.reduce((s, p) => s + p.shares * p.costBasis, 0);
  const totalGain = totalValue - totalCost;

  return (
    <>
      <h1 className="page-title">Portfolio {isRedesign ? '— Redesign' : ''}</h1>
      <p className="page-subtitle">
        {isRedesign ? 'New portfolio experience from the remote MFE.' : 'Classic portfolio view.'}
        {' '}<FlagBadge value={isRedesign} />
      </p>

      {isRedesign ? (
        <>
          <div className="card-grid">
            <div className="card card--primary">
              <div className="card__label">Market Value</div>
              <div className="card__value">{formatCurrency(totalValue)}</div>
            </div>
            <div className={`card ${totalGain >= 0 ? 'card--success' : 'card--danger'}`}>
              <div className="card__label">Total Gain/Loss</div>
              <div className="card__value">
                <span className={totalGain >= 0 ? 'gain' : 'loss'}>{formatCurrency(totalGain)}</span>
              </div>
              <div className="card__detail">{((totalGain / totalCost) * 100).toFixed(2)}%</div>
            </div>
          </div>
          <div className="section">
            <div className="section__title">Holdings — {primaryAccount?.name} ({primaryAccount?.accountNumber})</div>
            <table className="data-table" style={{ marginTop: 12 }}>
              <thead>
                <tr><th>Symbol</th><th>Name</th><th>Shares</th><th style={{ textAlign: 'right' }}>Price</th><th style={{ textAlign: 'right' }}>Market Value</th><th style={{ textAlign: 'right' }}>Gain/Loss</th></tr>
              </thead>
              <tbody>
                {positions.map((p) => {
                  const mv = p.shares * p.price;
                  const gl = (p.price - p.costBasis) * p.shares;
                  return (
                    <tr key={p.symbol}>
                      <td style={{ fontWeight: 700 }}>{p.symbol}</td>
                      <td className="muted">{p.name}</td>
                      <td>{p.shares}</td>
                      <td style={{ textAlign: 'right' }}>{formatCurrency(p.price)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 500 }}>{formatCurrency(mv)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <span className={gl >= 0 ? 'gain' : 'loss'}>{formatCurrency(gl)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="section">
          <p style={{ color: 'var(--color-text-secondary)' }}>Classic portfolio view — basic list of holdings.</p>
          <ul style={{ marginTop: 12, paddingLeft: 20, fontSize: 14 }}>
            {positions.map((p) => (
              <li key={p.symbol} style={{ marginBottom: 4 }}>
                <strong>{p.symbol}</strong> — {p.shares} shares @ {formatCurrency(p.price)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

// ─── Flag Metadata ──────────────────────────────────────────
const FLAG_META = {
  [FLAG_KEYS.ACCOUNT_OPEN_V2]: {
    name: 'Account Opening v2',
    type: 'boolean',
    description: 'Master toggle for the redesigned account opening flow.',
    useCase: 'When ON, users see the streamlined v2 UI. When OFF, the classic flow renders.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. Rule: segment <beta-testers> → true. Default (fallthrough): false.',
  },
  [FLAG_KEYS.ACCOUNT_OPEN_STEP4]: {
    name: 'Account Opening Step 4',
    type: 'boolean',
    description: 'Gates step 4 (Review & Submit) of the account opening flow.',
    useCase: 'Can be configured as a prerequisite of acctOpn.v2.enabled so step 4 only unlocks when v2 is also enabled.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. Prerequisite: acctOpn.v2.enabled must be true. Default: true.',
  },
  [FLAG_KEYS.ACCOUNT_FUND_GUARD]: {
    name: 'Account Funding Guard',
    type: 'boolean',
    description: 'Kill-switch for the v2 account funding integration.',
    useCase: 'Toggle OFF to revert to the previous funding implementation if the new integration has issues.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. No rules — serves true to everyone until toggled OFF (kill switch).',
  },
  [FLAG_KEYS.KYC_GATE]: {
    name: 'KYC Verification Gate',
    type: 'boolean',
    description: 'Controls whether a user has passed KYC verification and can perform sensitive actions.',
    useCase: 'The server evaluates this flag before allowing POST /secure-action. The client displays the result but the server is the enforcement point.',
    evaluation: 'server',
    confidential: true,
    piiNote: 'Targeting rules reference user roles and KYC status tied to identity verification. clientSideAvailability is disabled — the browser SDK cannot see this flag.',
    targeting: 'ON. Individual target: user-123 → true. Default: false.',
  },
  [FLAG_KEYS.NPPI_ACCESS]: {
    name: 'NPPI Data Access',
    type: 'boolean',
    description: 'Controls access to Non-Public Personal Information (SSN, full account numbers).',
    useCase: 'When OFF, the server withholds NPPI fields from API responses. Evaluated in POST /secure-action as a second gate after KYC.',
    evaluation: 'server',
    confidential: true,
    piiNote: 'Governs access to the most sensitive financial data protected under GLBA. Targeting rules (e.g. account type) must not be observable from the client.',
    targeting: 'ON. Rule: segment <admins> AND segment <brokerage-accounts> → true. Default: false.',
  },
  [FLAG_KEYS.FUNDING_SOURCE]: {
    name: 'Funding Source',
    type: 'boolean',
    description: 'Controls whether a given funding method (ACH, wire) is enabled for a user.',
    useCase: 'Can be targeted by account type or region. Used to gradually roll out new funding integrations or disable a problematic payment processor.',
    evaluation: 'server',
    confidential: true,
    piiNote: 'Funding method availability may be tied to regulatory status, account verification level, or fraud risk scoring.',
    targeting: 'ON. Rule: segment <california-residents> → false. Default: true.',
  },
  [FLAG_KEYS.NEW_DASHBOARD]: {
    name: 'Dashboard v3 Redesign',
    type: 'boolean',
    description: 'Progressive rollout of the redesigned dashboard.',
    useCase: 'Configure with a percentage rollout (e.g. 25%) and gradually increase. Functions as a kill-switch if the redesign has issues.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. Rule: segment <beta-testers> → true. Default: 50% rollout bucketed by user key.',
  },
  [FLAG_KEYS.PORTFOLIO_REDESIGN]: {
    name: 'Portfolio Redesign',
    type: 'boolean',
    description: 'Toggles between classic and redesigned portfolio views.',
    useCase: 'Consumed by both the host app and the remote MFE, demonstrating a single flag controlling UI across micro-frontend boundaries via shared context.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. Rule: user.role is admin → true. Default: 25% rollout bucketed by user key.',
  },
  [FLAG_KEYS.CHECKOUT_VARIANT]: {
    name: 'Checkout Experiment',
    type: 'string',
    description: 'A/B/C experiment on the checkout flow (control / streamlined / one-click).',
    useCase: 'Each user is assigned a stable variant. Combined with client.track() to measure conversion.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. Default: 34/33/33 rollout across control / streamlined / one-click, bucketed by user key.',
  },
  [FLAG_KEYS.ONBOARDING_FLOW]: {
    name: 'Onboarding Flow Experiment',
    type: 'string',
    description: 'Experiment testing different onboarding experiences (default / guided / minimal).',
    useCase: 'Measures time-to-first-action and completion rate across variants.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. Rule: account.type is retirement → guided. Default: 50/50 default / minimal.',
  },
  [FLAG_KEYS.DASHBOARD_LAYOUT]: {
    name: 'Dashboard Layout (JSON)',
    type: 'json',
    description: 'JSON multivariate flag: { layout, density, widgets[] }. Drives which dashboard widgets render.',
    useCase: 'Ship configuration, not just booleans. Admins get an audit widget, beta testers get the expanded layout, everyone else compact.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. Rule 1: segment <admins> → admin layout. Rule 2: segment <beta-testers> → expanded. Default: compact.',
  },
  [FLAG_KEYS.TRADE_LIMIT]: {
    name: 'Max Order Size (number)',
    type: 'number',
    description: 'Numeric multivariate flag: maximum per-order notional in USD.',
    useCase: 'Operational limits tuned per account type or role without a deploy. Shown on the Accounts page.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. Rule 1: segment <admins> → 100000. Rule 2: account.type is retirement → 25000. Default: 5000.',
  },
  [FLAG_KEYS.DISCLOSURE_VARIANT]: {
    name: 'Regulatory Disclosure (string)',
    type: 'string',
    description: 'String multivariate flag selecting the disclosure copy: standard / ca-privacy / il-fiduciary.',
    useCase: 'Location-based content targeting on the location context kind. Shown at the bottom of the Dashboard.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
    targeting: 'ON. Rule 1: location.region is US-CA → ca-privacy. Rule 2: location.region is US-IL → il-fiduciary. Default: standard.',
  },
};

const FLAG_GROUPS = [
  { label: 'Account Opening', keys: [FLAG_KEYS.ACCOUNT_OPEN_V2, FLAG_KEYS.ACCOUNT_OPEN_STEP4] },
  { label: 'Account Funding', keys: [FLAG_KEYS.ACCOUNT_FUND_GUARD] },
  { label: 'Security (server-side)', keys: [FLAG_KEYS.KYC_GATE, FLAG_KEYS.NPPI_ACCESS, FLAG_KEYS.FUNDING_SOURCE] },
  { label: 'Releases', keys: [FLAG_KEYS.NEW_DASHBOARD, FLAG_KEYS.PORTFOLIO_REDESIGN] },
  { label: 'Experiments', keys: [FLAG_KEYS.CHECKOUT_VARIANT, FLAG_KEYS.ONBOARDING_FLOW] },
  { label: 'Configuration (multivariate)', keys: [FLAG_KEYS.DASHBOARD_LAYOUT, FLAG_KEYS.TRADE_LIMIT, FLAG_KEYS.DISCLOSURE_VARIANT] },
];

// ─── Flag Status Page ───────────────────────────────────────
function FlagStatusPage() {
  const flags = useFlagContext();
  const [expanded, setExpanded] = useState({});

  const toggle = useCallback((key) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  return (
    <>
      <h1 className="page-title">Flag Status & Reference</h1>
      <p className="page-subtitle">Current flag values, evaluation patterns, use cases, and PII handling for each flag</p>

      {FLAG_GROUPS.map((g) => (
        <div className="flag-panel" key={g.label}>
          <div className="flag-panel__title">{g.label}</div>
          {g.keys.map((k) => {
            const meta = FLAG_META[k] || {};
            const isOpen = expanded[k];
            const isServer = meta.evaluation === 'server';
            const isConfidential = meta.confidential;

            return (
              <div key={k} style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: 12, marginBottom: 12 }}>
                <div
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
                  onClick={() => toggle(k)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--color-text-secondary)' }}>{k}</span>
                    {isServer && (
                      <span className="badge badge--accent" style={{ fontSize: 10 }}>Server</span>
                    )}
                    {!isServer && (
                      <span className="badge badge--info" style={{ fontSize: 10 }}>Client</span>
                    )}
                    {isConfidential && (
                      <span className="badge badge--caution" style={{ fontSize: 10 }}>Confidential</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    <FlagBadge value={flags[k]} />
                    <span style={{ fontSize: 11, color: 'var(--color-text-secondary)', userSelect: 'none' }}>{isOpen ? '▾' : '▸'}</span>
                  </div>
                </div>

                {isOpen && (
                  <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.6 }}>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>{meta.name}</div>
                    <div className="muted" style={{ marginBottom: 6 }}>{meta.description}</div>

                    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '4px 12px', fontSize: 12 }}>
                      <span style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>Type</span>
                      <span><code>{meta.type}</code></span>

                      <span style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>Use case</span>
                      <span>{meta.useCase}</span>

                      <span style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>Targeting</span>
                      <span>{meta.targeting || 'No rules configured.'}</span>

                      <span style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>Evaluation</span>
                      <span>
                        {isServer ? (
                          <>
                            <strong>Server (Node SDK)</strong> — evaluated on the server, result proxied to client via <code>/flags</code> bootstrap.
                            The browser SDK cannot evaluate this flag independently.
                          </>
                        ) : (
                          <>
                            <strong>Client (React SDK)</strong> — evaluated by the browser SDK via <code>useFlagContext()</code>.
                            Streaming updates in real-time.
                          </>
                        )}
                      </span>

                      <span style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>Client available</span>
                      <span>
                        {isServer ? (
                          <span className="badge badge--off" style={{ fontSize: 10 }}>No</span>
                        ) : (
                          <span className="badge badge--on" style={{ fontSize: 10 }}>Yes</span>
                        )}
                        {isServer && <span className="muted" style={{ marginLeft: 6 }}>clientSideAvailability.usingEnvironmentId: false</span>}
                      </span>

                      <span style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>PII / Confidential</span>
                      <span>
                        {isConfidential ? (
                          <span style={{
                            display: 'inline-block',
                            background: '#fef3c7',
                            border: '1px solid #fbbf24',
                            borderRadius: 6,
                            padding: '4px 8px',
                            fontSize: 11,
                            lineHeight: 1.4,
                          }}>
                            {meta.piiNote}
                          </span>
                        ) : (
                          <span className="muted">No PII or security implications — purely a UI/experiment toggle.</span>
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}

      <div className="pii-panel" style={{ marginTop: 8 }}>
        <div className="pii-panel__title">Flag Naming Convention</div>
        <div className="pii-panel__subtitle">Opaque dot-delimited prefixes prevent leaking business logic if flag keys are exposed.</div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ marginTop: 8 }}>
            <thead>
              <tr><th>Prefix</th><th>Domain</th><th>Example</th></tr>
            </thead>
            <tbody>
              <tr><td><code>acctOpn.*</code></td><td>Account opening</td><td><code>acctOpn.v2.enabled</code></td></tr>
              <tr><td><code>acctFund.*</code></td><td>Account funding</td><td><code>acctFund.guard.v2</code></td></tr>
              <tr><td><code>sec.*</code></td><td>Security / access control</td><td><code>sec.kyc.gate</code></td></tr>
              <tr><td><code>rel.*</code></td><td>Feature releases</td><td><code>rel.dashboard.v3</code></td></tr>
              <tr><td><code>exp.*</code></td><td>Experiments</td><td><code>exp.checkout.variant</code></td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="pii-panel" style={{ marginTop: 16 }}>
        <div className="pii-panel__title">What Makes a Flag Confidential?</div>
        <div style={{ fontSize: 13, lineHeight: 1.7, marginTop: 8 }}>
          <p style={{ marginBottom: 12 }}>
            LaunchDarkly has no single &ldquo;confidential flag&rdquo; toggle. The three <code>sec.*</code> flags above are treated as
            confidential because they share three properties:
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 12px', fontSize: 12 }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 22, height: 22, borderRadius: '50%', background: 'var(--color-primary)',
              color: '#fff', fontWeight: 700, fontSize: 11,
            }}>1</span>
            <span><strong>clientSideAvailability disabled</strong> — the browser SDK cannot see them at all</span>

            <span style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 22, height: 22, borderRadius: '50%', background: 'var(--color-primary)',
              color: '#fff', fontWeight: 700, fontSize: 11,
            }}>2</span>
            <span><strong>Server-side evaluation only</strong> — the server evaluates them via the Node SDK and either enforces the result (returning 403) or proxies the boolean to the client</span>

            <span style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 22, height: 22, borderRadius: '50%', background: 'var(--color-primary)',
              color: '#fff', fontWeight: 700, fontSize: 11,
            }}>3</span>
            <span><strong>Opaque key naming</strong> — <code>sec.kyc.gate</code> reveals nothing about what the flag controls or how it is targeted</span>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── PII / Context Audit Page ───────────────────────────────
function PIIAuditPage({ profile, headers }) {
  const [audit, setAudit] = useState(null);

  useEffect(() => {
    fetch(`${LD_SERVER}/context-audit`, { headers })
      .then((r) => r.json())
      .then(setAudit)
      .catch(() => {});
  }, [headers]);

  const customer = profile?.customer;

  return (
    <>
      <h1 className="page-title">PII / Context Audit</h1>
      <p className="page-subtitle">
        Shows what the app knows vs what LaunchDarkly receives &mdash; aligned with{' '}
        <a href="https://launchdarkly.com/docs/guides/account/user-data" target="_blank" rel="noopener noreferrer">LD User Data Guide</a>{' '}and{' '}
        <a href="https://launchdarkly.com/blog/using-launchdarkly-to-target-personally-identifiable-information-pii-during-feature-flag-evaluation-without-leaking-sensitive-data/" target="_blank" rel="noopener noreferrer">PII Best Practices Blog</a>
      </p>

      {/* ── Protection Layers Overview ── */}
      <div className="pii-panel">
        <div className="pii-panel__title">4-Layer PII Protection Model</div>
        <div className="pii-panel__subtitle">
          LaunchDarkly has no single &ldquo;confidential flag&rdquo; toggle. Instead, PII protection is applied at multiple layers, each documented in the official guides.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginTop: 16 }}>
          {PROTECTION_LAYERS.map((layer) => (
            <div key={layer.id} style={{
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
              padding: 16,
              background: '#fff',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  width: 28, height: 28, borderRadius: '50%',
                  background: 'var(--color-primary)', color: '#fff',
                  fontWeight: 700, fontSize: 13,
                }}>
                  {layer.layer}
                </span>
                <strong style={{ fontSize: 14 }}>{layer.title}</strong>
              </div>
              <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', margin: '0 0 10px' }}>
                {layer.description}
              </p>
              {layer.techniques.map((t) => (
                <div key={t.name} style={{
                  fontSize: 12, marginBottom: 8, padding: '8px 10px',
                  background: t.status === 'active' ? 'var(--color-success-light, #f0fdf4)' : '#f8fafc',
                  borderRadius: 6, borderLeft: `3px solid ${t.status === 'active' ? 'var(--color-success, #22c55e)' : '#94a3b8'}`,
                }}>
                  <div style={{ fontWeight: 600, marginBottom: 2 }}>
                    {t.name}
                    <span className={`badge ${t.status === 'active' ? 'badge--on' : 'badge--info'}`} style={{ marginLeft: 8, fontSize: 10 }}>
                      {t.status === 'active' ? 'Active' : 'Available'}
                    </span>
                  </div>
                  <div className="muted">{t.detail}</div>
                </div>
              ))}
              <a href={layer.docsUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, color: 'var(--color-primary)' }}>
                LD Docs &rarr;
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* ── Customer Data in the App ── */}
      <div className="pii-panel">
        <div className="pii-panel__title">Customer Data in the App</div>
        <div className="pii-panel__subtitle">This is what the application has access to from the identity provider and core banking system.</div>
        {customer && (
          // highlight-mask: always masked in session replay, whatever the privacy setting.
          <table className="data-table highlight-mask">
            <thead><tr><th>Field</th><th>Value</th></tr></thead>
            <tbody>
              <tr><td>Name</td><td style={{ fontWeight: 600 }}>{customer.firstName} {customer.lastName}</td></tr>
              <tr><td>Email</td><td className="mono">{customer.email}</td></tr>
              <tr><td>Phone</td><td className="mono">{customer.phone}</td></tr>
              <tr><td>SSN</td><td className="mono">{customer.ssn}</td></tr>
              <tr><td>Date of Birth</td><td className="mono">{customer.dateOfBirth}</td></tr>
              <tr><td>Role</td><td><span className="badge badge--info">{customer.role}</span></td></tr>
              <tr><td>KYC Status</td><td><span className={`badge ${customer.kycStatus === 'verified' ? 'badge--on' : 'badge--caution'}`}>{customer.kycStatus}</span></td></tr>
            </tbody>
          </table>
        )}
      </div>

      {/* ── What LD Receives ── */}
      {audit && (
        <div className="pii-panel">
          <div className="pii-panel__title">What LaunchDarkly Receives</div>
          <div className="pii-panel__subtitle">
            Only opaque keys and targeting attributes are sent. PII is either redacted (private) or never sent at all.
          </div>
          <div style={{ background: '#f8fafc', borderRadius: 'var(--radius)', padding: 16, fontFamily: 'monospace', fontSize: 12, whiteSpace: 'pre', overflow: 'auto', marginBottom: 16 }}>
            {JSON.stringify(audit.sentToLD, null, 2)}
          </div>
          <div style={{ fontSize: 13, marginBottom: 8 }}>
            <strong>Redacted via <code>_meta.privateAttributes</code>:</strong>{' '}
            {audit.redactedFields.map((f) => <code key={f} style={{ marginRight: 8, background: '#fef2f2', color: '#dc2626', padding: '2px 6px', borderRadius: 4 }}>{f}</code>)}
          </div>
          <div style={{ fontSize: 13, marginBottom: 8 }}>
            <strong>Never sent to LD:</strong>{' '}
            {audit.neverSentFields.map((f) => <code key={f} style={{ marginRight: 8, background: '#f1f5f9', padding: '2px 6px', borderRadius: 4 }}>{f}</code>)}
          </div>

          {audit.sdkLevelProtections && (
            <div style={{ marginTop: 16, padding: 12, background: '#eff6ff', borderRadius: 'var(--radius)', border: '1px solid #bfdbfe' }}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>SDK-Level Defense-in-Depth</div>
              <div style={{ fontSize: 12, marginBottom: 6 }}>
                <strong>Global privateAttributes:</strong>{' '}
                {audit.sdkLevelProtections.globalPrivateAttributes.map((a) => (
                  <code key={a} style={{ marginRight: 6, background: '#dbeafe', padding: '2px 6px', borderRadius: 4 }}>{a}</code>
                ))}
              </div>
              <div style={{ fontSize: 12, marginBottom: 6 }}>
                <strong>useReport:</strong>{' '}
                <span className={`badge ${audit.sdkLevelProtections.useReport ? 'badge--on' : 'badge--off'}`}>
                  {audit.sdkLevelProtections.useReport ? 'Enabled' : 'Disabled'}
                </span>
                <span className="muted" style={{ marginLeft: 8 }}>Context sent via HTTP REPORT body, not URL params</span>
              </div>
              <div style={{ fontSize: 12 }}>
                <strong>Server-only flags:</strong>{' '}
                {audit.sdkLevelProtections.serverOnlyFlags.map((f) => (
                  <code key={f} style={{ marginRight: 6, background: '#fef3c7', padding: '2px 6px', borderRadius: 4 }}>{f}</code>
                ))}
                <span className="muted" style={{ marginLeft: 4 }}>clientSideAvailability disabled</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Field-by-Field Breakdown ── */}
      <div className="pii-panel">
        <div className="pii-panel__title">Field-by-Field Breakdown</div>
        <div className="pii-panel__subtitle">How each piece of customer data is handled in the LD integration</div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ marginTop: 8 }}>
            <thead>
              <tr><th>Field</th><th>Sent to LD</th><th>Redacted</th><th>Used for Targeting</th><th>Explanation</th></tr>
            </thead>
            <tbody>
              {PII_FIELD_MAP.map((row) => (
                <tr key={row.field}>
                  <td style={{ fontWeight: 600 }}>{row.field}</td>
                  <td><span className={`badge ${row.sentToLD ? 'badge--on' : 'badge--off'}`}>{row.sentToLD ? 'Yes' : 'No'}</span></td>
                  <td><span className={`badge ${row.redacted ? 'badge--caution' : 'badge--on'}`}>{row.redacted ? 'Yes' : 'No'}</span></td>
                  <td><span className={`badge ${row.usedForTargeting ? 'badge--on' : 'badge--off'}`}>{row.usedForTargeting ? 'Yes' : 'No'}</span></td>
                  <td className="muted" style={{ fontSize: 11 }}>{row.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// ─── Security Gates Page ────────────────────────────────────
function SecurityPage({ headers }) {
  const flags = useFlagContext();
  const [secureResult, setSecureResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const testSecureAction = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${LD_SERVER}/secure-action`, { method: 'POST', headers });
      const data = await res.json();
      setSecureResult({ status: res.status, ...data });
      trackEvent(data.success ? 'secure_action_granted' : 'secure_action_denied', { status: res.status });
    } catch (err) {
      setSecureResult({ status: 0, error: err.message });
      recordError(err, 'secure-action request failed');
    }
    setLoading(false);
  }, [headers]);

  return (
    <>
      <h1 className="page-title">Server-Side Security Gates</h1>
      <p className="page-subtitle">These flags are evaluated on the server (Node SDK), never in the browser. Toggle them in LD to see the effect.</p>

      <div className="card-grid">
        <div className={`card ${flags[FLAG_KEYS.KYC_GATE] ? 'card--success' : 'card--danger'}`}>
          <div className="card__label">KYC Gate</div>
          <div className="card__value"><FlagBadge value={flags[FLAG_KEYS.KYC_GATE]} /></div>
          <div className="card__detail">sec.kyc.gate — evaluated server-side</div>
        </div>
        <div className={`card ${flags[FLAG_KEYS.NPPI_ACCESS] ? 'card--success' : 'card--danger'}`}>
          <div className="card__label">NPPI Access</div>
          <div className="card__value"><FlagBadge value={flags[FLAG_KEYS.NPPI_ACCESS]} /></div>
          <div className="card__detail">sec.nppi.access — evaluated server-side</div>
        </div>
        <div className={`card ${flags[FLAG_KEYS.FUNDING_SOURCE] ? 'card--success' : 'card--danger'}`}>
          <div className="card__label">Funding Source</div>
          <div className="card__value"><FlagBadge value={flags[FLAG_KEYS.FUNDING_SOURCE]} /></div>
          <div className="card__detail">sec.fundingSrc.enabled — evaluated server-side</div>
        </div>
      </div>

      <div className="section">
        <div className="section__header">
          <div className="section__title">Test Server-Side Enforcement</div>
          <button
            id="secure-action-btn"
            data-testid="secure-action-btn"
            onClick={testSecureAction}
            disabled={loading}
            style={{
              padding: '8px 20px', borderRadius: 'var(--radius)', border: 'none',
              background: 'var(--color-primary)', color: '#fff', fontWeight: 600,
              cursor: 'pointer', fontSize: 13,
            }}
          >
            {loading ? 'Testing...' : 'POST /secure-action'}
          </button>
        </div>
        <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
          This calls the server which re-evaluates <code>sec.kyc.gate</code> and <code>sec.nppi.access</code> server-side
          before allowing the action — regardless of what the client-side SDK says.
        </p>
        {secureResult && (
          <div style={{
            background: secureResult.success ? 'var(--color-success-light)' : 'var(--color-danger-light)',
            padding: 16, borderRadius: 'var(--radius)', fontFamily: 'monospace', fontSize: 12,
          }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>
              HTTP {secureResult.status} — {secureResult.success ? 'Access Granted' : 'Access Denied'}
            </div>
            <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(secureResult, null, 2)}</pre>
          </div>
        )}
      </div>

      <IssueSimulator headers={headers} />
    </>
  );
}

// ─── Demo Context Switcher ──────────────────────────────────
/**
 * Lets the demo switch the signed-in user and simulated location. Changing
 * either rebuilds the LD context, re-bootstraps from the server and
 * re-initializes the React SDK — so every flag re-evaluates against the new
 * context and segment membership.
 */
function DemoContextSwitcher({ demo }) {
  const selectStyle = {
    fontSize: 12, padding: '4px 8px', borderRadius: 6,
    border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)',
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 16 }}>
      <span className="muted" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em' }}>Demo context</span>
      <select style={selectStyle} value={demo.userId} onChange={(e) => demo.setUserId(e.target.value)} aria-label="Demo user" data-testid="demo-user-select" className="highlight-mask">
        {Object.values(CUSTOMERS).map((c) => (
          <option key={c.userId} value={c.userId}>
            {c.firstName} {c.lastName} · {c.role} · {ACCOUNTS[c.accounts[0]]?.type}
          </option>
        ))}
      </select>
      <select style={selectStyle} value={demo.locationId} onChange={(e) => demo.setLocationId(e.target.value)} aria-label="Demo location" data-testid="demo-location-select">
        {DEMO_LOCATIONS.map((l) => (
          <option key={l.id} value={l.id}>{l.label}</option>
        ))}
      </select>
    </div>
  );
}

// ─── Main Dashboard Shell ───────────────────────────────────
function Dashboard({ userContext, demo }) {
  const [activeTab, setActiveTabState] = useState('dashboard');
  const setActiveTab = useCallback((tab) => {
    setActiveTabState(tab);
    trackEvent('tab_viewed', { tab });
  }, []);
  const [profile, setProfile] = useState(null);
  // Same headers the bootstrap request sends, so every server call resolves
  // the same identity/context as the React SDK.
  const headers = useMemo(() => contextHeaders(userContext), [userContext]);

  useEffect(() => {
    fetch(`${LD_SERVER}/user-profile`, { headers })
      .then((r) => r.json())
      .then(setProfile)
      .catch(console.error);
  }, [headers]);

  const customer = profile?.customer;

  const pages = {
    dashboard: <DashboardPage profile={profile} />,
    accounts:  <AccountsPage profile={profile} />,
    opening:   <AccountOpeningPage />,
    portfolio: <PortfolioPage profile={profile} />,
    flags:     <FlagStatusPage />,
    pii:       <PIIAuditPage profile={profile} headers={headers} />,
    security:  <SecurityPage headers={headers} />,
  };

  return (
    <div className="app-shell">
      <div className="top-bar">
        <div className="top-bar__brand">
          Demo Financial <span>MFE Demo</span>
        </div>
        <div className="top-bar__user">
          <DemoContextSwitcher demo={demo} />
          {customer && (
            <>
              <span className="highlight-mask">{customer.firstName} {customer.lastName}</span>
              <span className="muted" style={{ fontSize: 12 }}>({customer.role})</span>
              <div className="top-bar__avatar highlight-mask">
                {customer.firstName?.[0]}{customer.lastName?.[0]}
              </div>
            </>
          )}
        </div>
      </div>
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} />
      <main className="main-content">
        {pages[activeTab] || pages.dashboard}
      </main>
    </div>
  );
}

// ─── App Root ───────────────────────────────────────────────
export default function App() {
  const [userId, setUserId] = useState(DEMO_USER_ID);
  const [locationId, setLocationId] = useState('browser');
  const userContext = useMemo(() => buildHostContext(userId, locationId), [userId, locationId]);
  const demo = useMemo(
    () => ({ userId, setUserId, locationId, setLocationId }),
    [userId, locationId]
  );

  return (
    <LaunchDarklyProvider userContext={userContext}>
      <Dashboard userContext={userContext} demo={demo} />
    </LaunchDarklyProvider>
  );
}
