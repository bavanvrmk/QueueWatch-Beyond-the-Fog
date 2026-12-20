import { epoch, sample, publish } from '../src/pilot.mjs';
const byId = (id) => document.getElementById(id);
const set = (id, value) => (byId(id).textContent = value);
let row = null,
  loading = false,
  attempt = 0,
  version = 0;
set('mode', endpoint ? 'AWS snapshot · Mumbai' : 'Direct public feed · TGSRTC');
function paint() {
  const now = epoch(),
    data = publish(row, now);
  if (!data) row = null;
  set(
    'availability',
    navigator.onLine
      ? 'Local checks are independent of the bus feed. A missing reading stays unknown.'
      : 'Offline · Local checks can still be attempted in this open tab. Live bus updates and route guidance are unavailable.',
  );
  set(
    'state',
    data
      ? {
          observed: 'Speed reports available',
          'position-only': 'Positions only',
          'no-fixes': 'No qualifying fixes',
        }[data.state]
      : loading
        ? 'Updating…'
        : 'Live evidence unavailable',
  );
  const e = data?.evidence;
  const descriptions = {
    insufficient: 'Insufficient group evidence',
    'near-control': 'Possible stop or signal delay',
    unmapped: 'Control coverage unavailable',
    'shared-drop': 'Shared slowdown under review',
    'possible-queue': 'Possible queue, unverified',
  };
  set(
    'evidence',
    e
      ? descriptions[e.screen] +
          ' · ' +
          e.active +
          ' active drops · ' +
          e.rapid +
          ' new rapid and ' +
          e.coarse +
          ' new coarse drops this poll. '
      : '',
  );
  set('fix', data?.fixCount ?? '—');
  set('speeds', data?.speedCount ?? '—');
  set('speed', data?.medianKph?.toFixed(1) ?? '—');
  set(
    'age',
    data
      ? 'Source updated ' +
          (now - data.sourceAt) +
          ' s ago' +
          (data.newestFix ? ' · Newest fix ' + (now - data.newestFix) + ' s ago' : '')
      : 'Missing observations cannot establish clear traffic.',
  );
}
async function update() {
  if (loading || document.hidden || !navigator.onLine) return;
  const run = ++version;
  loading = true;
  attempt = epoch();
  paint();
  try {
    const signal = AbortSignal.timeout(12000);
    let next;
    if (endpoint) {
      const res = await fetch(endpoint, {
        cache: 'no-store',
        signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (!res.ok) throw Error('Unavailable');
      next = await res.json();
    } else next = await sample(signal);
    if (run === version) row = publish(next);
  } catch {
    if (run === version) row = null;
  } finally {
    if (run === version) {
      loading = false;
      paint();
    }
  }
}
function clearEvidence() {
  version++;
  row = null;
  loading = false;
  attempt = 0;
  paint();
}
window.addEventListener('pagehide', clearEvidence);
window.addEventListener('offline', clearEvidence);
window.addEventListener('online', update);
document.addEventListener('visibilitychange', () => (document.hidden ? clearEvidence() : update()));
setInterval(() => {
  paint();
  if (epoch() - attempt >= 30) update();
}, 1000);
function check(button, out, probe) {
  let timeout;
  byId(button).onclick = async () => {
    clearTimeout(timeout);
    byId(button).disabled = true;
    set(out, 'Checking…');
    try {
      set(out, await probe());
    } catch {
      set(out, 'Permission denied or unavailable');
    } finally {
      byId(button).disabled = false;
      timeout = setTimeout(() => set(out, 'Expired · check again'), 60000);
    }
  };
}
check(
  'location',
  'loc',
  () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) return resolve('Location API unavailable');
      navigator.geolocation.getCurrentPosition(
        (p) =>
          resolve(
            Number.isFinite(p.coords.accuracy) && Math.abs(Date.now() - p.timestamp) < 15000
              ? 'Reading received · reported accuracy ' + Math.ceil(p.coords.accuracy) + ' m'
              : 'No fresh reading',
          ),
        reject,
        { maximumAge: 0, timeout: 8000 },
      );
    }),
);
check('motion', 'mov', async () => {
  if (!window.DeviceMotionEvent) return 'Motion API unavailable';
  if (
    typeof DeviceMotionEvent.requestPermission === 'function' &&
    (await DeviceMotionEvent.requestPermission()) !== 'granted'
  )
    return 'Permission denied';
  return new Promise((resolve) => {
    function finish(result) {
      clearTimeout(timer);
      window.removeEventListener('devicemotion', receive);
      resolve(result);
    }
    function receive(e) {
      const a = e.accelerationIncludingGravity;
      if (e.isTrusted && a && [a.x, a.y, a.z].every(Number.isFinite))
        finish('Three-axis reading received');
    }
    const timer = setTimeout(() => finish('No usable reading'), 6000);
    window.addEventListener('devicemotion', receive);
  });
});
paint();
update();
