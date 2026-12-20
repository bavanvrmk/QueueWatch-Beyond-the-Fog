import { createDetector } from './braking.mjs';
import { screenEvidence } from './groups.mjs';
import { fresh, readGPS } from './traffic.mjs';

export function sessionMonitor(road) {
  const tracks = new Map(),
    ids = new Map();
  const paired = new Map();
  let until = 0,
    updates = 0,
    detector = createDetector(
      {},
      { tracks, onPair: (dir, t) => paired.set(dir, Math.max(t, paired.get(dir) ?? 0)) },
    );
  function clear() {
    tracks.clear();
    ids.clear();
    until = 0;
    updates = 0;
    paired.clear();
  }
  function ingest(body, now) {
    if (now >= until) {
      clear();
      until = now + 300;
    }
    const frame = readGPS(road, body, now, (id) => id);
    if (frame.invalidHeader) {
      clear();
      return frame;
    }
    // Keep aliases for matched vehicles only, scoped to this tab and time window.
    for (const f of frame.observations) {
      if (!ids.has(f.key)) ids.set(f.key, ids.size + 1);
      f.key = ids.get(f.key);
    }
    frame.rejected = frame.rejected
      .filter((x) => ids.has(x.key))
      .map((x) => ({ key: ids.get(x.key), at: x.at }));
    detector(road.id, frame, now, until);
    updates++;

    delete frame.rejected;
    for (const f of frame.observations) delete f.key;
    return frame;
  }
  function measure(data, now, dir = 0) {
    if (now >= until || !data.gps) clear();
    const compared = [...paired].some(
      ([heading, at]) => (!dir || dir === heading) && fresh(at, now, 75),
    );
    const hasSpeed = data.fixes.some((f) => f.kph !== null);
    const active = (hasSpeed ? [...tracks.values()] : []).filter(
      (t) =>
        t.drop &&
        (!dir || t.heading === dir) &&
        fresh(t.at, now, 75) &&
        fresh(t.drop.start, now, 300),
    );
    const rapid = active.filter((t) => t.drop.end - t.drop.start <= 30).length;
    const view = screenEvidence(
      active,
      data.segments.flatMap((s) => [s.start, s.end]),
      road.id,
      until,
    );
    const state = !data.fixes.length
      ? 'unavailable'
      : !hasSpeed
        ? 'position-only'
        : view.group
          ? view.state
          : active.length
            ? 'isolated'
            : !compared
              ? 'waiting'
              : 'monitoring';
    return {
      source: 'direct-session',
      direction: dir,
      state,
      updates,
      active: active.length,
      rapid,
      coarse: active.length - rapid,
      group: view.group,
      groups: view.groups,
    };
  }
  return { clear, ingest, measure };
}
