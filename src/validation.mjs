import { ROADS } from './roads.mjs';
import { corridor } from './traffic.mjs';

const lengths = new Map(ROADS.map((r) => [r.id, corridor(r).length]));
const slot = (id, dir, at) => [id, dir, Math.floor(at / 300)].join('/');
const ratio = (n, d) => (d ? n / d : null);
const count = (xs, key) => xs.reduce((n, x) => n + (x[key] ?? 0), 0);
const gaps = (xs) => (xs.length < 2 ? null : Math.max(...xs.slice(1).map((v, i) => v - xs[i])));

export function coverage(rows) {
  return [...new Set(rows.map((r) => r.corridor))].map((corridor) => {
    const run = rows
      .filter((r) => r.corridor === corridor)
      .sort((a, b) => a.observedAt - b.observedAt);
    const headers = [...new Set(run.map((r) => r.updates.gps).filter(Boolean))].sort(
      (a, b) => a - b,
    );
    const dirs = run.flatMap((r) => r.directions);
    const eligible = dirs.filter((d) => d.pairs > 0);
    const totals = (key) =>
      Object.fromEntries(
        [...new Set(run.flatMap((r) => Object.keys(r[key])))].map((k) => [
          k,
          count(
            run.map((r) => r[key]),
            k,
          ),
        ]),
      );
    const range = (key) => {
      const ns = run.map((r) => r[key]).filter(Number.isFinite);
      return ns.length ? [Math.min(...ns), Math.max(...ns)] : null;
    };
    return {
      corridor,
      start: run[0].observedAt,
      end: run.at(-1).observedAt,
      polls: run.length,
      headers: headers.length,
      maxHeaderGap: gaps(headers),
      maxPollGap: gaps(run.map((r) => r.observedAt)),
      outages: run.filter((r) => !r.updates.gps).length,
      fixes: range('fixes'),
      speeds: range('speeds'),
      intervals: totals('intervals'),
      events: totals('events'),
      exclusions: totals('exclusions'),
      pairs: count(dirs, 'pairs'),
      directionPolls: dirs.length,
      pairedDirectionPolls: eligible.length,
      controls: run[0].controls,
      reasons: Object.fromEntries(
        [...new Set(dirs.map((d) => d.reason))].map((k) => [
          k,
          dirs.filter((d) => d.reason === k).length,
        ]),
      ),
    };
  });
}

// This is a retrospective scorer. No labels or results are consumed by the app.
export function evaluate(rows, labels = [], calibration = []) {
  const windows = new Map(),
    references = new Map();
  const heldOut = new Set(calibration.map((r) => slot(r.corridor, r.dir, r.at)));
  for (const row of rows) {
    for (const d of row.directions) {
      const key = slot(row.corridor, d.dir, row.observedAt);
      if (heldOut.has(key) || !row.updates.gps) continue;
      if (!windows.has(key)) windows.set(key, []);
      windows.get(key).push({ ...d, at: row.observedAt });
    }
  }
  for (const ref of labels) {
    if (
      !lengths.has(ref.corridor) ||
      ![1, -1].includes(ref.dir) ||
      !Number.isSafeInteger(ref.at) ||
      !Number.isFinite(ref.m) ||
      ref.m < 0 ||
      ref.m > lengths.get(ref.corridor) ||
      !['queue', 'negative'].includes(ref.label) ||
      !['camera', 'official'].includes(ref.source) ||
      !/^https:\/\/[^/\s]+/.test(ref.url ?? '') ||
      !ref.notes?.trim() ||
      ref.independent !== true ||
      (ref.onset != null && (!Number.isSafeInteger(ref.onset) || ref.onset > ref.at))
    )
      throw Error('Invalid independent review');
    const key = slot(ref.corridor, ref.dir, ref.at);
    references.set(key, references.has(key) ? null : ref);
  }
  const out = {
    monitored: 0,
    unlabelled: 0,
    unmatched: 0,
    conflicts: 0,
    truePositive: 0,
    trueNegative: 0,
    falseAlarm: 0,
    miss: 0,
    delaySeconds: [],
  };
  for (const [key, window] of windows) {
    if (!window.some((d) => d.pairs > 0)) continue;
    out.monitored++;
    if (!references.has(key)) {
      out.unlabelled++;
      continue;
    }
    const ref = references.get(key);
    references.delete(key);
    if (!ref) {
      out.conflicts++;
      continue;
    }
    const near = window.filter((x) => Math.abs(x.at - ref.at) <= 120);
    if (!near.some((x) => x.pairs > 0)) {
      out.unmatched++;
      continue;
    }
    const candidates = window.filter((x) => x.reason === 'possible-queue');
    const matches = near
      .filter(
        (x) =>
          x.reason === 'possible-queue' &&
          x.span &&
          x.span[0] - 450 <= ref.m &&
          x.span[1] + 450 >= ref.m,
      )
      .sort((a, b) => a.at - b.at);
    if (candidates.length && !matches.length) {
      out.unmatched++;
      continue;
    }
    if (ref.label === 'queue') {
      if (!matches.length) out.miss++;
      else {
        out.truePositive++;
        if (ref.onset != null) out.delaySeconds.push(matches[0].at - ref.onset);
      }
    } else if (matches.length) out.falseAlarm++;
    else out.trueNegative++;
  }
  out.unmatched += references.size;
  return {
    ...out,
    precision: ratio(out.truePositive, out.truePositive + out.falseAlarm),
    recall: ratio(out.truePositive, out.truePositive + out.miss),
    falseAlarmRate: ratio(out.falseAlarm, out.falseAlarm + out.trueNegative),
  };
}
