// Read the D1 byte range of Zenodo 10491409, not a full archive.
// Never persist per-vehicle rows. Integrated travel is relative to each track.
import { readFileSync } from 'node:fs';
import { inflateRawSync, crc32 } from 'node:zlib';
import assert from 'node:assert/strict';
import { createDetector } from '../src/braking.mjs';

const members = [
  ['0830_0900', 14785639, 235024230],
  ['0900_0930', 19397462, 4126796251],
  ['0930_1000', 21426281, 3030720923],
  ['1000_1030', 25773090, 3157150583],
  ['1030_1100', 13726834, 214584564],
];
const bytes = readFileSync(process.argv[2]);
let offset = 0;
const counters = (seconds, phase = 0) => ({
  phase,
  seconds,
  tracks: 0,
  pairedTracks: 0,
  pairs: 0,
  drops: 0,
  affectedTracks: 0,
  sustained: 0,
  recovered: 0,
  censored: 0,
});
const totals = [4, 10, 30, 60].map((seconds) => counters(seconds));
const shifted = Array.from({ length: 9 }, (_, i) => counters(10, i + 1));
const runs = [...totals, ...shifted];

function replay(speeds, distance, stats) {
  stats.tracks++;
  const before = { ...stats };
  const update = createDetector(
    {},
    {
      onPair() {
        stats.pairs++;
      },
    },
  );
  for (let i = 25 * stats.phase; i < speeds.length; i += 25 * stats.seconds) {
    const at = 1 + i / 25;
    const kph = speeds[i];
    const fix = { key: 'single', at, m: Math.round(distance[i]), dir: kph === 0 ? 0 : 1, kph };
    const { events } = update('athens', { time: at, observations: [fix] }, at);
    if (events.rapid + events.coarse === 0) continue;
    stats.drops++;
    // Post-event persistence is descriptive only. It never enters the detector.
    if (i + 250 >= speeds.length) stats.censored++;
    else if (speeds.slice(i + 1, i + 251).every((v) => v <= 15)) stats.sustained++;
    else stats.recovered++;
  }
  if (stats.pairs > before.pairs) stats.pairedTracks++;
  if (stats.drops > before.drops) stats.affectedTracks++;
}

for (const [period, length, crc] of members) {
  assert.equal(bytes.readUInt32LE(offset), 0x04034b50);
  const start = offset + 30 + bytes.readUInt16LE(offset + 26) + bytes.readUInt16LE(offset + 28);
  assert.equal(
    bytes.toString('ascii', offset + 30, start),
    'pNEUMA_dataset/20181024_d1_' + period + '.csv',
  );
  const csv = inflateRawSync(bytes.subarray(start, start + length), { maxOutputLength: 180000000 });
  assert.equal(crc32(csv), crc);
  offset = start + length;
  let pos = 0;
  while (pos < csv.length) {
    let end = csv.indexOf(10, pos);
    if (end < 0) end = csv.length;
    const row = csv.subarray(pos, end);
    pos = end + 1;
    if (!row.includes('; Bus;')) continue;
    const fields = row.toString().trim().replace(/;$/, '').split(';').slice(4);
    assert.equal(fields.length % 6, 0);
    const speeds = [],
      distance = [];
    for (let j = 0; j < fields.length; j += 6) {
      const v = Number(fields[j + 2]);
      assert.ok(fields[j + 2].trim() && Number.isFinite(v) && v >= 0 && v <= 198);
      if (j) assert.ok(Math.abs(Number(fields[j + 5]) - Number(fields[j - 1]) - 0.04) < 0.00001);
      distance.push(j ? distance.at(-1) + ((v + speeds.at(-1)) * 0.02) / 3.6 : 0);
      speeds.push(v);
    }
    for (const stats of runs) replay(speeds, distance, stats);
  }
}
assert.equal(offset, bytes.length);
for (const r of runs) assert.equal(r.drops, r.sustained + r.recovered + r.censored);
console.log(JSON.stringify({ totals, shifted }, null, 2));
