import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROADS } from '../src/roads.mjs';

test('Lambda shares Hyderabad GPS across a batch and exposes only aggregate evidence', async (t) => {
  const now = Math.floor(Date.now() / 1000);
  const [longitude, latitude] = ROADS[0].xy[0];
  let downloads = 0;
  // The collector captures fetch at import time. Stub it before loading the handler.
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (!url.includes('/tgsrtc/')) return new Response(null, { status: 404 });
    downloads++;
    return Response.json({
      header: { timestamp: now },
      entity: [
        {
          vehicle: {
            timestamp: now,
            vehicle: { id: 'fixture-private-id' },
            position: { longitude, latitude, speed: 0 },
          },
        },
      ],
    });
  });
  const { handler } = await import('../aws/handler.mjs');
  const logs = [];
  const output = t.mock.method(process.stdout, 'write', (chunk) => {
    logs.push(String(chunk));
    return true;
  });
  const corridors = ['mumbai-road', 'medchal'];
  let batch, single;
  try {
    batch = await handler({ corridors });
    assert.equal(downloads, 1);
    single = await handler({ corridor: corridors[0] });
  } finally {
    output.mock.restore();
  }
  assert.equal(downloads, 2);
  assert.deepEqual(
    batch.map((r) => r.corridor),
    corridors,
  );
  assert.deepEqual(
    batch.map((r) => r.fixCount),
    [1, 0],
  );
  assert.equal(single.medianKph, 0);
  assert.equal(single.health.alerts.status, 'unavailable');
  assert.match(logs.join(''), /FreshFixes/);
  assert.doesNotMatch(
    JSON.stringify({ batch, single, logs }),
    /fixture-private-id|longitude|latitude/,
  );
});
