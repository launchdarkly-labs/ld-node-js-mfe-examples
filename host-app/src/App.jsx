import React, { useMemo, useState, useEffect, useCallback } from 'react';
import LaunchDarklyProvider from './providers/LaunchDarklyProvider';
import { useFlagContext } from './context/FlagContext';
import { FLAG_KEYS } from './shared/flag-keys';
import { PII_FIELD_MAP, PROTECTION_LAYERS } from './shared/demo-data';
import './styles.css';

const LD_SERVER = process.env.REACT_APP_LD_SERVER_URL || 'http://localhost:3001';

function formatCurrency(n) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

function FlagBadge({ value }) {
  if (typeof value === 'boolean') {
    return <span className={`badge ${value ? 'badge--on' : 'badge--off'}`}>{value ? 'ON' : 'OFF'}</span>;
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
  const accounts = profile?.accounts || [];
  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0);

  return (
    <>
      <h1 className="page-title">{showNewDashboard ? 'Dashboard v3' : 'Dashboard'}</h1>
      <p className="page-subtitle">
        {showNewDashboard
          ? 'You are seeing the redesigned dashboard experience.'
          : 'Classic dashboard view.'}
        {' '}<FlagBadge value={showNewDashboard} />
      </p>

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

      <RecentTransactions transactions={profile?.transactions || []} />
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
  const accounts = profile?.accounts || [];
  return (
    <>
      <h1 className="page-title">Accounts</h1>
      <p className="page-subtitle">Linked accounts for {profile?.customer?.firstName} {profile?.customer?.lastName}</p>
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
            <div key={i} className={`step step--${s.status}`}>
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
  const positions = profile?.positions?.['acct-789'] || [];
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
            <div className="section__title">Holdings — Individual Brokerage (****7234)</div>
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
  },
  [FLAG_KEYS.ACCOUNT_OPEN_STEP4]: {
    name: 'Account Opening Step 4',
    type: 'boolean',
    description: 'Gates step 4 (Review & Submit) of the account opening flow.',
    useCase: 'Can be configured as a prerequisite of acctOpn.v2.enabled so step 4 only unlocks when v2 is also enabled.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
  },
  [FLAG_KEYS.ACCOUNT_FUND_GUARD]: {
    name: 'Account Funding Guard',
    type: 'boolean',
    description: 'Kill-switch for the v2 account funding integration.',
    useCase: 'Toggle OFF to revert to the previous funding implementation if the new integration has issues.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
  },
  [FLAG_KEYS.KYC_GATE]: {
    name: 'KYC Verification Gate',
    type: 'boolean',
    description: 'Controls whether a user has passed KYC verification and can perform sensitive actions.',
    useCase: 'The server evaluates this flag before allowing POST /secure-action. The client displays the result but the server is the enforcement point.',
    evaluation: 'server',
    confidential: true,
    piiNote: 'Targeting rules reference user roles and KYC status tied to identity verification. clientSideAvailability is disabled — the browser SDK cannot see this flag.',
  },
  [FLAG_KEYS.NPPI_ACCESS]: {
    name: 'NPPI Data Access',
    type: 'boolean',
    description: 'Controls access to Non-Public Personal Information (SSN, full account numbers).',
    useCase: 'When OFF, the server withholds NPPI fields from API responses. Evaluated in POST /secure-action as a second gate after KYC.',
    evaluation: 'server',
    confidential: true,
    piiNote: 'Governs access to the most sensitive financial data protected under GLBA. Targeting rules (e.g. account type) must not be observable from the client.',
  },
  [FLAG_KEYS.FUNDING_SOURCE]: {
    name: 'Funding Source',
    type: 'boolean',
    description: 'Controls whether a given funding method (ACH, wire) is enabled for a user.',
    useCase: 'Can be targeted by account type or region. Used to gradually roll out new funding integrations or disable a problematic payment processor.',
    evaluation: 'server',
    confidential: true,
    piiNote: 'Funding method availability may be tied to regulatory status, account verification level, or fraud risk scoring.',
  },
  [FLAG_KEYS.NEW_DASHBOARD]: {
    name: 'Dashboard v3 Redesign',
    type: 'boolean',
    description: 'Progressive rollout of the redesigned dashboard.',
    useCase: 'Configure with a percentage rollout (e.g. 25%) and gradually increase. Functions as a kill-switch if the redesign has issues.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
  },
  [FLAG_KEYS.PORTFOLIO_REDESIGN]: {
    name: 'Portfolio Redesign',
    type: 'boolean',
    description: 'Toggles between classic and redesigned portfolio views.',
    useCase: 'Consumed by both the host app and the remote MFE, demonstrating a single flag controlling UI across micro-frontend boundaries via shared context.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
  },
  [FLAG_KEYS.CHECKOUT_VARIANT]: {
    name: 'Checkout Experiment',
    type: 'string',
    description: 'A/B/C experiment on the checkout flow (control / streamlined / one-click).',
    useCase: 'Each user is assigned a stable variant. Combined with client.track() to measure conversion.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
  },
  [FLAG_KEYS.ONBOARDING_FLOW]: {
    name: 'Onboarding Flow Experiment',
    type: 'string',
    description: 'Experiment testing different onboarding experiences (default / guided / minimal).',
    useCase: 'Measures time-to-first-action and completion rate across variants.',
    evaluation: 'client',
    confidential: false,
    piiNote: null,
  },
};

const FLAG_GROUPS = [
  { label: 'Account Opening', keys: [FLAG_KEYS.ACCOUNT_OPEN_V2, FLAG_KEYS.ACCOUNT_OPEN_STEP4] },
  { label: 'Account Funding', keys: [FLAG_KEYS.ACCOUNT_FUND_GUARD] },
  { label: 'Security (server-side)', keys: [FLAG_KEYS.KYC_GATE, FLAG_KEYS.NPPI_ACCESS, FLAG_KEYS.FUNDING_SOURCE] },
  { label: 'Releases', keys: [FLAG_KEYS.NEW_DASHBOARD, FLAG_KEYS.PORTFOLIO_REDESIGN] },
  { label: 'Experiments', keys: [FLAG_KEYS.CHECKOUT_VARIANT, FLAG_KEYS.ONBOARDING_FLOW] },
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
function PIIAuditPage({ profile }) {
  const [audit, setAudit] = useState(null);

  useEffect(() => {
    fetch(`${LD_SERVER}/context-audit`)
      .then((r) => r.json())
      .then(setAudit)
      .catch(() => {});
  }, []);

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
          <table className="data-table">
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
function SecurityPage() {
  const flags = useFlagContext();
  const [secureResult, setSecureResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const testSecureAction = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${LD_SERVER}/secure-action`, { method: 'POST' });
      const data = await res.json();
      setSecureResult({ status: res.status, ...data });
    } catch (err) {
      setSecureResult({ status: 0, error: err.message });
    }
    setLoading(false);
  }, []);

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
    </>
  );
}

// ─── Main Dashboard Shell ───────────────────────────────────
function Dashboard() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    fetch(`${LD_SERVER}/user-profile`)
      .then((r) => r.json())
      .then(setProfile)
      .catch(console.error);
  }, []);

  const customer = profile?.customer;

  const pages = {
    dashboard: <DashboardPage profile={profile} />,
    accounts:  <AccountsPage profile={profile} />,
    opening:   <AccountOpeningPage />,
    portfolio: <PortfolioPage profile={profile} />,
    flags:     <FlagStatusPage />,
    pii:       <PIIAuditPage profile={profile} />,
    security:  <SecurityPage />,
  };

  return (
    <div className="app-shell">
      <div className="top-bar">
        <div className="top-bar__brand">
          Demo Financial <span>MFE Demo</span>
        </div>
        <div className="top-bar__user">
          {customer && (
            <>
              <span>{customer.firstName} {customer.lastName}</span>
              <span className="muted" style={{ fontSize: 12 }}>({customer.role})</span>
              <div className="top-bar__avatar">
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
  const userContext = useMemo(() => ({
    kind: 'multi',
    user: { key: 'user-123', custom: { role: 'admin' } },
    account: { key: 'acct-789', custom: { type: 'brokerage' } },
  }), []);

  return (
    <LaunchDarklyProvider userContext={userContext}>
      <Dashboard />
    </LaunchDarklyProvider>
  );
}
