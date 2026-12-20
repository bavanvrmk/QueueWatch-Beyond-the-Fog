# QueueWatch · Parked phone check

Check phone readiness and matched road information before departure. Sensor checks and the India road indexes run offline. Live observations require internet access.

## Highway visualization

The home scene uses the existing public bus observations. Teal marks the phone on the road diagram. Up to three matching bus reports appear in order of distance from the matched phone fix. Reported speeds are bus speeds. Each age is the time since the source fix. A bus may have moved far since its last report. The perspective is compressed and conveys neither lane nor collision risk.

The automatic view requires a confirmed road and direction. It reprojects the reported positions as the phone moves, with a short transition between screen positions. There is no prediction between bus updates and no vehicle identifier retained across polls. The existing 45-second successful refresh, 60-second retry, 60-second bus freshness checks and 10-second road-match lifetime still apply. An empty scene gives no information about other vehicles. A parallel road may still match. With motion detected the view is passive. Only a passenger should observe it during travel.

While parked, **Live corridors** offers a direction preview without a phone fix. Distances in this view start at the selected section endpoint. **Highway simulation** is separate. Its 60-second offline sequence uses the browser’s 121 half-second frames and three illustrative visual cues. Replay fog is a drawing effect. Select **Parked · Voice on** before playback for synthetic cues. No network transmission or live proximity warning is generated. The default portrait driver view shows the windshield, rear mirror, and nearest simulated contacts. Use **Switch to overview** for the previous highway view. The bundled canvas runs offline in Android System WebView and has no access to phone files, network requests or a JavaScript interface. Local artwork interpolates between two consecutive readings of the same peer and relation. Relay gaps have no lookahead. Speech is opt-in, with offline English recordings and device Tamil TTS. Pausing stops the current phrase and leaving simulation releases the player. See the separate [parked camera trial](../docs/VISION-TRIAL.md).

After changing the browser replay or its alert rules, regenerate the offline asset with `node tools/phone-replay.mjs` and verify it with `node tools/phone-replay.mjs --check`.

## Interface

The home screen shows current traffic availability, camera and location checks, and **Check again**. **Details** opens the rest of the sensor results, permission actions and optional paired review. Open **Saved map** for the pinned NH 65 geometry. **Voice alerts** requires parked confirmation and starts muted. Leaving that screen mutes speech. **Road reports** requires one-time consent. Use the moon or sun button to change the saved theme. A first launch follows the system setting.

Camera and location rows show the age of the last verified sample using elapsed time. The camera check expires after 30 seconds and location after 15 seconds. Missing or weak readings keep their explicit status. The road map appears only on the offline screen.

The interface uses Material 3 surface containers, grayscale controls, 8 dp spacing, 4 dp text rhythm, hairline separators and 48 dp minimum targets. Available window width selects compact, medium or expanded layouts at 600 and 840 dp. Larger text can keep the medium layout stacked. System and keyboard insets are applied once at the root. Theme and screen fades use 150 ms easing. InterfaceTest guards the width boundaries and excluded copy.

## Live traffic ahead

The foreground app matches GPS locally against [two India road indexes](../docs/INDIA.md) and gives priority to five curated bus stretches in `roads.txt`. They cover NH 65 Hydernagar–Patancheru, NH 44 Kompally approach–Medchal and Mukarba Chowk–Alipur approach, NH 32 Perungalathur–Urapakkam and NH 16 Mangalagiri–Guntur approach. The separate saved map remains an offline reference.

Two distinct non-mock fixes within ten seconds must agree on a single stretch. Accuracy must be within 20 m and offset plus accuracy within 35 m. GPS course must agree twice with the local road direction, allowing 40° including bearing uncertainty and requiring speed between 1.5 and 55 m/s. Nearby parallel roads can still be indistinguishable. While parked you may choose a direction on a matched road. **Live corridors** shows a separate whole-stretch preview without using the phone position. Neither manual choice triggers speech.

Only same-direction bus positions within 20 m of the mapped road count. The window begins beyond 20 m plus phone uncertainty and ends at 5 km or the mapped endpoint. It moves with the phone. Missing direction, zero speed, crossing headings, conflicting duplicates and stale fixes are excluded. Positions without speed do not contribute to the median. Both source time and individual fixes must be within 60 seconds. No observations means unknown traffic. Bus speeds cannot establish general traffic speeds, queue presence or visibility.

The phone requests the appropriate public network from [reclaim.city](https://maps.reclaim.city/) directly over HTTPS. The provider sees the network requested and connection IP. No phone coordinates, course, reports or pairing tokens are sent. Responses use mobile data or Wi-Fi. The foreground poll waits 45 seconds after success or 60 seconds after failure. Only temporary projected observations survive parsing. Automatic matching and public bus and police reads make no AWS calls. Motion disables controls and speech. A confirmed direction can display a read-only summary. Test only while parked or as a passenger.

## Traffic beyond buses

The phone checks a public citywide police feed when a matched section or preview lies in one of seven supported regions. The provider sees the city and IP address. Only current geolocated reports within 175 m of the section count. Direction is unknown. Counts expire after 30 minutes from the source update and never trigger speech or public reports.

**Check car traffic** appears while parked on a sufficiently long section with a network connection. Select Amazon Location or TomTom and enter the corresponding restricted provider API key. Never enter an AWS secret access key. Only pressing **Send** requests a result. A personal check discloses the approximate area via mapped road points. A corridor preview uses public road points alone. Requests may be billed. No credentials ship with the app. [Provider tests and limits](../docs/INDIA.md).

## Parked awareness preview

See [evaluation, source dates and test protocol](../docs/AWARENESS.md). This build checks contrast and edge detail on one opt-in rear frame, validates a bundled NH 65 road package and offers muted-by-default offline English and Tamil speech. The two missing-traffic phrases passed a parked listening check. Other Tamil templates still need local review. No vehicle control, visibility range, safe stopping place or confirmed queue is provided. The parked demo disables speech and configuration on detected movement. A phone cannot reliably establish that a vehicle is parked.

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

The [optional Bedrock review](../aws/planner/README.md) shares four readiness flags directly over Wi-Fi or mobile data with a separate tap. Build with the reviewApi property to enable this option. The default build omits private review and reporting. Its public traffic read is independent of pairing. The phone must be paired once per installation.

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
