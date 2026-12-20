import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, compare, TTL } from '../src/engine.mjs';
import { scenario, STEPS } from './scenarios.mjs';

function batch(speeds, overrides = {}) {
  const rows = speeds.map((kph, i) => ({ road: 'A', lane: 'east', m: 100 * i, kph, at: 10 }));
  return { road: 'A', lane: 'east', now: 10, incident: speeds.length * 100, rows, ...overrides };
}
test('the growing queue reaches 1.8 km after four minutes', () => {
  const sequence = Array.from(
    { length: STEPS + 1 },
    (_, i) => estimate(scenario('growth', i)).extent,
  );
  assert.deepEqual(sequence, [600, 700, 900, 1000, 1200, 1300, 1500, 1600, 1800]);
});
test('signed movement is a sampled boundary change', () => {
  assert.deepEqual(compare(scenario('growth', 3), scenario('growth', 4)), {
    shift: 200,
    seconds: 30,
    upstreamKph: 24,
  });
  assert.equal(compare(scenario('growth', 4), scenario('growth', 3)), null);
  assert.equal(compare(scenario(), scenario('growth', 4)), null);
});
test('westbound chainage runs in reverse', () => {
  const west = batch([0, 0, 37, 40], { incident: 0, lane: 'west' });
  west.rows.forEach((r) => (r.lane = 'west'));
  assert.equal(estimate(west).tail, 200);
  const later = structuredClone(west);
  later.rows[2].kph = 2;
  later.rows.forEach((r) => (r.at = 40));
  later.now = 40;
  assert.equal(compare(west, later).shift, 100);
});
test('opposite traffic cannot create an eastbound boundary', () => {
  const r = estimate(scenario('opposite', 2));
  assert.equal(r.tail, null);
  assert.equal(r.counts.other, 38);
});
test('a disconnected slow cell does not extend the queue', () => {
  assert.equal(estimate(batch([5, 66, 2, 0])).extent, 200);
});
test('adjacent road IDs cannot corroborate a boundary', () => {
  const b = batch([50, 10, 10]);
  b.rows[1].road = 'B';
  assert.equal(estimate(b).reason, 'insufficient');
});
test('an unknown upstream segment preserves a lower bound', () => {
  const r = estimate(scenario('gap', 4));
  assert.equal(r.tail, null);
  assert.equal(r.observedSlow, 1200);
  assert.equal(r.reason, 'gap');
});
test('thresholds are inclusive and uncertain transitions abstain', () => {
  assert.equal(estimate(batch([35, 15, 15])).tail, 100);
  assert.equal(estimate(batch([34, 15, 15])).reason, 'transition');
  assert.equal(estimate(batch([35, 16, 15])).tail, null);
  assert.equal(estimate(batch([0, 0])).reason, 'gap');
});
test('readings expire after the TTL, not at it', () => {
  assert.equal(estimate(batch([35, 0, 0], { now: 10 + TTL })).extent, 200);
  const r = estimate(batch([35, 0, 0], { now: 11 + TTL }));
  assert.equal(r.tail, null);
  assert.equal(r.counts.stale, 3);
  assert.equal(compare(scenario('outage', 5), scenario('outage', 6)), null);
});
test('future readings and malformed data are excluded', () => {
  const b = batch([45, 0, 0]);
  b.rows[1].at = 11;
  b.rows.push(null, ...[-1, 201, NaN, Infinity, '10', null].map((kph) => ({ ...b.rows[0], kph })));
  const r = estimate(b);
  assert.equal(r.tail, null);
  assert.equal(r.counts.invalid, 7);
  assert.equal(r.counts.future, 1);
});
test('duplicates never increase support', () => {
  const b = batch([65, 5]);
  b.rows.push(b.rows[1]);
  assert.equal(estimate(b).tail, null);
});
test('conflicting reports at a shared timestamp block the estimate in either order', () => {
  const b = batch([50, 5, 2]);
  b.rows.push({ ...b.rows[0], kph: 1 });
  assert.equal(estimate(b).reason, 'gap');
  const expected = estimate(b);
  b.rows.reverse();
  assert.deepEqual(estimate(b), expected);
});
test('latest valid observation wins regardless of order', () => {
  const b = batch([50, 5, 2]);
  b.rows.push({ ...b.rows[0], at: 9, kph: 2 });
  const expected = estimate(b);
  assert.equal(expected.extent, 200);
  b.rows.reverse();
  assert.deepEqual(estimate(b), expected);
});
test('rejects invalid envelopes and oversized batches', () => {
  for (const bad of [
    null,
    {},
    batch([], { now: -1 }),
    batch([], { lane: 'x' }),
    batch([], { road: 'a b' }),
    batch([], { incident: 23 }),
    batch([], { rows: Array(4097) }),
  ])
    assert.throws(() => estimate(bad), TypeError);
});
test('row order and resubmission cannot move the tail across all frames', () => {
  for (let i = 0; i <= STEPS; i++) {
    const b = scenario('growth', i),
      baseline = estimate(b);
    b.rows = [...b.rows.reverse(), ...b.rows];
    assert.equal(estimate(b).tail, baseline.tail);
  }
});
