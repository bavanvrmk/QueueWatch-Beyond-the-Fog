# How QueueWatch makes a decision

[Home](../README.md) · [Data and thresholds](DATA.md)

The browser and Lambda use the same road projection, age checks and summary functions. The browser contacts each source independently, cancels previous requests on corridor changes and clears failed results. A slow stop pair is evidence of delayed bus travel. Scheduled stops, signals or service roads can explain the delay.

The [parked replay](PARKED-INTEGRATION.md) runs separately. Generated batches go to the loopback API, then to the browser and optional read-only Android relay. No simulated records enter public traffic.

## Two separate paths

~~~mermaid
flowchart LR
  subgraph Local
    A[Public feeds] --> B[Browser session]
    B --> C[Operator evidence]
    D[Phone sensors] --> E[Parked checks]
    F[Offline India indexes and NH 65 package] --> E
    E --> R[Optional single Amazon Location request]
  end
  subgraph Retired_Mumbai_pilot
    G[EventBridge] --> H[Dispatcher Lambda] --> I[SQS] --> J[Worker Lambda]
    K[Public bus data] --> J
    J --> L[DynamoDB] --> M[Reader Lambda] --> N[API Gateway]
  end
  N -. configured endpoint only .-> C
~~~

The [earlier AWS pilot](AWS-PILOT.md) ended. Private mobile review and reporting have separate contracts and cannot populate the traffic dashboard. Offline road data never contains live events. The phone matches its location locally, reads a regional bus feed directly and filters positions along the mapped road. Private review and reports require their own paired build.

## Group screening

Group drop endpoints within a bounded 450 m and 120 s window per direction. Select disjoint groups, preferring suppression near a control, then unknown coverage. Keep each track in one group. The operator highlights the strongest group. Direct downloads also retain other disjoint groups. The pilot returns one representative per direction. Evaluate the whole drop path with 30 m added to each proximity margin. Upstream progression needs ordered, disjoint intervals, a 20 s end-time difference and 100 m remaining after allowing 30 m at each endpoint. A candidate would require three buses including two with continuous slow support for at least 90 s.

No reviewed control span is configured. A group without a known nearby control therefore remains unmapped. This can suppress a real queue. The [observed cases](FIELD.md) cannot establish detection accuracy.

## Why the public dashboard leaves the queue tail unconfirmed

The separate private estimator needs a known incident and directional 100 m cells. The public feeds cannot reliably supply those inputs. The dashboard never substitutes hourly speeds or assigns an incident position. The following contract applies only to the private estimator.

A request contains `current` and optionally `previous`.

| Field | Meaning |
|---|---|
| `road` | 1–40 ASCII letters, digits, underscores or hyphens |
| `lane` | Direction of travel, `east` or `west`. No individual lane detection |
| `incident` | Known marker, metres east from a fixed origin, on a 100 m grid |
| `now` | Nonnegative integer seconds in a shared time base |
| `rows` | At most 4,096 aggregate observations |

A row carries `road`, `lane`, `at` in seconds, `m` for the lower end of the measured cell, and `kph` between 0 and 200 inclusive. A cell spans [m, m + 100). Positions must be nonnegative multiples of 100 below 10,000,000.

Malformed envelopes fail. The engine counts and excludes malformed observations. Each cell retains its most recent eligible observation. Exact repeats add no evidence. Conflicting speeds with the same newest timestamp mark that cell unknown until a later valid observation resolves it.

## Boundary rule

1. Remove other roads, opposite traffic, future observations and readings more than 45 seconds old.
2. Start with the cell touching the upstream side of the incident. For eastbound traffic this starts 100 m before the incident. For westbound traffic it starts at the incident.
3. Walk upstream through adjacent cells at or below 15 km/h. Require at least two.
4. Accept a boundary only if the next upstream cell has speed at least 35 km/h. Return the shared edge in metres.
5. When both frames yield usable results on the same incident within 45 seconds, calculate the signed upstream movement. Positive means growth. Negative means retreat.

| Result | Meaning | What to display |
|---|---|---|
| `bounded` | A slower run meets a moving cell | Tail and extent on the 100 m grid |
| `insufficient` | Fewer than two connected slow cells | Unknown. Inspect stale and missing evidence |
| `gap` | Upstream boundary cell absent or conflicted | Observed lower bound only |
| `transition` | Upstream cell is between the cutoffs | Unknown boundary |

A boundary is an estimate at cell resolution. The 15 and 35 km/h cutoffs, 45 second lifetime and two-cell requirement are design choices for this example. None has field calibration.

## Where it breaks

- A toll plaza, roadworks or recurring congestion can mimic an incident queue. The system does not infer the cause.
- Gaps inside the run break continuity. Two separated slow regions stay separate.
- A stale provider timestamp can make old measurements appear fresh. Preserve observation time independently from ingestion time.
- A misidentified carriageway can defeat the direction check. Ambiguous service roads must be rejected before ingestion.
- A slow region beyond the upstream edge of the mapped window is unbounded. Extend the observation window before claiming a tail.

For n input rows and k unique eligible cells, the scan takes linear time plus O(k log k) for the sorted evidence list, using O(k) memory.

## Live speed-drop watcher

Run `npm run demo -- --all --json` for aggregate snapshots or `npm run watch -- mumbai-road 21` for 21 polls roughly ten seconds apart. The CLI and Lambda accept batches through the same collector. Lambda accepts either one `corridor` or a `corridors` array. Each poll shares a GPS download per network. Requests allow nine seconds per attempt and one retry for transport errors, decoding failures, HTTP 429 or server errors. Context feeds refresh independently every 120 seconds per collector. A failed refresh clears that source. Source health counts include network-wide GPS exclusions before road matching.

The collector requires the operator's vehicle descriptor ID, scoped to its network. Feed entity IDs can change. The newest valid source time wins even if the bus has left the road. Same-time conflicts are excluded. The CLI watcher and cloud worker use temporary keyed hashes. The browser uses temporary tab-local aliases. Its in-memory key rotates every five minutes, interrupting tracks. Reports omit both identifiers and hashes.

All thresholds in [braking.mjs](../src/braking.mjs) are exploratory and uncalibrated. Pass overrides to `createDetector` for the drop thresholds, elapsed bands and displacement limits. Each detector follows one selected corridor. Counts use increasing vehicle timestamps. Intervals include comparisons later excluded for missing speed or continuity. New events require a loss of at least 20 km/h from at least 25 to at most 15, over 4–30 seconds (rapid) or 31–75 (coarse). Shorter and longer intervals are counted separately. Zero can inherit a preceding heading. Reject travel above 55 m/s plus 30 m jitter or backward motion beyond that jitter. During a slow run, also bound travel by the slow threshold plus 30 m of position tolerance, both per step and since the drop. A real bus that accelerates between slow samples can lose its vote. Each bus gets one active vote. Recovery above 15, reversal, a break in matching, outage or expiry removes support. The watcher reports distinct new contributors per poll and active buses separately.

## Aggregate contract

Direct and pilot views use Unix seconds. `sourceAt` is the GPS header and `newestFix` is the newest admitted vehicle time. `updates` and `sampleCounts` separate GPS, journey links and police reports. Null means unavailable. `directionQuality` counts forward, reverse and unknown headings among admitted fixes. It cannot establish a phone's direction or lane. The cloud snapshot accepts fixes at most 60 seconds old for a maximum 60-second public lifetime. The worker does not collect police reports.

The cloud worker exposes `intervals` separately from new rapid/coarse events and active votes. Speed losses between observations cannot measure braking force. Phone motion, camera quality and Bedrock suggestions have no role in this decision.
