import test from 'node:test';
import assert from 'node:assert/strict';
import { corridor, feedURLs, fresh, snapshot, decoders, FIX_TTL } from '../src/traffic.mjs';
import { ROADS } from '../src/roads.mjs';
import { observe } from '../src/observe.mjs';
test('every highway has a bounded alignment and approved public feeds', () => {
  for (const road of ROADS) {
    const r = corridor(road);
    assert.equal(r.project(r.xy[0]).m, 0);
    assert.ok(Math.abs(r.project(r.xy.at(-1)).m - r.length) < 1);
    assert.equal(r.project([0, 0]), null);
    for (const url of Object.values(feedURLs(r)))
      assert.match(url, /^https:\/\/(maps|api)\.reclaim\.city\//);
    for (const decode of Object.values(decoders)) assert.throws(() => decode(r, {}));
    const empty = snapshot(r, {}, Date.now() / 1000);
    assert.equal(empty.medianKph, null);
    assert.equal(empty.fixCount, null);
    assert.equal(empty.queueTail, null);
  }
});
test('GPS expires and future timestamps are excluded', () => {
  const t = Math.floor(Date.now() / 1000);
  assert.ok(fresh(t - FIX_TTL, t, FIX_TTL));
  assert.ok(!fresh(t - FIX_TTL - 1, t, FIX_TTL));
  assert.ok(!fresh(t + 1, t, FIX_TTL));
});
test('live inputs cannot supply an arbitrary URL', async () =>
  assert.rejects(observe('https://example.org'), TypeError));
