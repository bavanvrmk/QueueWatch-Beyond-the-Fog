import { createTracker, demoPosition } from './cooperative.mjs';

// Each entry is [signed initial gap in metres, speed in km/h, relative direction].
const fleet = [
  [0, 60, 1],
  [150, 40, 1],
  [-100, 90, 1],
  [300, 70, -1],
  [400, 80, 1],
  [-250, 30, 1],
];

export function demoBatch(start, elapsedMs, direction = 1) {
  if (
    !Number.isSafeInteger(start) ||
    start < 0 ||
    !Number.isSafeInteger(elapsedMs) ||
    elapsedMs < 0 ||
    !Number.isSafeInteger(start + elapsedMs) ||
    ![1, -1].includes(direction)
  )
    throw new RangeError('Invalid scenario');
  return fleet.map(([gap, speedKmh, relative], i) => ({
    vehicleId: 'sim-00' + (i + 1),
    ...demoPosition(
      3000 + direction * (gap + (relative * speedKmh * elapsedMs) / 3600),
      direction * relative,
    ),
    speedKmh,
    accuracyMeters: 5,
    timestamp: start + elapsedMs,
    simulated: true,
  }));
}

// One delay per 500 ms send. null drops a packet. No sleeps or network requests.
export function replay(start, delays, direction = 1) {
  if (!Array.isArray(delays) || !delays.length || delays.length > 120)
    throw new RangeError('Invalid replay length');
  const tracker = createTracker();
  const events = [];
  for (const [index, delay] of delays.entries()) {
    const elapsed = index * 500;
    const records = demoBatch(start, elapsed, direction);
    events.push({ now: start + elapsed, type: 'tick' });
    if (delay === null) continue;
    if (!Number.isSafeInteger(delay) || delay < 0 || delay > 60000)
      throw new RangeError('Invalid delay');
    events.push({ now: start + elapsed + delay, type: 'delivery', records });
  }
  events.sort((a, b) => a.now - b.now);
  events.push({ now: events.at(-1).now + 2000, type: 'tick' });
  return events.map(({ now, type, records }) => ({
    now,
    type,
    sentAt: records?.[0].timestamp ?? null,
    results: records ? tracker.update(records, now) : tracker.read(now),
  }));
}
