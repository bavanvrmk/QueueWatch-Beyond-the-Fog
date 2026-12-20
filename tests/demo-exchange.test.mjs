import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exchange, memoryStore } from '../src/demo-exchange.mjs';
import { demoBatch } from '../src/cooperative-replay.mjs';
const fixtures = JSON.parse(readFileSync('fixtures/cooperative.json'));
const start = fixtures[0].now;
function setup() {
  let now = start;
  const logs = [];
  const clock = () => now;
  const run = exchange(memoryStore(clock), clock, (m) => logs.push(m));
  const event = (rows, session = 'session-00000001', user = 'demo') => ({
    routeKey: rows ? 'POST /demo/vehicles' : 'GET /demo/awareness',
    headers: { 'x-demo-session': session, 'content-type': 'application/json' },
    body: rows && JSON.stringify(rows),
    requestContext: { authorizer: { iam: { accountId: 'test', userArn: user } } },
  });
  return { run, event, logs, tick: (ms) => (now = start + ms) };
}
for (const f of fixtures.slice(0, 2))
  test('AWS contract matches ' + f.name, async () => {
    const { run, event, tick, logs } = setup();
    const sent = await run(event(f.records));
    assert.equal(sent.statusCode, 200);
    assert.deepEqual(JSON.parse(sent.body).results, f.expected);
    assert.equal((await run(event())).body, sent.body);
    assert.equal((await run(event(null, 'session-00000002'))).statusCode, 404);
    assert.equal((await run(event(null, undefined, 'other'))).statusCode, 404);
    assert.equal((await run(event(f.records))).statusCode, 409);
    tick(1999);
    assert.equal((await run(event())).statusCode, 200);
    tick(2000);
    assert.equal((await run(event())).statusCode, 410);
    assert.equal((await run(event(f.records))).statusCode, 422);
    assert.ok(logs.every((l) => Object.keys(l).join(',') === 'status,count,latencyMs'));
  });
test('unauthenticated, malformed, extra, altered and non-demo records fail closed', async () => {
  const { run, event } = setup();
  const rows = demoBatch(start, 0);
  const first = event(rows);
  for (const [e, status] of [
    [{ ...first, requestContext: {} }, 403],
    [event(rows, 'short'), 400],
    [{ ...first, body: '{' }, 400],
    [{ ...first, body: 'x'.repeat(4097) }, 413],
    [{ ...first, isBase64Encoded: true }, 415],
    [event([null, null]), 422],
    [event([...rows, rows[0]]), 422],
    [event(demoBatch(start + 1, 0)), 422],
    [event([]), 422],
  ]) {
    assert.equal((await run(e)).statusCode, status);
  }
  for (const patch of [
    { simulated: false },
    { heading: 0 },
    { longitude: 0 },
    { timestamp: start - 1 },
    { other: 'test' },
  ])
    assert.equal((await run(event([{ ...rows[0], ...patch }, ...rows.slice(1)]))).statusCode, 422);
  assert.equal((await run(event())).statusCode, 404);
});
test('expired fixture uses its own scenario clock', async () => {
  const { run, event, tick } = setup();
  tick(fixtures[2].now - start);
  assert.equal((await run(event(fixtures[2].records))).statusCode, 422);
});
test('interleaved writes never roll state back, reads re-evaluate closing separation', async () => {
  const { run, event, tick } = setup();
  tick(1000);
  const send = (ms) => {
    const e = event(demoBatch(start, ms));
    e.headers['x-demo-elapsed-ms'] = String(ms);
    return run(e);
  };
  assert.equal((await send(1000)).statusCode, 200);
  assert.equal((await send(500)).statusCode, 409);
  assert.equal(JSON.parse((await run(event())).body).timestamp, start + 1000);
  tick(8000);
  const current = await send(8000);
  tick(8500);
  assert.equal(JSON.parse(current.body).results[2].relation, 'oncoming');
  assert.equal(JSON.parse((await run(event())).body).results[2].relation, 'unknown');
});
test('store failure and expiry during I/O cannot replay results', async () => {
  const { event } = setup();
  const fail = async () => {
    throw Error('sensitive');
  };
  const run = exchange({ get: fail, put: fail }, () => start);
  for (const e of [event(), event(demoBatch(start, 0))]) {
    const r = await run(e);
    assert.equal(r.statusCode, 503);
    assert.ok(!r.body.includes('sensitive'));
  }
  let now = start;
  const delayed = exchange(
    {
      put: async () => {
        now += 2000;
        return true;
      },
    },
    () => now,
  );
  assert.equal((await delayed(event(demoBatch(start, 0)))).statusCode, 410);
});

test('a read with a request body cannot return cached results', async () => {
  const { run, event } = setup();
  assert.equal((await run(event(fixtures[0].records))).statusCode, 200);
  const bad = await run({ ...event(), body: '[]' });
  assert.equal(bad.statusCode, 400);
  assert.equal(JSON.parse(bad.body).results, undefined);
});
