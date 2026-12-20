import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { epoch, publish } from '../src/pilot.mjs';
const url = process.argv[2];
if (
  !/^https:\/\/[a-z0-9]+\.execute-api\.ap-south-1\.amazonaws\.com\/v1\/corridors\/mumbai-road$/.test(
    url,
  )
)
  throw Error('Expected a Mumbai stack endpoint');
const get = (u) =>
  fetch(u, { signal: AbortSignal.timeout(8000), cache: 'no-store', redirect: 'error' });
const stale = process.argv.includes('--expired');
const headers = new Set(),
  start = epoch();
const invalid = await get(url.replace('mumbai-road', 'other'));
assert.equal(invalid.status, 404);
assert.equal((await get(url + '?url=invalid')).status, 404);
if (stale) {
  // Disabling a consumer does not cancel work already in flight.
  // Bound the drain time and reject expired data on every successful read.
  for (;;) {
    const before = epoch();
    const response = await get(url);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    if (response.status === 503) {
      assert.deepEqual(await response.json(), { state: 'unavailable' });
      console.log('Expired or absent snapshot correctly unavailable');
      break;
    }
    assert.equal(response.status, 200);
    const row = await response.json();
    assert.deepEqual(row, publish(row, before), 'Server returned expired or unsafe data');
    assert.ok(epoch() - start < 120, 'Collector did not stop within the drain window');
    console.log('Last valid snapshot expires at', row.expiresAt);
    await wait(Math.max(1, Math.min(15, row.expiresAt - epoch() + 1)) * 1000);
  }
} else {
  while (epoch() - start < 180) {
    const r = await get(url);
    if (r.status !== 503) {
      assert.equal(r.status, 200);
      const row = await r.json();
      const safe = publish(row);
      assert.ok(safe);
      assert.deepEqual(row, safe);
      assert.equal(r.headers.get('cache-control'), 'no-store');
      if (row.fixCount) headers.add(row.sourceAt);
      console.log(JSON.stringify(safe));
      if (headers.size >= 2 && epoch() - start >= 65) break;
    }
    await wait(15000);
  }
  assert.ok(headers.size >= 2, 'Insufficient distinct current feed updates');
}
