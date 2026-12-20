import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { ROADS } from '../src/roads.mjs';
const live = process.argv.includes('--live');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  if (!live) await p.route('https://**/*', (route) => route.abort());
  await p.goto(
    process.argv.find((a) => a.startsWith('https://')) || pathToFileURL('dist/index.html').href,
  );
  const ready = () =>
    p.waitForFunction(
      () => document.querySelector('#refresh')?.textContent.includes('Refresh'),
      null,
      { timeout: 28000 },
    );
  let fixes = 0,
    links = 0;
  for (const road of ROADS) {
    if ((await p.locator('#corridor').inputValue()) !== road.id)
      await p.selectOption('#corridor', road.id);
    await ready();
    assert.ok((await p.innerText('#route')).includes(road.a));
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (!live) {
      assert.equal(await p.innerText('#value'), '—');
      assert.equal(await p.innerText('#status'), 'NO FRESH DATA');
      assert.ok(await p.isDisabled('#download'));
      continue;
    }
    if (await p.isDisabled('#download')) {
      console.log(road.id, await p.innerText('#issues'));
      continue;
    }
    const [download] = await Promise.all([p.waitForEvent('download'), p.click('#download')]);
    const d = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.equal(d.corridor, road.id);
    assert.equal(d.queueTail, null);
    assert.equal(d.evidence.source, 'direct-session');
    assert.equal(d.evidence.state, await p.getAttribute('#decision', 'data-state'));
    assert.equal(d.evidence.direction, 0);
    assert.equal(d.evidence.rapid + d.evidence.coarse, d.evidence.active);
    assert.doesNotMatch(JSON.stringify(d), /"(key|tracks|rejected|licensePlate)"/);
    assert.equal(await p.innerText('#value'), d.medianKph?.toFixed(1) ?? '—');
    assert.equal(await p.innerText('#fresh'), String(d.fixCount ?? '—'));
    assert.equal(await p.locator('#diagram circle').count(), d.fixCount ?? 0);
    if (d.fixCount) assert.ok(d.observedAt - d.newestFix <= 120 && d.newestFix <= d.observedAt);
    assert.doesNotMatch(JSON.stringify(d), /"(vehicle|latitude|longitude|observations)"/);
    console.log(
      road.id,
      d.fixCount,
      d.speedCount,
      d.medianKph,
      d.links.length,
      await p.innerText('#issues'),
    );
    fixes += d.fixCount ?? 0;
    links += d.links.length;
    await p.selectOption('#direction', '1');
    assert.equal(
      await p.locator('#table button').count(),
      Math.min(6, d.links.filter((v) => v.dir === 1).length),
    );
  }
  if (live) {
    assert.ok(fixes > 0 && links > 0, 'No live GPS or rolling speed evidence');
    await p.context().setOffline(true);
    await p.selectOption('#corridor', ROADS[0].id);
    await ready();
    assert.equal(await p.locator('#diagram circle').count(), 0);
    assert.ok(await p.isDisabled('#download'));
    assert.equal(await p.getAttribute('#decision', 'data-state'), 'unavailable');
    await p.context().setOffline(false);
    await p.waitForFunction(() => document.querySelector('#fresh').textContent !== '—', null, {
      timeout: 30000,
    });
    await p.setViewportSize({ width: 1280, height: 920 });
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errors, []);
  console.log('Dashboard checks passed');
} finally {
  await browser.close();
}
