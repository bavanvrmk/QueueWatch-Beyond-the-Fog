import { corridor } from './traffic.mjs';

// Cache only the bytes pinned by the shipped manifest, never an API response.
export function offlineRoad(manifest, store, clock = Date.now) {
  const key = 'queuewatch/nh65/' + manifest.sha256;
  async function verify(bytes) {
    if (typeof bytes !== 'string' || bytes.length > 100000) return null;
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bytes));
    const hex = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
    if (hex !== manifest.sha256) return null;
    const data = JSON.parse(bytes);
    const now = clock();
    if (
      data.id !== 'mumbai-road' ||
      data.schema !== 1 ||
      data.version !== manifest.version ||
      data.expires !== manifest.expires ||
      !(Date.parse(data.validFrom) <= now && now < Date.parse(data.expires))
    )
      return null;
    return data;
  }
  async function refresh(fetchText) {
    try {
      const bytes = await fetchText(manifest.file);
      if (!(await verify(bytes))) return false;
      store.setItem(key, bytes);
      return true;
    } catch {
      return false;
    }
  }
  async function lookup({ point, bearing, accuracy, bearingAccuracy, at, ambiguous }) {
    try {
      const data = await verify(store.getItem(key));
      if (
        !data ||
        ambiguous !== false ||
        ![bearing, accuracy, bearingAccuracy, at].every(Number.isFinite) ||
        accuracy < 0 ||
        accuracy > 15 ||
        bearingAccuracy < 0 ||
        bearingAccuracy > 20 ||
        bearing < 0 ||
        bearing >= 360 ||
        at > clock() ||
        clock() - at > 15000
      )
        return null;
      const match = corridor(data).project(point, 20 - accuracy);
      if (!match) return null;
      const angle = Math.abs(((match.bearing - bearing + 540) % 360) - 180);
      const dir = angle + bearingAccuracy <= 40 ? 1 : 180 - angle + bearingAccuracy <= 40 ? -1 : 0;
      if (!dir) return null;
      // A nearest segment alone can hide a crossing or a nearby return leg.
      for (let i = 1; i < data.xy.length; i++) {
        const edge = corridor({ xy: [data.xy[i - 1], data.xy[i]] });
        const candidate = edge.project(point, 20 + accuracy);
        if (!candidate) continue;
        const delta = Math.abs(((candidate.bearing - bearing + 540) % 360) - 180);
        if ((dir === 1 ? delta : 180 - delta) + bearingAccuracy > 40) return null;
      }
      return {
        source: 'static',
        direction: dir,
        toward: dir === 1 ? data.forward : data.reverse,
        bends: data.bends
          .filter((b) => (b.m - match.m) * dir > 0)
          .sort((a, b) => (a.m - b.m) * dir),
        signalAreas: data.signalAreas
          .filter((area) => (dir === 1 ? area.start > match.m : area.end < match.m))
          .sort((a, b) => (a.start - b.start) * dir),
        expires: data.expires,
        coverage: data.coverage,
        restAreas: [],
        exits: [],
        live: null,
      };
    } catch {
      return null;
    }
  }
  return { refresh, lookup };
}
