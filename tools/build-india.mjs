import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
// Generalised display only. The phone reads the original grid at full precision.
const routes = new Map();
for (const source of ['osm', 'india']) {
  const b = readFileSync('android/src/main/assets/' + source + '.qwr');
  const labels = [];
  let at = 16;
  for (let n = 0; n < b.readUInt32BE(4); n++) {
    const len = b.readUInt16BE(at);
    labels.push(b.toString('utf8', at + 2, at + 2 + len));
    at += len + 2;
  }
  at += (b.readUInt32BE(12) - 1) * 12;
  at = b.readUInt32BE(at + 4) + 4 * b.readUInt32BE(at + 8);
  while (at < b.length) {
    const name = labels[b.readUInt16BE(at)],
      n = b.readUInt16BE(at + 2);
    at += 4;
    const line = [];
    for (let j = 0; j < n; j++, at += 8) {
      const x = Math.round((b.readInt32BE(at) / 1e6 - 67) * 180);
      const y = Math.round((38 - b.readInt32BE(at + 4) / 1e6) * 200);
      if (x !== line.at(-2) || y !== line.at(-1)) line.push(x, y);
    }
    if (!routes.has(name)) routes.set(name, []);
    routes.get(name).push(line);
  }
}
const data = gzipSync(JSON.stringify([...routes]), { level: 9 }).toString('base64');
const html = readFileSync('web/india.html', 'utf8').replace('/*NETWORK*/', data);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/india.html', html);
