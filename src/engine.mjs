// Chainage increases eastward. Cell m covers [m, m + CELL) on either carriageway.
export const CELL = 100;
export const TTL = 45;
export const LANES = ['east', 'west'];
const LIMIT = 4096;
const integer = (v) => Number.isSafeInteger(v) && v >= 0;
const aligned = (v) => integer(v) && v % CELL === 0 && v < 10_000_000;

export function estimate(input) {
  const { now, road, lane, incident, rows } = input ?? {};
  if (
    !integer(now) ||
    typeof road !== 'string' ||
    !/^[A-Za-z0-9_-]{1,40}$/.test(road) ||
    !LANES.includes(lane) ||
    !aligned(incident) ||
    !Array.isArray(rows) ||
    rows.length > LIMIT
  )
    throw new TypeError('Invalid corridor or observation batch');
  const counts = { other: 0, stale: 0, future: 0, invalid: 0, duplicate: 0 };
  const cells = new Map();
  for (const r of rows) {
    if (
      !r ||
      typeof r.road !== 'string' ||
      !LANES.includes(r.lane) ||
      !aligned(r.m) ||
      !integer(r.at) ||
      !Number.isFinite(r.kph) ||
      r.kph < 0 ||
      r.kph > 200
    ) {
      counts.invalid++;
      continue;
    }
    if (r.road !== road || r.lane !== lane) {
      counts.other++;
      continue;
    }
    if (r.at > now) {
      counts.future++;
      continue;
    }
    if (now - r.at > TTL) {
      counts.stale++;
      continue;
    }
    const old = cells.get(r.m);
    if (old) counts.duplicate++;
    // An older reading never replaces a newer one. Same-time disagreements are unresolved.
    if (!old || r.at > old.at) cells.set(r.m, { at: r.at, kph: r.kph });
    else if (r.at === old.at && r.kph !== old.kph) old.kph = null;
  }
  const speed = (m) => cells.get(m)?.kph;
  const stopped = (m) => speed(m) != null && speed(m) <= 15;
  let start = incident;
  const direction = lane === 'east' ? 1 : -1;
  const upstream = () => (direction === 1 ? start - CELL : start);
  while (stopped(upstream())) start -= direction * CELL;
  const length = Math.abs(incident - start);
  const reason =
    length < 2 * CELL
      ? 'insufficient'
      : speed(upstream()) == null
        ? 'gap'
        : speed(upstream()) < 35
          ? 'transition'
          : 'bounded';
  const bounded = reason === 'bounded';
  return {
    reason,
    tail: bounded ? start : null,
    extent: bounded ? length : null,
    observedSlow: length,
    counts,
    cells: [...cells].sort(([a], [b]) => a - b).map(([m, r]) => ({ m, ...r })),
  };
}

// Use adjacent snapshots only. A disappearing queue is not evidence of a clear road.
export function compare(previous, current) {
  if (!previous || ['road', 'lane', 'incident'].some((k) => previous[k] !== current[k]))
    return null;
  const dt = current.now - previous.now;
  if (dt <= 0 || dt > TTL) return null;
  const a = estimate(previous),
    b = estimate(current);
  if (a.tail === null || b.tail === null) return null;
  const shift = (a.tail - b.tail) * (current.lane === 'east' ? 1 : -1);
  return { shift, seconds: dt, upstreamKph: Math.round((shift * 36) / dt) / 10 };
}
