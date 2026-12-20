import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validFrame } from '../src/demo-frame.mjs';

const [fixture] = JSON.parse(readFileSync('fixtures/cooperative.json'));
const now = fixture.now;
const frame = { simulated: true, timestamp: now, expiresAt: now + 2000, results: fixture.expected };

test('parked display accepts the fixture and clears future or expired data', () => {
  assert.ok(validFrame(frame, now));
  assert.ok(validFrame(frame, now + 1999));
  assert.ok(!validFrame(frame, now - 1));
  assert.ok(!validFrame(frame, now + 2000));
  for (const bad of [
    { simulated: false },
    { results: [] },
    { timestamp: String(now) },
    { results: [null] },
    { results: [...frame.results.slice(1), frame.results[1]] },
  ])
    assert.ok(!validFrame({ ...frame, ...bad }, now));
});
test('every displayed peer must have a valid identity, numeric values and matching expiry', () => {
  const valid = frame.results[0];
  const check = (fields) => validFrame({ ...frame, results: [{ ...valid, ...fields }] }, now);
  for (const bad of [
    { relation: 'unknown' },
    { relation: 'clear' },
    { vehicleId: 'sim-001' },
    { expiresAt: now + 1 },
    { distanceMeters: 12.5 },
    { closingSpeedKmh: '20' },
    { closingSpeedKmh: NaN },
  ])
    assert.ok(!check(bad));
  assert.ok(
    check({ relation: 'unknown', expiresAt: null, distanceMeters: null, closingSpeedKmh: null }),
  );
});
