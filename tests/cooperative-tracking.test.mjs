import test from 'node:test';
import assert from 'node:assert/strict';
import { awareness, createTracker, demoPosition } from '../src/cooperative.mjs';
import { demoBatch, replay } from '../src/cooperative-replay.mjs';

const start = 1790000000000;
const batch = (t) => demoBatch(start, t);
const deliveries = (events) => events.filter((e) => e.type === 'delivery');

for (const direction of [1, -1]) {
  test('six moving vehicles, overtaking and passing in direction ' + direction, () => {
    const frames = deliveries(replay(start, Array(31).fill(0), direction));
    assert.equal(frames.length, 31);
    assert.deepEqual(
      frames[0].results.map((r) => r.relation),
      ['ahead', 'behind', 'oncoming', 'ahead', 'behind'],
    );
    assert.deepEqual(
      frames[2].results.map((r) => r.distanceMeters),
      [144, 92, 264, 406, 258],
    );
    assert.deepEqual(
      frames[2].results.map((r) => r.closingSpeedKmh),
      [20, 30, 130, -20, -30],
    );
    assert.equal(frames[16].results[2].relation, 'oncoming');
    assert.equal(frames[17].results[2].relation, 'unknown');
    assert.equal(frames[24].results[1].relation, 'unknown');
    assert.equal(frames[30].results[1].relation, 'ahead');
    assert.equal(frames[30].results[1].closingSpeedKmh, -30);
  });
}

test('confidence builds over distinct fixes, decays with latency and penalizes poor precision', () => {
  const tracker = createTracker();
  const first = tracker.update(batch(0), start);
  assert.equal(first[0].confidence, 25);
  first[0].confidence = 100;
  assert.equal(tracker.update(batch(0), start)[0].confidence, 25);
  assert.equal(tracker.update(batch(500), start + 500)[0].confidence, 50);
  assert.equal(tracker.update(batch(1000), start + 1000)[0].confidence, 75);
  assert.equal(tracker.read(start + 2000)[0].confidence, 37);
  const noisy = batch(2000);
  noisy[1].accuracyMeters = 10;
  const result = tracker.update(noisy, start + 2000);
  assert.ok(result[0].confidence < result[1].confidence);
  assert.deepEqual(tracker.read(start + 4000), []);
});

test('deterministic jitter, reordered delivery and expired packets never refresh older evidence', () => {
  const delays = [1200, 50, 100, 2500];
  const trace = replay(start, delays);
  assert.deepEqual(trace, replay(start, delays));
  const frames = deliveries(trace);
  assert.deepEqual(
    frames.map((f) => f.sentAt - start),
    [500, 1000, 0, 1500],
  );
  assert.equal(frames[2].results[0].expiresAt, start + 3000);
  assert.equal(frames[2].results[0].distanceMeters, 144);
  assert.deepEqual(frames[3].results, []);
});

test('packet loss expires all tracks and restoration starts at one observation', () => {
  const frames = replay(start, [0, 0, null, null, null, null, 0]);
  assert.deepEqual(frames.find((f) => f.now === start + 2500).results, []);
  assert.equal(deliveries(frames).at(-1).results[0].confidence, 25);
  assert.deepEqual(frames.at(-1).results, []);
});

test('disconnect clears the roster and blocks in-flight packets; clocks cannot rewind', () => {
  const tracker = createTracker();
  tracker.update(batch(0), start);
  tracker.disconnect(start + 750);
  assert.deepEqual(tracker.update(batch(500), start + 800), []);
  assert.equal(tracker.update(batch(1000).slice(0, 2), start + 1000).length, 1);
  assert.throws(() => tracker.read(start), RangeError);
  assert.throws(() => replay(start, [-1]), RangeError);
});

test('teleports and duplicate IDs invalidate only affected tracks', () => {
  const tracker = createTracker();
  tracker.update(batch(0), start);
  const bad = batch(500);
  Object.assign(bad[1], demoPosition(4400, 1));
  bad.push(bad[2]);
  const results = tracker.update(bad, start + 500);
  assert.deepEqual(
    results.map((r) => r.confidence),
    [0, 0, 50, 50, 50],
  );
  assert.equal(results[0].distanceMeters, null);
  assert.equal(tracker.update(batch(1000), start + 1000)[0].confidence, 25);
});

test('delay can invalidate ordering before expiry and malformed snapshots clear evidence', () => {
  const tracker = createTracker();
  const near = batch(0);
  Object.assign(near[3], demoPosition(3040, -1));
  assert.equal(tracker.update(near, start)[2].relation, 'oncoming');
  assert.equal(tracker.read(start + 1000)[2].relation, 'unknown');
  assert.deepEqual(tracker.update(batch(2000), start + 1100), []);
  const mixed = batch(1500);
  mixed[0].timestamp--;
  assert.deepEqual(tracker.update(mixed, start + 1500), []);
});

test('zero score never accompanies a usable estimate', () => {
  const tracker = createTracker();
  tracker.update(batch(0), start);
  const [result] = tracker.read(start + 1999);
  assert.equal(result.confidence, 0);
  assert.equal(result.relation, 'unknown');
  assert.equal(result.distanceMeters, null);
});

test('batch and tracker both withhold an oncoming peer after a delayed crossing', () => {
  const records = batch(0);
  Object.assign(records[3], demoPosition(3040, -1));
  assert.equal(awareness(records, start)[2].relation, 'oncoming');
  assert.equal(awareness(records, start + 1500)[2].relation, 'unknown');
  assert.equal(createTracker().update(records, start + 1500)[2].relation, 'unknown');
});

test('position outside reported error and impossible speed change cannot issue a cue', () => {
  const records = batch(0);
  records[1].latitude += 8 / 111195;
  assert.equal(awareness(records, start)[0].relation, 'unknown');
  const tracker = createTracker();
  tracker.update(batch(0), start);
  const next = batch(500);
  next[1].speedKmh = 1;
  assert.equal(tracker.update(next, start + 500)[0].confidence, 0);
});

test('100 total rows are supported and oversized snapshots clear the tracker', () => {
  const tracker = createTracker();
  const rows = Array.from({ length: 100 }, (_, i) => ({
    ...batch(0)[0],
    ...demoPosition(3000 + i * 30, 1),
    vehicleId: 'sim-' + String(i + 1).padStart(3, '0'),
  }));
  assert.equal(awareness(rows, start).filter((r) => r.relation === 'ahead').length, 99);
  assert.equal(tracker.update(rows, start).length, 99);
  assert.deepEqual(tracker.update([...rows, rows[0]], start), []);
});
