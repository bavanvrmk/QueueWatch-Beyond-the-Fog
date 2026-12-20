// Parked simulation only. No device, network, clock or public traffic inputs.
import { ROADS } from './roads.mjs';
import { corridor } from './traffic.mjs';

const TTL = 2000;
const MAX_RECORDS = 100;
const road = corridor(ROADS.find((r) => r.id === 'mumbai-road'));
const edges = [];
let length = 0;
for (let i = 1; i < road.xy.length; i++) {
  const a = road.xy[i - 1],
    b = road.xy[i];
  const [x, y] = road.metres(a),
    [endX, endY] = road.metres(b);
  const u = endX - x,
    v = endY - y,
    d = Math.hypot(u, v);
  if (d < 0.01) continue;
  edges.push({
    a,
    b,
    x,
    y,
    u,
    v,
    d,
    start: length,
    bearing: ((Math.atan2(u, v) * 180) / Math.PI + 360) % 360,
  });
  length += d;
}

// For the simulator. Chainage increases from Hydernagar toward Patancheru.
export function demoPosition(m, direction) {
  if (!Number.isFinite(m) || m < 0 || m > length || ![1, -1].includes(direction))
    throw new RangeError('Invalid demo position');
  const e = edges.find((e) => m <= e.start + e.d);
  const t = (m - e.start) / e.d;
  return {
    latitude: e.a[1] + t * (e.b[1] - e.a[1]),
    longitude: e.a[0] + t * (e.b[0] - e.a[0]),
    heading: (e.bearing + (direction === 1 ? 0 : 180)) % 360,
  };
}

function locate(row, now) {
  const {
    latitude,
    longitude,
    accuracyMeters: accuracy,
    heading,
    speedKmh: speed,
    timestamp,
  } = row;
  if (
    row.simulated !== true ||
    !Number.isSafeInteger(timestamp) ||
    timestamp < 0 ||
    timestamp > now ||
    now - timestamp >= TTL ||
    ![latitude, longitude, accuracy, heading, speed].every(Number.isFinite) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    accuracy < 0 ||
    accuracy > 10 ||
    heading < 0 ||
    heading >= 360 ||
    speed <= 0 ||
    speed > 160
  )
    return null;
  const [px, py] = road.metres([longitude, latitude]);
  let best = null,
    first = Infinity,
    last = -Infinity;
  for (const e of edges) {
    const x = px - e.x,
      y = py - e.y;
    const t = Math.min(1, Math.max(0, (x * e.u + y * e.v) / (e.d * e.d)));
    const offset = Math.hypot(x - t * e.u, y - t * e.v);
    if (offset > 20 + accuracy) continue;
    const angle = Math.abs(((e.bearing - heading + 540) % 360) - 180);
    const dir = angle <= 30 ? 1 : angle >= 150 ? -1 : 0;
    if (!dir || (best && best.dir !== dir)) return null;
    const m = e.start + t * e.d;
    first = Math.min(first, m);
    last = Math.max(last, m);
    if (!best || offset < best.offset) best = { m, dir, offset, speed, accuracy, timestamp };
  }
  // Reject separate plausible stretches, even when their headings agree.
  if (!best || best.offset > accuracy + 0.5 || last - first > 2 * (20 + accuracy) + 1) return null;
  return best;
}

function compare(vehicleId, observer, peer, age = 0) {
  const unknown = {
    vehicleId,
    relation: 'unknown',
    distanceMeters: null,
    closingSpeedKmh: null,
    expiresAt: null,
  };
  if (!observer || !peer || observer.timestamp !== peer.timestamp) return unknown;
  const delta = peer.m - observer.m;
  const ahead = delta * observer.dir > 0;
  const opposite = peer.dir !== observer.dir;
  if (Math.abs(delta) <= observer.accuracy + peer.accuracy + 0.5 || (opposite && !ahead))
    return unknown;
  const closing = Math.sign(delta) * (observer.speed * observer.dir - peer.speed * peer.dir);
  // Use unrounded measurements before deciding whether the order could have changed.
  if (
    Math.abs(delta) <=
    observer.accuracy + peer.accuracy + 0.5 + (Math.max(0, closing) * age) / 3600
  )
    return unknown;
  return {
    vehicleId,
    relation: opposite ? 'oncoming' : ahead ? 'ahead' : 'behind',
    distanceMeters: Math.round(Math.abs(delta)),
    closingSpeedKmh: Math.round(closing * 10) / 10 || 0,
    expiresAt: observer.timestamp + TTL,
  };
}

export function awareness(records, now) {
  if (
    !Array.isArray(records) ||
    records.length > MAX_RECORDS ||
    !Number.isSafeInteger(now) ||
    now < 0 ||
    now > Number.MAX_SAFE_INTEGER - TTL
  )
    return [];
  const tracks = projectBatch(records, now);
  const observer = tracks.get('sim-001');
  tracks.delete('sim-001');
  return Array.from(tracks, ([id, peer]) =>
    compare(id, observer, peer, observer ? now - observer.timestamp : 0),
  );
}

function projectBatch(records, now) {
  const tracks = new Map();
  for (const row of records) {
    const id = row?.vehicleId;
    if (typeof id !== 'string' || !/^sim-[0-9]{3}$/.test(id)) continue;
    tracks.set(id, tracks.has(id) ? null : locate(row, now));
  }
  return tracks;
}

// Check movement between measurements, never extrapolate a reported position.
function advance(previous, fix) {
  if (!fix) return null;
  if (!previous) return { ...fix, samples: 1 };
  const seconds = (fix.timestamp - previous.timestamp) / 1000;
  // Allow hard braking but reject implausible reported speed jumps.
  if (Math.abs(previous.speed - fix.speed) > 12 * 3.6 * seconds + 1) return null;
  const expected = (previous.dir * (previous.speed + fix.speed) * seconds) / 7.2;
  const residual = Math.abs(fix.m - previous.m - expected);
  if (previous.dir !== fix.dir || residual > previous.accuracy + fix.accuracy + 2) return null;
  return { ...fix, samples: Math.min(3, previous.samples + 1) };
}

function scored(id, observer, peer, age) {
  const result = compare(id, observer, peer, age);
  const unknown = { ...compare(id, null, null), confidence: 0 };
  if (result.relation === 'unknown') return unknown;
  const uncertainty = observer.accuracy + peer.accuracy;
  const quality = 1 - uncertainty / 40;
  const history = Math.min(observer.samples, peer.samples) / 3;
  const freshness = 1 - age / TTL;
  const confidence = Math.floor(100 * quality * history * freshness);
  return confidence ? { ...result, confidence } : unknown;
}

// One tracker per simulated session. Each packet replaces the complete roster.
export function createTracker() {
  let lastTime = -1,
    watermark = -1;
  let tracks = new Map();
  function read(now) {
    if (
      !Number.isSafeInteger(now) ||
      now < lastTime ||
      now < 0 ||
      now > Number.MAX_SAFE_INTEGER - TTL
    )
      throw new RangeError('Use a monotonic UTC simulation clock');
    lastTime = now;
    const age = now - watermark;
    if (age >= TTL) tracks.clear();
    const observer = tracks.get('sim-001');
    return Array.from(tracks, ([id, peer]) =>
      id === 'sim-001' ? null : scored(id, observer, peer, age),
    ).filter(Boolean);
  }
  function disconnect(now) {
    read(now);
    tracks.clear();
    watermark = now;
    return [];
  }
  function update(records, now) {
    const current = read(now);
    if (!Array.isArray(records) || !records.length || records.length > MAX_RECORDS)
      return disconnect(now);
    const stamp = records[0]?.timestamp;
    if (
      !Number.isSafeInteger(stamp) ||
      stamp < 0 ||
      stamp > now ||
      records.some((r) => r?.timestamp !== stamp)
    )
      return disconnect(now);
    if (stamp <= watermark || now - stamp >= TTL) return current;
    const next = projectBatch(records, now);
    for (const [id, fix] of next) next.set(id, advance(tracks.get(id), fix));
    tracks = next;
    watermark = stamp;
    return read(now);
  }
  return { update, read, disconnect };
}
