import { CONTROLS } from '../aws/controls.mjs';

// Only a reviewed subspan may support escalation. No stretch has passed
// field review yet. Keep this gate local to the build, never in a feed.
const reviewedSpans = {};
export function orderedDrops(x, y) {
  return (
    x.heading === y.heading &&
    Math.abs(x.heading) === 1 &&
    y.drop.start > x.drop.end &&
    y.drop.end - x.drop.end >= 20 &&
    (x.drop.origin - y.drop.m) * x.heading >= 100 + 2 * 30
  );
}
export function classifyGroup({ stop, signal, reviewed, count, persistent, upstream }) {
  if (stop || signal) return 'near-control';
  if (!reviewed) return 'unmapped';
  return count >= 3 && persistent >= 2 && upstream ? 'possible-queue' : 'shared-drop';
}

export function screenEvidence(active, extraStops, id, expires = Infinity) {
  const groups = [];
  let remaining = [...new Set(active)];
  while (remaining.length >= 2) {
    const best = strongest(remaining, extraStops, id);
    if (!best) break;
    const members = new Set(best.members);
    const expiry = Math.min(
      expires,
      ...best.members.map((t) =>
        Math.min(t.at + 75, t.drop.start + 300, (t.since ?? Infinity) + 300),
      ),
    );
    groups.push({ ...best.group, reason: best.state, expiry });
    remaining = remaining.filter((t) => !members.has(t));
  }
  return { state: groups[0]?.reason ?? 'insufficient', group: groups[0] ?? null, groups };
}

function strongest(active, extraStops, id) {
  const { signals, stops } = CONTROLS[id] ?? { signals: [], stops: [] };
  const all = stops.concat(extraStops ?? []);
  let best = null;
  for (const a of active)
    for (const b of active) {
      if (Math.abs(a.heading) !== 1 || a.heading !== b.heading) continue;
      const group = active.filter(
        (t) =>
          t.heading === a.heading &&
          t.drop.end >= a.drop.end &&
          t.drop.end <= a.drop.end + 120 &&
          t.drop.m >= b.drop.m &&
          t.drop.m <= b.drop.m + 450,
      );
      if (group.length < 2) continue;
      const near = (list, behind, ahead) =>
        group.some(({ drop: d, heading: h }) =>
          list.some((m) => (m - d.origin) * h >= -behind - 30 && (m - d.m) * h <= ahead + 30),
        );
      const stop = near(all, 80, 100),
        signal = near(signals, 90, 350);
      const persistent = group.filter((t) => t.at - t.drop.end >= 90).length;
      const upstream = group.some((x) => group.some((y) => orderedDrops(x, y)));
      const reviewed = reviewedSpans[id]?.some(([lo, hi]) =>
        group.every(
          ({ drop: d }) => Math.min(d.origin, d.m) - 30 >= lo && Math.max(d.origin, d.m) + 30 <= hi,
        ),
      );
      const state = classifyGroup({
        stop,
        signal,
        reviewed: reviewed && extraStops?.length && signals.length,
        count: group.length,
        persistent,
        upstream,
      });
      // Preserve conservative pilot precedence and report the span that led to it.
      const priority = ['shared-drop', 'possible-queue', 'unmapped', 'near-control'].indexOf(state);
      if (
        best &&
        (priority < best.priority ||
          (priority === best.priority && best.group.count >= group.length))
      )
        continue;
      const startAt = Math.min(...group.map((x) => x.drop.end)),
        latest = Math.max(...group.map((x) => x.at));
      const rapid = group.filter((x) => x.drop.end - x.drop.start <= 30).length;
      best = {
        members: group,
        priority,
        state,
        group: {
          count: group.length,
          dir: a.heading,
          start: Math.min(...group.map((x) => x.drop.m)),
          end: Math.max(...group.map((x) => x.drop.m)),
          latest,
          duration: latest - startAt,
          rapid,
          coarse: group.length - rapid,
          stop,
          signal,
          persistent,
          upstream,
        },
      };
    }
  return best;
}
