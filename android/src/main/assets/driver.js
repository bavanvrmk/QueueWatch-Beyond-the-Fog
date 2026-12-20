const c = document.querySelector('canvas');
const W = 720;
let g = c.getContext('2d', { alpha: false });
// Prepaint static art once. The windshield and mirror share a horizon.
function layer(height, paint) {
  return texture(W, height, (ctx) => {
    const main = g;
    g = ctx;
    try {
      paint();
    } finally {
      g = main;
    }
  });
}
const ink = '#08121c',
  mint = '#62f5cf',
  white = '#f1f8fa',
  grey = '#a3b7c7',
  amber = '#ffbb71';
const { sin, cos, exp, PI } = Math;
const clamp = (x) => Math.min(1, Math.max(0, x));
function fill(color, x, y, w, h, r = 0) {
  g.fillStyle = color;
  if (!r) g.fillRect(x, y, w, h);
  else {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r);
    else g.rect(x, y, w, h);
    g.fill();
  }
}
function grad(y, Y, ...colors) {
  let f = g.createLinearGradient(0, y, 0, Y);
  colors.forEach((a, i) => f.addColorStop(i / (colors.length - 1), a));
  return f;
}
function path(color, ...v) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < v.length; i += 2) g.lineTo(v[i], v[i + 1]);
  g.closePath();
  g.fill();
}
function line(color, x, y, X, Y, w = 2) {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(X, Y);
  g.stroke();
}
function halo(x, y, w, h, color) {
  g.save();
  g.translate(x, y);
  g.scale(w, h);
  let f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  f.addColorStop(0, color);
  f.addColorStop(1, '#ffffff00');
  fill(f, -1, -1, 2, 2);
  g.restore();
}
function text(s, x, y, n, col = white, weight = 500, align = 'left') {
  g.fillStyle = col;
  g.textAlign = align;
  g.font = weight + ' ' + n + 'px Arial';
  g.fillText(s, x, y);
}
function clip(x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
  g.clip();
}
let seed = 1333;
function rnd() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}
function texture(w, h, paint) {
  let el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  let ctx = el.getContext('2d');
  paint(ctx);
  return el;
}
let grain = texture(720, 912, (ctx) => {
  let a = ctx.createImageData(720, 912);
  for (let i = 0; i < a.data.length; i += 4) {
    a.data[i] = a.data[i + 1] = a.data[i + 2] = rnd() * 255;
    a.data[i + 3] = 16;
  }
  ctx.putImageData(a, 0, 0);
});
let pine = texture(180, 400, (ctx) => {
  ctx.fillStyle = '#162c30';
  ctx.fillRect(86, 90, 8, 310);
  for (let i = 0; i < 370; i++) {
    let y = rnd() * 322 + 8,
      d = rnd() < 0.5 ? -1 : 1,
      r = d * (y * 0.235 + 4) * (0.2 + rnd() * 0.8);
    ctx.fillStyle = ['#183235', '#243b3e', '#293f40'][i % 3];
    ctx.beginPath();
    ctx.moveTo(90, y - 15);
    ctx.lineTo(90 + r, y + Math.abs(r) * 0.52);
    ctx.lineTo(90, y + 12);
    ctx.fill();
    for (let j = 0; j < 12; j++) ctx.fillRect(90 + r * rnd(), y + rnd() * 18, 2, 5);
  }
});
function vehicle(x, y, w, front, truck = false) {
  g.save();
  g.translate(x, y);
  g.scale(w / 100, w / 100);
  halo(0, -2, 76, 11, '#05090fff');
  for (let d of [-1, 1]) {
    fill('#080c11', d * 39 - 7, -24, 14, 25, 3);
    halo(33 * d, 24, 9, 46, front ? '#ffe4a088' : '#fe432889');
  }
  if (truck) {
    fill(grad(-98, -10, '#dcd6cb', '#798388', '#25353e'), -48, -98, 96, 92, 6);
    fill('#172731', -44, -82, 88, 42, 5);
    fill(grad(-80, -46, '#687a83', '#14212d'), -41, -79, 82, 33, 2);
    for (let d of [-1, 1]) {
      fill('#16232d', d * 53 - 4, -72, 8, 20, 2);
      line('#152831', d * 42, -70, d * 54, -72, 2);
      line('#121c23', d * 4, -48, d * 30, -53, 1.3);
    }
    fill('#131d23', -34, -37, 68, 23, 2);
    for (let j = 0; j < 5; j++) fill('#68767a', -31, -35 + 4 * j, 62, 1);
    for (let k = -2; k < 3; k++) fill('#ffd577', k * 17 - 2, -92, 4, 2);
    fill('#b1b4ab', -45, -14, 90, 7);
    fill('#303531', -22, -12, 44, 6);
  } else {
    path(
      grad(-57, -3, '#eff1ee', '#8e9da5', '#263541', '#101922'),
      -48,
      -7,
      -50,
      -31,
      -43,
      -38,
      -33,
      -52,
      -24,
      -55,
      24,
      -55,
      33,
      -52,
      43,
      -38,
      50,
      -31,
      48,
      -7,
      29,
      -4,
      -29,
      -4,
    );
    path(
      grad(-54, -32, '#192c34', '#536064', '#131f29'),
      -38,
      -35,
      -30,
      -50,
      -22,
      -52,
      22,
      -52,
      30,
      -50,
      38,
      -35,
    );
    for (let d of [-1, 1]) {
      line('#243540', d * 42, -31, d * 54, -34, 4);
      line('#cddbdc', d * 44, -33, d * 53, -36, 1);
      line('#556575', d * 45, -15, d * 39, -10, 1.5);
    }
    fill('#0e1b22', -39, -21, 78, 10, 4);
    fill('#dae1dd', -10, -20, 20, 6, 1);
    fill('#12191e', -37, -9, 74, 6, 2);
    if (!front) {
      fill('#ff4b37', -12, -37, 24, 1.6);
      fill('#bd2931', -39, -27, 78, 1);
    }
  }
  for (let d of [-1, 1]) {
    let px = 36 * d,
      py = truck ? -18 : -26;
    g.globalCompositeOperation = 'screen';
    halo(px, py, front ? 53 : 28, front ? 30 : 18, front ? '#ffdf95fa' : '#fd2714e8');
    halo(px, py, front ? 23 : 13, 9, front ? '#ffffefff' : '#ff3010ee');
    line(front ? '#ffffec' : '#ff4125', d * 45, py - 2, d * 26, py + 1, 4);
    line(front ? 'white' : '#ffd7aa', d * 44, py - 3, d * 27, py, 1.35);
    if (front) halo(px, py, 78, 1.4, '#fff5caae');
    g.globalCompositeOperation = 'source-over';
  }
  g.restore();
}
const sky = layer(416, () => {
  const h = 416;
  fill(grad(0, h, '#253e52', '#859eaa', '#e9d4bf', '#c0c7c3'), 0, 0, 720, h);
  halo(494, 298, 231, 164, '#ffdfa6c2');
  halo(494, 298, 36, 36, '#fff3cdff');
  for (let k = 0; k < 3; k++) {
    for (let x = -10; x <= 740; x += 5) {
      let y =
        h -
        12 -
        (65 - k * 16) *
          (1 + sin(x * 0.013 + k * 2) + 0.25 * cos(x * 0.025 + k * 5)) *
          (0.4 + Math.abs(x - 360) / 540);
      fill(['#9da9ab', '#929fa2', '#89999c'][k], x, y, 6, h - y + 1);
    }
  }
});
function scene(t, back = false) {
  const h = 416,
    cam = 341,
    travel = t * 16.67 * (back ? -1 : 1),
    width = 680;
  g.drawImage(sky, 0, 0);
  const P = (x, z) => [cam + (x * width) / z, h + (1.52 * width) / z];
  const stripe = (x, z, b, Z, col) =>
    path(col, ...P(x - b / 2, z), ...P(x + b / 2, z), ...P(x + b / 2, Z), ...P(x - b / 2, Z));
  fill(grad(h, 900, '#a9b2b3', '#536471', '#283742', '#14252f'), 0, h, 720, 500);
  for (let d of [-1, 1]) {
    const edge = d === -1 ? -2.05 : 5.65;
    path(
      '#273b39',
      ...P(edge, 300),
      ...P(edge, 1),
      d < 0 ? -2800 : 5200,
      1500,
      d < 0 ? -2800 : 5200,
      h,
    );
    stripe(edge, 1, 0.11, 220, '#ced6d4');
    stripe(1.79 + d * 0.08, 1, 0.057, 250, '#ffc469');
    stripe(d * 0.76, 1, 0.52, 120, '#07162320');
    for (let i = 24; i > 0; i--) {
      const z = i * 8 - (((travel % 8) + 8) % 8);
      if (z < 1) continue;
      const [x, y] = P(edge + d * (2 + sin((i + Math.floor(travel / 8)) * 5) * 1.3), z),
        s = width / z;
      if (x + 5 * s < 0 || x - 5 * s > 720) continue;
      g.globalAlpha = 0.94 * exp(-z / 75);
      g.drawImage(pine, x - 2.2 * s, y - s * 9, s * 4.5, s * 9);
      g.drawImage(pine, x + d * s * 2.8 - s * 2, y - s * 11, s * 4, s * 11);
      g.globalAlpha = 1;
    }
    for (let a of [0.3, 0.52]) {
      let [x, y] = P(edge + d * 0.29, 140),
        [X, Y] = P(edge + d * 0.29, 1.3);
      line('#9ca9ab', x, y - (width * a) / 140, X, Y - (width * a) / 1.3, a > 0.4 ? 6 : 3);
    }
    for (let i = 25; i > 0; i--) {
      let z = i * 5 - (((travel % 5) + 5) % 5);
      if (z < 1) continue;
      const [x, y] = P(edge + d * 0.29, z),
        s = width / z;
      fill('#374449', x - s * 0.045, y - s * 0.64, s * 0.09, s * 0.64);
      fill('#ffd796', x - s * 0.048, y - s * 0.64, s * 0.096, s * 0.087);
      stripe(edge - d * 0.21, z, 0.095, z + 1.3, '#e7edefbd');
    }
  }
  for (let i = 10; i > 0; i--) {
    let z = i * 23 - (((travel % 23) + 23) % 23);
    if (z < 2) continue;
    for (let d of [-1, 1]) {
      const [x, y] = P(d < 0 ? -2.54 : 6.08, z),
        s = width / z,
        top = y - s * 5.6;
      g.globalAlpha = exp(-z / 100);
      line('#263842', x, y, x, top, 0.065 * s);
      line('#34454b', x, top, x - d * 1.35 * s, top - 0.55 * s, 0.052 * s);
      halo(x - d * 1.35 * s, top - 0.55 * s, s * 0.91, s * 0.89, '#ffc97ad9');
      line('#fff2c6', x - d * 1.15 * s, top - 0.55 * s, x - d * 1.6 * s, top - 0.55 * s, 0.12 * s);
      g.globalAlpha = 1;
    }
  }
  if (state.fog)
    fill(
      grad(h - 200, h + 170, '#b9c6ca00', '#dce1db82', '#c5d1d2f9', '#c8d4d7a2', '#b3c5c900'),
      0,
      h - 201,
      720,
      380,
    );
  if (state.fog)
    for (let i = 0; i < 3; i++)
      halo(350 + sin(t * 0.4 + i * 3) * 260, h + 32 - i * 10, 360, 57, '#dde0d987');
  const val = (idx) => {
    const p = state.slots[idx];
    return p ? p.gap + (p.next - p.gap) * phase : null;
  };
  if (!back) {
    let m = val(0),
      z = 5.5 + m * 0.123,
      [x, y] = P(0, z);
    if (m !== null) {
      g.globalAlpha = 0.92;
      vehicle(x, y, (2 * width) / z, false);
      g.globalAlpha = 1;
    }
    let n = val(2);
    if (n !== null) {
      let d = 1.5 + 0.15 * n,
        [a, b] = P(3.65, d);
      g.globalAlpha = 0.55 + 0.45 * clamp(1 - n / 200);
      vehicle(a, b, (2.52 * width) / d, true, true);
      g.globalAlpha = 1;
    }
  } else {
    let n = val(1);
    if (n !== null) {
      let d = 4.8 + n * 0.14,
        [a, b] = P(Math.max(0, 23 - n) * 0.18, d);
      g.globalAlpha = clamp(n / 10);
      vehicle(a, b, (2 * width) / d, true);
      g.globalAlpha = 1;
    }
  }
}
const violet = '#c7afff';
const cockpit = layer(915, () => {
  g.drawImage(grain, 0, 0);
  fill(grad(0, 225, '#050e1cf8', '#0a142599', '#13243300'), 0, 0, 720, 225);
  // windshield, dashboard, and hood
  path(
    grad(714, 882, '#8999a1', '#233746', '#101920'),
    0,
    751,
    85,
    733,
    225,
    722,
    460,
    722,
    617,
    733,
    720,
    751,
    720,
    888,
    0,
    888,
  );
  for (let d of [-1, 1]) {
    let x = d < 0 ? 0 : 720;
    line('#c3d5db66', x, 804, x - d * 152, 732, 3);
    line('#050e18', x, 835, x - d * 215, 764, 9);
    line('#111a22', x - d * 38, 797, x - d * 292, 757, 12);
    line('#677582', x - d * 38, 791, x - d * 292, 751, 2);
    path(grad(270, 825, '#35434a', '#111a23'), x, 230, x - d * 23, 546, x - d * 64, 822, x, 841);
  }
  g.beginPath();
  g.moveTo(0, 777);
  g.quadraticCurveTo(360, 832, 720, 777);
  g.lineTo(720, 920);
  g.lineTo(0, 920);
  g.fillStyle = grad(772, 916, '#111922', '#34424b', '#0a131f', '#08121c');
  g.fill();
  g.beginPath();
  g.arc(518, 1085, 280, Math.PI * 1.07, Math.PI * 1.93);
  g.strokeStyle = '#050a10';
  g.lineWidth = 45;
  g.stroke();
  g.beginPath();
  g.arc(518, 1085, 298, Math.PI * 1.07, Math.PI * 1.93);
  g.strokeStyle = '#41515a';
  g.lineWidth = 4;
  g.stroke();
  fill(grad(788, 915, '#07111b00', ink), 0, 788, 720, 127);
});
function draw(t, changed) {
  const f = state.slots;

  g.save();
  clip(0, 0, W, 909, 0);
  scene(t);
  g.drawImage(cockpit, 0, 0);
  g.restore();
  // rear-view mirror
  fill('#131d24', 334, 66, 51, 65, 7);
  fill('#111c25', 123, 104, 474, 157, 40);
  fill('#526069', 130, 111, 460, 143, 34);
  g.save();
  clip(134, 115, 452, 135, 32);
  g.translate(134, 115 - 338 * 0.5);
  g.scale(452 / 720, 0.5);
  scene(t, true);
  g.restore();
  fill('#04101ac9', 149, 126, 99, 31, 15);
  text('REAR', 198, 148, 17, white, 700, 'center');
  if (f[1]?.alert) {
    g.lineWidth = 4;
    g.strokeStyle = violet;
    g.beginPath();
    if (g.roundRect) g.roundRect(133, 114, 454, 137, 34);
    else g.rect(133, 114, 454, 137);
    g.stroke();
  }
  fill('#07111eef', 0, 0, 720, 89);
  for (let r of [8, 17, 26]) {
    g.beginPath();
    g.arc(57, 45, r, -0.88, 4.97);
    g.strokeStyle = mint;
    g.lineWidth = 3;
    g.stroke();
  }
  line(mint, 58, 46, 82, 69, 4);
  text('QueueWatch', 103, 57, 34, white, 700);
  fill('#233441', 493, 25, 197, 40, 20);
  text('SIMULATION', 591, 52, 20, mint, 700, 'center');
  const i = f.findIndex((row) => row?.alert);
  const accent = [mint, violet, amber][i] || mint;
  const title =
    ['Slower vehicle ahead', 'Closing from behind', 'Oncoming vehicle'][i] ||
    (f.some(Boolean) ? 'Monitoring traffic' : 'Driver’s view');
  let alertAt = alertStart;
  if (i >= 0) {
    let pulse = clamp(1 - (t - alertAt) / 0.8);
    g.lineWidth = 4 + 8 * pulse;
    g.strokeStyle = accent;
    g.globalAlpha = 0.25 + 0.55 * pulse;
    line(accent, 3, 308, 3, 771, 6 + pulse * 10);
    line(accent, 717, 308, 717, 771, 6 + pulse * 10);
    g.globalAlpha = 1;
  }

  fill('#0b1721ed', 32, 818, 656, 68, 23);
  text('NH 65', 57, 861, 25, white, 700);
  text(state.fog ? 'FOG REPLAY' : 'CLEAR REPLAY', 190, 860, 21, grey, 600);
  text(state.status === 'Offline replay' ? '60' : '—', 548, 865, 38, white, 700, 'right');
  text('km/h', 561, 863, 24, grey);
  if (!changed) return;
  fill(ink, 0, 909, 720, 371);
  fill('#172633', 32, 908, 656, 210, 29);
  fill(accent, 32, 933, 7, 160, 4);
  text(i >= 0 ? 'PROXIMITY ALERT' : 'DRIVER VIEW', 62, 950, 20, accent, 700);
  text(title, 62, 1005, 42, white, 700);
  if (i >= 0) {
    text(f[i].gap + ' m', 62, 1077, 44, accent, 700);
    text('GAP', 222, 1077, 19, grey, 700);
    line('#465562', 302, 1040, 302, 1088);
    text(f[i].closing + ' km/h', 330, 1077, 36, white, 700);
    text('CLOSING', 650, 1077, 18, grey, 700, 'right');
  } else text(state.status, 62, 1070, 27, grey);
  for (let k = 0; k < 3; k++) {
    let x = 33 + k * 225,
      n = [2, 1, 0][k],
      a = [amber, violet, mint][k];
    fill(f[n]?.alert ? a : '#263745', x, 1143, 204, 4, 2);
    text(['ONCOMING', 'BEHIND', 'AHEAD'][k], x, 1179, 18, n === i ? a : grey, 700);
    text(f[n] ? f[n].gap + ' m' : '—', x, 1220, 32, white, 600);
  }
  text(
    'Synthetic traffic   /   Illustrative distances   /   Parked demo',
    360,
    1264,
    19,
    grey,
    500,
    'center',
  );
}

// Only the Android replay session supplies readings. Never infer a new contact
// or extend a track beyond its next validated half-second sample.
let rendered = 0;
let state,
  start,
  phase = 0,
  alertStart = 0,
  request = 0,
  expiry = 0;
function present(sample) {
  if (sample.remaining <= 0 && sample.slots.some(Boolean)) {
    sample = { ...sample, slots: [null, null, null], status: 'Sample expired', running: false };
  }
  const now = performance.now();
  const index = sample.slots.findIndex((row) => row?.alert);
  if (!state || index !== state.slots.findIndex((row) => row?.alert)) alertStart = sample.time;
  state = sample;
  start = now;
  clearTimeout(expiry);
  cancelAnimationFrame(request);
  if (sample.remaining > 0)
    expiry = setTimeout(() => {
      present({
        ...sample,
        slots: [null, null, null],
        status: 'Sample expired',
        running: false,
        remaining: 0,
      });
    }, sample.remaining);
  let painted = -Infinity;
  function animate(clock) {
    const elapsed = Math.max(0, clock - start);
    if (clock - painted >= 30) {
      phase = sample.running ? clamp(elapsed / 500) : 0;
      draw(sample.time + phase * 0.5, painted === -Infinity);
      rendered++;
      painted = clock;
    }
    if (sample.running && elapsed < 500) request = requestAnimationFrame(animate);
  }
  animate(now);
}
