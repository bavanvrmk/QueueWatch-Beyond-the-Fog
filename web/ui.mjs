import { sessionMonitor } from '../src/session.mjs';
import { publish, operatorView, pilotRoad } from '../src/pilot.mjs';
let monitor;
import { ROADS } from '../src/roads.mjs';
import {
  median,
  snapshot,
  corridor,
  feedURLs,
  requestFeed,
  currentData,
  FIX_TTL,
  ALERT_TTL,
  WINDOW_TTL,
} from '../src/traffic.mjs';
const $ = (id) => document.getElementById(id);
let cloud = false,
  remote = null;
const directCadence = $('cadence').textContent;
const text = (id, t) => ($(id).textContent = t);
const now = () => Math.floor(Date.now() / 1000);
const ist = (t) =>
  new Date(t * 1000).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' }) + ' IST';
const age = (t) => (t < 60 ? t + ' s' : Math.floor(t / 60) + ' min');
const el = (tag, content) => {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
};
const esc = (v) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const labels = { gps: 'GPS positions', speeds: 'Bus journey speeds', alerts: 'Police reports' };
let r,
  feeds,
  errors,
  controller,
  loading = false,
  expanded = false,
  selected = null,
  renderKey = '',
  lastFull = 0,
  lastRequest = 0;
function draw(data, group) {
  const w = 790,
    x = (m) => 35 + (m / r.length) * 720;
  const link = selected;
  let s = '';
  for (let i = 0; i < r.length; i += 1000) {
    s += `<path d="M${x(i)} 42V210" stroke="#395360" stroke-dasharray="3 5"/>`;
    if (i % 2000 === 0)
      s += `<text x="${x(i)}" y="238" text-anchor="middle" fill="#b5cdd6" font-size="19">${i / 1000}</text>`;
  }
  for (const [dir, y] of [
    [1, 79],
    [0, 125],
    [-1, 171],
  ]) {
    s += `<path d="M35 ${y} H755" stroke="${dir ? '#355062' : '#263e4c'}" stroke-width="${dir ? 34 : 22}" stroke-linecap="round"/>
    <text x="14" y="${y + 6}" text-anchor="middle" font-size="19" fill="white">${dir === 1 ? '→' : dir === -1 ? '←' : '?'}</text>`;
    if (link?.dir === dir)
      s += `<path d="M${x(link.start)} ${y}H${x(link.end)}" stroke="#ff884e" stroke-width="29" stroke-linecap="round" opacity=".86"/>`;
  }
  if (group) {
    const y = group.dir === 1 ? 54 : 146;
    s += `<path d="M${x(group.start)} ${y + 6}v-6H${x(group.end)}v6" stroke="#fbe591" stroke-width="5" fill="none"/>`;
  }
  for (const f of data.fixes) {
    const y = f.dir === 1 ? 79 : f.dir === -1 ? 171 : 125;
    s += `<circle cx="${x(f.m)}" cy="${y}" r="7" stroke="#0d1d29" stroke-width="2" fill="#7deacb"><title>${(f.m / 1000).toFixed(2)} km · ${f.kph === null ? 'Speed unavailable' : f.kph.toFixed(1) + ' km/h'} · ${ist(f.at)}</title></circle>`;
  }
  for (const report of data.reports)
    s += `<path stroke="#fbe591" stroke-width="4" stroke-dasharray="6 3" d="M${x(report.m)} 41v163"/>`;
  $('diagram').innerHTML =
    `<svg role="img" aria-label="Highway distance strip, ${cloud ? 'aggregate only' : data.fixes.length + ' recent bus positions'}" viewBox="0 0 ${w} 255"><g font-family="Segoe UI,Arial,sans-serif"><text x="29" y="29" fill="white" font-size="22">${esc(r.a)}</text><text x="760" y="29" fill="white" font-size="22" text-anchor="end">${esc(r.b)}</text>${s}<text x="779" y="238" font-size="17" fill="#b5cdd6">km</text></g></svg>`;
}
function showLinks(segments) {
  const dir = Number($('direction').value);
  const links = segments.filter((v) => !dir || v.dir === dir);
  links.sort((a, b) => Number(b.slower) - Number(a.slower));
  const supported = links.filter((x) => x.usual !== null && x.count >= 3);
  const slower = supported.filter((x) => x.slower);
  text(
    'slow',
    supported.length
      ? slower.length +
          ' of ' +
          supported.length +
          ' links with a baseline and at least 3 buses ran 25% or more below typical speed.'
      : 'Too few comparable observations to assess slowdowns.',
  );
  selected =
    (expanded ? links : links.slice(0, 6)).find(
      (x) => x.from === selected?.from && x.to === selected.to && x.dir === selected.dir,
    ) ??
    slower[0] ??
    links[0] ??
    null;
  const box = $('table');
  box.replaceChildren();
  $('more').hidden = links.length <= 6;
  text('more', expanded ? 'Show fewer' : 'Show all ' + links.length + ' links');
  if (!links.length) {
    box.append(el('p', 'No qualifying links in this direction.'));
    return;
  }
  const head = el('div', '');
  head.className = 'row head';
  for (const h of ['Stop pair', 'km/h', 'Typical', 'Change', 'Buses']) head.append(el('span', h));
  box.append(head);
  for (const link of links.slice(0, expanded ? links.length : 6)) {
    const btn = el('button', '');
    btn.className = 'row';
    btn.setAttribute('aria-pressed', String(selected === link));
    const change = link.usual === null ? null : Math.round((link.kph / link.usual - 1) * 100);
    for (const v of [
      link.from + ' → ' + link.to,
      link.kph.toFixed(1),
      link.usual?.toFixed(1) ?? '—',
      change === null ? '—' : (change > 0 ? '+' : '') + change + '%',
      link.count,
    ])
      btn.append(el('span', v));
    if (link.slower) btn.children[3].className = 'slower';
    btn.onclick = () => {
      selected = link;
      renderKey = '';
      render();
    };
    box.append(btn);
  }
}
function explain(e) {
  const g = e.group;
  const [title, reason] = {
    'no-history': [
      'Drop evidence unavailable',
      'The snapshot has no current detector history. The speed summary alone cannot establish a slowdown.',
    ],
    insufficient: [
      'Insufficient evidence',
      'No active group was reported. Sampling gaps can hide slowdowns.',
    ],
    legacy: [
      'Combined evidence only',
      ({
        insufficient: 'Insufficient group evidence.',
        'near-control': 'Routine stop or signal delay possible.',
        unmapped: 'Control coverage unknown.',
        'shared-drop': 'A shared slowdown was reported.',
        'possible-queue': 'Unconfirmed pattern reported.',
      }[e.screen] ?? '') + ' This snapshot has no direction or span breakdown.',
    ],
    unavailable: [
      'No recent observations',
      'Live evidence is missing. Road conditions remain unknown.',
    ],
    'position-only': [
      'Positions only',
      'The buses did not report speed. Hourly journey speeds cannot establish braking.',
    ],
    waiting: [
      'Waiting for repeat readings',
      'Keep this tab open. We need two usable speed reports from the same bus.',
    ],
    monitoring: [
      'Monitoring changes',
      'No active drops in this selection. Missing reports can hide slowdowns.',
    ],
    isolated: [
      'No matching group',
      'The observed drops do not form a same-direction group within 450 m and two minutes.',
    ],
    'near-control': [
      'Routine delay possible',
      'The group is near ' +
        (g?.stop && g?.signal
          ? 'a bus stop and a signal'
          : g?.stop
            ? 'a bus stop'
            : 'a traffic signal') +
        '. Queue classification withheld.',
    ],
    unmapped: [
      'Control coverage incomplete',
      'We cannot rule out a stop or signal delay. Queue classification withheld.',
    ],
    'shared-drop': [
      'Shared slowdown',
      'Still needed for this group · ' +
        [
          g?.count < 3 ? 'a third bus' : '',
          g?.persistent < 2 ? 'two buses slow for 90 seconds' : '',
          !g?.upstream ? 'a later drop upstream' : '',
        ]
          .filter(Boolean)
          .join(', '),
    ],
    'possible-queue': [
      'Possible queue · unconfirmed',
      'Several buses slowed and the pattern moved upstream. The cause and boundary remain unknown.',
    ],
  }[e.state];
  text('decision', title);
  $('decision').dataset.state = e.state;
  text('reason', reason);
  for (const field of ['active', 'rapid', 'coarse'])
    text(
      field,
      ['unavailable', 'position-only', 'waiting'].includes(e.state) ? '—' : (e[field] ?? '—'),
    );
  text(
    'group',
    g
      ? g.count +
          ' buses toward ' +
          (g.dir === 1 ? r.b : r.a) +
          ' · ' +
          (g.start / 1000).toFixed(2) +
          '–' +
          (g.end / 1000).toFixed(2) +
          ' km · ' +
          g.duration +
          ' s observed · latest ' +
          ist(g.latest) +
          ' · ' +
          g.rapid +
          ' rapid and ' +
          g.coarse +
          ' coarse'
      : '',
  );
}
function renderCloud(t) {
  const supported = r.id === pilotRoad.id;
  const row = supported ? publish(remote, t) : null;
  if (remote && !row) errors.aws = 'Snapshot expired';
  remote = row;
  const e = row?.evidence;
  const reason = !supported
    ? 'AWS covers NH 65 only. Select NH 65 or choose Direct.'
    : !navigator.onLine
      ? 'Offline · live evidence unavailable'
      : errors.aws || (loading ? 'Requesting snapshot…' : 'Snapshot unavailable');
  text('issues', row ? '' : reason);
  text('status', row ? 'AWS · ' + age(t - row.observedAt) + ' ago' : 'AWS · unavailable');
  $('status').dataset.ok = row?.fixCount ? 'yes' : 'no';
  text(
    'updated',
    row?.newestFix
      ? 'Newest fix ' + ist(row.newestFix) + ' · ' + age(t - row.newestFix) + ' ago'
      : 'No current fix',
  );
  text('fresh', row?.fixCount ?? '—');
  text('sample', row?.speedCount ?? '—');
  text('value', row?.medianKph?.toFixed(1) ?? '—');
  text(
    'readout',
    row?.speedCount ? 'Median reported bus speed, including stops' : 'No current speed samples',
  );
  text(
    'sources',
    row
      ? 'AWS Mumbai · TGSRTC updated ' +
          ist(row.sourceAt) +
          ' · Collected ' +
          ist(row.observedAt) +
          ' · Expires ' +
          ist(row.expiresAt)
      : reason,
  );
  text(
    'poll',
    e
      ? 'Both directions · This poll added ' +
          e.rapid +
          ' rapid and ' +
          e.coarse +
          ' coarse drops · Detector evidence expires ' +
          ist(e.until)
      : '',
  );
  $('direction').disabled = !e?.directions;
  if ($('direction').disabled) $('direction').value = '0';
  const view = operatorView(row, Number($('direction').value));
  explain(view);
  draw({ fixes: [], reports: [] }, view.group);
  text(
    'scope',
    'Aggregate only · Individual positions, hourly links and police reports are unavailable in this source.',
  );
  $('download').disabled = !row;
  $('refresh').disabled = !supported || !navigator.onLine || loading || t - lastRequest < 15;
  text('refresh', loading ? 'Updating…' : '↻ Refresh');
}

async function refreshCloud(signal) {
  try {
    const response = await fetch(endpoint, {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    const row = publish(await response.json(), now());
    if (signal.aborted) return;
    if (!row || (remote && row.observedAt < remote.observedAt)) {
      throw Error('Expired, out-of-order or invalid snapshot');
    }
    remote = row;
    delete errors.aws;
  } catch (error) {
    if (signal.aborted) return;
    remote = null;
    errors.aws =
      error.name === 'TimeoutError'
        ? 'Snapshot timed out'
        : error.name === 'Error'
          ? error.message
          : 'Snapshot unavailable';
  } finally {
    if (!signal.aborted) {
      loading = false;
      render();
    }
  }
}

function render() {
  if (cloud) return renderCloud(now());
  const t = now(),
    d = currentData(feeds, t),
    live = d.fixes.length > 0;
  const speeds = d.fixes.filter((f) => f.kph !== null).map((f) => f.kph);
  const newest = Math.max(...d.fixes.map((f) => f.at));
  text(
    'status',
    live
      ? 'GPS · ' + age(t - newest) + ' ago'
      : d.speeds
        ? 'Rolling speeds only'
        : loading
          ? 'Connecting'
          : 'No fresh data',
  );
  $('status').dataset.ok = live ? 'yes' : 'no';
  const totals = Object.keys(feedURLs(r));
  const available = totals.filter((k) => d[k]);
  text(
    'issues',
    totals
      .filter((k) => errors[k] || (feeds[k] && !d[k]))
      .map((k) => labels[k] + ' · ' + (errors[k] || 'update too old or ahead of clock'))
      .join('  /  '),
  );
  text(
    'updated',
    live
      ? 'Newest fix ' + ist(newest)
      : d.gps
        ? 'No recent fix on this stretch'
        : 'GPS unavailable',
  );
  text('value', median(speeds)?.toFixed(1) ?? '—');
  text(
    'readout',
    speeds.length
      ? 'Median reported bus speed, including stops'
      : live
        ? 'These fixes have no reported speed'
        : 'No recent speed samples',
  );
  text('sample', d.gps ? speeds.length : '—');
  text('fresh', d.gps ? d.fixes.length : '—');
  text(
    'window',
    d.speeds
      ? d.segments.length +
          ' matched links · Source updated ' +
          ist(d.speeds.time) +
          ' · Typical is the same hour over the last 7 days.'
      : 'No recent speed summary available.',
  );
  text(
    'alerts',
    !totals.includes('alerts')
      ? 'No police feed for this corridor.'
      : !d.alerts
        ? 'No current police feed available.'
        : d.reports.length
          ? d.reports
              .map((v) =>
                [v.agency, v.type, v.place, (v.m / 1000).toFixed(1) + ' km along corridor']
                  .filter(Boolean)
                  .join(' · '),
              )
              .join(' / ')
          : 'No active reports matched within 175 m. Conditions remain unverified.',
  );
  const evidence = monitor.measure(d, t, Number($('direction').value));
  explain(evidence);
  const key = [
    JSON.stringify(evidence),
    r.id,
    ...available.map((k) => k + feeds[k].time),
    d.segments.length,
    d.fixes.length,
    d.reports.length,
    $('direction').value,
    expanded,
  ].join('/');
  if (renderKey !== key) {
    showLinks(d.segments);
    draw(d, evidence.group);
    renderKey = key;
    text(
      'scope',
      selected
        ? 'Highlighted · ' +
            selected.from +
            ' → ' +
            selected.to +
            ' · ' +
            selected.kph.toFixed(1) +
            ' km/h over the last hour'
        : 'No measured link selected. Distance starts at ' + r.a + '.',
    );
  }
  $('sources').replaceChildren();
  for (const [k, url] of Object.entries(feedURLs(r))) {
    const row = el('div', ''),
      a = el('a', labels[k]);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const ttl = { gps: FIX_TTL, speeds: WINDOW_TTL, alerts: ALERT_TTL }[k];
    row.append(
      a,
      ' · ' +
        (feeds[k]
          ? ist(feeds[k].time) + ' · ' + (d[k] ? 'within time limit' : 'excluded')
          : errors[k] || 'checking') +
        ' · expires after ' +
        age(ttl),
    );
    $('sources').append(row);
  }
  $('download').disabled = !available.length;
  $('refresh').disabled = loading || t - lastRequest < 15;
  text('refresh', loading ? 'Updating…' : '↻ Refresh');
}
async function refresh(full = true) {
  if (loading || document.hidden || !navigator.onLine) return;
  if (cloud && r.id !== pilotRoad.id) return;
  loading = true;
  lastRequest = now();
  if (full) lastFull = lastRequest;
  const signal = controller.signal;
  render();
  if (cloud) return refreshCloud(signal);
  await Promise.all(
    (full ? Object.keys(feedURLs(r)) : ['gps']).map(async (kind) => {
      try {
        const feed = await requestFeed(
          r,
          kind,
          AbortSignal.any([signal, AbortSignal.timeout(22000)]),
          monitor,
        );
        if (signal.aborted) return;
        feeds[kind] = feed;
        delete errors[kind];
      } catch (e) {
        if (signal.aborted) return;
        delete feeds[kind];
        errors[kind] = e.name === 'TimeoutError' ? 'timeout' : e.message;
      }
      renderKey = '';
      render();
    }),
  );
  if (!signal.aborted) {
    loading = false;
    render();
  }
}
function choose() {
  controller?.abort();
  controller = new AbortController();
  remote = null;
  cloud = !!endpoint && $('mode').value === 'aws';
  lastRequest = lastFull = 0;
  $('legend').hidden = cloud;
  $('poll').hidden = !cloud;
  $('direction').disabled = false;
  document.querySelector('.links').hidden = cloud;
  document.querySelector('.summary').hidden = cloud;
  text(
    'history',
    cloud ? 'AWS Mumbai · Collector history' : 'Direct feed · This tab · 5 min window',
  );
  text('mapTitle', cloud ? 'Observed slowdown span' : 'Bus positions');
  text('filterLabel', cloud ? 'Direction for active drops' : 'Direction for drops and links');
  text(
    'cadence',
    cloud
      ? 'Polling the NH 65 snapshot every 15 seconds while visible. Collector history is independent of this tab. No automatic fallback.'
      : directCadence,
  );
  r = corridor(ROADS.find((v) => v.id === $('corridor').value));
  monitor = sessionMonitor(r);
  feeds = {};
  errors = {};
  loading = expanded = false;
  selected = null;
  renderKey = '';
  text('title', r.ref + ' · ' + r.label);
  text(
    'route',
    r.a + ' to ' + r.b + ' · ' + (r.length / 1000).toFixed(1) + ' km · Distance from ' + r.a,
  );
  text('provider', cloud ? 'AWS · Mumbai' : r.agency + ' / GPS');
  $('direction').replaceChildren(
    new Option('Both directions', '0'),
    new Option('Toward ' + r.b, '1'),
    new Option('Toward ' + r.a, '-1'),
  );
  history.replaceState(null, '', '#' + r.id);
  render();
  refresh();
}
for (const road of ROADS) $('corridor').add(new Option(road.ref + ' · ' + road.label, road.id));
if (ROADS.some((v) => v.id === location.hash.slice(1)))
  $('corridor').value = location.hash.slice(1);
$('corridor').onchange = choose;
if (endpoint) {
  $('mode').options[1].disabled = false;
  $('mode').options[1].textContent = 'AWS · NH 65 snapshot';
  $('mode').value = $('corridor').value === pilotRoad.id ? 'aws' : 'direct';
}
$('mode').onchange = choose;
$('more').onclick = () => {
  expanded = !expanded;
  render();
};
$('direction').onchange = () => {
  expanded = false;
  render();
};
$('refresh').onclick = () => refresh();
$('download').onclick = () => {
  render();
  if ($('download').disabled) return;
  const t = now(),
    d = currentData(feeds, t);
  const row = cloud ? publish(remote, t) : null;
  if (cloud && !row) return;
  const batch = cloud
    ? {
        source: 'aws-snapshot',
        ...row,
        selection: operatorView(row, Number($('direction').value)),
      }
    : {
        source: 'direct-session',
        ...snapshot(r, feeds, t),
        evidence: monitor.measure(d, t, Number($('direction').value)),
      };
  const a = el('a', '');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(batch, null, 2)], { type: 'application/json' }),
  );
  a.download = 'queuewatch-' + r.id + '-' + t + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
choose();
function tick() {
  if (document.hidden) return;
  render();
  if (now() - lastRequest >= 15) refresh(now() - lastFull >= 120);
}
function disconnect() {
  controller.abort();
  controller = new AbortController();
  loading = false;
  lastRequest = lastFull = 0;
  feeds = {};
  remote = null;
  errors = {};
  monitor.clear();
  renderKey = '';
  render();
}
window.addEventListener('offline', disconnect);
window.addEventListener('online', () => refresh());
window.addEventListener('pagehide', disconnect);
document.addEventListener('visibilitychange', () => (document.hidden ? disconnect() : tick()));
setInterval(tick, 2000);
