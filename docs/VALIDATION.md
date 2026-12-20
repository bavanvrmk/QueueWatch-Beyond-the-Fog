# Validation log

[Home](../README.md) · [Source definitions](DATA.md)

## Physical verification · 20 December 2026

[Parked Android 16 results](DEVICE-TEST.md) cover one-frame processing, movement, cold start without mobile data, connectivity recovery and two offline voices.

## Local integration · 19–20 December 2026

[Two field runs and source ages](FIELD.md) · [Protocol](PROTOCOL.md) · [Monitoring](AWS.md) · [Release checks and pending evidence](ISSUE-REVIEW.md)

The measured NH 65 pair is a development case. No independent ground truth was established. A separate live direct-session browser run checked both direction filters, exports, clearing on disconnection and recovery without retaining the old comparison. The local operator snapshot test checks keyboard navigation, responsive layout, source changes, clock expiry and HTTP 503 recovery. All AWS-like requests in that browser test are intercepted.

## Integrated local checks · 19 December 2026

The updated collector, detector and static road package passed 44 Node tests. Both offline Playwright scripts passed in Brave using temporary copies with only the browser launcher adjusted. The generated operator and pilot pages matched their source builds. These checks used no deployed traffic service.

Gradle 8.11.1 with the workspace SDK 36, Build Tools 36.0.0 and JDK 19 targeting JVM 17 passed all 11 Android unit tests and assembled the debug APK. Android's signature verifier accepted the APK. The embedded manifest and NH 65 data matched the static files byte for byte. The build still warns about the legacy mock-provider check used for Android 11.

See the [parked evaluation](AWARENESS.md) for all 58 real-image results, the split, measured desktop latency, map limitations and device test plan. That earlier review lacked a physical phone test. See [the subsequent phone results](DEVICE-TEST.md). There is still no independently confirmed queue or authenticated stop entrance. The earlier feed checks below belong to the original collection and drop implementation.

## Live collector with the 20 m cutoff, 19 December 2026, 20:52:38–39 IST

One `observeMany` poll covered all five corridors. GPS headers and hourly sources passed for all five. Delhi's police feed was stale. Andhra Pradesh has no configured police source. The aggregate results below use the revised 20 m GPS cutoff. Run `npm run demo -- --all --json` to exercise the same collector.

| Corridor | IST | Fresh fixes | With speed | Hourly links | Active reports | Offset >20 to 55 m | Outside 55 m | Crossings | Stale GPS rows |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| mumbai-road | 20:52:39 | 41 | 41 | 97 | 0 | 10 | 2385 | 0 | 5907 |
| medchal | 20:52:38 | 13 | 13 | 56 | 0 | 5 | 2419 | 0 | 5907 |
| delhi | 20:52:39 | 6 | 0 | 18 | stale | 29 | 3712 | 0 | 1365 |
| gst | 20:52:38 | 32 | 0 | 71 | 0 | 17 | 1372 | 0 | 1015 |
| guntur | 20:52:39 | 0 | 0 | 6 | unavailable | 1 | 579 | 1 | 3525 |

Hyderabad shares one TGSRTC feed, so the two stale counts refer to the same rows. Only the two Hyderabad roads had instantaneous speed evidence in this batch. Delhi and Chennai had positions without speed. NH 16 had no fresh matched fixes. The offset column counts candidates excluded before heading checks. It cannot establish how many were genuine highway buses. The earlier 55 m run sampled different traffic, so subtracting its counts would not measure filter accuracy.

## NH 65 live watcher, 19 December 2026, 20:51:58–20:55:17 IST

`npm run watch -- mumbai-road 21` completed successfully. All 21 polls had usable GPS headers. This completed run supersedes the earlier sandbox attempt that stopped after two unavailable polls. The watcher used the 20 m filter and compared successive timestamps from the vehicles, even when the client polled more often.

| Source interval | Comparisons | Qualifying drops |
|---|---:|---:|
| Under 4 s | 0 | Ineligible |
| Rapid, 4–30 s | 0 | 0 |
| Coarse, 31–75 s | 14 | 3 |
| Over 75 s | 0 | Ineligible |

Detector exclusions were 678 repeated observations, 28 lost road matches, 19 observations without usable direction, 2 invalid observations and 1 implausible displacement. These counters include exclusions before pairing and cannot be subtracted from the 14 intervals. Repeated frames added no new votes.

At peak, three distinct buses had active drops. No queue or tail was established. Zero rapid events reflects zero rapid sampling intervals. Faster braking between observations could have gone undetected.

## Local checks on 19 December 2026

With Node 26.8.2 and the locked packages installed using `npm ci --ignore-scripts`, `npm run check` passed 34 tests and built the dashboard. The generated HTML matched `docs/index.html`. The Lambda tests ran locally with real Powertools metrics. A mocked feed verified one TGSRTC download per two-road batch, preservation of zero speed when context requests fail, and omission of vehicle IDs from results and logs.

The standard `npm run test:ui` launch failed because Google Chrome was absent. The same offline assertions passed with Playwright using the installed Brave executable and a temporary profile. The browser check covered the five unavailable-data states, layout and disabled downloads. The two live checks used Node.

## GPS matching limits

On a straight test road, an aligned bus at 54.99 m previously contributed a fix. The revised filter excludes offsets above 20 m through 55 m as ambiguous. Regression tests cover snapshot counts, drop creation and interruption, and the inclusive 40° heading boundary in each direction.

The 20 m cutoff is an uncalibrated precaution. GPS error, a displaced reference line or a wide divided road can put real highway buses outside 20 m. Closer parallel roads can still pass the distance and heading checks. No field audit established carriageway accuracy or measured the lost coverage.

## Pre-cutoff collector check on 19 December 2026, 20:46:53–54 IST

One live `observeMany` batch used all five road IDs. All GPS headers and hourly sources passed. The Delhi police source was stale. This batch used the former 55 m GPS cutoff.

| Corridor | IST | Fresh fixes | With speed | Hourly links | Active reports | Stale GPS rows | Outside road | Crossings |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| mumbai-road | 20:46:54 | 46 | 46 | 97 | 0 | 6251 | 2097 | 0 |
| medchal | 20:46:53 | 15 | 15 | 57 | 0 | 6251 | 2128 | 0 |
| delhi | 20:46:53 | 60 | 0 | 18 | stale | 649 | 4547 | 5 |
| gst | 20:46:53 | 56 | 0 | 71 | 0 | 819 | 1591 | 0 |
| guntur | 20:46:53 | 0 | 0 | 6 | unavailable | 4097 | 131 | 0 |

The two Hyderabad rows share a TGSRTC feed. Do not sum their network exclusions. Delhi and Chennai had no usable reported speeds. NH 16 had no matched fresh positions. Hourly links cannot fill those gaps.

## Pre-cutoff live run on 19 December 2026, 20:16:13–20:16:17 IST

The local AWS Lambda handler requested public data using `npm run evaluate -- --all`. All 14 requested feeds passed the freshness checks. Counts below are after road and time filtering.

| Highway | Recent fixes | With speed | Median reported km/h | Rolling links | Active reports matched |
|---|---:|---:|---:|---:|---:|
| Hyderabad NH 65 | 27 | 27 | 11.0 | 95 | 0 |
| Hyderabad NH 44 | 14 | 14 | 27.5 | 58 | 0 |
| Delhi NH 44 | 61 | 0 | — | 19 | 0 |
| Chennai NH 32 | 34 | 0 | — | 71 | 0 |
| Andhra Pradesh NH 16 | 1 | 1 | 56.7 | 2 | unavailable |

The NH 65 link from Miyapur X Road to Gangaram reported 7 km/h over the hour against 19 typical, with 66 buses. The Chennai link from Vandalur Gate to Vandalur Zoo reported 8.2 against 25.7, with 181 buses. The single NH 16 speed is too sparse for a corridor conclusion.

A separate Chrome run returned 33, 16, 57, 39 and 1 fresh fixes respectively. Another poll saw zero on NH 16. These are time-specific measurements. No independent incident, lane or queue-length ground truth was available. The alert queries verified connectivity and empty states only.

## Reproduce

```sh
npm ci --ignore-scripts
npm run check
npm run test:ui
npm run test:live
npm run evaluate -- --all
```

Chrome is required for UI checks. CI blocks external data for its unavailable-state test. The live check uses actual feeds, compares JSON downloads with screen values, tests direction filtering, and cuts connectivity before changing corridors. It requires at least one fix and one rolling link across the network. Check each printed corridor individually for missing coverage. Tests for the separate batch algorithm are isolated under `tests/`.

For Pages, copy `dist/index.html` to `docs/index.html` after rebuilding. CI compares both files. Verify the release with `node tools/check-ui.mjs --live https://bavanvrmk.github.io/QueueWatch/`.
