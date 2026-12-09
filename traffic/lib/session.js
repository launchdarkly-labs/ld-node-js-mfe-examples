/**
 * Runs ONE simulated user session against the host app and returns a record
 * of every signal it produced (the same signals LaunchDarkly indexes for
 * Sessions search). Used by run-traffic.js (bulk traffic) and coverage.js
 * (proves each documented query has matching traffic).
 */
const { devices } = require('playwright');

const DEVICE_PROFILES = [
  { name: 'desktop-chrome', weight: 5, opts: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  { name: 'desktop-small', weight: 2, opts: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
  { name: 'pixel-7', weight: 2, os: 'Android', opts: devices['Pixel 7'] },
  { name: 'iphone-14', weight: 1, os: 'iOS', opts: { ...devices['iPhone 14'], defaultBrowserType: undefined } },
];

const rand = (min, max) => Math.floor(min + Math.random() * (max - min));

function weighted(list) {
  const total = list.reduce((s, x) => s + (x.weight || 1), 0);
  let r = Math.random() * total;
  for (const x of list) {
    r -= x.weight || 1;
    if (r <= 0) return x;
  }
  return list[list.length - 1];
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function findDevice(name) {
  return DEVICE_PROFILES.find((d) => d.name === name);
}

/**
 * @param browser   Playwright Browser
 * @param o.url     host app URL
 * @param o.journey journey object from journeys/index.js
 * @param o.device  device profile (DEVICE_PROFILES entry)
 * @param o.persona user key to select, or null for random
 * @param o.location location id to select, or null for random
 * @param o.opts    journey options (deterministic overrides, e.g. retryStep4)
 * @param o.fast    shorten waits
 */
async function runSession(browser, o) {
  const { journey, device } = o;
  const context = await browser.newContext(device.opts);
  const page = await context.newPage();

  const signals = {
    journey: journey.name,
    device: device.name,
    os: device.os || 'desktop',
    persona: null,
    location: null,
    utm: {},
    clicks: [],          // DOM ids clicked (event.id)
    rageClicks: [],      // DOM ids rage-clicked
    requests: [],        // {method, url, status, durationMs}
    tracks: [],          // {name, properties}
    errors: [],          // recordError() calls
    pageErrors: [],      // unhandled errors
    attributes: {},      // setSessionAttributes()
    flags: {},           // server-evaluated values for this session's context
    tabDwellMs: {},      // time spent per tab
    durationMs: 0,
    ok: false,
    failure: null,
  };

  page.on('pageerror', (e) => signals.pageErrors.push(e.message));
  const started = new Map();
  page.on('request', (r) => started.set(r, Date.now()));
  page.on('requestfinished', async (r) => {
    const u = r.url();
    if (!u.includes('localhost:') || /\.(js|css|map|png|ico|json)$|hot-update|sockjs|\/ws$/.test(new URL(u).pathname)) return;
    const resp = await r.response().catch(() => null);
    const entry = { method: r.method(), url: u, status: resp?.status() ?? 0, durationMs: Date.now() - (started.get(r) || Date.now()) };
    signals.requests.push(entry);
    if (new URL(u).pathname === '/flags' && resp?.ok()) {
      signals.flags = await resp.json().catch(() => signals.flags);
    }
  });

  const speed = o.fast ? 0.25 : 1;
  const pause = (min, max) => page.waitForTimeout(rand(min, max) * speed);
  let current = 'load';
  let tab = 'dashboard';
  let tabSince = Date.now();
  const enterTab = (next) => {
    signals.tabDwellMs[tab] = (signals.tabDwellMs[tab] || 0) + (Date.now() - tabSince);
    tab = next;
    tabSince = Date.now();
  };

  // Dev servers can cover the page with an error overlay. Vite shows its
  // <vite-error-overlay> element for build and HMR errors (not for runtime
  // errors such as the ones the "erroring" journey throws on purpose); the
  // older Create React App setup showed #webpack-dev-server-client-overlay on
  // unhandled errors. Real users on a production build never see either, so
  // remove whichever is present before interacting. Does nothing if neither is.
  const dismissOverlay = () =>
    page
      .evaluate(() => {
        document.querySelectorAll('vite-error-overlay, #webpack-dev-server-client-overlay').forEach((el) => el.remove());
      })
      .catch(() => {});

  const step = {
    opts: o.opts || {},
    pause,
    /** Real-time wait that --fast does NOT shorten (for dwell-time signals). */
    dwell: (ms) => page.waitForTimeout(ms),
    maybe: (p) => Math.random() < p,
    async nav(tabId) {
      current = `nav-${tabId}`;
      await dismissOverlay();
      const el = page.getByTestId(`nav-${tabId}`);
      await el.scrollIntoViewIfNeeded().catch(() => {});
      await el.click({ timeout: 10000 });
      signals.clicks.push(`nav-${tabId}`);
      enterTab(tabId);
      await pause(300, 800);
    },
    async click(testId) {
      current = testId;
      await dismissOverlay();
      const el = page.getByTestId(testId);
      await el.scrollIntoViewIfNeeded().catch(() => {});
      await el.click({ timeout: 10000 });
      signals.clicks.push(testId);
    },
    async rageClick(testId, times) {
      current = testId;
      await dismissOverlay();
      const el = page.getByTestId(testId);
      await el.scrollIntoViewIfNeeded().catch(() => {});
      const box = await el.boundingBox();
      if (!box) throw new Error(`${testId} not visible for rage click`);
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      // Rage click = 5+ clicks within ~8px over 2s (LaunchDarkly defaults).
      for (let i = 0; i < times; i++) {
        await page.mouse.click(x + rand(-3, 3), y + rand(-3, 3));
        signals.clicks.push(testId);
        await page.waitForTimeout(rand(120, 260));
      }
      signals.rageClicks.push(testId);
    },
    async scroll() {
      await page.mouse.wheel(0, rand(200, 700)).catch(() => {});
      await pause(400, 1000);
    },
  };

  const url = new URL(o.url);
  signals.utm = { utm_source: 'traffic-gen', utm_medium: device.name, utm_campaign: journey.name };
  for (const [k, v] of Object.entries(signals.utm)) url.searchParams.set(k, v);

  const t0 = Date.now();
  try {
    await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
    await page.getByTestId('nav-dashboard').waitFor({ timeout: 30000 });

    const userSelect = page.getByTestId('demo-user-select');
    const locSelect = page.getByTestId('demo-location-select');
    const users = await userSelect.locator('option').evaluateAll((os) => os.map((x) => x.value));
    const locs = await locSelect.locator('option').evaluateAll((os) => os.map((x) => x.value));
    signals.persona = o.persona || pick(users);
    signals.location = o.location || pick(locs);
    if (!users.includes(signals.persona)) throw new Error(`persona ${signals.persona} not in app (${users.join(', ')})`);
    if (!locs.includes(signals.location)) throw new Error(`location ${signals.location} not in app (${locs.join(', ')})`);
    await userSelect.selectOption(signals.persona);
    await locSelect.selectOption(signals.location);
    // Context switch re-bootstraps flags and rebuilds the LD client.
    await page.getByTestId('nav-dashboard').waitFor({ timeout: 30000 });
    await page.waitForResponse((r) => new URL(r.url()).pathname === '/flags', { timeout: 5000 }).catch(() => {});
    await pause(1000, 2500);

    await journey.run(step);
    enterTab(tab);

    // Let the observability SDK flush the final replay chunk and spans.
    await page.waitForTimeout(o.fast ? 4000 : 6000);
    const mirrored = await page.evaluate(() => window.__ldDemoSignals || []).catch(() => []);
    for (const s of mirrored) {
      if (s.kind === 'track') signals.tracks.push({ name: s.name, properties: s.properties || {} });
      else if (s.kind === 'error') signals.errors.push(s.message);
      else if (s.kind === 'attributes') Object.assign(signals.attributes, s.attrs);
    }
    signals.ok = true;
  } catch (err) {
    signals.failure = `at ${current}: ${err.message.split('\n')[0]}`;
  } finally {
    signals.durationMs = Date.now() - t0;
    await context.close();
  }
  return signals;
}

module.exports = { runSession, DEVICE_PROFILES, findDevice, weighted, pick };
