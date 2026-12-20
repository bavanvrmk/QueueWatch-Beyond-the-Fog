import { CELL } from '../src/engine.mjs';

export const FROM = 39600,
  TO = 43400,
  INCIDENT = 42600;
export const CASES = {
  growth: [
    'Queue growth',
    'The crash stays at km 42.6. Watch the back of the queue move toward approaching traffic.',
  ],
  outage: [
    'Signal loss',
    'The feed stops at 02:00. After 45 seconds the boundary expires, even though the crash marker remains.',
  ],
  opposite: [
    'Opposite lane',
    'Slow traffic is on the westbound carriageway. Those reports cannot establish an eastbound queue.',
  ],
  gap: [
    'Missing segment',
    'A missing observation hides the transition from moving traffic to the queue. Only a lower bound is known.',
  ],
};
export const STEPS = 8;
export function scenario(key = 'growth', step = 0) {
  if (!Object.hasOwn(CASES, key) || !Number.isInteger(step) || step < 0 || step > STEPS)
    throw new RangeError('Unknown replay frame');
  const now = step * 30,
    at = key === 'outage' ? Math.min(now, 120) : now;
  const tail = 42000 - Math.floor((at / 60) * 3) * CELL;
  const rows = [];
  for (const lane of ['east', 'west']) {
    for (let m = FROM; m < TO; m += CELL) {
      if (key === 'gap' && m === tail - CELL && lane === 'east') continue;
      const slow = (key === 'opposite' ? 'west' : 'east') === lane && m >= tail && m < INCIDENT;
      const seed = (m / CELL) * 13 + at * 7 + (lane === 'west' ? 3 : 0);
      rows.push({ road: 'QW01', lane, at, m, kph: slow ? seed % 12 : 56 + (seed % 21) });
    }
  }
  return { road: 'QW01', lane: 'east', incident: INCIDENT, now, rows };
}
