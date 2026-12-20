import { roadFigure } from './road-figure.mjs';
// Local captioned demo. External reads are limited to the public TGSRTC feed.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { observed, snapshotFixture } from '../tests/operator-fixture.mjs';
import assert from 'node:assert/strict';
const dir = '.local/film';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const list = [];
try {
  const p = await browser.newPage({ viewport: { width: 860, height: 1050 } });
  const stage = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  async function frame(section, title, text, detail, seconds = 9) {
    const i = list.length + 1;
    const data = Buffer.isBuffer(detail)
      ? '<img src="data:image/png;base64,' + detail.toString('base64') + '">'
      : detail;
    await stage.setContent(`<style>
 body{margin:0;background:#092730;color:#e9faf7;font-family:Arial;padding:65px 84px}
 header,footer{display:flex;justify-content:space-between;align-items:center;font:600 22px Arial;color:#a1c5cc;letter-spacing:2px}
 header b{color:#67edd4}main{height:685px;display:grid;grid-template-columns:550px 1fr;align-items:center;gap:58px}
 h1{font:700 68px/1.06 Arial;letter-spacing:-2px;margin:0 0 33px}p{font:30px/1.4 Arial;color:#b7d4d9}
 aside{display:flex;align-items:center;justify-content:center;flex-direction:column;background:#103943;border-radius:26px;min-height:420px;font:34px/1.6 Arial}
 aside b{font-size:70px;color:#70efd6}aside small{color:#b7d4d9}img{max-width:824px;max-height:640px;border-radius:12px}
 footer{border-top:2px solid #39616a;padding-top:28px;font-size:18px}i{color:#ffc969;font-style:normal}
 </style><header><b>QUEUEWATCH &nbsp; / &nbsp; BEYOND THE FOG</b> ${section}</header>
 <main><div><h1>${title}</h1><p>${text}</p></div><aside>${data}</aside></main>
 <footer>EXPERIMENTAL &nbsp; / &nbsp; PARKED REVIEW ONLY <i>${String(i).padStart(2, '0')} &nbsp; ━━━━━ &nbsp; 11</i></footer>`);
    await stage.waitForFunction(() => [...document.images].every((i) => i.naturalWidth > 0));
    await stage.screenshot({ path: dir + '/' + i + '.png' });
    list.push("file '" + i + ".png'\nduration " + seconds);
  }
  await frame(
    'WINTERHACKS &nbsp; / &nbsp; INDIA',
    'Two buses slow down. Why?',
    'In winter fog, a sudden slowdown can be hard to interpret. Even two buses slowing together could simply be approaching a signal.',
    '<small>NH 65 &nbsp; / &nbsp; HYDERABAD</small><b>37 → 4</b><small>km/h over 70 seconds</small><b>29 → 9</b><small>km/h over 60 seconds</small>',
  );
  await p.route('https://**/*', (r) =>
    r.request().url() === 'https://maps.reclaim.city/tgsrtc/rt/vehicle_positions.json'
      ? r.continue()
      : r.abort(),
  );
  await p.goto(pathToFileURL('dist/pilot.html').href);
  await p.waitForFunction(() => /^\d+$/.test(document.querySelector('#fix').innerText), null, {
    timeout: 20000,
  });
  const date = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  await frame(
    'PUBLIC FEED &nbsp; / &nbsp; ' + date + ' IST',
    'Start with the latest fixes.',
    'This capture shows the TGSRTC feed via reclaim.city. The median includes stops. A missing speed stays unknown.',
    await p.locator('.live').screenshot(),
  );
  await p.click('#location');
  await p.waitForFunction(() =>
    /denied|unavailable/i.test(document.querySelector('#loc').innerText),
  );
  await frame(
    'PARKED CHECK &nbsp; / &nbsp; DESKTOP',
    'The device can say no.',
    'This browser denied location. Device checks stay separate from bus reports. A separate Android 16 test verified the camera, two offline voices and a private withdrawal.',
    await p.locator('section').last().screenshot(),
  );
  const q = await browser.newPage({ viewport: { width: 850, height: 1000 } });
  const api = 'https://snapshot.invalid/v1/corridors/mumbai-road';
  const html = readFileSync('dist/index.html', 'utf8').replace(
    /const endpoint="[^"]*";/,
    'const endpoint="' + api + '";',
  );
  await q.route('**/*', (r) =>
    r.request().url() === 'https://operator.invalid/'
      ? r.fulfill({ contentType: 'text/html', body: html })
      : r.request().url() === api
        ? r.fulfill({ json: snapshotFixture(), headers: { 'Access-Control-Allow-Origin': '*' } })
        : r.abort(),
  );
  await q.clock.install({ time: new Date((observed - 2) * 1000) });
  await q.clock.pauseAt(new Date(observed * 1000));
  await q.goto('https://operator.invalid/');
  await q.waitForSelector('[data-state="near-control"]');
  await frame(
    '19 DEC 2026 &nbsp; / &nbsp; LOCAL REPLAY',
    'A stop and a signal overlap.',
    'The drops took 70 and 60 seconds. Both are coarse observations. We replayed them through a local snapshot test.',
    await q.locator('.evidence').screenshot(),
    12,
  );
  await q.context().setOffline(true);
  await q.waitForSelector('#decision[data-state="unavailable"]');
  assert.ok(await q.isDisabled('#download'));
  await frame(
    'LOCAL OUTAGE TEST',
    'Disconnect the dashboard.',
    'The last group disappears and exports stop. Silence from the network tells us nothing about the road.',
    await q.locator('.evidence').screenshot(),
  );
  await frame(
    'ARCHIVED AWS PILOT &nbsp; / &nbsp; 19 DEC 2026',
    'Eight updates in Mumbai.',
    'EventBridge scheduled polls through SQS. Lambda processed fresh observations. DynamoDB held results for API Gateway. The pilot has ended.',
    '<small>API SAMPLES &nbsp; / &nbsp; IST</small><b>6 → 15 → 10 → 6</b>reports with speed per sample<small>21:58:18 – 21:59:07</small><br><small>Source &nbsp; / &nbsp; docs/AWS-PILOT.md</small>',
    11,
  );
  await frame(
    'INDIA &nbsp; / &nbsp; OFFLINE MATCHING',
    'Which highway is this?',
    'The Android app checks two recent fixes against local road geometry. The two maps contain 1,330 distinct route labels. Traffic coverage is much narrower.',
    await roadFigure(browser),
    10,
  );
  await frame(
    'ANDROID 16 &nbsp; / &nbsp; 20 DEC 2026',
    'A real bus on NH 44.',
    'The phone lacked an accurate highway fix. We opened a separate preview toward Medchal. This reading describes one bus. The new national build still needs a phone test.',
    '<img style="width:540px;height:520px;object-fit:cover;object-position:top" src="data:image/png;base64,' +
      readFileSync('docs/media/medchal-preview.png').toString('base64') +
      '">',
    11,
  );
  await frame(
    'AMAZON LOCATION &nbsp; / &nbsp; 19:18 IST · 20 DEC 2026',
    'Check a car route.',
    'We asked Amazon Location for a trip from Kompally toward Medchal. The departure estimate exceeded the best case by 6 min 49 s. It cannot confirm a queue.',
    '<small>CalculateRoutes · ap-south-1 · NH 44</small><b>24 min 45 s</b>departure estimate · 13.713 km<small>Best case &nbsp; 17 min 56 s</small><br><small>DepartNow · UseTrafficData · Core</small>',
    12,
  );
  await frame(
    'POLICE REPORTS &nbsp; / &nbsp; 19:21 IST · 20 DEC 2026',
    'Check the source clock.',
    'The Android parser checked seven public feeds on a computer. Delhi and Mumbai missed the freshness cutoff. A nearby report could describe another road.',
    '<small>reclaim.city · police feeds</small><b>5 of 7</b>updated within 30 minutes<small>28 active report points</small><small>9 near indexed sections in the sample</small>',
    10,
  );
  await frame(
    'FIELD REVIEW &nbsp; / &nbsp; 19 DEC 2026',
    'One usable comparison.',
    'Two late runs covered five corridors. No confirmed queue or independent negative was available. Precision and recall remain unknown.',
    '<b>135</b>corridor observations<small>27 rounds × 5 roads</small><br><small>No vehicle control or visibility estimate</small><small style="font-size:23px">github.com/bavanvrmk/QueueWatch-Beyond-the-Fog</small>',
    10,
  );
} finally {
  await browser.close();
}
writeFileSync(dir + '/frames.txt', list.join('\n') + "\nfile '11.png'\n");
execFileSync('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-f',
  'concat',
  '-i',
  dir + '/frames.txt',
  '-t',
  '112',
  '-vf',
  'fps=24,format=yuv420p',
  '-c:v',
  'libx264',
  '-crf',
  '18',
  '-movflags',
  '+faststart',
  dir + '/QueueWatch.mp4',
]);
