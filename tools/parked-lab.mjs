// Isolated operator workstation. No production endpoint or public-traffic imports.
import { createServer } from 'node:http';
import { createServer as streamServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { demoServer } from './demo-local.mjs';
import { demoBatch } from '../src/cooperative-replay.mjs';

import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

async function signedRelay(name, budget) {
  if (
    !/^qw32-test-[a-z0-9-]{1,32}$/.test(name) ||
    !Number.isInteger(budget) ||
    budget < 2 ||
    budget > 250
  )
    throw Error('Supply an approved temporary stack and a request limit between 2 and 250');
  const child = spawn(process.env.QW_PYTHON || 'python', ['tools/parked-aws.py', name], {
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true,
  });
  child.stdin.on('error', () => child.kill());
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  if ((await lines.next()).value !== 'ready') throw Error('No signed demo connection');
  return async (path, headers, body) => {
    if (child.exitCode !== null || budget < (body ? 2 : 1)) throw Error('Relay unavailable');
    budget--;
    child.stdin.write(JSON.stringify([path, headers, body]) + '\n');
    const result = JSON.parse((await lines.next()).value);
    return { ok: result !== null, json: async () => result };
  };
}

const loopback = '127.0.0.1';
const bind = (server, port) =>
  new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, loopback, () =>
      resolve('http://' + loopback + ':' + server.address().port),
    );
  });
export async function lab({ port = 4183, streamPort = 4184, remote = null } = {}) {
  const token = randomBytes(32).toString('hex');
  const api = remote ? null : demoServer(token);
  const base = api ? await bind(api, 0) : null;
  const session = randomBytes(16).toString('hex');
  const sockets = new Set();
  const reader = streamServer((socket) => {
    socket.on('error', () => socket.destroy());
    if (sockets.size >= 4) return socket.destroy();
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    socket.on('data', () => socket.destroy());
    socket.write(JSON.stringify({ simulated: true, ready: true, serverMs: Date.now() }) + '\n');
  });
  await bind(reader, streamPort);
  const broadcast = (payload) => {
    for (const socket of sockets) {
      if (!socket.write(JSON.stringify(payload) + '\n')) socket.destroy();
    }
  };
  const bundle = await build({
    entryPoints: ['web/parked-lab.mjs'],
    bundle: true,
    write: false,
    platform: 'browser',
  });
  const page = readFileSync('web/parked-lab.html', 'utf8').replace(
    '%%SOURCE%%',
    remote ? 'AWS API' : 'Local API',
  );
  const request =
    remote ??
    (async (path, headers, body) =>
      fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers: { ...headers, Authorization: 'Bearer ' + token },
        body,
        signal: AbortSignal.timeout(1500),
      }));
  let busy = false,
    last = -Infinity,
    origin;
  const server = createServer(async (req, res) => {
    const finish = (code, data, type = 'application/json') => {
      res.writeHead(code, {
        'content-type': type,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'content-security-policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      });
      res.end(data);
    };
    if ('http://' + req.headers.host !== origin) return finish(403);
    if (req.method === 'GET' && req.url === '/')
      return finish(200, page, 'text/html; charset=utf-8');
    if (req.method === 'GET' && req.url === '/lab.js')
      return finish(200, bundle.outputFiles[0].contents, 'application/javascript');
    const match = /^\/tick\/(\d{1,5})$/.exec(req.url);
    if (
      req.method !== 'POST' ||
      !match ||
      req.headers.origin !== origin ||
      req.headers['x-parked'] !== 'simulation' ||
      Number(match[1]) > 60000
    )
      return finish(403);
    if (busy || performance.now() - last < 420) return finish(429);
    busy = true;
    last = performance.now();
    const elapsed = Number(match[1]),
      stamp = Date.now();
    const headers = { 'x-demo-session': session };
    try {
      const body = JSON.stringify(demoBatch(stamp - elapsed, elapsed));
      const sent = await request(
        '/demo/vehicles',
        { ...headers, 'content-type': 'application/json', 'x-demo-elapsed-ms': String(elapsed) },
        body,
      );
      if (!sent.ok) throw Error('submission failed');
      const ack = await sent.json();
      const read = await request('/demo/awareness', headers);
      if (!read.ok) throw Error('read failed');
      const data = await read.json();
      if (
        ack.simulated !== true ||
        data.simulated !== true ||
        data.timestamp !== stamp ||
        data.expiresAt !== stamp + 2000 ||
        Date.now() >= data.expiresAt ||
        !Array.isArray(data.results)
      )
        throw Error('invalid response');
      broadcast(data);
      finish(200, JSON.stringify(data));
    } catch {
      broadcast({ simulated: true, unavailable: true });
      finish(503, '{"simulated":true,"unavailable":true}');
    } finally {
      busy = false;
    }
  });
  origin = await bind(server, port);
  return {
    origin,
    streamPort: reader.address().port,
    api,
    dropReaders() {
      for (const s of sockets) s.destroy();
    },
    close() {
      for (const s of sockets) s.destroy();
      reader.close();
      server.close();
      server.closeAllConnections();
      api?.close();
      api?.closeAllConnections();
    },
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const remote =
    process.argv[2] === '--aws'
      ? await signedRelay(process.argv[3], Number(process.argv[4]))
      : null;
  const instance = await lab({ remote });
  console.log('Parked simulation only · ' + instance.origin);
}
