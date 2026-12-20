import { FIX_TTL, fresh } from './traffic.mjs';

export const defaults = Object.freeze({
  loss: 20, from: 25, slow: 15, minSeconds: 4, rapidSeconds: 30, maxSeconds: 75,
  maxMetresPerSecond: 55, jitter: 30,
});

export function createDetector(options = {}, resume = {}) {
  const cfg = { ...defaults, ...options };
  const tracks = resume.tracks ?? new Map();
  let corridor = resume.corridor, epoch = resume.epoch;
  return function update(id, frame, now, rotateAt = Infinity) {
    const exclusions = {}, intervals = { short: 0, rapid: 0, coarse: 0, long: 0 };
    const events = { rapid: 0, coarse: 0 };
    const contributors = new Set();
    const exclude = (name) => (exclusions[name] = (exclusions[name] ?? 0) + 1);
    const available = (!frame?.source || frame.source === 'bus') && !frame?.invalidHeader && fresh(frame?.time, now, FIX_TTL) && now < rotateAt;
    if (id !== corridor || epoch !== rotateAt || !available) {
      tracks.clear();
      corridor = id;
      epoch = rotateAt;
    }
    // Expire before pairing. A delayed fix can otherwise bridge a stale track.
    for (const [key, track] of tracks) {
      if (!fresh(track.at, now, FIX_TTL) || now - track.since >= 300) tracks.delete(key);
    }
    if (!available) exclude('outage');
    else {
      // A newer conflicting, off-road or crossing fix breaks continuity even
      // when there is no usable replacement in this poll.
      for (const { key, at } of frame.rejected ?? []) {
        const old = tracks.get(key);
        if (old && old.at <= at && fresh(at, now, FIX_TTL)) {
          // Retain only the timestamp so an older frame cannot restart this track.
          tracks.set(key, { at, since: old.since, invalid: true, rejected: true });
          exclude('lostMatch');
        }
      }
    }
    for (const fix of available ? frame.observations : []) {
      const { key, at, kph, m } = fix;
      if ((fix.source && fix.source !== 'bus') || !key || !Number.isFinite(m) || !fresh(at, now, FIX_TTL)) {
        exclude('invalid');
        continue;
      }
      const old = tracks.get(key);
      if (old?.rejected && at <= old.at) {
        exclude('reversed');
        continue;
      }
      if (old && at <= old.at) {
        if (at === old.at && (kph !== old.kph || m !== old.m || fix.dir !== old.dir)) {
          old.drop = null;
          old.invalid = true;
          exclude('conflict');
        } else exclude(at === old.at ? 'duplicate' : 'reversed');
        continue;
      }
      const next = { ...fix, since: old?.since ?? now };
      tracks.set(key, next);
      const dt = old ? at - old.at : 0;
      const band = dt < cfg.minSeconds ? 'short' : dt <= cfg.rapidSeconds ? 'rapid'
        : dt <= cfg.maxSeconds ? 'coarse' : 'long';
      if (old && !old.rejected) intervals[band]++;
      next.heading = kph === 0
        ? (old && !old.invalid && dt <= cfg.maxSeconds ? old.heading : 0)
        : fix.dir;
      // Offline replays can bypass readGPS. Break continuity on impossible speeds.
      if (kph != null && (!Number.isFinite(kph) || kph < 0 || kph > cfg.maxMetresPerSecond * 3.6)) {
        next.invalid = true;
        exclude('invalidSpeed');
        continue;
      }
      if (kph == null || ![1, -1].includes(next.heading)) {
        next.invalid = true;
        exclude(kph == null ? 'missingSpeed' : 'direction');
        continue;
      }
      if (!old || old.invalid) continue;
      // Sustained slow evidence must also be plausible at the slow-speed
      // threshold. The absolute vehicle ceiling alone permits kilometre jumps.
      const limit = old.kph <= cfg.slow && kph <= cfg.slow
        ? Math.min(cfg.maxMetresPerSecond, cfg.slow / 3.6)
        : cfg.maxMetresPerSecond;
      if (band === 'long' || next.heading !== old.heading ||
          (m - old.m) * next.heading < -cfg.jitter ||
          Math.abs(m - old.m) > limit * dt + cfg.jitter) {
        exclude(band === 'long' ? 'gap' : next.heading !== old.heading ? 'reversal' : 'displacement');
        continue;
      }
      if (old.drop && kph <= cfg.slow) {
        // Do not grant a fresh jitter allowance for every step of a slow run.
        const travel = (m - old.drop.m) * next.heading;
        if (travel < -cfg.jitter || travel > limit * (at - old.drop.end) + cfg.jitter) {
          exclude('displacement');
          continue;
        }
        next.drop = old.drop;
      } else if (old.drop) {
        exclude('recovery');
      }
      if (band === 'short') {
        exclude('short');
        continue;
      }
      resume.onPair?.(next.heading, at);
      if (old.kph >= cfg.from && kph <= cfg.slow && old.kph - kph >= cfg.loss) {
        next.drop = { start: old.at, end: at, m, origin: old.m };
        events[band]++;
        contributors.add(key);
      }
    }
    let activeBuses = 0;
    for (const track of tracks.values()) {
      if (!track.drop) continue;
      const expiry = Math.min(track.at + cfg.maxSeconds, track.drop.start + 300,
        track.since + 300, rotateAt);
      if (now > expiry) {
        track.drop = null;
        continue;
      }
      activeBuses++;
    }
    return {
      corridor: id, observedAt: now, intervals, exclusions, events,
      distinctBuses: contributors.size, activeBuses,
      queueTail: null,
    };
  };
}
