# Parked NH 65 simulation · #31

Use only synthetic vehicles. Keep this demo separate from public traffic, private reports and driver warnings. The model assumes one shared road axis. It cannot detect unseen vehicles or distinguish lanes, nearby parallel roads or grade separation.

[Telemetry API, client contract and Mumbai verification](DEMO-TELEMETRY.md)

[Parked dashboard, Android preview and integration evidence](PARKED-INTEGRATION.md)

## Integration

- **Web #33** imports `demoPosition(m, direction)` and `awareness(records, now)` from [the module](../src/cooperative.mjs). Metres start at Hydernagar. Direction +1 goes toward Patancheru, −1 toward Hydernagar. Advance each position by direction × speedKmh × elapsed seconds / 3.6. Stop at the axis ends. Out-of-range positions throw RangeError.
- **Lambda #32** packages the module with src/roads.mjs and src/traffic.mjs. Pass a full synthetic batch and trusted scenario time in UTC milliseconds. Use one timestamp for all rows per tick. Reject out-of-order batches per session before calling the stateless function. Never trust a client flag as authentication.
- **Android #34** can read each scenario’s expected array directly from [the JSON fixtures](../fixtures/cooperative.json). These include forward, reverse and expired cases. Replay against the fixture clock. For a current simulation shift all timestamps, the clock and non-null expiries by the same offset. Never refresh the age of a delayed batch.

The fixture observer starts at 3,000 m travelling at 60 km/h. A slower vehicle 150 m ahead closes at 20 km/h, a faster one 100 m behind closes at 30 km/h and an oncoming one 300 m away closes at 130 km/h. Two more vehicles are receding. Positive speeds in closingSpeedKmh mean shrinking separation, negative means increasing, zero means unchanged. Distance is measured along the axis at sample time, rounded to metres. Closing speed is rounded to 0.1 km/h. Neither value predicts a collision.

## Demo thresholds

These are engineering assumptions for synchronised replay. They have no field calibration.

- At most 100 rows including the observer. Only sim- followed by three digits is accepted. sim-001 is the observer. Unrecognised IDs are omitted. Duplicate IDs invalidate that track. Every track must set simulated to true.
- Require finite coordinates, heading in [0, 360) degrees clockwise from north, accuracy 0–10 m and speed above 0 through 160 km/h. Stationary heading is unsupported.
- Require identical observer and peer timestamps, age from 0 to under 2,000 ms and no future samples. Expiry is exclusive. Clear results on disconnect, empty response, unknown relation or expiry, even without another message.
- Nearest offset must fit inside the reported accuracy radius plus 0.5 m for rounding. This assumes all simulated positions follow the axis. All edges within 20 m plus accuracy must agree within 30 degrees of forward or reverse. Reject projected positions spanning more than twice that search radius plus 1 m for curvature.
- Withhold ordering within the combined reported accuracy plus 0.5 m for rounding. Opposing vehicles already behind are unknown. Unknown results have null estimates and expiry. Never interpret missing results as an empty road.

Run `node --test tests/cooperative.test.mjs` from the repository root. Geometry attribution is in [credits](../CREDITS.md).

## Continuous simulated sessions

The original batch API stays unchanged. Import `createTracker` from the same module for a stateful session. Keep one instance per session in a persistent client. Lambda invocations cannot assume shared memory.

```js
import { createTracker } from './src/cooperative.mjs';
import { demoBatch, replay } from './src/cooperative-replay.mjs';

const start = 1790000000000;
const tracker = createTracker();
tracker.update(demoBatch(start, 0), start);
tracker.update(demoBatch(start, 500), start + 600);
console.log(tracker.read(start + 750));
tracker.disconnect(start + 800);
console.log(replay(start, [1200, 50, 100, null, 2500]));
```

Send complete synchronised snapshots. Call read on each display refresh, including during silence. Clock values must never decrease. New batches replace the roster. Older or repeated timestamps cannot refresh a track. Disconnect clears all history and rejects in-flight snapshots sent at or before disconnection. Empty, oversized, mixed-clock and future batches also clear state. Use a new tracker to restart the scenario.

Reject speed changes exceeding 12 m/s² plus 1 km/h rounding tolerance, direction reversals and movement inconsistent with average reported speed by more than the two successive accuracy radii plus 2 m. A rejected track restarts with the next valid observation. Both batch and tracked comparisons suppress ordering if closing motion during packet age could consume the gap after uncertainty. Report distances at observation time only.

The extra confidence field is a heuristic score, never a probability of safety or detection accuracy. Multiply 100 by each of these factors and round down.

- Precision is 1 minus the sum of both accuracy radii in metres divided by 40.
- Continuity is the smaller valid track count capped at three, divided by three.
- Freshness is 1 minus packet age divided by 2,000 ms.

Zero yields unknown. With two 5 m radii, three consecutive fresh snapshots score 25, 50 and 75. A 1 s delay reduces the last score to 37. These assumptions have only been tested on synthetic data.

The replay utility moves six vehicles every 500 ms in either axis direction. Supply up to 120 delays in milliseconds (0–60,000), with null for loss. The trace contains send-time ticks, deliveries sorted by arrival and a final expiry tick. Network delay applies to whole packets. Independent unsynchronised GPS streams and measured AWS latency remain outside this simulation.

Run `node --test tests/cooperative*.test.mjs` for both suites.

See [stress results and failure modes](COOPERATIVE-STRESS.md) for the reproducible benchmark.

## Frozen handoff v1 for #32, #33, #34 and #35

Use [the exact JSON from PR #36](../fixtures/cooperative.json). SHA-256 of the file including its final newline is `9346588ce9e53b90a97f18421b675c6996feea5c1ecef737e72f973fb898ebcc`. Preserve v1 when adding a new revision. Run `node --test tests/cooperative.test.mjs` to verify the pin and all three examples. Use the five-field batch output for interchange. The tracker adds a local confidence field.

The seeded [stress run](COOPERATIVE-STRESS.md) recorded 1,683 false positives (833 closely parallel, 833 coherent forgeries and 17 altered speeds) and 283 missed positives including 252 delayed cases. The 4,436 abstentions overlap the negative predictions. Do not use these cases as #30 labels or #27 passenger observations.
