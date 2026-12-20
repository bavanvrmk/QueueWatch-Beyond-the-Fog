import { screenEvidence } from '../src/groups.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slots, screenDrops } from '../aws/worker.mjs';
import { publish, epoch, pilotRoad } from '../src/pilot.mjs';
test('delayed batches respect a strict UTC end', () => {
  const t = epoch();
  assert.deepEqual(
    slots(t, t + 60).map((j) => j.delay),
    [0, 15, 30, 45],
  );
  assert.deepEqual(
    slots(t, t + 30).map((j) => j.delay),
    [0, 15],
  );
  assert.deepEqual(slots(t, t), []);
  assert.deepEqual(slots(t, NaN), []);
});
test('previously measured NH 65 pair is ambiguous near controls', () => {
  const events = [
    [1797691904, 1797691974, 7180, 7482],
    [1797691915, 1797691975, 6942, 7364],
  ].map(([start, end, origin, m]) => ({ heading: 1, at: end, drop: { start, end, origin, m } }));
  assert.equal(screenDrops(events, []), 'near-control');
  const { group } = screenEvidence(events, [], 'mumbai-road');
  assert.deepEqual([group.start, group.end, group.dir, group.count], [7364, 7482, 1, 2]);
  assert.deepEqual([group.rapid, group.coarse, group.duration], [0, 2, 1]);
  assert.ok(group.signal && group.stop);
  assert.equal(screenDrops(events.slice(1), []), 'insufficient');
});
test('public evidence expires independently and private fields stay private', () => {
  const t = epoch();
  const evidence = {
    until: t + 5,
    rapid: 0,
    coarse: 0,
    active: 0,
    screen: 'insufficient',
    key: 'private',
  };
  const empty = {
    corridor: pilotRoad.id,
    observedAt: t,
    sourceAt: t,
    expiresAt: t + 60,
    newestFix: null,
    fixCount: 0,
    speedCount: 0,
    medianKph: null,
    evidence,
  };
  assert.equal(publish(empty, t).evidence.screen, 'insufficient');
  assert.equal(publish(empty, t).evidence.key, undefined);
  assert.equal(publish(empty, t + 5).evidence, undefined);
  assert.equal(
    publish({ ...empty, evidence: { ...evidence, screen: 'unknown' } }, t).evidence,
    undefined,
  );
});
