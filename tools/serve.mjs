import './build.mjs';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const page = readFileSync('dist/index.html');
const pilot = readFileSync('dist/pilot.html');
createServer((req, res) => {
  if (['/offline/manifest.json', '/offline/nh65.json'].includes(req.url))
    return res
      .writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' })
      .end(readFileSync('dist' + req.url));
  if (req.url === '/india.html')
    return res
      .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      .end(readFileSync('dist/india.html'));
  if (req.url !== '/pilot.html' && req.url !== '/' && req.url !== '/index.html')
    return res.writeHead(404).end();
  res
    .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    .end(req.url === '/pilot.html' ? pilot : page);
}).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173'));
