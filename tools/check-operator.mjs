// Local-only transport checks. All HTTP requests are fulfilled or aborted here.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { snapshotFixture, observed } from '../tests/operator-fixture.mjs';

const url = 'https://operator.invalid/';
const api = 'https://snapshot.invalid/v1/corridors/mumbai-road';
const built = await readFile('dist/index.html', 'utf8');
const html = built.replace(/const endpoint="[^"]*";/, 'const endpoint="' + api + '";');
assert.ok(html.includes(api));
const browser = await chromium.launch(
  process.env.QW_CHROMIUM ? { executablePath: process.env.QW_CHROMIUM } : { channel: 'chrome' },
);
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const errors = [],
    other = [];
  p.on('pageerror', (e) => errors.push(e.message));
  let payload = snapshotFixture(),
    status = 200,
    requests = 0;
  payload.evidence.directions[0].group.key = 'private';
  await p.route('**/*', (route) => {
    const u = route.request().url();
    if (u === url) return route.fulfill({ contentType: 'text/html', body: html });
    if (u === api) {
      requests++;
      return route.fulfill({
        status,
        json: payload,
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    }
    other.push(u);
    return route.abort();
  });
  await p.clock.install({ time: new Date((observed - 2) * 1000) });
  await p.clock.pauseAt(new Date(observed * 1000));
  const read = (id) => p.locator('#' + id).innerText();
  const waitState = (state) =>
    p.waitForSelector('#decision[data-state="' + state + '"]', { timeout: 5000 });
  const disabled = () => p.isDisabled('#download');
  await p.goto(url);
  await waitState('near-control');
  assert.equal(await p.inputValue('#mode'), 'aws');
  assert.match(await read('reason'), /stop and a signal/);
  assert.match(await read('group'), /7\.36–7\.48 km.*IST/);
  assert.equal(await read('coarse'), '2');
  assert.match(await read('poll'), /1 coarse/);
  assert.equal(await p.locator('#diagram circle').count(), 0);
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.focus('#direction');
  // Native macOS selects open a popup on ArrowDown. Type ahead to the first Toward option.
  await p.keyboard.press('t');
  assert.equal(await p.inputValue('#direction'), '1');
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#download')]);
  const batch = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(batch.source, 'aws-snapshot');
  assert.equal(batch.selection.direction, 1);
  assert.equal(batch.selection.active, Number(await read('active')));
  assert.equal(batch.selection.state, await p.getAttribute('#decision', 'data-state'));
  assert.doesNotMatch(JSON.stringify(batch), /private|vehicle|coordinates|tracks/i);
  await p.selectOption('#direction', '-1');
  await waitState('insufficient');
  assert.equal(await read('group'), '');
  await p.selectOption('#direction', '0');
  await p.clock.fastForward(10000);
  await waitState('no-history');
  assert.equal(await read('coarse'), '—');
  assert.equal(await read('group'), '');
  assert.equal(await read('fresh'), '2');
  await p.clock.fastForward(50000);
  await waitState('unavailable');
  assert.ok(await disabled());
  assert.equal(await read('fresh'), '—');
  await p.selectOption('#corridor', 'delhi');
  assert.match(await read('issues'), /NH 65 only/);
  assert.ok(await disabled());
  assert.equal(other.length, 0);

  const t = observed + 60;
  payload = {
    ...snapshotFixture(),
    observedAt: t,
    sourceAt: t,
    newestFix: t,
    expiresAt: t + 60,
    evidence: undefined,
  };
  await p.selectOption('#corridor', 'mumbai-road');
  await waitState('no-history');
  await p.context().setOffline(true);
  await waitState('unavailable');
  assert.ok(await disabled());
  status = 503;
  await p.context().setOffline(false);
  await p.waitForFunction(() => document.querySelector('#issues').textContent.includes('503'));
  assert.ok(await disabled());
  assert.equal(other.length, 0);
  status = 200;
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.reload();
  await waitState('no-history');
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.selectOption('#mode', 'direct');
  await waitState('unavailable');
  assert.equal(await read('fresh'), '—');
  assert.equal(await read('group'), '');
  assert.ok(await disabled());
  await p.selectOption('#mode', 'aws');
  await waitState('no-history');
  assert.equal(await read('fresh'), '2');
  assert.ok(requests >= 5);
  assert.deepEqual(errors, []);
  console.log(
    'Operator snapshot, keyboard, layout, export, expiry, source isolation and recovery passed locally',
  );
} finally {
  await browser.close();
}
