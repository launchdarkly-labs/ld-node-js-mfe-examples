/**
 * Keeps the docs and the coverage map in sync, without a browser:
 *  - every Sessions query shown in docs/session-replay/*.md has a scenario
 *    in scenarios.js (or is a documented anti-pattern), and
 *  - every scenario's query still appears in the docs.
 */
const test = require('node:test');
const assert = require('node:assert');
const { docQueries, normalize } = require('../lib/doc-queries');
const { RUNS, SCENARIOS, ANTI_PATTERNS } = require('../scenarios');
const journeys = require('../journeys');
const { findDevice } = require('../lib/session');

const docs = docQueries();
const covered = new Set(SCENARIOS.map((s) => normalize(s.query)));
const anti = new Set(ANTI_PATTERNS.map(normalize));

test('every documented query has a traffic scenario', () => {
  const missing = [...docs.keys()].filter((q) => !covered.has(q) && !anti.has(q));
  assert.deepStrictEqual(
    missing.map((q) => `${q}   (${[...docs.get(q)].join(', ')})`),
    [],
    'add a scenario to traffic/scenarios.js, or list it in ANTI_PATTERNS'
  );
});

test('every scenario query still appears in the docs', () => {
  const stale = [...covered].filter((q) => !docs.has(q));
  assert.deepStrictEqual(stale, [], 'remove the scenario or restore the query in docs/session-replay');
});

test('anti-patterns are still shown in the docs', () => {
  assert.deepStrictEqual([...anti].filter((q) => !docs.has(q)), []);
});

test('scenarios reference valid runs, journeys and devices', () => {
  for (const s of SCENARIOS) {
    assert.ok(RUNS[s.run], `scenario "${s.query}" uses unknown run "${s.run}"`);
    assert.strictEqual(typeof s.check, 'function', `scenario "${s.query}" has no check`);
  }
  for (const [name, r] of Object.entries(RUNS)) {
    assert.ok(journeys.byName(r.journey), `run ${name}: unknown journey ${r.journey}`);
    assert.ok(findDevice(r.device), `run ${name}: unknown device ${r.device}`);
  }
});

test('no duplicate scenarios', () => {
  assert.strictEqual(covered.size, SCENARIOS.length);
});
