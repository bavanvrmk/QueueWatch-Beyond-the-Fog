import { demoBatch } from '../src/cooperative-replay.mjs';
import { awareness } from '../src/cooperative.mjs';
const el = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas'),
  ctx = canvas.getContext('2d');
let current = null,
  playing = false,
  elapsed = 0,
  fog = false,
  generation = 0,
  timer,
  expiry,
  request;
function draw() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  canvas.width = w * 2;
  canvas.height = h * 2;
  ctx.scale(2, 2);
  ctx.translate(w / 2, 0);
  ctx.fillStyle = '#293834';
  ctx.fillRect(-74, 0, 148, h);
  ctx.fillStyle = '#899e98';
  for (let y = 0; y < h; y += 22) ctx.fillRect(-1, y, 2, 12);
  const lane = (x, y, id, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x - 11, y - 15, 22, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#132522';
    ctx.fillRect(x - 8, y + (x > 0 ? 5 : -10), 16, 5);
    ctx.fillStyle = color;
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = x > 0 ? 'left' : 'right';
    ctx.fillText(id, x > 0 ? 84 : -84, y + 5);
  };
  if (current) {
    const y0 = h * 0.59;
    lane(-36, y0, '001', '#97ebcd');
    for (const r of current.results) {
      if (r.relation === 'unknown') continue;
      const gap = Math.min(1, Math.sqrt(r.distanceMeters / 450));
      const space = r.relation === 'behind' ? 0.35 : -0.53;
      const y = y0 + Math.sign(space) * (34 + (Math.abs(space) * h - 34) * gap);
      lane(
        r.relation === 'oncoming' ? 36 : -36,
        Math.max(16, Math.min(h - 16, y)),
        r.vehicleId.slice(-3),
        r.relation === 'oncoming' ? '#edbe76' : '#e3eee9',
      );
    }
  }
  if (fog) {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#d9e5e3df');
    gradient.addColorStop(0.65, '#d9e5e310');
    gradient.addColorStop(1, '#d9e5e376');
    ctx.fillStyle = gradient;
    ctx.fillRect(-w / 2, 0, w, h);
  }
}
function render(data, status) {
  clearTimeout(expiry);
  current = data;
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
    tr.insertCell().textContent = r.closingSpeedKmh == null ? '—' : r.closingSpeedKmh + ' km/h';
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
  el('play').textContent = 'Play';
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
    if (
      data.simulated !== true ||
      data.expiresAt !== data.timestamp + 2000 ||
      Date.now() >= data.expiresAt ||
      !Array.isArray(data.results)
    )
      throw Error();
    render(data, 'Playing');
    el('time').textContent = (offset / 1000).toFixed(1) + ' s';
    elapsed += 500;
    if (elapsed > 60000) {
      elapsed = 0;
      stop();
      el('state').textContent = 'Ended';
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
    el('state').textContent = 'Paused';
    return;
  }
  playing = true;
  el('play').textContent = 'Pause';
  tick();
};
el('reset').onclick = () => {
  stop('Ready');
  elapsed = 0;
  el('time').textContent = '0.0 s';
};
el('source').onchange = () => {
  el('reset').click();
  el('badge').textContent = 'Simulation · ' + el('source').selectedOptions[0].textContent;
};
el('fog').onclick = () => {
  fog = !fog;
  el('fog').setAttribute('aria-pressed', String(fog));
  el('fog').textContent = fog ? 'Fog on' : 'Fog off';
  draw();
};
window.addEventListener('offline', () => {
  if (el('source').value === 'api') stop('Unavailable');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop('Paused');
});
window.addEventListener('resize', draw);
draw();
