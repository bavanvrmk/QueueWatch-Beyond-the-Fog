// Bounded read-only run. Persist no raw positions, individual drops or report text.
import { setTimeout as wait } from 'node:timers/promises';
import { createCollector } from '../src/observe.mjs';
import { ROADS } from '../src/roads.mjs';
import { createDetector } from '../src/braking.mjs';
import { screenEvidence } from '../src/groups.mjs';
import { CONTROLS } from '../aws/controls.mjs';

const n = Number(process.argv[2] ?? 1);
if (!Number.isInteger(n) || n < 1 || n > 30) throw Error('Use 1–30 polls');
const ids = ROADS.map((r) => r.id);
const collect = createCollector();
const states = new Map(
  ids.map((id) => {
    const tracks = new Map(),
      pairs = [];
    const detect = createDetector({}, { tracks, onPair: (dir) => pairs.push(dir) });
    return [id, { tracks, pairs, detect }];
  }),
);
for (let i = 0; i < n; i++) {
  const started = Date.now();
  const rows = await collect(ids, (id, frame, at, expiry) => {
    const s = states.get(id);
    s.pairs.length = 0;
    s.poll = s.detect(id, frame, at, expiry);
  });
  for (const data of rows) {
    const id = data.corridor,
      s = states.get(id),
      p = s.poll;
    const stops = data.links.flatMap((l) => [l.start, l.end]);
    const directions = [1, -1].map((dir) => {
      const active = [...s.tracks.values()].filter(
        (t) => t.heading === dir && t.drop && data.observedAt - t.at <= 75,
      );
      const { state, group } = screenEvidence(active, stops, id);
      const pairs = s.pairs.filter((d) => d === dir).length;
      const reason = !data.sourceAt
        ? 'outage'
        : !data.fixCount
          ? 'no-fixes'
          : !data.speedCount
            ? 'position-only'
            : group
              ? state
              : active.length
                ? 'isolated'
                : pairs
                  ? 'monitoring'
                  : 'no-pair';
      return {
        dir,
        pairs,
        active: active.length,
        reason,
        span: group ? [Math.floor(group.start / 10) * 10, Math.ceil(group.end / 10) * 10] : null,
      };
    });
    console.log(
      JSON.stringify({
        corridor: id,
        observedAt: data.observedAt,
        updates: data.updates,
        fixes: data.fixCount,
        speeds: data.speedCount,
        quality: data.directionQuality,
        links: data.sampleCounts.speeds,
        alerts: data.sampleCounts.alerts,
        controls: { stops: CONTROLS[id].stops.length, signals: CONTROLS[id].signals.length },
        health: Object.fromEntries(Object.entries(data.health).map(([k, v]) => [k, v.status])),
        offsetExcluded: data.health.gps.reasons.ambiguousOffset ?? 0,
        crossings: data.health.gps.reasons.crossing ?? 0,
        intervals: p.intervals,
        exclusions: p.exclusions,
        events: p.events,
        directions,
      }),
    );
  }
  if (i + 1 < n) await wait(Math.max(0, started + 10000 - Date.now()));
}
