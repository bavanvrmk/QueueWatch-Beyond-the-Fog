import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDetector } from '../src/braking.mjs';
import { publish, summarize } from '../src/pilot.mjs';

test('phone motion cannot contribute to a bus speed drop', () => {
  const update = createDetector();
  const fix = { key: 'a', m: 100, dir: 1 };
  update('road', { time: 100, observations: [{ ...fix, at: 100, kph: 35 }] }, 100);
  const report = update(
    'road',
    {
      time: 110,
      observations: [{ ...fix, at: 110, kph: 5, source: 'phone' }],
    },
    110,
  );
  assert.equal(report.activeBuses, 0);
  assert.equal(report.exclusions.invalid, 1);
});

test('pilot exposes only aggregate direction and elapsed time counts', () => {
  const row = summarize({ time: 100, observations: [{ at: 99, dir: 1, kph: 18 }] }, 100);
  row.evidence = {
    until: 150,
    rapid: 0,
    coarse: 0,
    active: 0,
    screen: 'insufficient',
    intervals: { short: 1, coarse: 2, key: 'private' },
  };
  const safe = publish(row, 101);
  assert.deepEqual(safe.directionQuality, { forward: 1, reverse: 0, unknown: 0 });
  assert.deepEqual(safe.evidence.intervals, { short: 1, coarse: 2 });
  assert.deepEqual(publish(safe, 102), safe);
  assert.equal(publish(row, 150).evidence, undefined);
});
