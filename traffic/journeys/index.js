/**
 * User journeys the traffic generator runs. Each one is a realistic path
 * through the host app that leaves a distinct, searchable footprint in
 * LaunchDarkly Sessions. Which documented query each journey feeds is pinned
 * in ../scenarios.js and checked by `npm run test:coverage`.
 *
 * Helpers passed to run():
 *   nav(tabId)        click a sidebar item (data-testid="nav-<id>")
 *   click(testId)     click an element by data-testid
 *   rageClick(id, n)  n fast clicks on one spot
 *   pause(min, max)   human-like wait (ms); shortened by --fast
 *   dwell(ms)         real-time wait that --fast never shortens
 *   scroll()          scroll the main panel a bit
 *   maybe(p)          true with probability p
 *   opts              per-run overrides so coverage runs are deterministic
 */

const browse = {
  name: 'browse',
  weight: 4,
  async run({ nav, pause, scroll, maybe, opts }) {
    await nav('dashboard');
    await scroll();
    await pause(1500, 4000);
    await nav('accounts');
    await scroll();
    await pause(1500, 3500);
    await nav('portfolio');
    await pause(2000, 5000);
    if (opts.includeFlagsTab ?? maybe(0.5)) {
      await nav('flags');
      await scroll();
      await pause(1500, 3000);
    }
    await nav('dashboard');
  },
};

const accountOpening = {
  name: 'account-opening',
  weight: 3,
  async run({ nav, click, pause, maybe, opts }) {
    await nav('dashboard');
    await pause(1000, 2500);
    await nav('opening');
    await pause(1000, 2000);
    for (const n of [1, 2, 3]) {
      await click(`opening-step-${n}`);
      await pause(800, 2200);
    }
    // Step 4 is gated by acctOpn.step4.enabled (prerequisite acctOpn.v2,
    // beta testers only). Blocked users often retry.
    await click('opening-step-4');
    if (opts.retryStep4 ?? maybe(0.6)) {
      await pause(400, 900);
      await click('opening-step-4');
      await pause(300, 600);
      await click('opening-step-4');
    }
    await pause(1500, 3000);
    if (opts.thenError) {
      // Blocked user goes looking elsewhere and hits an error afterwards.
      await nav('security');
      await pause(800, 1500);
      await click('sim-handled-error');
      await pause(800, 1500);
    } else if (opts.thenAccounts ?? maybe(0.4)) {
      await nav('accounts');
    }
  },
};

/** Reaches step 3 and leaves without trying step 4 (drop-off). */
const abandonOpening = {
  name: 'abandon-opening',
  weight: 1,
  async run({ nav, click, pause }) {
    await nav('opening');
    await pause(1000, 2000);
    for (const n of [1, 2, 3]) {
      await click(`opening-step-${n}`);
      await pause(1000, 2500);
    }
    await pause(1500, 3000);
    await nav('dashboard');
  },
};

/** Reads the PII audit tab for 20 s+ while staying active (scrolls every few seconds). */
const piiAudit = {
  name: 'pii-audit',
  weight: 2,
  async run({ nav, pause, scroll, dwell, opts }) {
    await nav('pii');
    const minDwell = opts.piiDwellMs ?? 22000;
    const until = Date.now() + minDwell;
    // LaunchDarkly counts active time only without gaps > 10 s, so keep interacting.
    while (Date.now() < until) {
      await scroll();
      await dwell(3000);
    }
    await nav('flags');
    await pause(1000, 2000);
  },
};

const secureAction = {
  name: 'secure-action',
  weight: 2,
  async run({ nav, click, pause, maybe, opts }) {
    await nav('accounts');
    await pause(1000, 2000);
    await nav('security');
    await pause(1500, 3000);
    await click('secure-action-btn');
    await pause(1500, 3000);
    if (opts.retrySecureAction ?? maybe(0.5)) {
      await click('secure-action-btn');
      await pause(1000, 2000);
    }
  },
};

/** Long, engaged session (> 1 minute active) across every tab. */
const marathon = {
  name: 'marathon',
  weight: 1,
  async run({ nav, scroll, dwell, opts }) {
    const tabs = ['dashboard', 'accounts', 'opening', 'portfolio', 'flags', 'pii', 'security'];
    const until = Date.now() + (opts.marathonMs ?? 70000);
    let i = 0;
    while (Date.now() < until) {
      await nav(tabs[i++ % tabs.length]);
      await scroll();
      await dwell(4000);
      await scroll();
      await dwell(3000);
    }
  },
};

/** Frustrated user: dead button → rage click, then a failing and a slow backend call. */
const frustrated = {
  name: 'frustrated',
  weight: 1,
  issue: true,
  async run({ nav, click, pause, rageClick, dwell }) {
    await nav('security');
    await pause(1500, 2500);
    await rageClick('sim-dead-button', 7);
    await pause(800, 1500);
    await click('sim-server-error');
    await pause(1000, 2000);
    await click('sim-slow-request');
    await dwell(4500); // let the 3.5 s request finish
  },
};

/** Error path: handled error, an unhandled error, then a 500. */
const erroring = {
  name: 'erroring',
  weight: 1,
  issue: true,
  async run({ nav, click, pause, maybe, opts }) {
    await nav('opening');
    await pause(1000, 2000);
    await nav('security');
    await pause(1000, 2000);
    await click('sim-handled-error');
    await pause(800, 1500);
    if (opts.unhandled ?? maybe(0.7)) {
      await click('sim-unhandled-error');
      await pause(800, 1500);
    }
    await click('sim-server-error');
    await pause(1000, 2000);
    await nav('dashboard');
  },
};

const normal = [browse, accountOpening, abandonOpening, piiAudit, secureAction, marathon];
const issues = [frustrated, erroring];

module.exports = {
  normal,
  issues,
  all: [...normal, ...issues],
  byName: (name) => [...normal, ...issues].find((j) => j.name === name),
};
