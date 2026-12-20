import test from 'node:test';
import assert from 'node:assert/strict';
import { extract, requestFor } from '../tools/route-traffic.mjs';

test('traffic requests use public road endpoints and time-dependent car routing', () => {
  for (const id of ['gst', 'medchal', 'mumbai-road', 'guntur', 'delhi']) {
    const req = requestFor(id);
    assert.equal(req.DepartNow, true);
    assert.equal(req.Traffic.Usage, 'UseTrafficData');
    assert.deepEqual(req.Origin, requestFor(id, true).Destination);
    assert.notDeepEqual(req.Origin, req.Destination);
  }
  assert.throws(() => requestFor('unknown'));
});

test('rejects unavailable route summaries instead of inventing zero delay', () => {
  assert.throws(() => extract({ Routes: [] }));
  assert.throws(() => extract({ Routes: [{ Legs: [{ VehicleLegDetails: { Incidents: [] } }] }] }));
});
