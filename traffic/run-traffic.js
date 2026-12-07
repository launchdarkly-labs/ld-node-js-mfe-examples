#!/usr/bin/env node
/**
 * Session replay traffic generator for the MFE host app.
 *
 * Session replay records real browsers, so this drives Chromium with
 * Playwright: each simulated session gets a fresh browser context (= a new
 * LaunchDarkly session), a persona + location from the app's own
 * demo-context selects, a device profile, and a weighted journey.
 *
 *   node run-traffic.js [options]
 *
 *   --url <url>            host app URL                 (default http://localhost:3000)
 *   --sessions <n>         total sessions to record     (default 10)
 *   --concurrency <n>      parallel browsers            (default 3)
 *   --error-rate <0..1>    share of sessions that run an issue journey (default 0.2)
 *   --journey <name>       force one journey (browse, account-opening, abandon-opening,
 *                          pii-audit, secure-action, marathon, frustrated, erroring)
 *   --persona <user-key>   force a persona (user-123, user-456, user-789)
 *   --location <id>        force a location (browser, chicago, sf, nyc)
 *   --device <name>        force a device profile (desktop-chrome, desktop-small, pixel-7, iphone-14)
 *   --headed               show the browsers
 *   --fast                 shorter waits (smoke tests; replays are less watchable)
 *   --loop                 keep generating until Ctrl+C
 *
 * Every session lands with utm_source=traffic-gen and utm_campaign=<journey>,
 * which the observability plugin captures as attributes — so synthetic
 * sessions are easy to include or exclude in LaunchDarkly searches.
 *
 * To prove every documented query has matching traffic: npm run test:coverage
 */
const { chromium } = require('playwright');
const journeys = require('./journeys');
const { runSession, DEVICE_PROFILES, findDevice, weighted } = require('./lib/session');

function parseArgs(argv) {
  const args = {
    url: 'http://localhost:3000',
    sessions: 10,
    concurrency: 3,
    errorRate: 0.2,
    journey: null,
    persona: null,
    location: null,
    device: null,
    headed: false,
    fast: false,
    loop: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--url') args.url = next();
    else if (a === '--sessions') args.sessions = parseInt(next(), 10);
    else if (a === '--concurrency') args.concurrency = parseInt(next(), 10);
    else if (a === '--error-rate') args.errorRate = parseFloat(next());
    else if (a === '--journey') args.journey = next();
    else if (a === '--persona') args.persona = next();
    else if (a === '--location') args.location = next();
    else if (a === '--device') args.device = next();
    else if (a === '--headed') args.headed = true;
    else if (a === '--fast') args.fast = true;
    else if (a === '--loop') args.loop = true;
    else if (a === '-h' || a === '--help') {
      console.log(require('fs').readFileSync(__filename, 'utf8').split('*/')[0]);
      process.exit(0);
    } else {
      console.error(`Unknown option: ${a}`);
      process.exit(1);
    }
  }
  if (args.journey && !journeys.byName(args.journey)) {
    console.error(`Unknown journey "${args.journey}". Options: ${journeys.all.map((j) => j.name).join(', ')}`);
    process.exit(1);
  }
  if (args.device && !findDevice(args.device)) {
    console.error(`Unknown device "${args.device}". Options: ${DEVICE_PROFILES.map((d) => d.name).join(', ')}`);
    process.exit(1);
  }
  return args;
}

function chooseJourney(args) {
  if (args.journey) return journeys.byName(args.journey);
  return Math.random() < args.errorRate ? weighted(journeys.issues) : weighted(journeys.normal);
}

async function assertAppUp(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (e) {
    console.error(`Host app not reachable at ${url} (${e.message}). Start server + host-app first.`);
    process.exit(1);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  console.log(
    `Generating ${args.loop ? '∞' : args.sessions} sessions against ${args.url} ` +
      `(concurrency ${args.concurrency}, error-rate ${args.errorRate}${args.journey ? `, journey ${args.journey}` : ''})`
  );
  await assertAppUp(args.url);

  const browser = await chromium.launch({ headless: !args.headed });
  let stopping = false;
  process.on('SIGINT', () => {
    if (stopping) process.exit(130);
    stopping = true;
    console.log('\nFinishing in-flight sessions… (Ctrl+C again to abort)');
  });

  let next = 1;
  let ok = 0;
  let failed = 0;
  const worker = async () => {
    while (!stopping && (args.loop || next <= args.sessions)) {
      const n = next++;
      const s = await runSession(browser, {
        url: args.url,
        journey: chooseJourney(args),
        device: args.device ? findDevice(args.device) : weighted(DEVICE_PROFILES),
        persona: args.persona,
        location: args.location,
        fast: args.fast,
      });
      if (s.ok) {
        ok++;
        const errs = s.pageErrors.length + s.errors.length;
        console.log(
          `✓ #${n} ${s.journey.padEnd(15)} ${s.persona.padEnd(9)} ${s.location.padEnd(8)} ${s.device.padEnd(15)} ` +
            `${(s.durationMs / 1000).toFixed(1)}s  ${s.tracks.length} events` +
            (errs ? `, ${errs} error${errs > 1 ? 's' : ''}` : '')
        );
      } else {
        failed++;
        console.log(`✗ #${n} ${s.journey} ${s.persona ?? '?'} ${s.location ?? '?'} ${s.device} ${s.failure}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, args.concurrency) }, worker));
  await browser.close();
  console.log(`Done: ${ok} recorded, ${failed} failed. Sessions appear in LaunchDarkly → Observability → Sessions within a minute or two.`);
  process.exit(failed && !ok ? 1 : 0);
}

if (require.main === module) main();

module.exports = { assertAppUp };
