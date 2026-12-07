const express = require('express');

const router = express.Router();

/**
 * Demo-only endpoints used by the host app's "Simulate Issues" panel and the
 * traffic generator (traffic/). They give session replay something to show:
 * failed network calls and slow requests linked to the session via the
 * traceparent header the observability plugin adds.
 *
 * Disable with SIMULATE_ROUTES=false.
 */
if (process.env.SIMULATE_ROUTES !== 'false') {
  // GET /simulate/error — always 500
  router.get('/simulate/error', (req, res) => {
    console.error(
      `[simulate] funding-source upstream failed for user=${req.user?.userId} traceparent=${req.headers.traceparent || '-'}`
    );
    res.status(500).json({
      error: 'UpstreamUnavailable',
      message: 'Funding source service did not respond',
    });
  });

  // GET /simulate/slow?ms=3500 — responds after a delay (capped at 15s)
  router.get('/simulate/slow', (req, res) => {
    const ms = Math.min(Math.max(parseInt(req.query.ms, 10) || 3000, 0), 15000);
    setTimeout(() => res.json({ ok: true, delayedMs: ms }), ms);
  });
}

module.exports = router;
