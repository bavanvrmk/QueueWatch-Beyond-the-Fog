// Public OpenStreetMap centerlines only. No device locations.
import { ROADS } from '../src/roads.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';

const dir = new URL('../android/src/main/assets/', import.meta.url);
mkdirSync(dir, { recursive: true });
const rows = ROADS.map(({ id, ref, a, b, xy }) =>
  [id, ref + ' · ' + a + ' to ' + b, ...xy.map(([x, y]) => x + ',' + y)].join('|'),
);
writeFileSync(new URL('roads.txt', dir), rows.join('\n') + '\n');
