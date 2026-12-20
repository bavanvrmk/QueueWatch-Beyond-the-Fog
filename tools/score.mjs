import { readFileSync } from 'node:fs';
import { coverage, evaluate } from '../src/validation.mjs';
const [path, labels, calibration] = process.argv.slice(2);
if (!path) throw Error('Supply a local NDJSON observation file');
const rows = readFileSync(path, 'utf8')
  .trim()
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line));
const load = (f) => (f ? JSON.parse(readFileSync(f, 'utf8')) : []);
console.log(
  JSON.stringify(
    { coverage: coverage(rows), evaluation: evaluate(rows, load(labels), load(calibration)) },
    null,
    2,
  ),
);
