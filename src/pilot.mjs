import { ROADS } from './roads.mjs';
import { corridor, requestFeed, currentData, median, fresh, directionQuality } from './traffic.mjs';

export const pilotRoad = corridor(ROADS.find((r) => r.id === 'mumbai-road'));
export const epoch = () => Math.floor(Date.now() / 1000);

// Restrict admission to 60 s so every included fix remains within 120 s
// throughout the public snapshot's maximum 60 s lifetime.
export async function sample(signal = AbortSignal.timeout(10000)) {
  const gps = await requestFeed(pilotRoad, 'gps', signal);
  return summarize(gps, epoch());
}
export function summarize(gps, now) {
  if (!fresh(gps.time, now, 60)) throw Error('No current header');
  const fixes = currentData({ gps }, now).fixes.filter((f) => fresh(f.at, now, 60));
  const speeds = fixes.filter((f) => Number.isFinite(f.kph)).map((f) => f.kph);
  return {
    corridor: pilotRoad.id,
    observedAt: now,
    sourceAt: gps.time,
    updates: { gps: gps.time, speeds: null, alerts: null },
    sampleCounts: { gps: fixes.length, speeds: null, alerts: null },
    expiresAt: now + 60,
    newestFix: fixes.length ? Math.max(...fixes.map((f) => f.at)) : null,
    directionQuality: directionQuality(fixes),
    fixCount: fixes.length,
    speedCount: speeds.length,
    medianKph: median(speeds),
  };
}

// Rebuild a whitelist on read. Database TTL removal is asynchronous.
export function publish(row, now = epoch()) {
  if (!row || row.corridor !== pilotRoad.id) return null;
  const { observedAt, sourceAt, expiresAt, newestFix, fixCount, speedCount, medianKph } = row;
  if (
    !Number.isSafeInteger(observedAt) ||
    !Number.isSafeInteger(sourceAt) ||
    !fresh(observedAt, now, 59) ||
    expiresAt !== observedAt + 60 ||
    !fresh(sourceAt, observedAt, 60)
  )
    return null;
  if (
    !Number.isSafeInteger(fixCount) ||
    !Number.isSafeInteger(speedCount) ||
    speedCount < 0 ||
    fixCount < speedCount
  )
    return null;
  if (
    fixCount
      ? !Number.isSafeInteger(newestFix) || !fresh(newestFix, observedAt, 60)
      : newestFix !== null
  )
    return null;
  if (
    speedCount
      ? !Number.isFinite(medianKph) || medianKph < 0 || medianKph > 198
      : medianKph !== null
  )
    return null;
  return {
    corridor: pilotRoad.id,
    observedAt,
    sourceAt,
    expiresAt,
    newestFix,
    updates: {
      gps: sourceAt,
      speeds:
        fresh(row.updates?.speeds, now, 1200) &&
        Number.isSafeInteger(row.updates.speeds) &&
        row.updates.speeds <= observedAt
          ? row.updates.speeds
          : null,
      alerts: null,
    },
    sampleCounts: {
      gps: fixCount,
      speeds:
        Number.isSafeInteger(row.sampleCounts?.speeds) &&
        row.sampleCounts.speeds >= 0 &&
        Number.isSafeInteger(row.updates?.speeds) &&
        row.updates.speeds <= observedAt &&
        fresh(row.updates.speeds, now, 1200)
          ? row.sampleCounts.speeds
          : null,
      alerts: null,
    },
    directionQuality: safeQuality(row.directionQuality, fixCount),
    fixCount,
    speedCount,
    medianKph,
    state: !fixCount ? 'no-fixes' : !speedCount ? 'position-only' : 'observed',
    queueTail: null,
    visibility: null,
    ...safeEvidence(row.evidence, now, observedAt),
  };
}

// Match the conservative precedence of screenEvidence across the two directions.
export function combinedScreen(directions) {
  const priority = ['near-control', 'unmapped', 'possible-queue', 'shared-drop', 'insufficient'];
  return priority.find((s) => directions.some((d) => d.screen === s));
}

function safeEvidence(e, now, at) {
  if (!e || !Number.isSafeInteger(e.until) || e.until <= now || e.until > at + 60) return {};
  const { rapid, coarse, active, screen, until } = e;
  if (![rapid, coarse, active].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 10000))
    return {};
  if (
    !['insufficient', 'near-control', 'unmapped', 'shared-drop', 'possible-queue'].includes(screen)
  )
    return {};
  const intervals = {};
  for (const k of ['short', 'rapid', 'coarse', 'long']) {
    if (Number.isSafeInteger(e.intervals?.[k]) && e.intervals[k] >= 0)
      intervals[k] = e.intervals[k];
  }
  const evidence = { rapid, coarse, active, screen, until, intervals };
  if (e.directions !== undefined) {
    if (!Array.isArray(e.directions) || e.directions.length !== 2) return {};
    const directions = [1, -1].map((dir, i) => safeDirection(e.directions[i], dir, at, until));
    if (directions.some((d) => !d)) return {};
    if (directions.reduce((n, d) => n + d.rapid + d.coarse, 0) !== active) return {};
    if (combinedScreen(directions) !== screen) return {};
    evidence.directions = directions;
  }
  return { evidence };
}

function safeDirection(d, dir, at, until) {
  const countOK = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 10000;
  if (!d || d.dir !== dir || !countOK(d.rapid) || !countOK(d.coarse)) return null;
  const result = { dir, rapid: d.rapid, coarse: d.coarse, screen: d.screen, group: null };
  if (d.screen === 'insufficient') return d.group === null ? result : null;
  if (!d.group) return null;
  const { count, start, end, latest, duration, rapid, coarse, stop, signal, persistent, upstream } =
    d.group;
  if (
    d.group.dir !== dir ||
    ![count, rapid, coarse, duration, persistent].every(countOK) ||
    count < 2 ||
    rapid + coarse !== count ||
    rapid > d.rapid ||
    coarse > d.coarse ||
    persistent > count ||
    duration > 300 ||
    !Number.isSafeInteger(latest) ||
    !fresh(latest, at, 75) ||
    until > latest + 75 ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start > end ||
    end > pilotRoad.length ||
    end - start > 450 ||
    ![stop, signal, upstream].every((flag) => typeof flag === 'boolean')
  )
    return null;
  if (!['near-control', 'unmapped', 'shared-drop', 'possible-queue'].includes(d.screen))
    return null;
  if ((stop || signal) !== (d.screen === 'near-control')) return null;
  if (d.screen === 'possible-queue' && (count < 3 || persistent < 2 || duration < 90 || !upstream))
    return null;
  result.group = {
    dir,
    count,
    start,
    end,
    latest,
    duration,
    rapid,
    coarse,
    stop,
    signal,
    persistent,
    upstream,
  };
  return result;
}

// Older snapshots only carry combined poll totals. Never split them by direction
// or confuse new drops with the active bus count.
export function operatorView(row, direction = 0) {
  const e = row?.evidence;
  const empty = { direction, active: null, rapid: null, coarse: null, group: null };
  if (!row || !row.fixCount) return { ...empty, state: 'unavailable' };
  if (!row.speedCount) return { ...empty, state: 'position-only' };
  if (!e) return { ...empty, state: 'no-history' };
  if (!e.directions) {
    if (direction) return { ...empty, state: 'no-history' };
    return { ...empty, active: e.active, state: 'legacy', screen: e.screen };
  }
  const selected = e.directions.filter((d) => !direction || direction === d.dir);
  const rapid = selected.reduce((n, d) => n + d.rapid, 0);
  const coarse = selected.reduce((n, d) => n + d.coarse, 0);
  const screen = direction ? selected[0].screen : e.screen;
  const group =
    selected
      .filter((d) => d.screen === screen && d.group)
      .map((d) => d.group)
      .sort((a, b) => b.count - a.count)[0] ?? null;
  const state = group ? screen : rapid + coarse ? 'isolated' : 'insufficient';
  return { direction, active: rapid + coarse, rapid, coarse, state, group };
}

function safeQuality(value, total) {
  if (!value) return null;
  const { forward, reverse, unknown } = value;
  if (
    ![forward, reverse, unknown].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    forward + reverse + unknown !== total
  )
    return null;
  return { forward, reverse, unknown };
}
