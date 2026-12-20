# QueueWatch · Parked phone check

The native app answers one question before departure. Which capabilities delivered evidence on this phone now? It makes no claim about the road ahead. There is no dependency on a vehicle, cloud account, map, microphone or internet access.

## Parked awareness preview

See [evaluation, source dates and test protocol](../docs/AWARENESS.md). This build checks contrast and edge detail on one opt-in rear frame, validates a bundled NH 65 road package and offers muted-by-default offline English and Tamil speech. The Tamil templates await local review. No vehicle control, visibility range, safe stopping place or confirmed queue is provided. The parked demo disables speech and configuration on detected movement. A phone cannot reliably establish that a vehicle is parked.

## Run locally

Use JDK 17, Gradle 8.11.1, Android SDK 36 and Build Tools 36.0.0. Set ANDROID_HOME to your SDK directory. The app requires Android 11 or newer. From this directory run:

```sh
gradle testDebugUnitTest assembleDebug
adb install -r build/outputs/apk/debug/QueueWatch-debug.apk
adb shell am start -n org.queuewatch.parked/.MainActivity
```

Keep the phone stationary. Check the initial state before granting permissions. Use the separate camera and location buttons to opt in. Reopening or pressing **Check again** repeats authorized probes. Use Android app settings to change previously granted permissions. Pausing the activity detaches sensors, releases camera and location resources and clears the displayed profile. A silent playback probe already in flight may take another fraction of a second to release.

## Profile v1

| Probe | What qualifies | What limits the result |
|---|---|---|
| Location | A new, non-mock Android provider fix with reported horizontal accuracy at most 35 m and age at most 15 s | Approximate access, disabled system location, missing accuracy, old fixes or no callback cannot enable the location check. A fix may come from fused or network providers. |
| Accelerometer and gyro | Separate hardware events, finite magnitude, reported accuracy above unreliable, age at most 2 s | Motion above the exploratory threshold flags an unsteady phone for 3 s. Stillness cannot establish a mount. |
| Rear camera | One newly delivered frame within 6 s | The luminance check reports frame detail separately. Weather remains unknown. Result expires after 30 s. |
| Audio output | Silent PCM playback head advances and media volume is nonzero | No microphone, voice or audibility test. Result expires after 30 s. |
| Thermal | Current Android thermal status polled every 500 ms | Severe or higher, or unreadable status, pauses probes. This is an OS status, not a temperature measurement. |

The thresholds are exploratory. The phone-only mode stays available without a location fix when thermal status permits. A fresh qualifying fix selects location check. Neither mode enables driving guidance. Vehicle braking is always disabled, even for a phone lying still. There is no verified vehicle mounting or calibration path.

**Unavailable** means the requested hardware was absent. **Untested** means no check ran or checks were cleared. **No permission**, **Off**, **Checking**, **No sample**, **Expired** and **Limited** preserve the reason a feature cannot be verified.

Only redacted enum transitions appear under the debug log tag `QWProfile`. The app does not save images, audio, sensor vectors, coordinates or device identifiers. The release build does not emit profile logs. HTTPS is used for optional reviews, private reports and configured public traffic reads.

The [optional Bedrock review](../aws/planner/README.md) shares four readiness flags directly over Wi-Fi or mobile data with a separate tap. Build with the reviewApi property to enable this option. The default build runs local checks only. The phone must be paired once per installation.

## Voluntary reports

[Road reports](../docs/ROAD-EVENTS.md) use the same pairing with a separate private intake. Reports require explicit one-time consent. Use Delete and revoke to withdraw a report.

## Repeat the field check

1. Start with both permissions denied. Check motion, thermal and silent playback independently.
2. Grant optional access while parked. Record only profile bands. Wait for a fresh fix. Keep the screen open for over 30 seconds to see the one-shot checks expire.
3. Revoke permissions in Android settings and reopen the app. Verify phone-only fallback, cleared samples and disabled braking. Restore the original system location setting if changed.
4. Compare only the debug app's profile transitions with the screen. Never attach full system logs, photos or location data to a public issue.

## Physical device results · 19 December 2026

One USB-connected Android 16 phone ran the debug app with no vehicle connection. These are redacted app profile transitions from actual Android callbacks. No emulator, simulated route or synthetic sensor input was used in this check.

| Observation | Result |
|---|---|
| Camera and location denied at startup | PHONE_ONLY. Accelerometer, gyro, silent playback and thermal status all reached READY. |
| Camera and precise location granted, system Location off | Rear frame READY. Location OFF. No location mode. |
| System Location on | NO_SAMPLE and WEAK were observed. A fresh qualifying fix enabled LOCATION_CHECK. Subsequent weak evidence returned the app to PHONE_ONLY. A qualifying update restored LOCATION_CHECK. A stale fix also yielded PHONE_ONLY. |
| Motion detected | UNSTEADY and UNVERIFIED both kept vehicle braking disabled. |
| Activity paused | Checks cleared to UNTESTED. |
| System Location restored to off, grants revoked and app relaunched | Both optional probes DENIED. Motion and playback verified again in PHONE_ONLY. |

Five JVM tests passed. Severe heat and missing hardware were not induced on the phone. Thermal fallback was tested in the policy tests. Camera delivery does not establish visibility, and a reported location accuracy band does not establish road or lane position.
