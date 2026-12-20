// One explicit, signed traffic request per invocation. Never reads the handset.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function requestFor(id, reverse = false) {
  const line = readFileSync(
    new URL('../android/src/main/assets/roads.txt', import.meta.url),
    'utf8',
  )
    .trim()
    .split(/\r?\n/)
    .find((line) => line.split('|')[0] === id);
  if (!line) throw new Error('Choose mumbai-road, medchal, gst, delhi or guntur');
  const [, , ...points] = line.split('|');
  if (reverse) points.reverse();
  return {
    Origin: points[0].split(',').map(Number),
    Destination: points.at(-1).split(',').map(Number),
    TravelMode: 'Car',
    DepartNow: true,
    Traffic: { Usage: 'UseTrafficData' },
    LegAdditionalFeatures: ['Summary', 'Incidents'],
    LegGeometryFormat: 'Simple',
  };
}

export function extract(response) {
  const legs = response?.Routes?.[0]?.Legs;
  if (legs?.length !== 1) throw new Error('No single route');
  const detail = legs[0]?.VehicleLegDetails;
  const s = detail?.Summary?.Overview;
  if (
    ![s?.Distance, s?.Duration, s?.BestCaseDuration].every(
      (n) => Number.isSafeInteger(n) && n > 0,
    ) ||
    !Array.isArray(detail.Incidents) ||
    s.BestCaseDuration > s.Duration
  )
    throw new Error('Incomplete traffic response');
  return {
    distanceM: s.Distance,
    departureSeconds: s.Duration,
    bestCaseSeconds: s.BestCaseDuration,
    incidentsReturned: detail.Incidents.length,
    pricingBucket: response.PricingBucket,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  const reverse = process.argv.includes('--reverse');
  const request = requestFor(id, reverse);
  const requested = new Date();
  try {
    const data = execFileSync(
      'aws',
      [
        'geo-routes',
        'calculate-routes',
        '--region',
        'ap-south-1',
        '--cli-input-json',
        JSON.stringify(request),
        '--output',
        'json',
        '--no-cli-pager',
      ],
      {
        env: { ...process.env, AWS_MAX_ATTEMPTS: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 18000,
        windowsHide: true,
      },
    );
    console.log(JSON.stringify({ id, reverse, requested, ...extract(JSON.parse(data)) }));
  } catch (err) {
    console.error(
      'Route unavailable.',
      err.stderr?.toString().match(/\([A-Za-z]+Exception\)/)?.[0] ||
        'Check AWS session and response.',
    );
    process.exitCode = 1;
  }
}
