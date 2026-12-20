import { readFileSync } from 'node:fs';
import { ROADS } from '../src/roads.mjs';
import { corridor } from '../src/traffic.mjs';
import { CONTROLS } from '../aws/controls.mjs';
import { extract, audit } from '../src/controls.mjs';
import { createCollector } from '../src/observe.mjs';

const [mode, dir] = process.argv.slice(2);
const roads = ROADS.map(corridor);
if (mode === '--queries') {
  for (const r of roads) {
    const [west, south, east, north] = r.bbox;
    console.log('// ' + r.id + '.json');
    console.log('[out:json][timeout:25][bbox:' + [south, west, north, east].join(',') + '];');
    console.log(
      '(nwr["highway"~"^(traffic_signals|bus_stop)$"];nwr["public_transport"~"^(platform|stop_position)$"];);out center;',
    );
  }
} else if (mode === '--extract') {
  const layers = {};
  for (const r of roads) {
    const raw = JSON.parse(readFileSync(dir + '/' + r.id + '.json', 'utf8'));
    layers[r.id] = extract(r, raw, raw.osm3s?.timestamp_osm_base);
    audit(r, layers[r.id]);
  }
  console.log(
    '// OpenStreetMap contributors, ODbL. Distances in metres from each corridor origin.',
  );
  console.log('export const CONTROLS = ' + JSON.stringify(layers, null, 2) + ';');
} else {
  const observations = mode === '--links' ? await createCollector()(roads.map((r) => r.id)) : [];
  console.log(
    JSON.stringify(
      roads.map((r, i) => {
        const sample = observations[i];
        const endpoints = sample?.updates.speeds
          ? sample.links.flatMap((l) => [l.start, l.end])
          : null;
        return { ...audit(r, CONTROLS[r.id], endpoints), speedAt: sample?.updates.speeds ?? null };
      }),
      null,
      2,
    ),
  );
}
