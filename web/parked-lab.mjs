import { highway } from './highway-scene.mjs';
import { cues, alertTrack } from '../src/demo-alerts.mjs';
import { validFrame } from '../src/demo-frame.mjs';
import { demoBatch } from '../src/cooperative-replay.mjs';
import { awareness } from '../src/cooperative.mjs';
const el = (id) => document.getElementById(id);
const scene = highway(document.querySelector('canvas'));
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const svg = (path) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
const icons = [
  'M6 19V5m-4 4 4-4 4 4M18 5v14m-4-4 4 4 4-4',
  'M5 17l7-7 7 7M5 10l7-7 7 7',
  'M4 17v-6l3-6h10l3 6v6H4ZM4 11h16M7 14h1m8 0h1M6 17v2m12-2v2',
];
let track = alertTrack(),
  audio,
  hideToast,
  frameAt = 0,
  clock = 0,
  animation,
  previous = [],
  first = true;
const preview = awareness(demoBatch(0, 0), 0);
const nextIcon = () => {
  el('play').innerHTML = playing
    ? svg('M8 5v14M16 5v14') + 'Pause'
    : svg('M7 4l12 8-12 8z') + 'Play';
};
const soundIcon = (on) => {
  el('sound').setAttribute('aria-pressed', String(on));
  el('sound').innerHTML = svg(
    'M3 9h4l5-4v14l-5-4H3z ' + (on ? 'M16 8q4 4 0 8M19 5q7 7 0 14' : 'M16 10l5 5m0-5-5 5'),
  );
};
soundIcon(false);
nextIcon();
el('sound').onclick = async () => {
  const on = el('sound').getAttribute('aria-pressed') !== 'true';
  if (on) {
    try {
      audio ??= new AudioContext();
      await audio.resume();
    } catch {
      el('sound').title = 'Audio unavailable';
      return;
    }
  }
  soundIcon(on);
};
function chime(i) {
  if (!audio || el('sound').getAttribute('aria-pressed') !== 'true') return;
  const t = audio.currentTime;
  for (const k of [0, 1]) {
    const tone = audio.createOscillator(),
      gain = audio.createGain(),
      start = t + k * 0.145;
    tone.frequency.value = [523, 440, 392][i] * (k ? 1.5 : 1);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.065, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.31);
    tone.connect(gain).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.33);
  }
}
el('cues').innerHTML = cues
  .map(
    (cue, i) =>
      `<div class="cue" style="--tone:${cue.color}"><div class="icon">${svg(icons[i])}</div><div class="detail"><div class="row"><strong>${cue.title}</strong><span class="stamp"></span></div><div class="rule">${cue.id.slice(-3)} · Gap ≤ ${cue.gap} m · Closing ≥ ${cue.closing} km/h</div><div class="history" hidden></div></div></div>`,
  )
  .join('');
function alerts(data, offset) {
  const list = track(data, offset, Date.now());
  let sent = 0;
  const toast = el('toast');
  if (!data) toast.hidden = true;
  list.forEach(({ cue, event, fired, active }, i) => {
    const item = el('cues').children[i],
      history = item.querySelector('.history');
    item.classList.toggle('active', active);
    item.querySelector('.stamp').textContent = event
      ? (event.offset / 1000).toFixed(1) + ' s'
      : data
        ? 'Watching'
        : '—';
    history.hidden = false;
    if (!active && toast.dataset.id === cue.id) toast.hidden = true;
    if (!event) {
      const r = (data?.results ?? (first ? preview : [])).find((r) => r.vehicleId === cue.id);
      history.textContent =
        r?.relation === cue.relation
          ? (data ? 'Now' : 'Start') +
            ' · ' +
            r.distanceMeters +
            ' m · ' +
            r.closingSpeedKmh +
            ' km/h'
          : 'No current reading';
      return;
    }
    sent++;
    const reading = event.gap + ' m · ' + event.closing + ' km/h';
    history.textContent = (active ? 'Active' : 'Cleared') + ' · Sent at ' + reading;
    if (fired) {
      const mark = document.createElement('i');
      mark.style.left = offset / 600 + '%';
      mark.style.setProperty('--tone', cue.color);
      mark.title = cue.title + ' · ' + offset / 1000 + ' s';
      document.querySelector('.rail').append(mark);
      toast.style.setProperty('--tone', cue.color);
      toast.dataset.id = cue.id;
      toast.textContent = cue.title + ' · ' + (offset / 1000).toFixed(1) + ' s';
      toast.hidden = false;
      clearTimeout(hideToast);
      hideToast = setTimeout(() => (toast.hidden = true), 2300);
      chime(i);
    }
  });
  el('count').textContent = sent + ' sent';
}
function clearTimeline() {
  track = alertTrack();
  document.querySelectorAll('.rail i').forEach((el) => el.remove());
}
let nextRequest = 0,
  current = null,
  playing = false,
  elapsed = 0,
  fog = false,
  generation = 0,
  timer,
  expiry,
  request;
function draw() {
  cancelAnimationFrame(animation);
  if (current && Date.now() >= current.expiresAt) {
    render(null, 'Expired');
    return;
  }
  const delta =
    playing && current && !motion.matches ? Math.min(500, performance.now() - frameAt) : 0;
  const rows = current?.results ?? (first ? preview : null);
  const display = rows?.map((r) => {
    const last = previous.find(
      (old) => old.vehicleId === r.vehicleId && old.relation === r.relation,
    );
    const visual =
      last && playing && !motion.matches
        ? last.distanceMeters + ((r.distanceMeters - last.distanceMeters) * delta) / 500
        : r.distanceMeters;
    return { ...r, visual };
  });
  scene(motion.matches ? 0 : clock + delta, display, fog);
  if (playing && current && !motion.matches) animation = requestAnimationFrame(draw);
}
new ResizeObserver(draw).observe(document.querySelector('.scene'));
function render(data, status) {
  clearTimeout(expiry);
  previous = current?.results ?? [];
  current = data;
  first = status === 'Ready';
  if (data || first) clock = elapsed;
  frameAt = performance.now();
  if (data && elapsed === 0) clearTimeline();
  alerts(data, elapsed);
  el('state').dataset.status = status;
  el('progress').style.width = clock / 600 + '%';
  el('speed').textContent = data || first ? '60' : '—';
  const rear = (data?.results ?? (first ? preview : [])).find(
    (r) => r.vehicleId === 'sim-003' && r.relation === 'behind',
  );
  el('rear').hidden = !rear;
  el('rearValue').textContent = rear
    ? rear.distanceMeters + ' m · ' + rear.closingSpeedKmh + ' km/h'
    : '';
  el('placeholder').hidden = !!data || !first;
  el('hint').textContent = data
    ? 'Positive speeds mean a shrinking gap. Dashes mean unknown.'
    : first
      ? 'Opening preview · Press Play to start.'
      : 'No current readings. Road conditions unknown.';
  document.querySelector('table').hidden = !data;
  el('state').textContent = status;
  const tbody = document.querySelector('tbody');
  tbody.replaceChildren();
  tbody.dataset.stamp = data?.timestamp ?? '';
  tbody.dataset.expiry = data?.expiresAt ?? '';
  for (const r of data?.results ?? []) {
    const tr = tbody.insertRow();
    const peer = tr.insertCell();
    peer.textContent = r.relation;
    const id = document.createElement('small');
    id.textContent = r.vehicleId;
    peer.append(id);
    tr.insertCell().textContent = r.distanceMeters == null ? '—' : r.distanceMeters + ' m';
    const speed = tr.insertCell();
    if (!(r.closingSpeedKmh > 0)) speed.className = 'away';
    speed.textContent = r.closingSpeedKmh == null ? '—' : r.closingSpeedKmh + ' km/h';
  }
  draw();
  if (data)
    expiry = setTimeout(() => render(null, 'Expired'), Math.max(0, data.expiresAt - Date.now()));
}
function stop(reason) {
  playing = false;
  generation++;
  clearTimeout(timer);
  request?.abort();
  nextIcon();
  if (reason) render(null, reason);
}
async function tick() {
  const id = generation,
    offset = elapsed;
  try {
    let data;
    if (el('source').value === 'fixture') {
      const now = Date.now();
      data = {
        simulated: true,
        timestamp: now,
        expiresAt: now + 2000,
        results: awareness(demoBatch(now - offset, offset), now),
      };
    } else {
      // Rapid pause/reset and play must still respect the relay rate limit.
      const wait = nextRequest - performance.now();
      if (wait > 0) {
        timer = setTimeout(tick, Math.ceil(wait));
        return;
      }
      nextRequest = performance.now() + 500;
      request = new AbortController();
      const response = await fetch('/tick/' + offset, {
        method: 'POST',
        headers: { 'x-parked': 'simulation' },
        cache: 'no-store',
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(1800)]),
      });
      if (!response.ok) throw Error();
      data = await response.json();
    }
    if (generation !== id) return;
    if (!validFrame(data, Date.now())) throw Error();
    render(data, 'Playing');
    el('time').textContent = (offset / 1000).toFixed(1) + ' s';
    elapsed += 500;
    if (elapsed > 60000) {
      elapsed = 0;
      stop();
      el('state').dataset.status = el('state').textContent = 'Ended';
      return;
    }
    timer = setTimeout(tick, 500);
  } catch {
    if (id === generation) stop('Unavailable');
  }
}
el('play').onclick = () => {
  if (playing) {
    stop();
    el('state').dataset.status = el('state').textContent = 'Paused';
    return;
  }
  playing = true;
  nextIcon();
  tick();
};
el('reset').onclick = () => {
  elapsed = 0;
  clearTimeline();
  stop('Ready');
  el('time').textContent = '0.0 s';
};
el('source').onchange = () => {
  el('reset').click();
  el('badge').textContent = 'Simulation · ' + el('source').selectedOptions[0].textContent;
};
el('fog').onclick = () => {
  fog = !fog;
  el('fog').setAttribute('aria-pressed', String(fog));
  el('fog').querySelector('span').textContent = fog ? 'Fog on' : 'Fog off';
  draw();
};
window.addEventListener('offline', () => {
  if (el('source').value === 'api') stop('Unavailable');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop('Paused');
});
render(null, 'Ready');
