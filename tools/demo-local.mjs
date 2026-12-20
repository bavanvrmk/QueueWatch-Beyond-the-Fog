import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { exchange, memoryStore, limit } from '../src/demo-exchange.mjs';

export function demoServer(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(token))
    throw Error('Set QW_DEMO_TOKEN to a random 32–128 character value.');
  const auth = Buffer.from('Bearer ' + token);
  const handle = exchange(memoryStore());
  let windowStart = performance.now(),
    calls = 0;
  return createServer({ requestTimeout: 5000, headersTimeout: 5000 }, async (req, res) => {
    function reject(status, error) {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ simulated: true, error }));
    }
    if (performance.now() - windowStart >= 1000) {
      windowStart = performance.now();
      calls = 0;
    }
    if (++calls > 6) return reject(429, 'rate');
    const provided = Buffer.from(req.headers.authorization ?? '');
    if (provided.length !== auth.length || !timingSafeEqual(auth, provided))
      return reject(403, 'unauthorized');
    if (Number(req.headers['content-length']) > limit) return reject(413, 'size');
    let bytes = 0;
    const chunks = [];
    try {
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > limit) return reject(413, 'size');
        chunks.push(chunk);
      }
      const result = await handle({
        routeKey: req.method + ' ' + req.url,
        headers: req.headers,
        body: Buffer.concat(chunks).toString(),
        requestContext: { authorizer: { iam: { accountId: 'local', userArn: 'loopback' } } },
      });
      res.writeHead(result.statusCode, result.headers);
      res.end(result.body);
    } catch {
      if (!res.headersSent) reject(503, 'unavailable');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  demoServer(process.env.QW_DEMO_TOKEN).listen(4182, '127.0.0.1', () =>
    console.log('Synthetic replay on loopback port 4182'),
  );
