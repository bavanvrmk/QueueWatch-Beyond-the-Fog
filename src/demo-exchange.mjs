import { awareness } from './cooperative.mjs';
import { demoBatch } from './cooperative-replay.mjs';
import { createHash } from 'node:crypto';

export const limit = 4096;
const lifetime = 2000;

function reply(statusCode, fields) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify({ simulated: true, ...fields }),
  };
}

// Accept only the shared generator's data. A caller-controlled flag alone is insufficient.
function scenario(records, elapsed) {
  if (
    !Array.isArray(records) ||
    records.length < 2 ||
    records.length > 6 ||
    !Number.isSafeInteger(elapsed) ||
    elapsed < 0 ||
    elapsed > 60000
  )
    return;
  const stamp = records[0]?.timestamp;
  if (!Number.isSafeInteger(stamp) || stamp < elapsed || stamp > Number.MAX_SAFE_INTEGER - lifetime)
    return;
  const ids = records.map((r) => r?.vehicleId);
  if (!ids.includes('sim-001') || new Set(ids).size !== ids.length) return;
  for (const direction of [1, -1]) {
    const generated = demoBatch(stamp - elapsed, elapsed, direction);
    const valid = records.every((r) => {
      const expected = generated.find((e) => e.vehicleId === r?.vehicleId);
      if (
        !expected ||
        r.simulated !== true ||
        Object.keys(r).length !== Object.keys(expected).length
      )
        return false;
      return Object.keys(expected).every(
        (k) =>
          r[k] === expected[k] ||
          (['latitude', 'longitude', 'heading'].includes(k) &&
            Number.isFinite(r[k]) &&
            Math.abs(r[k] - expected[k]) <= 1e-7),
      );
    });
    if (valid) return { stamp, direction, elapsed, ids };
  }
}

function render(item, clock) {
  if (!item) return reply(404, { error: 'missing' });
  const { stamp, direction, elapsed, ids } = item;
  const expiresAt = stamp + lifetime;
  const now = clock();
  if (now < stamp || now >= expiresAt) return reply(410, { error: 'expired' });
  // Regenerate trusted coordinates but preserve the caller's peer order as in #31.
  const batch = demoBatch(stamp - elapsed, elapsed, direction);
  const records = ids.map((id) => batch.find((r) => r.vehicleId === id));
  const results = awareness(records, now);
  return clock() >= expiresAt
    ? reply(410, { error: 'expired' })
    : reply(200, { timestamp: stamp, expiresAt, results });
}

export function exchange(store, clock = Date.now, record = () => {}) {
  async function handle(event) {
    const ctx = event.requestContext,
      iam = ctx?.authorizer?.iam;
    if (!iam?.userArn || !iam?.accountId) return reply(403, { error: 'unauthorized' });
    const h = event.headers ?? {};
    const session = h['x-demo-session'];
    if (typeof session !== 'string' || !/^[a-zA-Z0-9_-]{16,64}$/.test(session))
      return reply(400, { error: 'session' });
    const key = createHash('sha256')
      .update(JSON.stringify([iam.accountId, iam.userArn, iam.userId, session]))
      .digest('hex');
    if (event.routeKey === 'GET /demo/awareness') {
      if (event.body) return reply(400, { error: 'unexpected_body' });
      return render(await store.get(key), clock);
    }
    if (event.routeKey !== 'POST /demo/vehicles') return reply(404, { error: 'route' });
    if (
      event.isBase64Encoded ||
      h['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json'
    )
      return reply(415, { error: 'json_required' });
    if (typeof event.body !== 'string' || Buffer.byteLength(event.body) > limit)
      return reply(413, { error: 'size' });
    let rows;
    try {
      rows = JSON.parse(event.body);
    } catch {
      return reply(400, { error: 'json' });
    }
    const elapsed = h['x-demo-elapsed-ms'] ?? '0';
    const item = /^[0-9]{1,5}$/.test(elapsed) && scenario(rows, Number(elapsed));
    if (!item) return reply(422, { error: 'scenario' });
    const now = clock();
    if (item.stamp > now || now - item.stamp >= lifetime) return reply(422, { error: 'time' });
    if (!(await store.put(key, item))) return reply(409, { error: 'out_of_order' });
    return render(item, clock);
  }
  return async (event) => {
    const start = clock();
    let result;
    try {
      result = await handle(event);
    } catch {
      result = reply(503, { error: 'unavailable' });
    }
    record({
      status: result.statusCode,
      count: JSON.parse(result.body).results?.length ?? 0,
      latencyMs: Math.max(0, clock() - start),
    });
    return result;
  };
}

export function memoryStore(clock = Date.now) {
  const sessions = new Map();
  return {
    async get(key) {
      return sessions.get(key);
    },
    async put(key, item) {
      for (const [id, x] of sessions) if (clock() - x.stamp >= lifetime) sessions.delete(id);
      if (sessions.get(key)?.stamp >= item.stamp) return false;
      if (sessions.size >= 128 && !sessions.has(key)) throw Error('capacity');
      sessions.set(key, item);
      return true;
    },
  };
}
