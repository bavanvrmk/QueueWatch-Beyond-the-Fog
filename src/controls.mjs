// Controls are undirected. Multiple nodes at one junction form a bounded area.
export function areas(metres, limit = 100) {
  const out = [];
  for (const m of [...new Set(metres)].sort((a, b) => a - b)) {
    const previous = out.at(-1);
    if (previous && m - previous.start <= limit) previous.end = m;
    else out.push({ start: m, end: m });
  }
  return out;
}
export function extract(road, geometry, asOf) {
  if (!Number.isFinite(Date.parse(asOf)) || !Array.isArray(geometry.elements) || geometry.remark)
    throw Error('Need a complete dated Overpass JSON extract');
  const signals = new Set(),
    stops = new Set();
  for (const node of geometry.elements) {
    const { lon, lat } = node.center ?? node;
    const tags = node.tags ?? {};
    const marker = road.project([lon, lat], 55);
    if (!marker) continue;
    const m = Math.round(marker.m);
    if (tags.highway === 'traffic_signals') signals.add(m);
    if (
      tags.highway === 'bus_stop' ||
      ['platform', 'stop_position'].includes(tags.public_transport)
    )
      stops.add(m);
  }
  const ordered = (set) => [...set].sort((a, b) => a - b);
  return { asOf, stops: ordered(stops), signals: ordered(signals) };
}

export function audit(road, layer, endpoints) {
  const { signals, stops, asOf } = layer;
  if (
    !Number.isFinite(Date.parse(asOf)) ||
    ![...signals, ...stops].every(
      (n) => Number.isSafeInteger(n) && n >= 0 && n <= Math.round(road.length),
    )
  )
    throw Error('Invalid corridor markers');
  const links = endpoints == null ? null : [...new Set(endpoints)];
  return {
    id: road.id,
    axis: [road.a, road.b],
    length: Math.round(road.length),
    asOf,
    stops: stops.length,
    signals: signals.length,
    signalAreas: areas(signals),
    direction: 'unknown',
    endpointCount: links?.length ?? null,
    nearStop: links?.filter((n) => stops.some((m) => Math.abs(m - n) <= 30)).length ?? null,
    coverage: signals.length ? 'partial' : 'unknown',
  };
}
