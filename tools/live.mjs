import { observeMany } from '../src/observe.mjs';
import { ROADS } from '../src/roads.mjs';

const args = process.argv.slice(2);
const corridors = args.includes('--all')
  ? ROADS.map((r) => r.id)
  : [args.find((v) => !v.startsWith('--')) ?? ROADS[0].id];
const results = args.includes('--lambda')
  ? await (await import('../aws/handler.mjs')).handler({ corridors })
  : await observeMany(corridors);
for (const data of results) {
  const { links, alerts, ...summary } = data;
  console.log(
    JSON.stringify(
      args.includes('--json')
        ? data
        : {
            ...summary,
            links: data.updates.speeds ? links.length : null,
            top: links[0],
            alerts: data.updates.alerts ? alerts.length : null,
          },
    ),
  );
  if (!data.fixCount && !links.length && !alerts.length) process.exitCode = 1;
}
