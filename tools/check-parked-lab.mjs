import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { lab } from './parked-lab.mjs';
import { demoBatch } from '../src/cooperative-replay.mjs';
import { awareness } from '../src/cooperative.mjs';

const fixture = JSON.parse(readFileSync('fixtures/cooperative.json', 'utf8'))[0];
const trace = 'android/build/lab35.ndjson';
const jvm = process.argv.includes('--android');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const events = () =>
  existsSync(trace) ? readFileSync(trace, 'utf8').split(/\r?\n/).slice(0, -1).map(JSON.parse) : [];
async function waitFor(match, ms = 8000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (events().some(match)) return;
    await sleep(50);
  }
  throw Error('No matching Android event: ' + match);
}
mkdirSync('.local', { recursive: true });
const service = await lab({ port: 0, streamPort: jvm ? 4184 : 0 });
const browser = await chromium.launch(
  process.env.QW_CHROMIUM ? { executablePath: process.env.QW_CHROMIUM } : { channel: 'chrome' },
);
let gradle;
try {
  const page = await browser.newPage({ viewport: { width: 1240, height: 850 } });
  const errors = [],
    requests = [],
    responses = new Map();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (req) => requests.push(req.url()));
  page.on('response', async (response) => {
    if (response.url().includes('/tick/') && response.ok()) {
      const value = await response.json();
      responses.set(value.timestamp, { value, offset: Number(response.url().split('/').at(-1)) });
    }
  });
  await page.goto(service.origin);
  await page.evaluate(() => {
    window.paints = [];
    const table = document.querySelector('tbody');
    const observer = new MutationObserver(() => {
      const stamp = Number(table.dataset.stamp);
      if (!stamp) return;
      const record = () => {
        if (Number(table.dataset.stamp) === stamp)
          window.paints.push({
            stamp,
            ms: Date.now() - stamp,
            expiry: Number(table.dataset.expiry),
            rows: [...table.rows].map((row) => [
              row.cells[0].firstChild.textContent,
              row.querySelector('small').textContent,
              row.cells[1].textContent,
              row.cells[2].textContent,
            ]),
          });
      };
      // Capture the initial fixture before a throttled rendering loop can skip
      // the first 500 ms. The live loopback comparison still waits for paint.
      if (document.querySelector('#source').value === 'fixture') record();
      else requestAnimationFrame(() => requestAnimationFrame(record));
    });
    observer.observe(table, { childList: true });
  });
  const play = () => page.click('#play');
  const state = (text) =>
    page.waitForFunction((t) => document.querySelector('#state').textContent === t, text, {
      timeout: 6000,
    });
  const visible = async () => assert.match(await page.innerText('#badge'), /Simulation/i);
  await visible();
  await play();
  await state('Playing');
  await page.waitForFunction(() => window.paints.length > 0);
  const fixturePaint = await page.evaluate(() => window.paints[0]);
  const webRows = (results) =>
    results.map((r) => [
      r.relation,
      r.vehicleId,
      r.distanceMeters == null ? '—' : r.distanceMeters + ' m',
      r.closingSpeedKmh == null ? '—' : r.closingSpeedKmh + ' km/h',
    ]);
  assert.deepEqual(fixturePaint.rows, webRows(fixture.expected));
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false');
  await page.click('#sound');
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'true');
  await page.click('#fog');
  await page.screenshot({ path: '.local/lab-desktop.png', fullPage: true });
  assert.equal(await page.getAttribute('#fog', 'aria-pressed'), 'true');
  await play();
  await state('Paused');
  await page.click('#reset');
  assert.equal(await page.locator('tbody tr').count(), 0);
  assert.equal(await page.innerText('#time'), '0.0 s');
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (jvm) {
    mkdirSync('android/build', { recursive: true });
    writeFileSync(trace, '');
    gradle = spawn(
      process.platform === 'win32' ? 'cmd.exe' : 'gradle',
      [
        ...(process.platform === 'win32' ? ['/d', '/c', 'gradle'] : []),
        '--offline',
        '-p',
        'android',
        '--console',
        'plain',
        '-PlabTest=1',
        'testDebugUnitTest',
        '--tests',
        '*DemoPreviewTest.sharedLoopback',
      ],
      { stdio: 'inherit', windowsHide: true },
    );
    await waitFor((e) => e.ready === 0, 60000);
  }
  await page.selectOption('#source', 'api');
  await page.evaluate(() => {
    window.paints = [];
  });
  await play();
  await state('Playing');
  await visible();
  await page.waitForFunction(
    () => window.paints.some((v) => v.rows.some((r) => r[0] === 'unknown')),
    null,
    { timeout: 20000 },
  );
  await page.waitForFunction(() => document.querySelector('#count').textContent === '3 sent');
  assert.deepEqual(await page.locator('.stamp').allTextContents(), ['2.5 s', '5.0 s', '9.0 s']);
  assert.deepEqual(await page.locator('.history').allTextContents(), [
    'Cleared · Sent at 210 m · 130 km/h',
    'Active · Sent at 58 m · 30 km/h',
    'Active · Sent at 100 m · 20 km/h',
  ]);
  assert.equal(await page.locator('.rail i').count(), 3);
  await page.screenshot({ path: '.local/lab-mobile.png', fullPage: true });
  await play();
  await state('Expired');
  assert.equal(await page.locator('tbody tr').count(), 0);
  assert.equal(await page.locator('.cue.active').count(), 0);
  assert.equal(await page.locator('#toast').isVisible(), false);
  if (jvm) await waitFor((e) => e.expired);
  await visible();
  await play();
  await state('Playing');
  await page.context().setOffline(true);
  await state('Unavailable');
  assert.equal(await page.locator('tbody tr').count(), 0);
  assert.equal(await page.inputValue('#source'), 'api');
  if (jvm) {
    service.dropReaders();
    await waitFor((e) => e.lost === 0);
    await waitFor((e) => e.ready === 1);
  }
  await page.context().setOffline(false);
  await sleep(650);
  await page.click('#reset');
  assert.equal(await page.innerText('#count'), '0 sent');
  await play();
  await state('Playing');
  await page.waitForFunction(
    () => window.paints.at(-1).stamp === Number(document.querySelector('tbody').dataset.stamp),
  );
  await visible();
  const paints = await page.evaluate(() => window.paints);
  assert.ok(paints.length >= 18);
  if (jvm) await waitFor((e) => e.stamp === paints.at(-1).stamp);
  const android = jvm ? events().filter((e) => e.rows) : [];
  for (const paint of paints) {
    const { value, offset } = responses.get(paint.stamp);
    const expected =
      offset === 0
        ? fixture.expected
        : awareness(demoBatch(paint.stamp - offset, offset), paint.stamp);
    assert.deepEqual(paint.rows, webRows(expected));
    assert.equal(paint.expiry, paint.stamp + 2000);
    for (const row of value.results) {
      assert.equal(row.expiresAt, row.relation === 'unknown' ? null : paint.expiry);
    }
    assert.ok(paint.ms >= 0 && paint.ms < 2000);
    if (jvm) {
      const f = android.find((e) => e.stamp === paint.stamp);
      assert.ok(f, 'Missing shared tick ' + paint.stamp);
      assert.equal(f.expiry, paint.expiry);
      assert.deepEqual(
        f.ids,
        expected.map((r) => r.vehicleId),
      );
      assert.ok(f.ms >= 0 && f.ms < 2000);
      assert.deepEqual(
        f.rows,
        value.results.map((r) =>
          r.relation === 'unknown'
            ? 'Unknown'
            : r.relation +
              ' · ' +
              r.distanceMeters +
              ' m · ' +
              r.closingSpeedKmh.toFixed(1) +
              ' km/h',
        ),
      );
    }
  }
  // Pausing and resuming inside the 420 ms relay cooldown must not trigger a 429.
  const resumed = page.waitForResponse((r) => r.url().includes('/tick/'), { timeout: 5000 });
  await page.evaluate(() => {
    document.querySelector('#play').click();
    document.querySelector('#play').click();
  });
  assert.equal((await resumed).status(), 200);
  await state('Playing');
  assert.ok(requests.every((url) => url.startsWith(service.origin + '/')));
  assert.deepEqual(errors, []);
  // Actual local API outage, independent of the browser offline event.
  service.api.close();
  service.api.closeAllConnections();
  await state('Unavailable');
  assert.equal(await page.locator('tbody tr').count(), 0);
  assert.equal(await page.inputValue('#source'), 'api');
  if (jvm) {
    await waitFor((e) => e.unavailable);
    service.dropReaders();
    await waitFor((e) => e.lost === 1);
  }
  await page.context().setOffline(true);
  await state('Unavailable');
  await page.selectOption('#source', 'fixture');
  await play();
  await state('Playing');
  await visible();
  const stats = (a) => {
    a.sort((x, y) => x - y);
    return {
      samples: a.length,
      median: a[Math.ceil(a.length / 2) - 1],
      p95: a[Math.ceil(0.95 * a.length) - 1],
      max: a.at(-1),
    };
  };
  const report = {
    browserMs: stats(paints.map((p) => p.ms)),
    androidJvmMs: jvm
      ? stats(paints.map((p) => android.find((e) => e.stamp === p.stamp).ms))
      : null,
  };
  if (jvm)
    assert.equal(
      gradle.exitCode ?? (await new Promise((resolve) => gradle.once('exit', resolve))),
      0,
    );
  writeFileSync('.local/lab35-results.json', JSON.stringify(report, null, 2));
  console.log(
    'Forward fixture, shared API, unknown, expiry, disconnect, recovery and explicit replay passed',
    report,
  );
} finally {
  service.close();
  await browser.close();
}
