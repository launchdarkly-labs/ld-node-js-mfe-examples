#!/usr/bin/env node
/**
 * Proves every Sessions query in docs/session-replay has matching traffic.
 *
 * Runs each RUN in scenarios.js once (a real, recorded LaunchDarkly session),
 * then evaluates every SCENARIO's check against what that session did and
 * sent. Exits 1 if any documented query would have nothing to match.
 *
 *   node coverage.js [--url http://localhost:3000] [--concurrency 3] [--headed] [--only <run,run>]
 *
 * Writes coverage-report.json (per-run signals and per-query results).
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const journeys = require('./journeys');
const { runSession, findDevice } = require('./lib/session');
const { RUNS, SCENARIOS } = require('./scenarios');
const { assertAppUp } = require('./run-traffic');

function parseArgs(argv) {
  const a = { url: 'http://localhost:3000', concurrency: 3, headed: false, only: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--url') a.url = argv[++i];
    else if (argv[i] === '--concurrency') a.concurrency = parseInt(argv[++i], 10);
    else if (argv[i] === '--headed') a.headed = true;
    else if (argv[i] === '--only') a.only = argv[++i].split(',');
    else {
      console.error(`Unknown option: ${argv[i]}`);
      process.exit(1);
    }
  }
  return a;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  await assertAppUp(args.url);

  const runNames = Object.keys(RUNS).filter((n) => !args.only || args.only.includes(n));
  console.log(`Recording ${runNames.length} coverage sessions against ${args.url} (concurrency ${args.concurrency})…\n`);

  const browser = await chromium.launch({ headless: !args.headed });
  const results = {};
  const queue = [...runNames];
  await Promise.all(
    Array.from({ length: Math.max(1, args.concurrency) }, async () => {
      while (queue.length) {
        const name = queue.shift();
        const r = RUNS[name];
        const s = await runSession(browser, {
          url: args.url,
          journey: journeys.byName(r.journey),
          device: findDevice(r.device),
          persona: r.persona,
          location: r.location,
          opts: r.opts,
          fast: true,
        });
        results[name] = s;
        console.log(`${s.ok ? '✓' : '✗'} run ${name.padEnd(18)} ${r.journey.padEnd(15)} ${r.persona} ${r.device.padEnd(14)} ${(s.durationMs / 1000).toFixed(1)}s${s.ok ? '' : `  ${s.failure}`}`);
      }
    })
  );
  await browser.close();

  console.log('');
  const rows = [];
  for (const sc of SCENARIOS) {
    if (!runNames.includes(sc.run)) continue;
    const s = results[sc.run];
    let verdict;
    if (!s.ok) verdict = `run failed: ${s.failure}`;
    else {
      try {
        verdict = sc.check(s);
      } catch (e) {
        verdict = `check threw: ${e.message}`;
      }
    }
    rows.push({ query: sc.query, run: sc.run, pass: verdict === true, reason: verdict === true ? null : verdict, note: sc.note });
  }

  for (const r of rows) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.query}${r.pass ? '' : `\n      → ${r.reason} (run: ${r.run})`}`);
  }
  const failed = rows.filter((r) => !r.pass);
  console.log(`\n${rows.length - failed.length}/${rows.length} documented queries have matching traffic.`);
  if (rows.length) console.log('Sessions appear in LaunchDarkly → Observability → Sessions within a minute or two; paste any query above to confirm.');

  fs.writeFileSync(path.join(__dirname, 'coverage-report.json'), JSON.stringify({ generatedAt: new Date().toISOString(), url: args.url, runs: results, scenarios: rows }, null, 2));
  process.exit(failed.length ? 1 : 0);
}

main();
