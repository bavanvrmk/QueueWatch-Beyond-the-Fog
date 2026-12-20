# India road coverage and live evidence

[Explore road labels and police feeds](india.html) · [Phone](../android/README.md) · [Submission](SUBMISSION.md)

[State-level ingestion audit and live gaps](STATE-AUDIT.md)

## What is mapped

The Android app searches two independent offline road indexes after checking five curated bus corridors. The combined catalog has **1,330 distinct labels**, including 682 NH, 625 SH, nine NE, two AH and 12 named roads. State highway numbers repeat. Two sources can describe the same road. The 40,922 indexed sections are storage chunks, not a count of highways. The network is incomplete. No percentage of India's roads or live coverage is claimed.

| Source snapshot | Labels | Sections | Grid cells |
|---|---:|---:|---:|
| [OpenStreetMap](https://www.openstreetmap.org/copyright), 20 Dec 2026 13:43:51 UTC | 1,307 | 30,889 | 48,709 |
| [MoRTH via India Geodata](https://yashveeeeeeer.github.io/india-geodata/datasets/infra-national-highways/), 2024 catalog | 648 | 10,033 | 27,832 |

Two consistent location fixes within ten seconds must be accurate to 20 m or better. Cross-road distance plus accuracy cannot exceed 35 m. A 0.05° grid narrows the search before projection. At a fork or between carriageways the matcher withholds a result unless one same-label candidate is clearly closer. A match on a curated corridor takes precedence. The network is a set of sections, without turn restrictions, routing across chunk boundaries or lane identity. Reported compass directions use the section endpoints. Coverage ends at the section boundary or 5 km. Only curated corridors support the original bus and private-report contracts.

The browser view draws generalised lines from both packages. Selecting a city requests that entire city's reports without reading device location. A highway selection only changes the map. The phone instead projects police points onto the matched section. A report may apply to a different carriageway or side road. Neither client broadcasts a hazard.

## Police updates without a key

The Android parser ran on a JVM against the [public traffic API](https://api.reclaim.city/docs/#traffic) at 19:21 IST on 20 December 2026. It requested each [listed city](https://api.reclaim.city/traffic/v1/cities) with alerts enabled. Times and counts below are historical. Source age, successful refresh, active status, time bounds, point coordinates and deduplication gate use. A failed or future update is unavailable. The phone polls every five minutes while the view is active.

| City | Source age in seconds | Active points accepted | Found near sampled OSM sections |
|---|---:|---:|---:|
| Hyderabad | 2 | 9 | 3 |
| Bengaluru | 196 | 17 | 5 |
| Chennai | 217 | 1 | 0 |
| Delhi | 1,884 | Expired | — |
| Mumbai | 39,485 | Expired | — |
| Chandigarh | 1 | 0 | 0 |
| Pune | 191 | 1 | 1 |

A second run at 19:28 IST returned 18 active Bengaluru points instead of 17. The other accepted counts were unchanged, for 29 in total. Both stale sources remained excluded.

The last column checks the sections returned by a local point lookup and a 175 m projection limit. It can miss nearby roads in adjacent cells. These nine spatial matches do not prove congestion. The two stale responses exceeded 1,800 seconds. Empty results cannot rule out traffic or incidents.

## Amazon Location route estimates

Five signed [CalculateRoutes](https://docs.aws.amazon.com/location/latest/APIReference/API_CalculateRoutes.html) requests in Mumbai used public points, departure now, traffic enabled, summary and incidents. The response includes a provider estimate which may combine live, typical and other routing information. The API supplied no observation timestamp for individual vehicles. A selected route can depart from the mapped section. The time difference has no proven cause.

| Public route on 20 Dec 2026 IST | Distance | Departure estimate | Best case | Incidents returned |
|---|---:|---:|---:|---:|
| Hyderabad, Hydernagar to a second public point near NH 65 | 8.545 km | 28m 25s | 19m 54s | 0 |
| NH 44 Kompally approach to Medchal | 13.713 km | 24m 45s | 17m 56s | 0 |
| NH 32 Perungalathur to Urapakkam | 8.164 km | 13m 18s | 10m 06s | 0 |
| NH 16 Mangalagiri to Guntur approach | 12.606 km | 14m 23s | 10m 05s | 0 |
| NH 44 Mukarba Chowk to Alipur approach | 6.801 km | 6m 31s | 6m 16s | 0 |

The initial probe used (78.384927, 17.499275) to (78.32, 17.51). The other four requests used the exact endpoints in roads.txt. Those four returned the Core pricing bucket. The initial query did not retain that field. See [pricing](https://docs.aws.amazon.com/location/latest/developerguide/routes-pricing.html). Actual charges and credits were not checked. No resources were deployed.

Run `node tools/route-traffic.mjs medchal` with an authorised AWS CLI profile in AWS_PROFILE. Each invocation issues one request without retries. Other choices are gst, delhi, guntur and mumbai-road (full stretch). Append `--reverse` for the other direction. This tool never reads phone data.

On Android, car checks are voluntary, parked-only and single-use. The app uses a restricted Amazon Location API key for two mapped points, or a [TomTom flow key](https://docs.tomtom.com/traffic-api/documentation/traffic-flow/flow-segment-data) for the midpoint. A personal check rounds the start forward to a 250 m boundary. Mapped points still reveal the approximate area. Entries stay in memory, clear on submission or close, and estimates expire after 60 seconds. TomTom requires close geometry, aligned road axes and confidence at least 0.7. Direction is unverified. The unauthenticated TomTom and HERE probes both returned HTTP 401. No successful TomTom response is claimed. HERE is not integrated. The separate phone check below exercised Amazon Location only.

## Stationary Android verification · 20 December 2026

Installed the paired 0.4 debug build in place. Both offline indexes loaded. A separate debug matcher checked public NH 27 and NH 1 map vertices and verified that an indexed match cannot enable reporting. No location was injected into Android. Stationary GPS did not establish a highway match. Denying both location permissions showed location unavailable. The NH 44 Kompally to Medchal preview refreshed from no matching buses to two at a median 32 km/h. Network loss cleared the feeds. The app reopened offline and recovered after reconnection. Both grants, Wi-Fi and mobile data were restored.

One phone request with a temporary CalculateRoutes-only Mumbai key used the public preview endpoints. Amazon returned 13,713 m, 23 min 17 s, best case 17 min 56 s and zero incidents in the response. All 315 route vertices projected within 100 m of the 13,737 m mapped axis. Proximity cannot establish carriageway identity. The estimate retained its alternate-road caveat, stayed separate from bus and police data and expired after 60 seconds. The credential field cleared on send. Temporary keys were deleted. A separate JVM check supplied a local HTTP 403 to the compiled client and verified rejection and connection cleanup. No second provider call was made. TomTom and moving-road verification remain untested.

## Reproduce the checks

- `python tools/check-india.py` verifies all packed section references, bounds and vertex coverage using the Python standard library.
- `npm run check`, `node tools/check-india.mjs --live` and `npm run test:ui` build and exercise the browser views. Omit --live for an offline map check.
- `gradle -p android testDebugUnitTest assembleDebug` runs local logic tests. The dedicated network test normally skips. To repeat it set QW_LIVE_POLICE=1 in the environment and run `gradle -p android -PlivePolice=1 testDebugUnitTest --tests "*PoliceLiveTest" --rerun-tasks`. This contacts seven public city feeds. No AWS calls.
- A source rebuild is unnecessary for the included packs. For a deliberate refresh use Python with shapely, ijson and duckdb. Submit [the bounded Overpass query](../tools/india.overpass) once to a capable instance. Run `python tools/osm-roads.py response.json`. The snapshot changes over time. Use [the Parquet release](https://github.com/yashveeeeeeer/india-geodata/releases/download/infra%2Fnational-highways/GatiShakti_MORTH_National_Highways.parquet) with `python tools/india-roads.py file.parquet`. The latter verifies the source hash and filters existing identified sections. Review changes to counts, labels, source dates and tests before release.
- The [format writer](../tools/road_grid.py) stores big-endian label lengths, a sorted grid directory, per-cell record offsets and longitude/latitude in millionths of a degree. Android memory maps the uncompressed assets. [OSM-derived database](../android/src/main/assets/osm.qwr) © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [MoRTH package](../android/src/main/assets/india.qwr) remains separate. Release the databases, attribution and scripts with the app.
