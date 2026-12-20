import { fetchGPS } from '../aws/worker.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metrics, monitoring } from '../aws/metrics.mjs';
import { classifyGroup, orderedDrops, screenEvidence } from '../src/groups.mjs';
import { extract, audit, areas } from '../src/controls.mjs';
import { ROADS } from '../src/roads.mjs';
import { corridor } from '../src/traffic.mjs';
import { CONTROLS } from '../aws/controls.mjs';
test('transient failure retries once under the same deadline and throttle does not retry', async () => {
  const signal = AbortSignal.timeout(5000);
  let calls = 0;
  const value = await fetchGPS('local', signal, async (_, opts) => {
    assert.equal(opts.signal, signal);
    if (++calls === 1) throw Error('network');
    return { ok: true, json: () => 42 };
  });
  assert.equal(value, 42);
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(
    fetchGPS('local', signal, async () => {
      calls++;
      return { status: 429 };
    }),
    /GPS unavailable/,
  );
  assert.equal(calls, 1);
});
test('only counters leave the worker and metric publication requires opt in', () => {
  const s = {
    sourceAt: 120,
    fixCount: 3,
    key: 'private',
    evidence: {
      rapid: 1,
      directions: [{ screen: 'near-control', key: 'private' }, { screen: 'possible-queue' }],
    },
  };
  const m = metrics(130, s, 2);
  assert.deepEqual(m, {
    at: 130,
    SourceAge: 10,
    FreshFixes: 3,
    UsablePairs: 2,
    RapidDrops: 1,
    SuppressedGroups: 1,
    PossibleQueues: 1,
    PollFailures: 0,
    MissedSlots: 0,
  });
  assert.equal(metrics(130, null, 0, 'failed').PollFailures, 1);
  assert.equal(metrics(130, null, 0, 'missed').MissedSlots, 1);
  const emf = metrics(130, s, 2, 'success', true);
  assert.equal(emf._aws.CloudWatchMetrics[0].Metrics.length, 8);
  assert.ok(!JSON.stringify(emf).includes('private'));
  const config = monitoring().Resources;
  assert.equal(JSON.parse(config.Dashboard.Properties.DashboardBody).widgets.length, 3);
  assert.equal(config.Stale.Properties.TreatMissingData, 'breaching');
  assert.ok(!JSON.stringify(config).includes('AlarmActions'));
});
test('controls fit the actual axes and junction grouping cannot chain', () => {
  for (const r of ROADS) audit(corridor(r), CONTROLS[r.id]);
  assert.deepEqual(areas([150, 50, 50, 170]), [
    { start: 50, end: 150 },
    { start: 170, end: 170 },
  ]);
  const road = corridor(ROADS[0]),
    [lon, lat] = road.xy[0],
    at = CONTROLS[road.id].asOf;
  const layer = extract(
    road,
    {
      elements: [
        { lon, lat, tags: { highway: 'traffic_signals' } },
        { center: { lon, lat }, tags: { public_transport: 'platform' } },
      ],
    },
    at,
  );
  assert.deepEqual(layer, { asOf: at, stops: [0], signals: [0] });
  assert.throws(() => audit(road, { ...layer, signals: [-1] }));
  assert.throws(() => extract(road, { elements: [], remark: 'timeout' }, at));
});
test('upstream ordering requires disjoint times and 30 m uncertainty at both ends', () => {
  const t = (m, end, heading = 1) => ({
    heading,
    at: 220,
    drop: { origin: m - heading * 10, m, start: end - 10, end },
  });
  const a = t(1000, 80);
  assert.ok(orderedDrops(a, t(830, 110)));
  assert.ok(!orderedDrops(a, t(831, 110)));
  assert.ok(!orderedDrops(a, t(830, 90)));
  assert.ok(orderedDrops(t(1000, 80, -1), t(1170, 110, -1)));
  const screen = (ts) => screenEvidence(ts, [13000], 'mumbai-road');
  assert.equal(screen([a, t(830, 110, -1)]).state, 'insufficient');
  assert.equal(screen([t(13000, 80), t(12800, 105), t(12600, 110)]).state, 'near-control');
  assert.equal(screen([a, t(830, 110), t(700, 120)]).state, 'unmapped');
  assert.equal(screen([a, t(600, 110), t(200, 120)]).group.count, 2);
  assert.equal(screen([a, a]).state, 'insufficient');
  const result = screenEvidence([a, t(830, 110), t(4400, 110), t(4500, 120)], [], 'medchal', 250);
  assert.equal(result.groups.length, 2);
  assert.ok(
    result.groups.every((g) => g.count === 2 && g.expiry === 250 && g.reason === result.state),
  );
  const reviewed = { count: 3, persistent: 2, upstream: true, reviewed: true };
  assert.equal(classifyGroup(reviewed), 'possible-queue');
  for (const change of [{ count: 2 }, { persistent: 1 }, { upstream: false }])
    assert.equal(classifyGroup({ ...reviewed, ...change }), 'shared-drop');
});
