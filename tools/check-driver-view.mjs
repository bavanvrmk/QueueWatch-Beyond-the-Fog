import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const assets = 'android/src/main/assets/';
const { frames, cues } = JSON.parse(readFileSync(assets + 'parked-replay.json'));
const browser = await chromium.launch(
  process.env.QW_CHROMIUM ? { executablePath: process.env.QW_CHROMIUM } : { channel: 'chrome' },
);
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const html = readFileSync(assets + 'driver.html', 'utf8').replace('/*DRIVER_SCRIPT*/', () =>
    readFileSync(assets + 'driver.js', 'utf8'),
  );
  await page.setContent(html);
  const send = async (tick, fog = true, running = false, remaining = 2000) => {
    const slots = ['ahead', 'behind', 'oncoming'].map((relation) => {
      const row = frames[tick].filter((r) => r[1] === relation).sort((a, b) => a[2] - b[2])[0];
      if (!row) return null;
      const [id, , gap, closing] = row;
      const next = frames[tick + 1]?.find((r) => r[0] === id && r[1] === relation)?.[2] ?? gap;
      return {
        gap,
        closing,
        next,
        alert: cues.some(
          (c) => c.id === id && c.relation === relation && gap <= c.gap && closing >= c.closing,
        ),
      };
    });
    await page.evaluate((sample) => present(sample), {
      slots,
      fog,
      running,
      time: tick * 0.5,
      status: 'Offline replay',
      remaining,
    });
  };
  const pixels = () => page.evaluate(() => document.querySelector('canvas').toDataURL());
  await send(10);
  const normal = await pixels();
  if (process.env.QW_PREVIEW) await page.screenshot({ path: process.env.QW_PREVIEW });
  await send(10, false);
  assert.notEqual(await pixels(), normal);
  await send(10, true, true);
  await page.waitForTimeout(200);
  assert.notEqual(await pixels(), normal);
  for (let i = 0; i < frames.length; i++) await send(i);
  await send(10, true, false, 70);
  await page.waitForTimeout(180);
  assert.equal(await page.evaluate(() => state.slots.every((s) => s === null)), true);
  assert.deepEqual(errors, []);
  console.log('Driver canvas: all frames, animation, fog toggle and expiry passed');
} finally {
  await browser.close();
}
