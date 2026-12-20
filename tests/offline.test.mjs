import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { offlineRoad } from '../src/offline.mjs';
import { corridor } from '../src/traffic.mjs';
const read = (f) => readFileSync('docs/offline/' + f, 'utf8');
const manifest = JSON.parse(read('manifest.json')),
  bytes = read(manifest.file),
  data = JSON.parse(bytes);
test('pinned static NH 65 survives cold start, corruption and failed update', async () => {
  let saved,
    now = Date.parse(data.validFrom) + 1000;
  const open = () =>
    offlineRoad(
      manifest,
      {
        getItem: () => saved,
        setItem: (_, v) => {
          saved = v;
        },
      },
      () => now,
    );
  const point = data.xy[25],
    bearing = corridor(data).project(point).bearing;
  const fix = { point, bearing, accuracy: 3, bearingAccuracy: 4, at: now, ambiguous: false };
  assert.equal(await open().lookup(fix), null);
  assert.ok(await open().refresh(() => bytes));
  assert.equal(
    await open().refresh(() => {
      throw Error('offline');
    }),
    false,
  );
  assert.equal(await open().refresh(() => JSON.stringify({ ...data, events: [{}] })), false);
  assert.equal((await open().lookup(fix)).toward, 'Patancheru');
  assert.equal(
    (await open().lookup({ ...fix, bearing: (bearing + 180) % 360 })).toward,
    'Hydernagar',
  );
  for (const bad of [
    { accuracy: 21 },
    { bearingAccuracy: 45 },
    { at: now - 15001 },
    { point: [0, 0] },
    { ambiguous: true },
    { ambiguous: undefined },
  ])
    assert.equal(await open().lookup({ ...fix, ...bad }), null);
  assert.deepEqual(data.restAreas, []);
  assert.deepEqual(data.exits, []);
  for (const m of [
    ...data.bends.map((b) => b.m),
    ...data.signalAreas.flatMap((a) => [a.start, a.end]),
  ])
    assert.ok(m >= 0 && m <= data.length);
  now = Date.parse(data.expires);
  assert.equal(await open().lookup({ ...fix, at: now }), null);
  saved += ' ';
  now = fix.at;
  assert.equal(await open().lookup(fix), null);
});

test('an opposing return leg inside the accuracy margin blocks offline direction', async () => {
  const at = Date.parse(data.validFrom) + 1000;
  const line = [
    [0, 0],
    [0.01, 0],
    [0.01, 0.0002],
    [0, 0.0002],
  ];
  const body = JSON.stringify({
    ...data,
    xy: line,
    bends: [{ m: 100 }, { m: 300 }],
    signalAreas: [
      { start: 50, end: 80 },
      { start: 220, end: 260 },
    ],
  });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const road = offlineRoad(
    { ...manifest, sha256: Buffer.from(digest).toString('hex') },
    { getItem: () => body },
    () => at,
  );
  const fix = {
    point: [0.005, 0],
    bearing: 270,
    bearingAccuracy: 1,
    accuracy: 3,
    at,
    ambiguous: false,
  };
  assert.equal(await road.lookup(fix), null);
  const match = await road.lookup({ ...fix, accuracy: 1 });
  assert.deepEqual(
    match.bends.map((b) => b.m),
    [300, 100],
  );
  assert.deepEqual(
    match.signalAreas.map((a) => a.start),
    [220, 50],
  );
});

test('NH 65 pack agrees with the partial control audit and excludes bus stops', () => {
  const audit = JSON.parse(readFileSync('docs/CONTROL-AUDIT.json', 'utf8')).find(
    (entry) => entry.id === data.id,
  );
  assert.equal(data.controlsAsOf, audit.asOf);
  assert.deepEqual([data.reverse, data.forward], audit.axis);
  assert.equal(data.length, audit.length);
  assert.deepEqual(data.signalAreas, audit.signalAreas);
  assert.equal(audit.direction, 'unknown');
  assert.ok(audit.stops > 0);
  assert.deepEqual(data.restAreas, []);
  assert.deepEqual(data.exits, []);
});
