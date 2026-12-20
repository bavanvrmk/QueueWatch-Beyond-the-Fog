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
    // Mirror evaluate's first-header rule while retaining raw poll totals.
    const seen = new Set();
    const eligible = [];
    for (const row of run) {
      if (!row.updates.gps) continue;
      for (const d of row.directions) {
        const key = [d.dir, row.updates.gps].join('/');
        if (seen.has(key)) continue;
        seen.add(key);
        if (d.pairs > 0) eligible.push(d);
      }
    }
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
      pairs: count(eligible, 'pairs'),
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
function reviewLink(value) {
  if (typeof value !== 'string' || !/^https:\/\/[^/\s]/.test(value) || /\s/.test(value))
    return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

function covers(span, ref) {
  if (!Array.isArray(span) || span.length !== 2 || !span.every(Number.isFinite)) return false;
  const [start, end] = span;
  // The collector rounds the upper endpoint outwards to the next ten metres.
  const length = lengths.get(ref.corridor);
  return (
    start >= 0 &&
    start <= end &&
    start <= length &&
    end <= Math.ceil(length / 10) * 10 &&
    start - 450 <= ref.m &&
    end + 450 >= ref.m
  );
}

function calibrationSlot(r) {
  if (
    !lengths.has(r.corridor) ||
    ![1, -1].includes(r.dir) ||
    !Number.isSafeInteger(r.at) ||
    r.at < 0
  )
    throw Error('Invalid calibration window');
  return slot(r.corridor, r.dir, r.at);
}

export function evaluate(rows, labels = [], calibration = []) {
  const windows = new Map(),
    references = new Map();
  const heldOut = new Set(calibration.map(calibrationSlot));
  const seen = new Set();
  for (const row of [...rows].sort((a, b) => a.observedAt - b.observedAt)) {
    for (const d of row.directions) {
      const key = slot(row.corridor, d.dir, row.observedAt);
      const header = [row.corridor, d.dir, row.updates.gps].join('/');
      if (!row.updates.gps || seen.has(header)) continue;
      seen.add(header);
      if (heldOut.has(key)) continue;
      if (!windows.has(key)) windows.set(key, []);
      windows.get(key).push({ ...d, at: row.observedAt });
    }
  }
  for (const ref of labels) {
    if (
      !lengths.has(ref.corridor) ||
      ![1, -1].includes(ref.dir) ||
      !Number.isSafeInteger(ref.at) ||
      ref.at < 0 ||
      (ref.context != null &&
        !['routine-stop', 'signal', 'queue', 'spillback', 'opposing', 'other'].includes(
          ref.context,
        )) ||
      !Number.isFinite(ref.m) ||
      ref.m < 0 ||
      ref.m > lengths.get(ref.corridor) ||
      !['queue', 'negative'].includes(ref.label) ||
      !['camera', 'official'].includes(ref.source) ||
      !reviewLink(ref.url) ||
      !ref.notes?.trim() ||
      ref.independent !== true ||
      (ref.onset != null &&
        (!Number.isSafeInteger(ref.onset) || ref.onset < 0 || ref.onset > ref.at))
    )
      throw Error('Invalid independent review');
    const key = slot(ref.corridor, ref.dir, ref.at);
    references.set(key, references.has(key) ? null : ref);
  }
  const out = {
    monitored: 0,
    excludedCalibration: 0,
    abstentions: 0,
    byContext: {},
    unlabelled: 0,
    unmatched: 0,
    conflicts: 0,
    truePositive: 0,
    trueNegative: 0,
    falseAlarm: 0,
    miss: 0,
    delaySeconds: [],
  };
  for (const key of heldOut) {
    if (references.delete(key)) out.excludedCalibration++;
  }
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
      .filter((x) => x.reason === 'possible-queue' && covers(x.span, ref))
      .sort((a, b) => a.at - b.at);
    const localPairs = near.filter((x) => x.pairs > 0 && covers(x.span, ref));
    // A comparison somewhere along the corridor cannot establish coverage
    // of a reported queue or an independently observed clear stretch.
    if (!matches.length && (candidates.length || !localPairs.length)) {
      out.unmatched++;
      continue;
    }
    const context = (out.byContext[ref.context ?? 'unspecified'] ??= {
      truePositive: 0,
      trueNegative: 0,
      miss: 0,
      falseAlarm: 0,
      abstentions: 0,
    });
    const outcome =
      ref.label === 'queue'
        ? matches.length
          ? 'truePositive'
          : 'miss'
        : matches.length
          ? 'falseAlarm'
          : 'trueNegative';
    out[outcome]++;
    context[outcome]++;
    if (!matches.length && !localPairs.some((x) => x.reason === 'monitoring')) {
      out.abstentions++;
      context.abstentions++;
    }
    if (outcome === 'truePositive' && ref.onset != null)
      out.delaySeconds.push(matches[0].at - ref.onset);
  }
  out.unmatched += references.size;
  return {
    ...out,
    precision: ratio(out.truePositive, out.truePositive + out.falseAlarm),
    recall: ratio(out.truePositive, out.truePositive + out.miss),
    falseAlarmRate: ratio(out.falseAlarm, out.falseAlarm + out.trueNegative),
  };
}

// Include every sampled direction, even during outages. Selection by detector
// activity would reveal results to the independent reviewer.
export function reviewWindows(rows, calibration = []) {
  const excluded = new Set(calibration.map(calibrationSlot));
  const windows = new Map();
  for (const { corridor: id, observedAt } of rows) {
    const road = ROADS.find((r) => r.id === id);
    if (!road || !Number.isSafeInteger(observedAt) || observedAt < 0)
      throw Error('Invalid observation');
    const start = observedAt - (observedAt % 300);
    for (const dir of [1, -1]) {
      const key = slot(id, dir, start);
      if (excluded.has(key) || windows.has(key)) continue;
      windows.set(key, {
        corridor: id,
        road: road.ref,
        dir,
        origin: road.a,
        end: road.b,
        startUTC: new Date(start * 1000).toISOString(),
        endExclusiveUTC: new Date((start + 300) * 1000).toISOString(),
      });
    }
  }
  return [...windows.values()];
}
