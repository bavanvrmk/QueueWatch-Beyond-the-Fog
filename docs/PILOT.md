# Beyond the Fog · NH 65 stationary pilot

[Open the parked check](https://bavanvrmk.github.io/QueueWatch/pilot.html) · [Roadmap](PLAN.md) · [AWS](AWS.md)

## What to test

While parked, inspect the source mode. Optional location and motion checks request a recent accuracy estimate and a three-axis reading. QueueWatch never uploads or persists those device readings. Deny one permission and disconnect the network. Check that the unavailable input produces no measurement and the bus counts clear. Reconnect to resume polling. A browser reading cannot verify mounting, vehicle speed, visibility or a clear path.

## Freshness contract

The pilot admits fixes up to 60 seconds old at collection. Each snapshot expires 60 seconds later, keeping all included readings within the operator dashboard's 120-second limit. Counts can differ from that dashboard. Both directions and recorded stops contribute. Missing speed remains null. Times depend on the device clock.

The read handler accepts only `GET /v1/corridors/mumbai-road` without query parameters. A valid empty sample returns `no-fixes`. A position-only sample returns `position-only`. Missing, malformed or expired storage produces HTTP 503. The public response includes only allowlisted aggregate fields. Visibility and queue tail remain null.

## Live validation · 19 December 2026

Local Lambda handlers with public TGSRTC GPS and in-memory storage returned three distinct source headers.

| Collection IST | Fresh fixes | Speed samples | Median km/h | Latest fix age |
|---|---:|---:|---:|---:|
| 21:22:36 | 18 | 18 | 29.5 | 17 s |
| 21:23:36 | 13 | 13 | 22.0 | 30 s |
| 21:24:37 | 9 | 9 | 20.0 | 21 s |

Each read passed the expiry check. Chrome passed layout checks at 390 px and 1280 px, permission denial and offline reset. No successful physical phone measurement or independently confirmed queue was observed. Medians compare changing groups and cannot establish deceleration.

## Reproduce

```sh
npm ci --ignore-scripts
npm run check
node tools/check-parked.mjs
node tools/check-parked.mjs --live
node tools/check-pilot.mjs 3
npm start
```

Open [the local page](http://127.0.0.1:4173/pilot.html). The live checks require public feeds. The multi-poll command waits one minute between reads. The browser check expects direct mode. After changing shared sources, copy both generated HTML files from `dist` to `docs`.

## Open gates

- #6 has a [scheduled implementation](AWS.md) on this branch. See the [AWS run and cold-start results](AWS-PILOT.md).
- #8 has a locally tested [operator source selector](DATA.md#operator-sources) with directional spans and reasons. Integration with the final control screen and live AWS verification remain pending.
- #9 needs independent evidence. Predefine time, direction and distance tolerances. Review queues, routine stops, red-light releases and unknown cases separately. Report denominators, misses, false alarms, delay and abstentions. An empty police feed is not a negative label.
