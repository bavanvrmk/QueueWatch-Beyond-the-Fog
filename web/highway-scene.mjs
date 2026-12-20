// Perspective illustration, not a reconstruction of the real corridor.
export function highway(canvas) {
  const c = canvas.getContext('2d');
  let w, h, scale, horizon, unit, back, cache, ctx;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const rect = (x, y, width, height, fill) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, width, height);
  };
  function poly(points, fill) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function line(a, b, color, size = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
  function grad(y, b, ...colors) {
    const g = ctx.createLinearGradient(0, y, 0, b);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  }
  function glow(x, y, rx, ry, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, col);
    g.addColorStop(1, col.slice(0, 7) + '00');
    rect(-1, -1, 2, 2, g);
    ctx.restore();
  }
  function circle(x, y, r, col) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  }
  function place(z, lane = 0) {
    const t = (z - horizon) / (h - horizon);
    return w * (0.525 + 0.098 * Math.sin((1 - t) * 3.4) * (1 - t)) + (lane + 0.29) * unit * t;
  }
  function landscape() {
    let seed = 1937;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const sx = w * 0.61,
      sy = h * 0.246;
    rect(0, 0, w, h, grad(0, horizon, '#1c3356', '#525983', '#a88091', '#faaa7c', '#ffd3a0'));
    glow(sx, sy, w * 0.43, h * 0.36, '#ff8653c0');
    glow(sx, sy, h * 0.2, h * 0.18, '#ffbe7090');
    circle(sx, sy, h * 0.047, '#fff2bc');
    for (let i = 0; i < 75; i++) {
      const y = rand() * h * 0.29;
      glow(
        w * rand(),
        y,
        w * (0.08 + rand() * 0.2),
        1 + rand() * h * 0.009,
        y < h * 0.18 ? '#5c5f8655' : '#ffd9ae87',
      );
    }
    for (let j = 0; j < 4; j++) {
      const ridge = [];
      for (let x = -2; x < w + 4; x += 2) {
        let t = x / w;
        let y =
          h *
          (0.278 +
            0.033 * j -
            Math.abs(t - 0.55) * (0.21 + 0.05 * j) +
            0.021 * Math.sin(t * 15 + 2 * j) +
            0.008 * Math.sin(47 * t + j) +
            0.006 * Math.sin(t * 74) +
            rand() * 0.007);
        ridge.push([x, y]);
      }
      poly(
        [...ridge, [w, horizon + 8], [0, horizon + 8]],
        ['#976e7d', '#725d79', '#484969', '#292f49'][j],
      );
      if (j >= 2)
        for (const [x, y] of ridge) {
          const size = (0.002 + rand() * 0.016) * h;
          poly(
            [
              [x - 3, y + 3],
              [x, y - size],
              [x + 3, y + 3],
            ],
            j === 2 ? '#484969' : '#292f49',
          );
        }
      glow(w * 0.52, h * (0.31 + j * 0.015), w * 0.74, h * 0.08, '#ffd0a992');
    }
    rect(0, horizon - 2, w, h, grad(horizon, h, '#9795a6', '#303147', '#141e2e', '#090f1e'));
    for (let i = 0; i < 280; i++) {
      const x = rand() * w,
        y = horizon - rand() * h * 0.051;
      const ht = horizon - y;
      rect(x, y, 4 + rand() * 15, ht, '#34384a55');
      if (rand() < 0.5) glow(x, y + 3, 3, 2, '#ffd197');
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 200; i++) {
        const k = rand(),
          x = w * (side === 1 ? 1 - k * 0.42 : k * 0.44);
        const y = horizon + h * 0.18 * (1 - k);
        const height = h * (0.02 + rand() * 0.31) * (1 - k + 0.1);
        const color = k > 0.7 ? '#393d57' : k > 0.34 ? '#1b273c' : '#101e30';
        rect(
          x - height * 0.009,
          y - height * 0.8,
          Math.max(1, height * 0.018),
          height * 0.8,
          color,
        );
        for (let l = 0; l < 7; l++) {
          const a = y - height + height * l * 0.096,
            rad = height * (0.065 + 0.021 * l);
          poly(
            [
              [x - rad, a + height * 0.28],
              [x, a],
              [x + rad, a + height * 0.28],
              [x, a + height * 0.25],
            ],
            color,
          );
        }
      }
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 150; i++) {
        const t = rand(),
          x = w * (side === 1 ? 1 - 0.43 * t : 0.43 * t);
        const y = horizon + h * 0.23 * (1 - t),
          r = 4 + h * 0.08 * (1 - t) * rand();
        circle(x, y, r, '#192639');
      }
    }
    // Road surface, shoulder and reflected dusk.
    const road = [],
      n = h - horizon;
    for (let y = horizon; y <= h + 3; y += 2) road.push([place(y, -1.24), y]);
    for (let y = h + 3; y >= horizon; y -= 2) road.push([place(y, 1.24), y]);
    poly(road, grad(horizon, h, '#97848b', '#474451', '#303040', '#1a2333', '#111826'));
    ctx.save();
    ctx.clip();
    for (let j = 0; j < 16500; j++) {
      const x = rand() * w,
        y = horizon + rand() * n;
      rect(x, y, 0.3 + rand() * 2.8, 0.3 + rand(), rand() > 0.5 ? '#c2cbd621' : '#02091c30');
    }
    glow(w * 0.58, h * 0.55, w * 0.21, h * 0.45, '#ffae753d');
    for (const x of [-0.8, -0.26, 0.26, 0.8]) strip(x, 0.085, 0, 1, '#09152624');
    ctx.restore();
    for (const side of [-1, 1]) {
      strip(side * 1.12, 0.015, 0, 1, '#dce2decc');
      strip(side * 1.15, 0.006, 0, 1, '#ccd7e3aa');
      strip(side * 1.24, 0.05, 0, 1, '#222a38');
      strip(side * 0.022, 0.01, 0, 1, '#ffd27bc9');
      // Rails with a bright upper lip.
      for (const [up, color] of [
        [0.085, '#162332'],
        [0.073, '#64738a'],
        [0.059, '#39475f'],
      ]) {
        const pts = [];
        for (let j = 0; j <= 70; j++) {
          const t = j / 70,
            y = horizon + n * t;
          pts.push([place(y, side * 1.36), y - up * unit * t]);
        }
        for (let j = 70; j >= 0; j--) {
          const t = j / 70,
            y = horizon + n * t;
          pts.push([place(y, side * 1.36), y - (up - 0.02) * unit * t]);
        }
        poly(pts, color);
      }
    }
    glow(w * 0.54, horizon, w * 0.55, h * 0.105, '#ffc9adbd');
    const vignette = ctx.createRadialGradient(
      w * 0.5,
      h * 0.47,
      h * 0.18,
      w * 0.5,
      h * 0.47,
      Math.hypot(w, h) * 0.63,
    );
    vignette.addColorStop(0, '#07122400');
    vignette.addColorStop(1, '#040a19c9');
    rect(0, 0, w, h, vignette);
  }
  function strip(x, size, a, b, color) {
    const pts = [];
    for (const s of [-1, 1])
      for (let i = 0; i <= 50; i++) {
        const t = a + ((b - a) * (s === -1 ? i : 50 - i)) / 50,
          y = horizon + (h - horizon) * t;
        pts.push([place(y, x + s * size), y]);
      }
    poly(pts, color);
  }
  function car(x, y, width, front, hero = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width / 100, width / 100);
    glow(0, 1, 75, 11, '#000311e6');
    for (const d of [-1, 1]) {
      rect(d * 40 - 7, -22, 14, 23, '#060912');
      glow(d * 35, 10, 13, 35, front ? '#ffecaba8' : '#f2393259');
    }
    const paint = hero
      ? ['#d0fffa', '#459fae', '#0d6475', '#072c42']
      : ['#eef0fd', '#9aa8c3', '#46526b', '#152038'];
    poly(
      [
        [-48, -8],
        [-50, -31],
        [-44, -38],
        [-34, -52],
        [-27, -55],
        [26, -55],
        [34, -52],
        [45, -38],
        [50, -32],
        [48, -8],
        [35, -4],
        [-35, -4],
      ],
      grad(-55, -7, ...paint),
    );
    poly(
      [
        [-38, -36],
        [-30, -50],
        [-25, -52],
        [26, -52],
        [31, -50],
        [38, -36],
      ],
      grad(-52, -36, '#1a3043', '#485261', '#131e30'),
    );
    line([-24, -54], [25, -54], '#fcdfc8', 1);
    poly(
      [
        [-46, -26],
        [-30, -22],
        [30, -22],
        [46, -26],
        [41, -15],
        [32, -11],
        [-32, -11],
        [-41, -15],
      ],
      '#081624',
    );
    poly(
      [
        [-43, -9],
        [-22, -13],
        [22, -13],
        [43, -9],
        [31, -4],
        [-31, -4],
      ],
      '#060d19',
    );
    for (const d of [-1, 1]) {
      poly(
        [
          [d * 43, -33],
          [d * 54, -35],
          [d * 55, -31],
          [d * 45, -29],
        ],
        '#192c3a',
      );
      line([d * 43, -36], [d * 32, -33], paint[0], 1.3);
      const light = front ? '#fff5bb' : '#ff403e';
      glow(d * 34, -27, 34, 13, front ? '#ffe9a1df' : '#ff1f26cd');
      line([d * 46, -29], [d * 25, -26], light, 4);
      line([d * 45, -30], [d * 25, -27], front ? '#fffffb' : '#ffbbb3', 1.5);
      if (front) glow(d * 35, -24, 65, 41, '#fff6ce77');
      else line([d * 43, -28], [d * 39, -22], light, 2);
      rect(d * 34 - 5, -9, 10, 2, '#607384');
    }
    if (!front) line([-31, -27], [31, -27], '#ff5252', 1.5);
    rect(-10, -21, 20, 6, '#b9c5c8');
    if (hero) {
      ctx.fillStyle = '#102331';
      ctx.font = 'bold 5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('QW 01', 0, -16);
    }
    ctx.restore();
  }
  function label(x, y, side, text, color) {
    ctx.font = '600 ' + (w < 490 ? 11 : 12) + 'px monospace';
    const width = ctx.measureText(text).width + 18;
    const left = clamp(x + (side > 0 ? 17 : -width - 17), 7, w - width - 7),
      top = y - 37;
    line([x, y], [left + (side > 0 ? 4 : width - 4), top + 19], color, 1);
    circle(x, y, 2.2, color);
    ctx.beginPath();
    ctx.roundRect(left, top, width, 23, 6);
    ctx.fillStyle = '#071321e6';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(text, left + width / 2, top + 15);
  }
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    scale = Math.min(2, window.devicePixelRatio || 1);
    horizon = h * 0.365;
    unit = Math.min(w * 0.7, h * 1.03);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    back = document.createElement('canvas');
    back.width = canvas.width;
    back.height = canvas.height;
    cache = back.getContext('2d');
    ctx = cache;
    ctx.scale(scale, scale);
    landscape();
    c.setTransform(scale, 0, 0, scale, 0, 0);
  }
  function draw(t, rows, fog) {
    if (!back || w !== canvas.clientWidth || h !== canvas.clientHeight) resize();
    ctx = c;
    ctx.drawImage(back, 0, 0, w, h);
    const n = h - horizon;
    for (const side of [-1, 1]) {
      for (let j = 23; j >= 0; j--) {
        const dist = (j + 1 - ((t / 970) % 1)) * 8,
          k = 9 / (9 + dist);
        const y = horizon + n * k,
          x = place(y, side * 1.36),
          s = unit * k;
        if (x < -30 || x > w + 30) continue;
        rect(x - s * 0.006, y - s * 0.05, Math.max(1, s * 0.012), s * 0.06, '#142033');
        glow(x, y - s * 0.073, 3 + s * 0.045, 2 + s * 0.026, '#ff9b3588');
        circle(x, y - s * 0.073, Math.max(0.8, s * 0.007), '#ffd293');
      }
      for (let j = 8; j >= 0; j--) {
        const dist = (j + 1 - ((t / 2600) % 1)) * 22,
          k = 10 / (10 + dist);
        const y = horizon + n * k,
          x = place(y, side * 1.52),
          s = unit * k;
        const tip = [x - side * s * 0.22, y - s * 0.86];
        line([x, y], [x, y - s * 0.81], '#131e2a', Math.max(0.65, s * 0.018));
        line([x, y - s * 0.81], tip, '#172537', Math.max(0.65, s * 0.014));
        glow(...tip, 4 + s * 0.24, 3 + s * 0.18, '#ff9d4780');
        glow(...tip, 2 + s * 0.072, 2 + s * 0.044, '#ffdf99');
        circle(...tip, Math.max(0.8, s * 0.014), '#fff9df');
      }
    }
    for (let j = 0; j < 27; j++) {
      const dist = (j + 1 - ((t / 640) % 1)) * 6;
      const k = 10 / (10 + dist),
        y = horizon + n * k;
      const x = place(y);
      glow(x, y, 1 + unit * k * 0.022, 1 + unit * k * 0.016, '#ffbd5488');
      rect(x - unit * k * 0.009, y, Math.max(1, unit * k * 0.018), Math.max(1, k * 3), '#ffe09b');
    }
    const labels = [];
    if (rows) {
      const active = rows
        .filter((r) => r.relation === 'ahead' || r.relation === 'oncoming')
        .sort((a, b) => b.visual - a.visual);
      let last = 0;
      for (const r of active) {
        const front = r.relation === 'oncoming';
        let k = 0.038 + 0.435 / (1 + r.visual / 90);
        if (!front) {
          k = Math.max(k, last + 0.085);
          last = k;
        }
        const y = horizon + n * k,
          x = place(y, front ? 0.55 : -0.55),
          size = unit * k * 0.48;
        car(x, y, size, front);
        if (r.vehicleId === 'sim-002' || front)
          labels.push([
            x,
            y - size * 0.61,
            front ? 1 : -1,
            r.vehicleId.slice(-3) + ' · ' + r.distanceMeters + ' m',
            front ? '#ffbe79' : '#7bf7df',
          ]);
      }
      const y = h * 0.756,
        x = place(y, -0.55),
        size = Math.min(w * 0.28, unit * 0.288);
      glow(x, y, size * 1.35, size * 0.27, '#1bffd73a');
      ctx.beginPath();
      ctx.ellipse(x, y, size * 0.79, size * 0.115, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#50ffdd87';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      car(x, y, size, false, true);
    }
    const mist = fog ? 1 : 0.29;
    ctx.globalAlpha = mist;
    rect(0, 0, w, h, grad(h * 0.12, h * 0.8, '#cedee400', '#d8dfed88', '#bfcedddd', '#96b6cb00'));
    for (let i = 0; i < 6; i++)
      glow(
        ((t * 0.013 + i * w * 0.36) % (w * 1.9)) - 0.45 * w,
        h * (0.33 + i * 0.035),
        w * 0.5,
        h * 0.105,
        '#eff4fc70',
      );
    ctx.globalAlpha = 1;
    for (const args of labels) label(...args);
  }
  return draw;
}
