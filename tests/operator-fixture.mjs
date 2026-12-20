import { directionalEvidence, screenDrops } from '../aws/worker.mjs';

// Same measured NH 65 pair as worker.test.mjs. Only the outer polling envelope
// and the test clock are constructed here. Never include this in a dashboard build.
export const observed = 1797691975;
export function snapshotFixture() {
  const active = [
    [1797691904, 1797691974, 7180, 7482],
    [1797691915, 1797691975, 6942, 7364],
  ].map(([start, end, origin, m]) => ({ heading: 1, at: end, drop: { start, end, origin, m } }));
  return {
    corridor: 'mumbai-road',
    observedAt: observed,
    expiresAt: observed + 60,
    sourceAt: observed,
    newestFix: observed,
    fixCount: 2,
    speedCount: 2,
    medianKph: 6.5,
    evidence: {
      screen: screenDrops(active, []),
      active: 2,
      rapid: 0,
      coarse: 1,
      until: observed + 10,
      directions: directionalEvidence(active, []),
    },
  };
}
