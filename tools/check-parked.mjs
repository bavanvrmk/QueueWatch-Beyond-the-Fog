import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, permissions: [] });
  const errors = [],
    urls = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (req) => {
    if (req.resourceType() === 'fetch') urls.push(req.url());
  });
  const live = process.argv.includes('--live');
  if (!live) await p.route('https://**/*', (route) => route.abort());
  await p.goto(
    process.argv.find((x) => x.startsWith('https://')) ?? pathToFileURL('dist/pilot.html').href,
  );
  const done = () =>
    p.waitForFunction(
      () => !document.querySelector('#state').textContent.includes('Updating'),
      null,
      { timeout: 20000 },
    );
  await done();
  console.log(await p.innerText('.live'));
  if (live) assert.match(await p.innerText('#fix'), /^\d+$/);
  else assert.equal(await p.innerText('#speed'), '—');
  assert.equal(await p.innerText('#loc'), 'Untested');
  await p.click('#location');
  await p.waitForFunction(() => document.querySelector('#loc').textContent !== 'Checking…');
  assert.match(await p.innerText('#loc'), /denied|unavailable/i);
  await p.click('#motion');
  await p.waitForFunction(() => document.querySelector('#mov').textContent !== 'Checking…');
  console.log(await p.innerText('#loc'), await p.innerText('#mov'));
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.setViewportSize({ width: 1280, height: 960 });
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.context().setOffline(true);
  await p.waitForFunction(() =>
    document.querySelector('#availability').textContent.includes('Offline'),
  );
  assert.ok(await p.isEnabled('#motion'));
  assert.ok(await p.isEnabled('#location'));
  await p.waitForFunction(() => document.querySelector('#fix').textContent === '—');
  assert.equal(await p.innerText('#speed'), '—');
  assert.ok(
    urls.length &&
      urls.every((u) => u === 'https://maps.reclaim.city/tgsrtc/rt/vehicle_positions.json'),
  );
  assert.deepEqual(errors, []);
  console.log('Parked pilot browser checks passed');
} finally {
  await browser.close();
}
