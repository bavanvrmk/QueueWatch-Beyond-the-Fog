import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { collectOnce, respond } from '../aws/pilot.mjs';
import { epoch, publish } from '../src/pilot.mjs';
const route = {
  requestContext: { http: { method: 'GET' } },
  pathParameters: { id: 'mumbai-road' },
};
let saved;
const local = {
  save: async (row) => {
    saved = JSON.stringify(row);
  },
  read: async () => JSON.parse(saved),
};
const iterations = Number(process.argv[2] ?? 2);
if (!Number.isInteger(iterations) || iterations < 1 || iterations > 10)
  throw Error('Choose 1 to 10 observations');
const results = [];
for (let n = 0; n < iterations; n++) {
  if (n) await wait(60000);
  try {
    await collectOnce(local);
    const response = await respond(route, local);
    assert.equal(response.statusCode, 200);
    const row = JSON.parse(response.body);
    assert.deepEqual(row, publish(row));
    assert.equal((await respond(route, local, row.expiresAt)).statusCode, 503);
    assert.doesNotMatch(
      saved,
      /vehicle|longitude|latitude|observations|tracks|licensePlate|deviceId/i,
    );
    assert.equal(row.queueTail, null);
    results.push(row);
    console.log(JSON.stringify(row));
  } catch (e) {
    if (e instanceof assert.AssertionError) throw e;
    console.log(JSON.stringify({ observedAt: epoch(), state: 'unavailable' }));
    process.exitCode = 1;
  }
}
const headers = new Set(results.map((x) => x.sourceAt)).size;
console.log(
  JSON.stringify({
    mode: 'local handler with live GPS and in-memory storage',
    requested: iterations,
    accepted: results.length,
    distinctHeaders: headers,
    withSpeeds: results.filter((x) => x.speedCount).length,
    independentLabels: 0,
  }),
);
if (headers < Math.min(2, iterations) || !results.some((x) => x.fixCount)) process.exitCode = 1;
