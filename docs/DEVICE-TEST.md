# Android 16 parked verification · 20 December 2026

One physical phone ran the paired debug build of QueueWatch 0.3 from revision bb76c59. USB provided installation and test control. The app used its existing camera and location grants. No car host was attached. No images, coordinates, raw motion vectors or device identifiers are included in this record.

## Direct traffic follow-up · 20 December 2026

A later paired build read the public TGSRTC vehicle feed directly on Android. At 18:54:35 IST the NH 65 card showed 12 of 12 buses reporting speed and a median of 14.5 km/h. At 18:55:18 IST the app reported 17 of 17 and 17.0 km/h. The existing dashboard parser independently processed the same public feed header (1797773109) at the same observation second (1797773118). Counts and median matched. No data was generated to fill gaps. These are historical bus observations on a fixed stretch, including stops. They cannot establish a traffic queue or general speed.

After Android paused the app on screen lock, reopening restored the feed. Without another tap it refreshed from 14 buses at 23.5 km/h (18:58:13 IST) to 13 at 29.0 km/h (18:59:00 IST). The two source headers differed. The app paused the home display when motion was reported. No cloud traffic stack was deployed.

## Camera and motion · #9 and #14

Each check requested a single frame. We recorded six timings from the phone screen, three with the lens covered by the operator and three after the operator reported uncovering it. This is a convenience sample. Timing covers analysis of the luminance plane and excludes camera startup. These observations are separate from the [58 labelled road frames](AWARENESS.md).

| Lens condition | Observed detail | Analysis time in µs |
|---|---|---|
| Covered | Very dark | 2215 |
| Covered | Very dark | 1531 |
| Covered | Very dark | 2150 |
| Uncovered | Very dark | 2149 |
| Uncovered | Bright clipping, cause unknown | 1542 |
| Uncovered | Visible texture, range unknown | 2333 |

Six readings ranged from 1.531 to 2.333 ms with median 2.1495 ms. All six withheld a weather or range estimate. The dark result also occurred with an uncovered lens. It cannot establish obstruction. Bright clipping alone cannot establish glare. The OS thermal band remained normal for these checks. Sustained heating, battery use, an independently verified mount and controlled glare remain unevaluated.

The phone reached ready states for motion, location, camera and silent playback. Weak and stale location also occurred. The camera and playback checks expired, and frame detail returned to unknown. Motion paused configuration. No driving test or hidden-object inference was attempted. The [earlier denial test](../android/README.md) used a previous build. This run left existing permission settings intact.

## Connectivity and offline geometry · #15

With mobile data temporarily disabled, the app started cold, displayed the bundled NH 65 package with five bends, withheld the road match and stated that live traffic was unavailable. Restoring mobile data cleared the offline notice. In that earlier build the traffic service was unconfigured, so conditions remained unknown. No stop access was offered. The app uses a pinned asset. Failed update, corruption, expiry and cache isolation are separate [automated checks](../tests/offline.test.mjs). This trial did not verify carriageway access, an exit or a safe stopping place.

## Speech · #16

The demo started muted. English and Tamil each selected an offline voice and obtained audio focus for the missing-traffic notice. After each check the mute action returned the UI to Muted. The operator reported that both messages were clear and accurate. That feedback covers only these two spoken phrases. No change to system volume was required. We did not force a competing audio interruption, remove installed voices or exercise every Tamil template. Stale traffic expiry and repeated notices are covered by local tests. No unverified queue was announced.

## Private contribution · #18

The [private diagnostic check](ROAD-EVENTS.md) returned 201, 409 and 204 on the phone. Sharing was off initially and after each submission. No road or public event was sent.

## Vehicle boundary · #17

The handset has no automotive system feature. There was no paired car host, vehicle speed sample or car permission. Phone-only operation worked. The [vehicle matrix](RESEARCH.md) separates the JVM checks from physical host support.

## GPS and directional bus readings · 20 December 2026

Installed the paired Android build on the stationary phone. A recent real fix did not meet the 20 m accuracy limit. Home displayed the reason, with no substitute road or speed. The separate NH 44 preview toward Medchal showed 33.2 km/h from two TGSRTC buses and automatically refreshed to 26.0 km/h from one. Returning home cleared the preview.

Separately, the Android JVM filter agreed with dashboard calculations for counts and medians using 14 live moving bus reference positions on NH 65 and NH 44, including six reverse-direction cases. Eight windows contained observations. These were independent feed checks, never injected into the phone. No live positive comparison was available for the other stretches. The 26 Android unit tests passed. A physical on-route match and moving-window check with a passenger remain unverified.

## National build 0.4 · 20 December 2026

Installed in place on the paired phone. [Stationary checks](INDIA.md) covered both indexes, denied location, refresh, offline restart and one Amazon Location route. The [synthetic integration run](PARKED-INTEGRATION.md) covered speech, disconnection and frame timing. The video uses an earlier NH 44 preview. No moving-road accuracy is claimed.
