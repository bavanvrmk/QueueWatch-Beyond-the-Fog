import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
mkdirSync('.local', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage({ viewport: { width: 1260, height: 930 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(pathToFileURL('dist/india.html').href);
  await p.waitForFunction(() => document.querySelector('#road').options.length === 1331);
  for (const road of ['NH 44', 'SH 1', 'NE 4', 'Yamuna Expressway', '']) {
    await p.selectOption('#road', road);
    assert.equal(await p.innerText('#mapname'), road || 'India');
  }
  if (process.argv.includes('--live')) {
    await p.click('#read');
    await p.waitForFunction(() => !document.querySelector('#read').disabled);
    console.log(await p.innerText('#status'), await p.innerText('#age'));
  }
  await p.screenshot({ path: '.local/india-web.png', fullPage: true });
  await p.context().setOffline(true);
  await p.waitForFunction(() => document.querySelector('#status').innerText.includes('Offline'));
  await p.setViewportSize({ width: 360, height: 800 });
  await p.selectOption('#road', 'Nehru Outer Ring Road (Hyderabad)');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('India route selection, small screens and offline clearing passed');
} finally {
  await browser.close();
}
