// Produce only display results for the offline Android rehearsal. No network or GPS data.
import { writeFileSync, readFileSync } from 'node:fs';
import { awareness } from '../src/cooperative.mjs';
import { demoBatch } from '../src/cooperative-replay.mjs';
import { cues } from '../src/demo-alerts.mjs';

const path = 'android/src/main/assets/parked-replay.json';
const frames = Array.from({ length: 121 }, (_, i) => {
  const now = 500 * i;
  return awareness(demoBatch(0, now), now).map((r) => [
    r.vehicleId,
    r.relation,
    r.distanceMeters,
    r.closingSpeedKmh,
  ]);
});
const contents = JSON.stringify({ cues, frames }) + '\n';
if (process.argv.includes('--check')) {
  if (contents !== readFileSync(path, 'utf8'))
    throw Error('Run node tools/phone-replay.mjs to refresh the Android asset');
} else writeFileSync(path, contents);
