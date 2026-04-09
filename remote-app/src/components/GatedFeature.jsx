import React from 'react';
import { useSharedFlag } from '../hooks/useSharedFlags';
import { FLAG_KEYS } from '../shared/flag-keys';
import { PORTFOLIO_POSITIONS } from '../shared/demo-data';

function formatCurrency(n) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

function RedesignedPortfolio({ positions }) {
  const totalValue = positions.reduce((s, p) => s + p.shares * p.price, 0);
  const totalCost = positions.reduce((s, p) => s + p.shares * p.costBasis, 0);
  const totalGain = totalValue - totalCost;

  return (
    <>
      <div className="portfolio-header">
        <h1>Portfolio — Redesign</h1>
        <p>New portfolio experience &middot; <span className="badge badge--on">Redesign ON</span></p>
      </div>

      <div className="summary-cards">
        <div className="summary-card">
          <div className="summary-card__label">Market Value</div>
          <div className="summary-card__value">{formatCurrency(totalValue)}</div>
        </div>
        <div className="summary-card">
          <div className="summary-card__label">Total Cost Basis</div>
          <div className="summary-card__value" style={{ fontSize: 20 }}>{formatCurrency(totalCost)}</div>
        </div>
        <div className="summary-card">
          <div className="summary-card__label">Total Gain/Loss</div>
          <div className={`summary-card__value ${totalGain >= 0 ? 'gain' : 'loss'}`}>
            {formatCurrency(totalGain)}
          </div>
        </div>
      </div>

      <div className="holdings">
        <h2>Holdings — Individual Brokerage (****7234)</h2>
        <table className="holdings-table">
          <thead>
            <tr>
              <th>Symbol</th><th>Name</th><th>Shares</th>
              <th style={{ textAlign: 'right' }}>Price</th>
              <th style={{ textAlign: 'right' }}>Market Value</th>
              <th style={{ textAlign: 'right' }}>Gain/Loss</th>
            </tr>
          </thead>
          <tbody>
            {positions.map((p) => {
              const mv = p.shares * p.price;
              const gl = (p.price - p.costBasis) * p.shares;
              return (
                <tr key={p.symbol}>
                  <td style={{ fontWeight: 700 }}>{p.symbol}</td>
                  <td style={{ color: 'var(--color-text-secondary)' }}>{p.name}</td>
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
  );
}

function ClassicPortfolio({ positions }) {
  return (
    <>
      <div className="portfolio-header">
        <h1>Portfolio</h1>
        <p>Classic portfolio view &middot; <span className="badge badge--off">Redesign OFF</span></p>
      </div>
      <ul className="classic-list">
        {positions.map((p) => (
          <li key={p.symbol}>
            <strong>{p.symbol}</strong>
            {p.name} — {p.shares} shares @ {formatCurrency(p.price)}
          </li>
        ))}
      </ul>
    </>
  );
}

export default function GatedFeature() {
  const isRedesignEnabled = useSharedFlag(FLAG_KEYS.PORTFOLIO_REDESIGN);
  const positions = PORTFOLIO_POSITIONS['acct-789'] || [];

  return (
    <div>
      <div className="remote-banner">
        Remote MFE — This component has no LaunchDarkly SDK dependency. Flags come from the host via shared React context.
      </div>
      {isRedesignEnabled
        ? <RedesignedPortfolio positions={positions} />
        : <ClassicPortfolio positions={positions} />
      }
    </div>
  );
}
