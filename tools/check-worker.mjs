import { metrics } from '../aws/metrics.mjs';
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { respond } from '../aws/pilot.mjs';
const key = randomBytes(32);
let history = null;
const sources = new Set();
const start = Date.now();
let matched = 0,
  failed = 0;
for (let n = 0; n < 6; n++) {
  if (n) await wait(Math.max(0, start + n * 15000 - Date.now()));
  const { advance } = await import('../aws/worker.mjs?run=' + n);
  let out;
  try {
    out = await advance(history, key);
  } catch (e) {
    if (
      !['TimeoutError', 'AbortError'].includes(e.name) &&
      ![
        'GPS unavailable',
        'No current header',
        'Window rotated',
        'Source clock regressed',
        'fetch failed',
      ].includes(e.message)
    )
      throw e;
    console.log('Unavailable poll', n + 1, e.name);
    failed++;
    continue;
  }
  const previous = new Map(history?.tracks ?? []);
  history = JSON.parse(JSON.stringify(out.history));
  const db = { read: async () => ({ ...out.snapshot, history }) };
  const req = {
    requestContext: { http: { method: 'GET' } },
    pathParameters: { id: 'mumbai-road' },
  };
  const reply = await respond(req, db);
  assert.equal(reply.statusCode, 200);
  assert.doesNotMatch(reply.body, /history|tracks|vehicle|latitude|longitude|[0-9a-f]{32}/);
  assert.equal((await respond(req, db, out.snapshot.expiresAt)).statusCode, 503);
  const row = JSON.parse(reply.body);
  const record = metrics(row.observedAt, row, out.pairs);
  assert.doesNotMatch(
    JSON.stringify(record),
    /history|tracks|vehicle|latitude|longitude|[0-9a-f]{32}/,
  );
  console.log('Counters', JSON.stringify(record));
  sources.add(row.sourceAt);
  const repeat = history.tracks.filter(
    ([id, t]) => t.at > previous.get(id)?.at && !t.invalid,
  ).length;
  matched += repeat;
  console.log(row.observedAt, row.sourceAt, row.fixCount, repeat, JSON.stringify(row.evidence));
}
console.log({ distinctHeaders: sources.size, matched, failed });
assert.ok(sources.size >= 2 && matched > 0 && failed <= 2);
console.log('Live collection, serialization, aggregate API and expiry passed');
