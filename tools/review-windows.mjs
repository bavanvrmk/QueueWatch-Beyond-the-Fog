import { readFileSync } from 'node:fs';
import { reviewWindows } from '../src/validation.mjs';
const [observations, calibration] = process.argv.slice(2);
if (!observations || !calibration) throw Error('Supply observations.ndjson and calibration.json');
const rows = readFileSync(observations, 'utf8')
  .trim()
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line));
console.log(
  JSON.stringify(reviewWindows(rows, JSON.parse(readFileSync(calibration, 'utf8'))), null, 2),
);
