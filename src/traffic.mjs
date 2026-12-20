// GPS cell counts and bus journey medians are separate measurements.
export const FIX_TTL = 120,
  WINDOW_TTL = 1200,
  ALERT_TTL = 1800;
// The outer 55 m search also catches parallel service roads. Only the
// inner band contributes fixes. This heuristic cannot identify a carriageway.
export const GPS_MATCH_METRES = 20;
const rad = Math.PI / 180;
const number = (v) => Number.isFinite(v) && v >= 0;
const point = (p) => Array.isArray(p) && p.length >= 2 && p.slice(0, 2).every(Number.isFinite);
const dist = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]);
export function corridor(road) {
  const { xy } = road,
    [lon, lat] = xy[0],
    dx = 111195 * Math.cos(lat * rad);
  const metres = ([x, y]) => [(x - lon) * dx, (y - lat) * 111195];
  const coords = xy.map(metres),
    edges = [];
  let length = 0;
  for (let i = 1; i < coords.length; i++) {
    const [x, y] = coords[i - 1],
      u = coords[i][0] - x,
      v = coords[i][1] - y,
      d = Math.hypot(u, v);
    if (d < 0.01) continue;
    edges.push({ x, y, u, v, d, m: length, bearing: (Math.atan2(u, v) / rad + 360) % 360 });
    length += d;
  }
  const range = (axis) => xy.map((p) => p[axis]);
  const bbox = [
    Math.min(...range(0)) - 0.003,
    Math.min(...range(1)) - 0.003,
    Math.max(...range(0)) + 0.003,
    Math.max(...range(1)) + 0.003,
  ].map((v) => Number(v.toFixed(5)));
  function project(pt, max = 55) {
    if (!point(pt) || pt[0] < bbox[0] || pt[0] > bbox[2] || pt[1] < bbox[1] || pt[1] > bbox[3])
      return null;
    const [a, b] = metres(pt);
    let hit = null;
    for (const { x, y, u, v, d, m, bearing } of edges) {
      const f = Math.max(0, Math.min(1, ((a - x) * u + (b - y) * v) / (d * d)));
      const offset = Math.hypot(a - x - u * f, b - y - v * f);
      if (offset <= max && (!hit || offset < hit.offset)) hit = { offset, m: m + f * d, bearing };
    }
    return hit;
  }
  return { ...road, length, bbox, project, metres };
}
export function feedURLs(r) {
  const traffic = 'https://api.reclaim.city/traffic/v1/' + r.city;
  return {
    gps: `https://maps.reclaim.city/${r.network}/rt/vehicle_positions.json`,
    speeds: traffic + '/speeds?bbox=' + r.bbox.join(','),
    ...(r.city === 'andhra-pradesh'
      ? {}
      : { alerts: traffic + '/alerts?state=active&bbox=' + r.bbox.join(',') }),
  };
}
export function timestamp(x) {
  if (typeof x === 'string' && /^\d+$/.test(x)) x = Number(x);
  return Number.isSafeInteger(x) && x > 0 ? x : null;
}
export function fresh(t, now, limit) {
  return !!t && t <= now && now - t <= limit;
}
export function readGPS(r, body, now = Math.floor(Date.now() / 1000), keyFor) {
  const time = timestamp(body?.header?.timestamp);
  if (!time || !Array.isArray(body.entity)) throw Error('Invalid vehicle feed');
  const seen = new Map(), observations = [], reasons = {};
  const count = (reason) => (reasons[reason] = (reasons[reason] ?? 0) + 1);
  if (!fresh(time, now, FIX_TTL)) {
    count(time > now ? 'futureHeader' : 'staleHeader');
    return { time, observations, reasons, invalidHeader: true };
  }
  // Resolve identity across the whole network before matching to a road.
  for (const row of body.entity) {
    const v = row?.vehicle, p = v?.position, at = timestamp(v?.timestamp);
    const id = v?.vehicle?.id;
    if (typeof id !== 'string' || !id.trim()) {
      count('missingIdentity');
      continue;
    }
    if (!at || !point([p?.longitude, p?.latitude]) ||
        Math.abs(p.longitude) > 180 || Math.abs(p.latitude) > 90) {
      count('invalid');
      continue;
    }
    if (!fresh(at, now, FIX_TTL)) {
      count(at > now ? 'future' : 'stale');
      continue;
    }
    const old = seen.get(id);
    if (old && old.at !== at) count('older');
    if (!old || old.at < at) seen.set(id, { at, p });
    else if (old.at === at) {
      if (['longitude', 'latitude', 'speed', 'bearing'].some((k) => p[k] !== old.p[k])) {
        old.conflict = true;
        count('conflict');
      } else count('duplicate');
    }
  }
  const rejected = [];
  for (const [id, { at, p, conflict }] of seen) {
    if (conflict) {
      if (keyFor) rejected.push({ key: keyFor(id), at });
      continue;
    }
    const hit = r.project([p.longitude, p.latitude]);
    if (!hit) {
      if (keyFor) rejected.push({ key: keyFor(id), at });
      count('offRoad');
      continue;
    }
    if (hit.offset > GPS_MATCH_METRES) {
      if (keyFor) rejected.push({ key: keyFor(id), at });
      count('ambiguousOffset');
      continue;
    }
    const kph = number(p.speed) && p.speed <= 55 ? p.speed * 3.6 : null;
    // Compare in degrees so the inclusive 40° boundary is symmetric.
    let dir = 0;
    if (number(p.bearing) && p.bearing <= 360 && kph !== 0) {
      const delta = Math.abs(p.bearing - hit.bearing);
      const angle = Math.min(delta, 360 - delta);
      if (angle <= 40) dir = 1;
      else if (angle >= 140) dir = -1;
      else {
        if (keyFor) rejected.push({ key: keyFor(id), at });
        count('crossing');
        continue;
      }
    }
    if (kph === null) count('missingSpeed');
    observations.push({ at, m: Math.round(hit.m), kph, dir,
      ...(keyFor ? { key: keyFor(id) } : {}) });
  }
  return { time, observations, reasons, ...(keyFor ? { rejected } : {}) };
}
function checkGeo(body, r) {
  const time = timestamp(body?.freshness?.source_updated);
  if (!time || body.freshness.ok !== true || body.city !== r.city || !Array.isArray(body.features))
    throw Error('No verified source update');
  return time;
}
export function readSpeeds(r, body) {
  const time = checkGeo(body, r);
  if (body.when !== 'now' || body.now_window_min !== 60)
    throw Error('Unsupported observation window');
  const segments = [];
  for (const f of body.features) {
    const p = f?.properties,
      line = f?.geometry?.coordinates;
    if (
      !p ||
      f.geometry?.type !== 'LineString' ||
      !Array.isArray(line) ||
      line.length < 2 ||
      !number(p.speed_kmph_now) ||
      p.speed_kmph_now > 160 ||
      !Number.isInteger(p.buses_last_hour) ||
      p.buses_last_hour < 1
    )
      continue;
    // Reject links crossing the highway or detouring away between stops.
    const a = r.project(line[0], 85),
      b = r.project(line.at(-1), 85);
    if (!a || !b || Math.abs(a.m - b.m) < 100) continue;
    let valid = true;
    for (let i = 1; i < line.length && valid; i++) {
      const u = line[i - 1],
        v = line[i];
      if (!point(v) || !r.project(v, 85)) {
        valid = false;
        break;
      }
      const n = Math.ceil(dist(r.metres(u), r.metres(v)) / 100);
      for (let j = 1; j < n; j++)
        if (!r.project([u[0] + ((v[0] - u[0]) * j) / n, u[1] + ((v[1] - u[1]) * j) / n], 85)) {
          valid = false;
          break;
        }
    }
    if (!valid) continue;
    const usual =
      number(p.speed_kmph_typical) && p.speed_kmph_typical > 0 ? p.speed_kmph_typical : null;
    segments.push({
      from: p.from_stop || 'Unnamed stop',
      to: p.to_stop || 'Unnamed stop',
      start: Math.round(a.m),
      end: Math.round(b.m),
      dir: Math.sign(b.m - a.m),
      kph: p.speed_kmph_now,
      count: p.buses_last_hour,
      usual,
      slower: usual !== null && p.buses_last_hour >= 3 && p.speed_kmph_now <= 0.75 * usual,
    });
  }
  return { time, segments: segments.sort((a, b) => b.count - a.count) };
}
export function readAlerts(r, body) {
  const time = checkGeo(body, r),
    reports = [];
  for (const f of body.features) {
    const g = f?.geometry,
      p = f?.properties;
    const pt = g?.type === 'Point' ? g : g?.geometries?.find((x) => x.type === 'Point');
    const loc = r.project(pt?.coordinates, 175);
    if (!loc || p?.status !== 'active') continue;
    reports.push({
      m: Math.round(loc.m),
      agency: p.agency,
      type: p.type,
      place: p.place,
      start: timestamp(p.start),
      end: timestamp(p.end),
    });
  }
  return { time, reports };
}
export const decoders = { gps: readGPS, speeds: readSpeeds, alerts: readAlerts };
export function currentData(feeds, now) {
  const gps = !feeds.gps?.invalidHeader && fresh(feeds.gps?.time, now, FIX_TTL) ? feeds.gps : null;
  const speeds = fresh(feeds.speeds?.time, now, WINDOW_TTL) ? feeds.speeds : null;
  const alerts = fresh(feeds.alerts?.time, now, ALERT_TTL) ? feeds.alerts : null;
  return {
    gps,
    speeds,
    alerts,
    fixes: gps?.observations.filter((x) => fresh(x.at, now, FIX_TTL)) ?? [],
    segments: speeds?.segments ?? [],
    reports:
      alerts?.reports.filter((x) => (!x.end || x.end > now) && (!x.start || x.start <= now)) ?? [],
  };
}
export async function requestFeed(r, kind, signal, monitor) {
  const response = await fetch(feedURLs(r)[kind], {
    signal,
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw Error('HTTP ' + response.status);
  const body = await response.json();
  if (signal?.aborted) throw signal.reason;
  if (monitor && kind === 'gps') return monitor.ingest(body, Math.floor(Date.now()/1000));
  return decoders[kind](r, body);
}

export const median = (a) => {
  a.sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length ? (a[m] + a[a.length - 1 - m]) / 2 : null;
};
export function directionQuality(fixes) {
  const forward = fixes.filter(f=>f.dir===1).length;
  const reverse = fixes.filter(f=>f.dir===-1).length;
  return { forward, reverse, unknown: fixes.length-forward-reverse };
}
export function snapshot(r, feeds, t) {
  const d = currentData(feeds, t);
  return {
    corridor: r.id,
    observedAt: t,
    sources: feedURLs(r),
    sourceAt: d.gps?.time ?? null,
    directionQuality: d.gps ? directionQuality(d.fixes) : null,
    sampleCounts: {gps:d.gps ? d.fixes.length : null, speeds:d.speeds ? d.segments.length : null, alerts:d.alerts ? d.reports.length : null},
    updates: Object.fromEntries(Object.keys(feedURLs(r)).map((k) => [k, d[k]?.time ?? null])),
    newestFix: d.fixes.length ? Math.max(...d.fixes.map((f) => f.at)) : null,
    fixCount: d.gps ? d.fixes.length : null,
    speedCount: d.gps ? d.fixes.filter((f) => f.kph !== null).length : null,
    medianKph: median(d.fixes.filter((f) => f.kph !== null).map((f) => f.kph)),
    links: d.segments,
    alerts: d.reports,
    queueTail: null,
  };
}
