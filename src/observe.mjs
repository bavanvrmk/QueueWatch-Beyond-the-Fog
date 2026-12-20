import { createHmac, randomBytes } from 'node:crypto';
import { ROADS } from './roads.mjs';
import { corridor, feedURLs, decoders, snapshot } from './traffic.mjs';

const roads = ROADS.map(corridor);
const clock = () => Math.floor(Date.now() / 1000);

async function download(url, request) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await request(url, { signal: AbortSignal.timeout(9000), cache: 'no-store' });
      if (response.ok) return await response.json();
      if (response.status < 500 && response.status !== 429) break;
    } catch {
      // Never forward response bodies or exception text to reports.
    }
  }
  throw Error('unavailable');
}

export function createCollector({ request = fetch, now = clock } = {}) {
  const context = new Map();
  let secret, rotateAt = 0;
  return async function poll(ids, onFrame) {
    const selected = [...new Set(ids)].map((id) => {
      const road = roads.find((r) => r.id === id);
      if (!road) throw new TypeError('Unknown corridor');
      return road;
    });
    const start = now();
    if (start >= rotateAt) {
      secret = randomBytes(32);
      rotateAt = start + 300;
    }
    const networks = new Map();
    const salt = secret, expires = rotateAt;
    return Promise.all(selected.map(async (r) => {
      const feeds = {}, errors = {};
      await Promise.all(Object.entries(feedURLs(r)).map(async ([kind, url]) => {
        const gps = kind === 'gps';
        if (!gps && context.get(url)?.due > start) {
          const { data, error } = context.get(url);
          if (data) feeds[kind] = data;
          else errors[kind] = error;
          return;
        }
        try {
          if (gps && !networks.has(url)) networks.set(url, download(url, request));
          const body = await (gps ? networks.get(url) : download(url, request));
          const keyFor = gps && onFrame
            ? (id) => createHmac('sha256', salt).update(r.network + '/' + id).digest('hex')
            : undefined;
          feeds[kind] = decoders[kind](r, body, now(), keyFor);
          if (!gps && feeds[kind].time > now()) {
            delete feeds[kind];
            errors[kind] = 'future';
          }
        } catch (error) {
          errors[kind] = error.message === 'unavailable' ? 'unavailable' : 'invalid';
        }
        if (gps) onFrame?.(r.id, feeds.gps ?? null, now(), expires);
        else context.set(url, { data: feeds[kind], error: errors[kind], due: start + 120 });
      }));
      const data = snapshot(r, feeds, now());
      const health = {};
      for (const [kind, time] of Object.entries(data.updates)) {
        if (!time && !errors[kind]) {
          const future = feeds[kind].reasons?.futureHeader || feeds[kind].time > data.observedAt;
          errors[kind] = future ? 'future' : 'stale';
        }
        const reasons = feeds[kind]?.reasons ?? {};
        if (errors[kind] && !Object.keys(reasons).length) reasons[errors[kind]] = 1;
        health[kind] = { status: errors[kind] ?? 'ok', reasons };
      }
      return { ...data, health, errors };
    }));
  };
}

export const observeMany = createCollector();
export async function observe(id) {
  return (await observeMany([id]))[0];
}
