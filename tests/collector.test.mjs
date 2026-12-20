import test from 'node:test';
import assert from 'node:assert/strict';
import { corridor, readGPS, snapshot } from '../src/traffic.mjs';
import { createCollector } from '../src/observe.mjs';
import { createDetector } from '../src/braking.mjs';
import { ROADS } from '../src/roads.mjs';

const line = corridor({
  xy: [
    [0, 0],
    [0, 0.02],
  ],
});
const feed = (entity, timestamp = 1000) => ({ header: { timestamp }, entity });
function row(id, timestamp, speed, bearing = 0, offset = 0) {
  return {
    id: 'transient',
    vehicle: {
      vehicle: { id },
      timestamp,
      position: { latitude: 0.01, longitude: offset / 111195, speed, bearing },
    },
  };
}

test('projection gates accept the inner boundary and exclude crossings in both directions', () => {
  const result = readGPS(
    line,
    feed([
      row('a', 999, 5, 40, 20),
      row('b', 999, 5, 40.1),
      row('c', 999, 5, 180, 55.01),
      row('d', 999, 5, 140),
      row('e', 999, 0, 90),
      row('f', 999, undefined),
      row('g', 999, undefined, 90),
    ]),
    1000,
  );
  assert.deepEqual(
    result.observations.map((o) => [o.dir, o.kph]),
    [
      [1, 18],
      [-1, 18],
      [0, 0],
      [1, null],
    ],
  );
  assert.deepEqual(result.reasons, { crossing: 2, offRoad: 1, missingSpeed: 1 });
});

test('source time and operator identity win over row order and entity id', () => {
  const rows = [
    row('a', 999, 2),
    row('a', 998, 4),
    row('a', 1001, 7),
    row('a', 999, 2),
    row('b', 999, 4),
    row('b', 999, 7),
    row(undefined, 999, 4),
    row('c', 879, 1),
    row('d', 880, 0),
    row('e', 998, 9),
    row('e', 999, 9, 0, 200),
  ];
  for (const entity of [rows, [...rows].reverse()]) {
    const { observations, reasons } = readGPS(line, feed(entity), 1000);
    assert.deepEqual(observations.map((o) => o.kph).sort(), [0, 7.2]);
    assert.equal(reasons.conflict, 1);
    assert.equal(reasons.missingIdentity, 1);
    assert.equal(reasons.stale, 1);
    assert.equal(reasons.future, 1);
  }
  for (const time of [879, 1001])
    assert.equal(readGPS(line, feed(rows, time), 1000).observations.length, 0);
});

test('shared network, bounded retries, independent context cadence and no stale fallback', async () => {
  let t = 1000,
    gps = 0,
    context = 0,
    offline = false;
  const bus = row('private-vehicle', t, 0);
  const [longitude, latitude] = ROADS[0].xy[0];
  Object.assign(bus.vehicle.position, { longitude, latitude });
  const poll = createCollector({
    now: () => t,
    request: async (url, { signal }) => {
      assert.ok(signal instanceof AbortSignal);
      if (url.includes('tgsrtc')) {
        gps++;
        if (offline) throw Error('private-vehicle');
        return { ok: true, json: async () => feed([bus], t) };
      }
      context++;
      return { ok: false, status: 503 };
    },
  });
  const ids = ['mumbai-road', 'medchal'];
  const update = createDetector();
  let report;
  const accept = (...args) => {
    if (args[0] === ids[0]) report = update(...args);
  };
  const results = await poll(ids, accept);
  assert.equal(gps, 1);
  assert.equal(context, 8);
  assert.equal(results[0].fixCount, 1);
  assert.equal(results[0].medianKph, 0);
  assert.equal(results[1].fixCount, 0);
  assert.equal(results[0].health.alerts.status, 'unavailable');
  assert.doesNotMatch(JSON.stringify(results), /private-vehicle|transient/);
  t++;
  await poll(ids, accept);
  assert.equal(report.exclusions.duplicate, 1);
  assert.equal(report.distinctBuses, 0);
  assert.equal(context, 8);
  offline = true;
  t += 119;
  const failed = await poll(ids, accept);
  assert.equal(gps, 4);
  assert.equal(context, 16);
  assert.equal(failed[0].fixCount, null);
  assert.equal(report.exclusions.outage, 1);
  assert.doesNotMatch(JSON.stringify(failed), /private-vehicle/);
});

test('a failed refresh clears prior links and a future source cannot age into eligibility', async () => {
  let t = 1000;
  const poll = createCollector({
    now: () => t,
    request: async (url) => {
      if (url.includes('/speeds') && t >= 1120) throw Error('offline');
      const body = url.includes('vehicle_positions')
        ? feed([], t)
        : {
            freshness: { ok: true, source_updated: url.includes('/alerts') ? 1010 : t },
            city: 'hyderabad',
            features: [],
            when: 'now',
            now_window_min: 60,
          };
      return { ok: true, json: async () => body };
    },
  });
  const read = async () => (await poll(['mumbai-road']))[0];
  assert.equal((await read()).updates.speeds, 1000);
  t = 1119;
  const cached = await read();
  assert.equal(cached.updates.speeds, 1000);
  assert.equal(cached.health.alerts.status, 'future');
  t++;
  const refreshed = await read();
  assert.equal(refreshed.updates.speeds, null);
  assert.equal(refreshed.health.speeds.status, 'unavailable');
  assert.equal(refreshed.updates.gps, t);
});

test('aligned outer-band fixes cannot enter snapshots or create or sustain drop votes', () => {
  const update = createDetector();
  function poll(t, speed, offset) {
    const gps = readGPS(line, feed([row('a', t, speed, 0, offset)], t), t, (id) => id);
    return { gps, data: snapshot(line, { gps }, t), report: update('road', gps, t) };
  }
  const outer = poll(100, 10, 54.99);
  assert.equal(outer.data.fixCount, 0);
  assert.equal(outer.data.medianKph, null);
  assert.equal(outer.gps.reasons.ambiguousOffset, 1);
  assert.equal(poll(110, 0, 0).report.activeBuses, 0);
  poll(120, 10, 0);
  assert.equal(poll(130, 1, 20.01).report.activeBuses, 0);
  poll(140, 10, 0);
  assert.equal(poll(150, 0, 0).report.activeBuses, 1);
  assert.equal(poll(160, 0, -30).report.activeBuses, 0);
});

test('a future GPS header remains unavailable even after the clock catches up', () => {
  const gps = readGPS(line, feed([row('a', 1000, 10)], 1001), 1000);
  assert.equal(snapshot(line, { gps }, 1002).fixCount, null);
});

test('direct aggregates distinguish position direction, unknown heading and absent sources', () => {
  const road = corridor(ROADS[0]);
  const gps = {
    time: 1000,
    observations: [
      { at: 995, dir: 1, kph: 12 },
      { at: 994, dir: -1, kph: null },
      { at: 996, dir: 0, kph: 0 },
      { at: 800, dir: 1, kph: 66 },
    ],
  };
  const batch = snapshot(road, { gps, speeds: { time: 900, segments: [] } }, 1000);
  assert.deepEqual(batch.directionQuality, { forward: 1, reverse: 1, unknown: 1 });
  assert.deepEqual(batch.sampleCounts, { gps: 3, speeds: 0, alerts: null });
  assert.deepEqual(batch.updates, { gps: 1000, speeds: 900, alerts: null });
  assert.equal(batch.newestFix, 996);
  assert.equal(batch.speedCount, 2);
  assert.equal(snapshot(road, { gps }, 1121).directionQuality, null);
});
