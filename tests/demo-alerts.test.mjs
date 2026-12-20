import test from 'node:test';
import assert from 'node:assert/strict';
import { alertTrack, cues } from '../src/demo-alerts.mjs';
import { demoBatch } from '../src/cooperative-replay.mjs';
import { awareness } from '../src/cooperative.mjs';

function frame(timestamp) {
  const results = awareness(demoBatch(0, timestamp), timestamp);
  return { timestamp, expiresAt: timestamp + 2000, results };
}
test('one local alert per crossing, all three clear before the end of the run', () => {
  const track = alertTrack(),
    events = [];
  let list;
  for (let t = 0; t <= 60000; t += 500) {
    list = track(frame(t), t, t);
    for (const a of list)
      if (a.fired) events.push([a.cue.id, a.event.offset, a.event.gap, a.event.closing]);
  }
  assert.deepEqual(events, [
    ['sim-004', 2500, 210, 130],
    ['sim-003', 5000, 58, 30],
    ['sim-002', 9000, 100, 20],
  ]);
  assert.ok(list.every((a) => !a.active && a.event));
});
for (const cue of cues)
  test(cue.title + ' requires fresh, matching evidence and both thresholds', () => {
    const peer = {
      vehicleId: cue.id,
      relation: cue.relation,
      distanceMeters: cue.gap,
      closingSpeedKmh: cue.closing,
      expiresAt: 2000,
    };
    const run = (change, now = 0, track = alertTrack()) =>
      track({ ...frame(0), results: [{ ...peer, ...change }] }, 0, now).find(
        (a) => a.cue.id === cue.id,
      );
    for (const change of [
      { distanceMeters: cue.gap + 1 },
      { closingSpeedKmh: cue.closing - 1 },
      { closingSpeedKmh: -20 },
      { distanceMeters: null },
      { relation: 'unknown' },
      { expiresAt: 2500 },
    ])
      assert.equal(run(change).fired, false);
    assert.equal(run({}, -1).active, false);
    assert.equal(run({}, 2000).active, false);
    const track = alertTrack();
    assert.ok(run({}, 0, track).fired);
    assert.equal(run({}, 50, track).fired, false);
    assert.ok(track(null, 100, 100).every((a) => !a.active));
    assert.equal(run({}, 200, track).fired, false);
    assert.ok(run({}).fired);
  });
