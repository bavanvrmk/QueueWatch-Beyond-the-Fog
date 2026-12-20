import { awareness } from '../src/cooperative.mjs';
import test from 'node:test';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { demoServer } from '../tools/demo-local.mjs';
import { demoBatch } from '../src/cooperative-replay.mjs';

test('loopback server rejects missing auth and oversized requests, bounds bursts and loses state on restart', async (t) => {
  assert.throws(() => demoServer('weak'));
  const token = randomBytes(32).toString('hex');
  const headers = {
    authorization: 'Bearer ' + token,
    'x-demo-session': 'local-test-00001',
    'content-type': 'application/json',
  };
  async function start() {
    const server = demoServer(token).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    return 'http://127.0.0.1:' + server.address().port + '/demo/';
  }
  const url = await start();
  const post = (body) => fetch(url + 'vehicles', { method: 'POST', body, headers });
  assert.equal((await fetch(url + 'awareness')).status, 403);
  assert.equal((await post('x'.repeat(4097))).status, 413);
  assert.equal((await post(JSON.stringify(demoBatch(Date.now(), 0)))).status, 200);
  for (let i = 0; i < 3; i++)
    assert.equal((await fetch(url + 'awareness', { headers })).status, 200);
  assert.equal((await fetch(url + 'awareness', { headers })).status, 429);
  const next = await start();
  assert.equal((await fetch(next + 'awareness', { headers })).status, 404);
});

for (const direction of [1, -1]) {
  test(
    'loopback matches #31 for reordered subsets and later ticks in direction ' + direction,
    async (t) => {
      const token = randomBytes(32).toString('hex');
      const server = demoServer(token).listen(0, '127.0.0.1');
      await once(server, 'listening');
      t.after(() => server.close());
      const url = 'http://127.0.0.1:' + server.address().port + '/demo/';
      const headers = {
        authorization: 'Bearer ' + token,
        'x-demo-session': randomBytes(16).toString('hex'),
        'content-type': 'application/json',
      };
      const start = Date.now() - 16000;
      for (const elapsed of [15000, 16000]) {
        const batch = demoBatch(start, elapsed, direction);
        const rows = [batch[4], batch[0], batch[2], batch[3]];
        const expected = awareness(rows, start + elapsed);
        const post = await fetch(url + 'vehicles', {
          method: 'POST',
          headers: { ...headers, 'x-demo-elapsed-ms': String(elapsed) },
          body: JSON.stringify(rows),
        });
        const get = await fetch(url + 'awareness', { headers });
        for (const response of [post, get]) {
          assert.equal(response.status, 200);
          assert.equal(response.headers.get('cache-control'), 'no-store');
          assert.deepEqual(await response.json(), {
            simulated: true,
            timestamp: start + elapsed,
            expiresAt: start + elapsed + 2000,
            results: expected,
          });
        }
      }
    },
  );
}
