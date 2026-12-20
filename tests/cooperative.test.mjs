import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { awareness, demoPosition } from '../src/cooperative.mjs';

const scenarios = JSON.parse(
  readFileSync(new URL('../fixtures/cooperative.json', import.meta.url)),
);
const {
  records: [self, peer],
  now,
  expected,
} = scenarios[0];
const unknown = scenarios[2].expected;
for (const s of scenarios)
  test('simulated NH 65 ' + s.name, () => {
    assert.deepEqual(awareness(s.records, s.now), s.expected);
  });

test('only synthetic records with valid fields and a common clock are eligible', () => {
  for (const bad of [
    { simulated: false },
    { simulated: 1 },
    { latitude: NaN },
    { longitude: 0 },
    { heading: 360 },
    { heading: -1 },
    { heading: (peer.heading + 90) % 360 },
    { accuracyMeters: 11 },
    { accuracyMeters: -1 },
    { speedKmh: 0 },
    { speedKmh: 161 },
    { speedKmh: '50' },
    { timestamp: now + 1 },
    { timestamp: now - 1 },
    { timestamp: now - 2000 },
  ]) {
    assert.deepEqual(awareness([self, { ...peer, ...bad }], now), unknown, JSON.stringify(bad));
    assert.deepEqual(awareness([{ ...self, ...bad }, peer], now), unknown);
  }
});
test('duplicates cannot substitute a conflicting fix for either party', () => {
  for (const batch of [
    [self, peer, peer],
    [peer, self, self],
    [peer],
    [self, peer, { ...peer, simulated: false }],
  ]) {
    assert.deepEqual(awareness(batch, now), unknown);
  }
  assert.deepEqual(awareness([self, null, { ...peer, vehicleId: 'real' }], now), []);
  assert.deepEqual(awareness(Array(101).fill(peer), now), []);
  assert.deepEqual(awareness([self, peer], NaN), []);
});
test('near ties, passed opposing traffic and ambiguous headings abstain', () => {
  for (const point of [
    demoPosition(3010, 1),
    demoPosition(2900, -1),
    { ...demoPosition(3150, 1), heading: (peer.heading + 45) % 360 },
  ]) {
    assert.deepEqual(awareness([self, { ...peer, ...point }], now), unknown);
  }
  assert.throws(() => demoPosition(-1, 1), RangeError);
  assert.throws(() => demoPosition(3000, 0), RangeError);
});
test('expiry, loss and fresh restoration do not carry over old results', () => {
  assert.deepEqual(awareness([peer, self], now + 1999), [expected[0]]);
  assert.deepEqual(awareness([], now + 2000), []);
  assert.deepEqual(awareness([self, peer], now + 2000), unknown);
  const restored = [self, peer].map((r) => ({ ...r, timestamp: now + 3000 }));
  assert.deepEqual(awareness(restored, now + 3000), [{ ...expected[0], expiresAt: now + 5000 }]);
});
test('distance follows curves and equal speeds have zero closing rate', () => {
  const [result] = awareness(
    [self, { ...peer, ...demoPosition(10000, 1), speedKmh: self.speedKmh }],
    now,
  );
  assert.equal(result.distanceMeters, 7000);
  assert.equal(result.closingSpeedKmh, 0);
});

test('a heading accepted on the closest edge can conflict with a nearby bend', () => {
  const point = demoPosition(1225, 1);
  const batch = [self, { ...peer, ...point }];
  assert.equal(awareness(batch, now)[0].relation, 'behind');
  // The nearest tangent is within tolerance but another plausible tangent is not.
  assert.deepEqual(
    awareness([self, { ...peer, ...point, heading: point.heading + 20 }], now),
    unknown,
  );
});

test('handoff v1 pins the exact fixture bytes and result contract from PR #36', async () => {
  const { createHash } = await import('node:crypto');
  const bytes = readFileSync(new URL('../fixtures/cooperative.json', import.meta.url));
  assert.equal(
    createHash('sha256').update(bytes).digest('hex'),
    '9346588ce9e53b90a97f18421b675c6996feea5c1ecef737e72f973fb898ebcc',
  );
  for (const scenario of scenarios) {
    assert.ok(scenario.records.every((r) => r.simulated === true));
    for (const r of awareness(scenario.records, scenario.now)) {
      assert.deepEqual(Object.keys(r).sort(), [
        'closingSpeedKmh',
        'distanceMeters',
        'expiresAt',
        'relation',
        'vehicleId',
      ]);
      if (r.relation === 'unknown') {
        assert.deepEqual([r.distanceMeters, r.closingSpeedKmh, r.expiresAt], [null, null, null]);
      }
    }
  }
});
