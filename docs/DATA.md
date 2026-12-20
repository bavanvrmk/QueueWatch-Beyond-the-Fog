# What the dashboard measures

[Home](../README.md) · [API reference](https://api.reclaim.city/docs/) · [Implementation](../src/traffic.mjs)

[Five axes, operator names, exact source URLs, measurements and control coverage](FIELD.md) · [Machine-readable results](FIELD.json)

The feeds share one public distributor, reclaim.city. Availability across feeds can fail together. Open **Data sources & freshness** for the exact URLs, timestamps and acceptance state of the selected corridor.

| Source | Meaning | Refresh while visible | Rejection rule |
|---|---|---|---|
| [Vehicle positions, TGSRTC example](https://maps.reclaim.city/tgsrtc/rt/vehicle_positions.json) | Most recent timestamped GPS observation per bus | 15 s | Header or fix older than 120 s |
| [Hyderabad speed query](https://api.reclaim.city/traffic/v1/hyderabad/speeds?bbox=78.26413,17.49088,78.38793,17.53141) | Stop-to-stop median speed for the last 60 minutes, including dwell time | 2 min | Source update older than 20 min |
| [Hyderabad police reports](https://api.reclaim.city/traffic/v1/hyderabad/alerts?state=active&bbox=78.26413,17.49088,78.38793,17.53141) | Geolocated active alerts collected from police publications | 2 min | Source update older than 30 min, inactive or outside reported validity |

Future timestamps and failed freshness flags are excluded. All times use Unix seconds and the browser displays IST. A source update can be newer than an individual fix. The dashboard rechecks ages every two seconds. It uses no interpolation or recorded fallback.

## Operator sources

The default build uses direct feeds. With a validated Mumbai corridor URL in `QUEUEWATCH_ENDPOINT` at build time, the operator can also select **AWS · NH 65 snapshot**. It starts in that mode on NH 65. Other corridors have no AWS data. Selecting a different corridor in AWS mode clears the panel and waits for an explicit switch back to Direct. The dashboard never uploads device readings, reads private road reports or automatically substitutes another source during an outage.

AWS mode polls every 15 seconds while visible and shows the collection time, newest fix age and expiry in IST. Snapshots expire after 60 seconds. Detector evidence can expire sooner. A snapshot can therefore show a fresh speed summary without usable slowdown evidence. The service provides aggregate counts and group spans only. No individual positions, hourly links or police reports are fetched in this mode.

The export identifies the source. In AWS mode, `evidence.rapid` and `evidence.coarse` count new events during the last poll across both directions. The `selection` object matches the current filter and counts still-active drops. An older collector without directional counts shows combined evidence only and disables filtering. Neither source can establish a queue tail.

Run `npm run check` followed by `npm run test:operator` to test with intercepted requests and a controlled clock in Chrome. The local test uses the previously observed two-bus NH 65 pair inside a constructed API envelope. The test data is absent from the application builds. This is a contract check, not evidence of a running AWS collector.

## Direct-feed slowdown evidence

Keep the operator dashboard visible for at least two distinct bus updates. Matching happens in tab memory and resets every five minutes, on corridor changes, on loss of GPS feed or connectivity and when the page is hidden. A bus needs a report within 75 seconds to count toward a group. The direction selector filters both this panel and the rolling table. The first overview metric covers both directions.

Rapid drops span 4–30 seconds and coarse drops span 31–75 seconds. Brackets mark observed drop positions. A provisional screen groups buses travelling the same way within 450 m and 120 seconds. It prioritizes groups near stops or signals and withholds a queue label where reference data is missing. A possible queue requires at least three buses, two still slow after 90 seconds and evidence of upstream progression. The cause, queue boundary and road safety remain unverified. See [detector limits](DESIGN.md).

After building, run `node tools/check-session.mjs` with Chrome installed. It waits for live comparisons, checks all three direction selections against the aggregate download and tests offline recovery. Sparse service can time out.

## Road matching

1. Project onto the closest point on the selected [OpenStreetMap road line](../src/roads.mjs) in local metres. Distance starts at the first named endpoint. OSRM supplies geometry only.
2. Search within 55 m of the reference line. Accept GPS offsets up to 20 m and count the remaining candidates as `ambiguousOffset`. This uncalibrated cutoff can exclude genuine highway buses on a wide or divided road or with GPS or alignment error. A parallel road within 20 m can still match. A single reference line cannot resolve that ambiguity. Convert [GTFS Realtime speed](https://gtfs.org/documentation/realtime/reference/#message-position) from m/s to km/h when supplied. Preserve measured zero. Use headings within 40 degrees of either travel direction. Exclude moving cross-traffic with conflicting bearings. Stopped buses and ambiguous positions can remain undirected.
3. Check the entire stop pair against an 85 m corridor at intervals of at most 100 m. Require at least 100 m along the reference line and at least one observed bus. A link is highlighted if at least three buses contributed and the speed is at least 25% below the seven-day same-hour baseline. This is an exploratory threshold. Overlapping links may share observations.
4. Match police points within 175 m. A nearby report can involve another road. Andhra Pradesh lacks a police feed here. An empty result says nothing about unreported incidents.

Exports include source URLs, update times, counts, median, stop pairs, aggregate slowdown evidence and alert summaries. A null update means the corresponding list is unavailable. Raw vehicle identifiers and coordinates are omitted.

## Road coverage and phone capability

Two separate questions decide what the dashboard can say.

- **Road coverage** belongs to a stretch: which feeds return anything along it. It is recorded per corridor in [Corridor coverage](#corridor-coverage) and changes only when a feed changes.
- **Phone capability** belongs to the device right now: whether it can reach a feed, a cloud collector or only its stored map. It is described by the [awareness modes](#awareness-modes).

A decision needs both. Full road coverage gives nothing to a phone that is offline, and a connected phone gains nothing on a stretch whose feeds are empty.

## Evidence types

Four kinds of evidence are kept apart. None is converted into another, and a missing one is never filled from a recorded or interpolated value.

| Evidence | What it is | Supports | Cannot support | If the field disappears |
|---|---|---|---|---|
| Position reports | Timestamped GPS fix per bus from the operator feed | Where buses are, which way they travel when a heading is available, and whether a stretch has service at all | Speed, cause or road condition | The entity is dropped (`missingIdentity`, `invalid`, `stale`, `future`, `conflict`, `offRoad`, `ambiguousOffset` or `crossing`). If the feed header fails or is >120 s old (`FIX_TTL`), `fixCount` is `null` and there is no position evidence |
| Reported speeds | Optional GTFS-RT `position.speed` in m/s converted to km/h (`0 <= speed <= 55` m/s). Zero is a measured value and leaves `dir = 0` | Evidence that depends on a bus's own speed | Anything for a bus whose report carries no speed (or speed >55 m/s) | The bus keeps its position, `kph` is `null`, and `missingSpeed` is incremented. A missing speed is never read as zero |
| Hourly stop-pair speeds | Stop-to-stop median speed for the last 60 minutes (`when = "now"`, `now_window_min = 60`), including dwell time, from the distributor's speed query | Comparing a link (`>=100 m`, all samples within `85 m`, `buses_last_hour >= 1`) with its seven-day same-hour baseline when `usual` is present and `count >= 3` | Instantaneous slowdowns, which an hourly median smooths over. Links with `usual: null` cannot trigger `slower` | If the source is missing, fails validation or is >20 min old (`WINDOW_TTL`), `updates.speeds` is `null` and `links` is `[]`. Nothing is carried over from an earlier query |
| Police reports | Geolocated active alerts (`status === "active"`) matched within 175 m (first `Point` geometry) and within `[start, end)` validity | Context near a stop pair | Proof that no incident exists. A nearby report can involve another road | If the source is missing (as on `guntur`), fails validation or is >30 min old (`ALERT_TTL`), `alerts` is `[]`. Always check `sources.alerts` and `updates.alerts` to tell "no feed" from "unavailable" from "0 active alerts" |

Each source also keeps the rejection rules implemented in [`src/traffic.mjs`](../src/traffic.mjs) (`FIX_TTL = 120`, `WINDOW_TTL = 1200`, `ALERT_TTL = 1800`).

## Corridor coverage

The metadata for all five stretches is in [`CORRIDOR_META`](../src/roads.mjs). Distance starts at the first named endpoint (`a`) and grows toward the other (`b`). The operator is the bus operator whose feed supplies positions (`agency`). Lengths are computed along the road line in `src/roads.mjs`.

| Id | Road | Directions (`dir: 1` / `dir: -1`) | Distance origin | Operator | Length (km) |
|---|---|---|---|---|---|
| `mumbai-road` | NH 65, Hyderabad | Hydernagar to Patancheru, Patancheru to Hydernagar | Hydernagar | TGSRTC | 13.98 |
| `medchal` | NH 44, Hyderabad | Kompally approach to Medchal, Medchal to Kompally approach | Kompally approach | TGSRTC | 13.74 |
| `delhi` | NH 44, Delhi | Mukarba Chowk to Alipur approach, Alipur approach to Mukarba Chowk | Mukarba Chowk | DTC + Cluster | 6.81 |
| `gst` | NH 32, Chennai | Perungalathur to Urapakkam, Urapakkam to Perungalathur | Perungalathur | MTC | 8.16 |
| `guntur` | NH 16, Andhra Pradesh | Mangalagiri to Guntur approach, Guntur approach to Mangalagiri | Mangalagiri | APSRTC | 12.62 |

The speed and police queries use the line's bounding box plus `0.003°` on every side (`[west, south, east, north]`), matching `corridor()` and `feedURLs()` in `src/traffic.mjs`. Every URL below was confirmed verbatim in the `2026-12-19` `npm run demo -- <id> --json` output.

| Id | Position feed | Hourly speed query | Police query | Dashboard link |
|---|---|---|---|---|
| `mumbai-road` | [`tgsrtc/rt/vehicle_positions.json`](https://maps.reclaim.city/tgsrtc/rt/vehicle_positions.json) | [`hyderabad/speeds?bbox=78.26413,17.49088,78.38793,17.53141`](https://api.reclaim.city/traffic/v1/hyderabad/speeds?bbox=78.26413,17.49088,78.38793,17.53141) | [`hyderabad/alerts?state=active&bbox=78.26413,17.49088,78.38793,17.53141`](https://api.reclaim.city/traffic/v1/hyderabad/alerts?state=active&bbox=78.26413,17.49088,78.38793,17.53141) | [NH 65 · Hyderabad](https://bavanvrmk.github.io/QueueWatch/#mumbai-road) |
| `medchal` | [`tgsrtc/rt/vehicle_positions.json`](https://maps.reclaim.city/tgsrtc/rt/vehicle_positions.json) | [`hyderabad/speeds?bbox=78.47757,17.51351,78.49691,17.63785`](https://api.reclaim.city/traffic/v1/hyderabad/speeds?bbox=78.47757,17.51351,78.49691,17.63785) | [`hyderabad/alerts?state=active&bbox=78.47757,17.51351,78.49691,17.63785`](https://api.reclaim.city/traffic/v1/hyderabad/alerts?state=active&bbox=78.47757,17.51351,78.49691,17.63785) | [NH 44 · Hyderabad](https://bavanvrmk.github.io/QueueWatch/#medchal) |
| `delhi` | [`delhi/rt/vehicle_positions.json`](https://maps.reclaim.city/delhi/rt/vehicle_positions.json) | [`delhi/speeds?bbox=77.13784,28.73622,77.15704,28.80141`](https://api.reclaim.city/traffic/v1/delhi/speeds?bbox=77.13784,28.73622,77.15704,28.80141) | [`delhi/alerts?state=active&bbox=77.13784,28.73622,77.15704,28.80141`](https://api.reclaim.city/traffic/v1/delhi/alerts?state=active&bbox=77.13784,28.73622,77.15704,28.80141) | [NH 44 · Delhi](https://bavanvrmk.github.io/QueueWatch/#delhi) |
| `gst` | [`mapsv2/rt/vehicle_positions.json`](https://maps.reclaim.city/mapsv2/rt/vehicle_positions.json) | [`chennai/speeds?bbox=80.05854,12.84262,80.10149,12.91181`](https://api.reclaim.city/traffic/v1/chennai/speeds?bbox=80.05854,12.84262,80.10149,12.91181) | [`chennai/alerts?state=active&bbox=80.05854,12.84262,80.10149,12.91181`](https://api.reclaim.city/traffic/v1/chennai/alerts?state=active&bbox=80.05854,12.84262,80.10149,12.91181) | [NH 32 · Chennai](https://bavanvrmk.github.io/QueueWatch/#gst) |
| `guntur` | [`apsrtc/rt/vehicle_positions.json`](https://maps.reclaim.city/apsrtc/rt/vehicle_positions.json) | [`andhra-pradesh/speeds?bbox=80.48125,16.32141,80.5588,16.4114`](https://api.reclaim.city/traffic/v1/andhra-pradesh/speeds?bbox=80.48125,16.32141,80.5588,16.4114) | None (`feedURLs()` omits `alerts` for `andhra-pradesh`) | [NH 16 · Andhra Pradesh](https://bavanvrmk.github.io/QueueWatch/#guntur) |

### Measured coverage

Reproduce each row with `npm run demo -- <id> --json`, using the ids above. Record the counts the run returns and the check time in IST (`YYYY-MM-DD HH:mm:ss IST`). Repeat and re-date the row after any feed change.

| Id | Position reports (`fixCount`, newest fix age) | Reported speeds (`speedCount`, median) | Hourly stop-pair speeds (links: total / ≥3 obs / <3 obs; obs; range) | Police reports | Feed ages at check (gps / speeds / alerts) | Verified (IST) | Speed comparison |
|---|---|---|---|---|---|---|---|
| `mumbai-road` | 15 (`23:32:34 IST`, 18 s old) | 15 / 15 (`42.0 km/h`) | 90 / 81 / 9; 806 obs (1–36); 0–13,976 m; 5 slower; 0 `usual: null` | 0 (source ok) | 6 s / 78 s / 2 s | `2026-12-19 23:32:52 IST` | Supported from both reported speeds and hourly stop-pair speeds |
| `medchal` | 4 (`23:35:55 IST`, 31 s old) | 4 / 4 (`30.95 km/h`) | 51 / 29 / 22; 216 obs (1–17); 231–13,728 m; 1 slower; 0 `usual: null` | 0 (source ok) | 8 s / 50 s / 1 s | `2026-12-19 23:36:26 IST` | Supported from both reported speeds and hourly stop-pair speeds (thinner late-night count) |
| `delhi` | 3 (`23:35:52 IST`, 38 s old) | 0 / 3 (`missingSpeed: 3`, median `null`) | 16 / 8 / 8; 66 obs (1–10); 0–6,239 m; 4 slower; 1 `usual: null` | 0 (source ok) | 5 s / 43 s / 1,792 s (29 min 52 s) | `2026-12-19 23:36:30 IST` | Not from reported speeds; hourly stop-pair comparison worked on 8 of 16 links (7 with baseline) |
| `gst` | 13 (`23:36:06 IST`, 26 s old) | 0 / 13 (`missingSpeed: 13`, median `null`) | 42 / 24 / 18; 193 obs (1–18); 0–8,161 m; 0 slower; 5 `usual: null` | 0 (source ok) | 8 s / 45 s / 207 s (3 min 27 s) | `2026-12-19 23:36:32 IST` | Not from reported speeds; hourly stop-pair comparison worked where `usual` is present (19 of 24 `>=3` links) |
| `guntur` | 0 (`newestFix: null`) | 0 / 0 (median `null`) | 7 / 6 / 1; 62 obs (2–21); 2,333–5,586 m; 0 slower; 0 `usual: null` | No feed (`sources.alerts` omitted) | 7 s / 116 s / — | `2026-12-19 23:36:36 IST` | Limited by sparse service: no live fixes and no links covering `0–2,332 m` |

Notes on the `2026-12-19` snapshots:

- All five runs returned `errors: {}`, `queueTail: null`, and `status: "ok"` on every configured source. They were taken late at night (`23:32–23:36 IST`), when bus service is thinner than daytime peaks.
- **Direction check**: across all 206 stop-pair links returned across the five stretches, `dir: 1` always satisfied `end > start` and `dir: -1` always satisfied `end < start` (0 mismatches).
- **Near-limit alerts freshness**: `delhi`'s alerts update was stamped `23:06:38 IST` and checked at `23:36:30 IST` (1,792 s old — only 8 s under the 1,800 s / 30 min `ALERT_TTL` limit).
- **Missing baselines and stop labels**: `gst` had 5 links with `usual: null` (including 1 link with `count >= 3`) and several `"Unnamed stop"` labels; `delhi` had 1 link with `usual: null` (with `count >= 3`). Links without a baseline cannot trigger `slower`.
- **Feed-wide vs corridor `health.gps.reasons`**: in `readGPS()`, `stale`, `future`, `missingIdentity`, `invalid`, `older`, `conflict` and `duplicate` are counted across the entire network feed before matching, and `offRoad` counts entities outside the 55 m corridor band. Only `ambiguousOffset`, `crossing` and `missingSpeed` are corridor-matched counts. Because `mumbai-road` and `medchal` share the TGSRTC feed, their feed-level counts were nearly identical (`stale`: 5,325 vs 5,287; `offRoad`: 874 vs 871; `ambiguousOffset`: 2 vs 2).

## Awareness modes

A mode says what the phone can reach, not what the road offers. The mode is chosen from what is actually reachable, never assumed to be the best one.

| Mode | The phone can reach | Still usable | Not usable | Source-age example |
|---|---|---|---|---|
| Direct feed | The public distributor from the open dashboard | All four evidence types, each under its own rejection rule. Matching runs in tab memory | Anything from before the tab opened or while it was hidden. No recorded fallback | On `mumbai-road` at `23:32:52 IST`, a newest fix stamped `23:32:34 IST` is 18 s old and accepted (limit 120 s). On `delhi`, a police update stamped `23:06:38 IST` and checked at `23:36:30 IST` is 29 min 52 s old (1,792 s), accepted with 8 s left before the 30 min (1,800 s) limit |
| Cloud (AWS) | Optional NH 65 aggregate API in Mumbai | Fresh GPS summary, direction counts when present and speed-link context from a scheduled worker | Other corridors, police reports, expired snapshots and private reports | In the [retired pilot](AWS-PILOT.md), the newest accepted fix at 21:58:18 IST was 32 seconds old. Public snapshots expire after 60 seconds. |
| Offline map | Pinned Android NH 65 package | Geometry, schematic bends and signal areas when the package and road match are valid | Live reports, queue decisions, verified exits and stop access | [Version 2026-12-19.1](AWARENESS.md) expires on 18 January 2027 at 14:52:21 UTC. |
| Unavailable | Nothing | Nothing. The corridor is shown as unavailable | All of it | There is no source, so the age is `null`. A `null` age is never shown as zero or as fresh |


In every mode, **visibility**, **vehicle access** and **route certainty** default to `unknown`. No feed reports any of them, and a mode does not gain them by reaching a feed. They change only when a named source supplies them, and the output names that source.

## Shared output fields

Every mode and corridor should report the same core fields so outputs can be compared. A field that cannot be determined is `null` or `"unknown"`. It is never omitted, and never replaced by a default that looks like a measurement.

| Target field | Meaning | Current `snapshot()` export in `src/traffic.mjs` | When unknown or missing |
|---|---|---|---|
| `corridor` | Road id from `src/roads.mjs`, for example `mumbai-road` | `corridor` | Always present |
| `direction` | One of the corridor's two direction names, `both`, or `unknown` | Not yet emitted at top level (`links[].dir` is `1` or `-1`) | `"unknown"` when no heading is available |
| `observedAt` | Unix seconds when the check/snapshot was taken. The dashboard displays it in IST | `observedAt` (`t`, check time — **not** the newest fix time) | Always present for a run; `null` only when no run occurred |
| `newestFix` | Unix seconds of the newest accepted vehicle fix inside the corridor | `newestFix` | `null` when no accepted fix is in the corridor (as on `guntur`) |
| `freshness` | Per source: update time, age in seconds, rejection limit, and `accepted`, `rejected` or `missing` | `updates` (`gps`, `speeds`, and `alerts` when configured) plus `health` in `tools/live.mjs` | A missing/unconfigured source has no update or `null`, never an age of `0` |
| `evidence` | Counts per type: positions, reported speeds, stop-pair links, police reports matched | `fixCount`, `speedCount`, `medianKph`, `links`, `alerts` | `fixCount`/`speedCount` are `null` when GPS is unavailable and `0` when accepted with no matches. `links`/`alerts` default to `[]` even when unavailable or unconfigured — always check `sources` and `updates` |
| `decision` | `unavailable`, `insufficient-evidence`, `no-slowdown-observed`, `slowdown-evidence` or `possible-queue` | Specified target field (not yet emitted by `snapshot()`) | Always present in target schema |
| `reason` | The rule behind the decision, for example `fewer than three buses` | Specified target field (not yet emitted by `snapshot()`) | Always present in target schema |
| `queueTail` | Where along the corridor a queue ends | `queueTail` (currently hardcoded `null`) | `null` unless independently supported |
| `visibility`, `vehicleAccess`, `routeCertainty` | See awareness modes | Specified target fields (not yet emitted by `snapshot()`) | `"unknown"` |

Decisions:

- `unavailable`: the mode or every source is unavailable.
- `insufficient-evidence`: a source answered but a minimum was not met, for example fewer than three buses, or reference data is missing so the queue label is withheld.
- `no-slowdown-observed`: the minimums were met and no link or group met a slowdown rule. This says nothing about incidents the sources do not carry.
- `slowdown-evidence`: a stop-pair link is highlighted or a provisional bus group is flagged.
- `possible-queue`: at least three buses, two still slow after 90 seconds, and evidence of upstream progression. The cause, queue boundary and road safety remain unverified.

`queueTail` stays `null` unless a source independent of the bus positions places it, for example a matched police report. Bus evidence alone gives drop positions, not a queue boundary. See [detector limits](DESIGN.md).

The target schema below is a proposal. For current dashboard and worker outputs, use the [operator contract](#operator-sources).

## Coverage gaps

Delhi and Chennai returned positions without instantaneous speed in testing and in the `2026-12-19` snapshots. APSRTC had intermittent coverage along NH 16 (zero live fixes at `23:36:36 IST`). The Bengaluru query returned no usable speed links during screening. These tests establish availability on selected stretches only. Parallel service roads, depots, timing errors and sparse service can bias measurements. See [validation](VALIDATION.md).

### Why Delhi and Chennai can have positions without speed

The GTFS Realtime position format treats speed as an optional field. An operator can publish latitude, longitude and a timestamp for every bus and leave speed out, which is what the Delhi and Chennai feeds did: on `2026-12-19`, `delhi` reported `fixCount: 3`, `speedCount: 0`, `missingSpeed: 3` and `gst` reported `fixCount: 13`, `speedCount: 0`, `missingSpeed: 13`. In `readGPS()`, any missing, negative or out-of-range (`>55 m/s`) speed sets `kph` to `null` and increments `missingSpeed`. The buses can be placed on the road, but the dashboard does not estimate speed from successive positions. Evidence that depends on a bus's own speed (`medianKph` and live slowdown drops) is therefore unavailable on those stretches. Hourly stop-pair speeds come from a separate query and still returned links on both stretches (`16` on `delhi`, `42` on `gst`).

### Why sparse NH 16 observations limit inference

APSRTC coverage along NH 16 was intermittent in testing; in the `2026-12-19 23:36:36 IST` snapshot, even though the APSRTC feed itself was fresh (`7 s` old; `stale: 1,682`, `offRoad: 48` feed-wide), `guntur` returned `fixCount: 0`, `newestFix: null`, and only `7` stop-pair links covering `2,333–5,586 m` (`KAZA` to `RAIN TREE PARK-ANU`), leaving `0–2,332 m` unobserved. The rules need several buses at once: a stop-pair link needs at least three contributing buses to highlight slowdowns, and a possible queue needs at least three buses with two still slow after 90 seconds. Live matching also needs at least two distinct bus updates and resets every five minutes, so thin service cannot build evidence by waiting longer. On this stretch a low or empty result usually means too few buses reported, not that the road is clear, and the decision should read `insufficient-evidence` unless the minimums are met.

### Why fog is a use case and not a measured condition

Nothing the dashboard reads reports fog or visibility. The feeds carry bus positions, reported speeds, hourly stop-pair speeds and police reports. Winter fog is the situation in which an analyst wants queue awareness, which is why the corridor work is framed around it, but the dashboard cannot tell whether a given slowdown happened in fog, and slowdowns have other causes that stay unverified. For that reason `visibility` is `"unknown"` in every output until a named source supplies it, and no result may be described as a fog measurement.
