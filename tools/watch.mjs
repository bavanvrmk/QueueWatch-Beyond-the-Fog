import { setTimeout as wait } from 'node:timers/promises';
import { createDetector } from '../src/braking.mjs';
import { createCollector } from '../src/observe.mjs';

const [, , id = 'mumbai-road', count = '21'] = process.argv;
const polls = Number(count);
if (!Number.isSafeInteger(polls) || polls < 1) throw TypeError('Expected a positive poll count');
const poll = createCollector(), update = createDetector();
const totals = { intervals: {}, exclusions: {}, events: {}, gpsPolls: 0 };
for (let i = 0; i < polls; i++) {
  const start = Date.now();
  let report;
  const [data] = await poll([id], (...args) => { report = update(...args); });
  if (data.updates.gps) totals.gpsPolls++;
  for (const field of ['intervals', 'exclusions', 'events']) {
    for (const [key, n] of Object.entries(report[field]))
      totals[field][key] = (totals[field][key] ?? 0) + n;
  }
  const evidence = data.updates.gps ? report : {
    corridor: id, observedAt: data.observedAt, exclusions: report.exclusions,
    events: null, intervals: null, queueTail: null,
  };
  console.log(JSON.stringify({ ...evidence, health: data.health }));
  if (i + 1 < polls) await wait(Math.max(0, start + 10000 - Date.now()));
}
if (!totals.gpsPolls) {
  totals.events = totals.intervals = null;
  process.exitCode = 1;
}
console.log(JSON.stringify({ corridor: id, polls, totals }));
