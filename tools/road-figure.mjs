// Render the actual OSM-derived road sections. No administrative boundaries.
import { readFileSync } from 'node:fs';
export async function roadFigure(browser) {
  const map = await browser.newPage({ viewport: { width: 760, height: 640 } });
  const raw = readFileSync('android/src/main/assets/osm.qwr');
  let i = 16;
  const names = [];
  for (let n = 0; n < raw.readUInt32BE(4); n++) {
    const size = raw.readUInt16BE(i);
    names.push(raw.toString('utf8', i + 2, i + 2 + size));
    i += size + 2;
  }
  i += (raw.readUInt32BE(12) - 1) * 12;
  i = raw.readUInt32BE(i + 4) + 4 * raw.readUInt32BE(i + 8);
  const path = ['', ''];
  while (i < raw.length) {
    const idx = names[raw.readUInt16BE(i)].startsWith('SH ') ? 0 : 1;
    const count = raw.readUInt16BE(i + 2);
    i += 4;
    let prev = '';
    for (let j = 0; j < count; j++, i += 8) {
      const x = Math.round((raw.readInt32BE(i) / 1e6 - 67) * 18 + 85);
      const y = Math.round((37 - raw.readInt32BE(i + 4) / 1e6) * 19);
      const p = x + ',' + y;
      if (p !== prev) path[idx] += (prev ? 'L' : 'M') + p;
      prev = p;
    }
  }
  await map.setContent(`<style>body{margin:0;background:#103943;text-align:center;font:19px Arial;color:#b7d4d9}</style>
  <svg width="760" height="596" fill="none" stroke-width="0.85">
    <path stroke="#498790" d="${path[0]}"/><path stroke="#77efda" d="${path[1]}"/>
  </svg>Mapped routes · © OpenStreetMap contributors · ODbL`);
  const result = await map.screenshot();
  await map.close();
  return result;
}
