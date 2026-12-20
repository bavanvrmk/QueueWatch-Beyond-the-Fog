import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../aws/handler.mjs';
import { scenario } from './scenarios.mjs';

test('the Lambda handler emits real EMF metrics without road identifiers', async () => {
  const logs = [];
  const original = process.stdout.write;
  process.stdout.write = (v) => {
    logs.push(v.toString());
    return true;
  };
  try {
    const response = await handler({
      current: scenario('growth', 4),
      previous: scenario('growth', 3),
    });
    assert.equal(response.movement.shift, 200);
    await handler({ current: scenario('outage', 7) });
    await assert.rejects(handler({ current: {} }), TypeError);
  } finally {
    process.stdout.write = original;
  }
  const events = logs
    .join('')
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  assert.equal(events[0]._aws.CloudWatchMetrics[0].Namespace, 'QueueWatch');
  assert.equal(events[0].QueueExtentMetres, 1200);
  assert.equal(events[1].UnknownBoundary, 1);
  assert.equal(events[1].StaleReadings, 38);
  assert.equal(events[2].InvalidBatch, 1);
  assert.doesNotMatch(logs.join(''), /QW01|"rows"/);
});
