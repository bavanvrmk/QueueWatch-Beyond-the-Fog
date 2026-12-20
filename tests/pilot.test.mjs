import test from 'node:test';
import assert from 'node:assert/strict';
import { publish, epoch, pilotRoad } from '../src/pilot.mjs';
import { respond } from '../aws/pilot.mjs';
const route = { requestContext: { http: { method: 'GET' } }, pathParameters: { id: pilotRoad.id } };
test('reject writes, arbitrary corridor IDs and caller-provided URLs before storage access', async () => {
  let reads = 0;
  const db = {
    read: () => {
      reads++;
    },
  };
  for (const input of [
    { ...route, rawQueryString: 'url=https://example.org' },
    { ...route, pathParameters: { id: 'other' } },
    { ...route, requestContext: { http: { method: 'POST' } } },
    {},
  ]) {
    assert.equal((await respond(input, db)).statusCode, 404);
  }
  assert.equal(reads, 0);
});
test('missing or broken storage fails closed with no cache or exception text', async () => {
  for (const read of [
    () => null,
    () => {
      throw Error('internal');
    },
  ]) {
    const r = await respond(route, { read });
    assert.equal(r.statusCode, 503);
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.deepEqual(JSON.parse(r.body), { state: 'unavailable' });
  }
});
test('empty evidence remains unknown, strips unexpected keys and expires before physical deletion', () => {
  const t = epoch();
  const empty = {
    corridor: pilotRoad.id,
    observedAt: t,
    sourceAt: t,
    expiresAt: t + 60,
    newestFix: null,
    fixCount: 0,
    speedCount: 0,
    medianKph: null,
    privateInfo: 'excluded',
  };
  assert.equal(publish(empty, t).state, 'no-fixes');
  assert.equal(publish(empty, t).privateInfo, undefined);
  assert.equal(publish(empty, t + 60), null);
  assert.equal(publish(empty, t - 1), null);
  assert.equal(publish({ ...empty, sourceAt: t - 61 }, t), null);
  assert.equal(publish({ ...empty, speedCount: 1 }, t), null);
});
