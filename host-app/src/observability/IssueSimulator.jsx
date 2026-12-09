import React, { useState } from 'react';
import { trackEvent, recordError, sessionReplayEnabled, sessionReplayPrivacy } from './plugins';

const LD_SERVER = import.meta.env.REACT_APP_LD_SERVER_URL || 'http://localhost:3001';

/**
 * Demo-only controls that produce the signals session replay searches and
 * Vega investigations are built on: handled + unhandled errors, a failing
 * backend call, a slow backend call, and a dead button for rage clicks.
 *
 * The traffic generator (traffic/) clicks these at a configurable rate.
 */
export default function IssueSimulator({ headers }) {
  const [log, setLog] = useState([]);
  const push = (line) => setLog((l) => [`${new Date().toLocaleTimeString()}  ${line}`, ...l].slice(0, 8));

  const handledError = () => {
    try {
      // Simulates a bad response shape from the funding-source API.
      const fundingSource = null;
      return fundingSource.routing.length;
    } catch (err) {
      recordError(err, 'Funding source parse failed', { component: 'IssueSimulator', kind: 'handled' });
      trackEvent('simulated_issue', { kind: 'handled_error' });
      push(`handled error recorded: ${err.message}`);
    }
  };

  const unhandledError = () => {
    trackEvent('simulated_issue', { kind: 'unhandled_error' });
    push('throwing unhandled error…');
    setTimeout(() => {
      throw new Error('TransferLimitError: order exceeds lim.trade.maxOrderSize');
    }, 0);
  };

  const serverError = async () => {
    trackEvent('simulated_issue', { kind: 'server_error' });
    const res = await fetch(`${LD_SERVER}/simulate/error`, { headers }).catch((e) => ({ status: 0, e }));
    push(`GET /simulate/error → HTTP ${res.status}`);
  };

  const slowRequest = async () => {
    trackEvent('simulated_issue', { kind: 'slow_request' });
    const started = performance.now();
    const res = await fetch(`${LD_SERVER}/simulate/slow?ms=3500`, { headers }).catch(() => ({ status: 0 }));
    push(`GET /simulate/slow → HTTP ${res.status} in ${Math.round(performance.now() - started)}ms`);
  };

  // Intentionally does nothing: clicking it repeatedly produces a rage click.
  const deadButton = () => {};

  const btn = {
    padding: '6px 14px', borderRadius: 'var(--radius)', border: '1px solid var(--color-border)',
    background: 'var(--color-surface)', cursor: 'pointer', fontSize: 12, fontWeight: 600,
  };

  return (
    <div className="section" data-testid="issue-simulator">
      <div className="section__header">
        <div className="section__title">Session Replay: Simulate Issues</div>
        <span className="muted" style={{ fontSize: 11 }}>
          replay {sessionReplayEnabled ? `on · privacy=${sessionReplayPrivacy}` : 'off'}
        </span>
      </div>
      <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
        Produces errors, failed and slow network calls, and rage clicks so there is something to find in
        LaunchDarkly Sessions, Vega, and the MCP server.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <button style={btn} id="sim-handled-error" data-testid="sim-handled-error" onClick={handledError}>Handled error</button>
        <button style={btn} id="sim-unhandled-error" data-testid="sim-unhandled-error" onClick={unhandledError}>Unhandled error</button>
        <button style={btn} id="sim-server-error" data-testid="sim-server-error" onClick={serverError}>Server 500</button>
        <button style={btn} id="sim-slow-request" data-testid="sim-slow-request" onClick={slowRequest}>Slow request (3.5s)</button>
        <button style={{ ...btn, background: 'var(--color-primary)', color: '#fff', border: 'none' }}
          id="sim-dead-button" data-testid="sim-dead-button" onClick={deadButton}>
          Submit transfer
        </button>
      </div>
      {log.length > 0 && (
        <pre className="mono" style={{ fontSize: 11, whiteSpace: 'pre-wrap', margin: 0 }}>{log.join('\n')}</pre>
      )}
    </div>
  );
}
