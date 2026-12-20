import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage({ acceptDownloads: true });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(process.argv[2] ?? pathToFileURL('dist/index.html').href);
  await p.waitForFunction(() => document.querySelector('#active').textContent !== '—', null, {
    timeout: 150000,
  });
  async function check(dir) {
    await p.selectOption('#direction', String(dir));
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('#download')]);
    const batch = JSON.parse(await readFile(await file.path(), 'utf8')),
      e = batch.evidence;
    assert.equal(e.state, await p.getAttribute('#decision', 'data-state'));
    assert.equal(e.direction, dir);
    if (e.group && dir) assert.equal(e.group.dir, dir);
    assert.doesNotMatch(
      JSON.stringify(batch),
      /"(key|tracks|observations|vehicle|licensePlate|latitude|longitude|rejected)"/,
    );
    assert.equal(e.active, e.rapid + e.coarse);
    const waiting = ['waiting', 'unavailable', 'position-only'].includes(e.state);
    assert.equal(waiting ? '—' : String(e.active), await p.innerText('#active'));
    console.log(batch.observedAt, e);
  }
  await check(0);
  await check(1);
  await check(-1);
  await p.context().setOffline(true);
  await p.waitForFunction(() => document.querySelector('#download').disabled);
  assert.equal(await p.innerText('#active'), '—');
  await p.context().setOffline(false);
  await p.waitForFunction(() => document.querySelector('#fresh').textContent !== '—', null, {
    timeout: 30000,
  });
  assert.equal(await p.innerText('#active'), '—');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
