# Android 16 parked verification · 20 December 2026

One physical phone ran the paired debug build of QueueWatch 0.3. USB provided installation and test control. The app used its existing camera and location grants. No car host was attached. No images, coordinates, raw motion vectors or device identifiers are included in this record.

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

With mobile data temporarily disabled, the app started cold, displayed the bundled NH 65 package with five bends, withheld the road match and stated that live traffic was unavailable. Restoring mobile data cleared the offline notice. The traffic service was unconfigured, so conditions remained unknown. No stop access was offered. The app uses a pinned asset. Failed update, corruption, expiry and cache isolation are separate [automated checks](../tests/offline.test.mjs). This trial did not verify carriageway access, an exit or a safe stopping place.

## Speech · #16

The demo started muted. English and Tamil each selected an offline voice and obtained audio focus for the missing-traffic notice. After each check the mute action returned the UI to Muted. The operator reported that both messages were clear and accurate. That feedback covers only these two spoken phrases. No change to system volume was required. We did not force a competing audio interruption, remove installed voices or exercise every Tamil template. Stale traffic expiry and repeated notices are covered by local tests. No unverified queue was announced.

## Private contribution · #18

The [private diagnostic check](ROAD-EVENTS.md) returned 201, 409 and 204 on the phone. Sharing was off initially and after each submission. No road or public event was sent.

## Vehicle boundary · #17

The handset has no automotive system feature. There was no paired car host, vehicle speed sample or car permission. Phone-only operation worked. The [vehicle matrix](RESEARCH.md) separates the JVM checks from physical host support.
