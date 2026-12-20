// Ground truth comes from scenario chainage and speed, never the engine's projection.
import { awareness, createTracker, demoPosition } from '../src/cooperative.mjs';
import assert from 'node:assert/strict';
const seed = 310031,
  start = 1790000000000;
let state = seed;
function random() {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return state / 2 ** 32;
}
function row(id, m, dir, speed, t, lateral = 0) {
  const p = demoPosition(m, dir);
  const a = (p.heading * Math.PI) / 180;
  return {
    vehicleId: 'sim-' + String(id).padStart(3, '0'),
    ...p,
    latitude: p.latitude - (lateral * Math.sin(a)) / 111195,
    longitude:
      p.longitude + (lateral * Math.cos(a)) / (111195 * Math.cos((p.latitude * Math.PI) / 180)),
    accuracyMeters: 5,
    speedKmh: speed,
    timestamp: start + t,
    simulated: true,
  };
}
const kinds = [
  'clean',
  'noise',
  'drift',
  'brake',
  'accelerate',
  'delay',
  'parallel8',
  'parallel3',
  'parallel35',
  'contradiction',
  'spoof',
  'crossing',
];
const errors = {};
function scenario(kind, i) {
  const dir = random() < 0.5 ? -1 : 1;
  const origin = 1000 + random() * 11000;
  let gap = (30 + random() * 300) * (random() < 0.5 ? -1 : 1);
  let sign = random() < 0.25 ? -1 : 1;
  const ego = 40 + Math.floor(random() * 50);
  let speed = 30 + Math.floor(random() * 75);
  let delay = 50;
  if (kind.startsWith('parallel') || kind === 'spoof' || kind === 'contradiction') {
    gap = 150;
    sign = 1;
    speed = ego - 20;
  }
  if (kind === 'crossing') {
    sign = -1;
    gap = 10 + random() * 60;
    delay = 1500;
  }
  if (kind === 'delay') delay = i === 0 ? 50 : i === 1 ? 5000 : 50 + Math.floor(random() * 4951);
  const dv = kind === 'brake' ? -24 : kind === 'accelerate' ? 12 : 0;
  const tracker = createTracker();
  let result, batch;
  for (const t of [0, 500, 1000]) {
    const s = t / 1000;
    const drift = kind === 'drift' ? s * 10 : 0;
    const noise = () => (kind === 'noise' ? random() * 8 - 4 : 0);
    const lateral = kind.startsWith('parallel')
      ? Number(kind.slice(8))
      : kind === 'noise'
        ? random() * 6 - 3
        : 0;
    const observer = row(1, origin + (dir * ego * s) / 3.6 + noise(), dir, ego, t);
    const peer = row(
      2,
      origin + dir * (gap + (sign * (speed + (dv * s) / 2) * s) / 3.6 + drift + noise()),
      dir * sign,
      speed + dv * s,
      t,
      lateral,
    );
    batch = [observer, peer];
    if (kind === 'contradiction' && t === 1000) {
      switch (i % 4) {
        case 0:
          batch.push({ ...peer, speedKmh: 10 });
          break;
        case 1:
          peer.simulated = false;
          break;
        case 2:
          Object.assign(peer, demoPosition(origin + dir * 800, dir));
          break;
        case 3:
          peer.speedKmh = 1;
          break;
      }
    }
    result = tracker.update(batch, start + t + (t === 1000 ? delay : 50))[0];
  }
  const closing = ego - sign * (speed + dv);
  const endGap = gap + (sign * (speed + dv / 2)) / 3.6 - ego / 3.6;
  const arrivalGap = endGap - (closing * delay) / 3600;
  const eligible = !kind.startsWith('parallel') && !['spoof', 'contradiction'].includes(kind);
  const relation =
    sign < 0 ? (arrivalGap > 0 ? 'oncoming' : 'unknown') : arrivalGap > 0 ? 'ahead' : 'behind';
  const positive = eligible && relation !== 'unknown' && arrivalGap * closing > 0;
  const predicted = result?.closingSpeedKmh > 0;
  const classified = result && result.relation !== 'unknown';
  if (classified && eligible)
    (errors[kind] ??= []).push(Math.abs(result.distanceMeters - Math.abs(endGap)));
  // Distinguish objectively impossible jumps from forged but physically plausible reports.
  if (kind === 'contradiction' && (i % 4 !== 3 || speed - 1 > 22.6)) assert.ok(!classified);
  const raw = awareness(batch, start + 1000 + delay)[0];
  return {
    tp: +(positive && predicted),
    fp: +(!positive && predicted),
    fn: +(positive && !predicted),
    tn: +(!positive && !predicted),
    abstain: +!classified,
    wrongRelation: +!!(eligible && classified && result.relation !== relation),
    staleBatch: +!!(kind === 'crossing' && arrivalGap < 0 && raw?.relation === 'oncoming'),
    staleTrack: +!!(delay >= 2000 && classified),
  };
}
const results = {};
for (const [index, kind] of kinds.entries()) {
  const total = (results[kind] = {});
  for (let i = 0; i < (index < 4 ? 834 : 833); i++) {
    for (const [key, v] of Object.entries(scenario(kind, i))) total[key] = (total[key] ?? 0) + v;
  }
}
const totals = Object.fromEntries(
  Object.keys(results.clean).map((k) => [k, Object.values(results).reduce((n, r) => n + r[k], 0)]),
);
assert.equal(totals.tp + totals.fp + totals.fn + totals.tn, 10000);
console.log('Seed', seed);
console.table({ ...results, total: totals });
for (const [kind, values] of Object.entries(errors)) {
  values.sort((a, b) => a - b);
  console.log(
    kind,
    values.length,
    'distance MAE / p95 (m)',
    (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2),
    values[Math.ceil(0.95 * values.length) - 1].toFixed(2),
  );
}
const tracker = createTracker(),
  times = [];
const cpu = process.cpuUsage(),
  before = process.memoryUsage().heapUsed;
let count = 0;
for (let i = 0; i < 1000; i++) {
  const records = Array.from({ length: 100 }, (_, j) =>
    row(j + 1, 500 + j * 35 + i * 5, 1, 36, i * 500),
  );
  const begin = performance.now();
  const output = tracker.update(records, start + i * 500);
  times.push(performance.now() - begin);
  count += output.filter((r) => r.relation === 'ahead').length;
}
const usage = process.cpuUsage(cpu);
times.sort((a, b) => a - b);
console.log({
  peers: count,
  p50ms: times[499],
  p95ms: times[949],
  p99ms: times[989],
  cpuMs: (usage.user + usage.system) / 1000,
  heapChangeMiB: (process.memoryUsage().heapUsed - before) / 2 ** 20,
  peakProcessMiB: process.resourceUsage().maxRSS / 1024,
});
assert.equal(count, 99000);
assert.equal(totals.staleBatch + totals.staleTrack + totals.wrongRelation, 0);
assert.equal(results.parallel8.fp + results.parallel35.fp, 0);
assert.ok(results.clean.tp > 400 && results.clean.fp === 0);
assert.ok(results.contradiction.fp < 20);
