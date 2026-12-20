import { readFileSync } from 'node:fs';
import { ROADS } from '../src/roads.mjs';
import { corridor, feedURLs } from '../src/traffic.mjs';
import { coverage, evaluate } from '../src/validation.mjs';
import { metrics } from '../aws/metrics.mjs';
const paths = process.argv.slice(2);
if (!paths.length) throw Error('Pass one or more local NDJSON runs');
const runs = paths.map((path) =>
  readFileSync(path, 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line)),
);
const range = (ns) => (ns.length ? [Math.min(...ns), Math.max(...ns)] : null);
const total = (rows, key) => rows.reduce((sum, r) => sum + r[key], 0);
const result = runs.map((rows) =>
  coverage(rows).map((c) => {
    const observations = rows.filter((r) => r.corridor === c.corridor);
    const ages = Object.fromEntries(
      ['gps', 'speeds', 'alerts'].map((k) => [
        k,
        range(observations.filter((r) => r.updates[k]).map((r) => r.observedAt - r.updates[k])),
      ]),
    );
    return {
      ...c,
      ages,
      offsetExcluded: total(observations, 'offsetExcluded'),
      crossings: total(observations, 'crossings'),
      alerts: range(observations.map((r) => r.alerts).filter(Number.isFinite)),
    };
  }),
);
const sample = runs
  .flat()
  .find((r) => r.corridor === 'mumbai-road' && r.updates.gps && r.directions.some((d) => d.pairs));
const counters = sample
  ? metrics(
      sample.observedAt,
      {
        sourceAt: sample.updates.gps,
        fixCount: sample.fixes,
        evidence: {
          rapid: sample.events.rapid,
          directions: sample.directions.map((d) => ({ screen: d.reason })),
        },
      },
      total(sample.directions, 'pairs'),
    )
  : null;
console.log(
  JSON.stringify(
    {
      sources: ROADS.map(corridor).map((r) => ({
        id: r.id,
        operator: r.agency,
        from: r.a,
        to: r.b,
        urls: feedURLs(r),
      })),
      runs: result,
      evaluation: evaluate(runs.flat()),
      localMetrics: counters,
    },
    null,
    2,
  ),
);
