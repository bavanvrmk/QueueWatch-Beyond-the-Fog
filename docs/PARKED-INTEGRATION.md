# Parked NH 65 integration · #35

[Engine](COOPERATIVE.md) · [Telemetry](DEMO-TELEMETRY.md) · [Pinned fixture](../fixtures/cooperative.json)

**Local integration passed on 20 December 2026 at revision d85ccdd.** Chrome and the Android Kotlin presenter consumed the same synthetic API results. The Android app assembled successfully. No handset, emulator, live GPS or vehicle was involved. See the separate phone run below for rendering and speech.

## Rehearsal for #33 and #34

1. In the project root with Node 22 or newer, run `npm ci --ignore-scripts` and `npm run demo:lab`. Open http://127.0.0.1:4183 in Chrome. The command starts its own authenticated #32 loopback API. Do not start a separate writer.
2. Choose **Local replay** and press **Play**. At the start, 002 is 150 m ahead, 003 is 100 m behind and 004 is 300 m away and oncoming. Their signed closing speeds are 20, 30 and 130 km/h. Fog changes only the schematic. It does not model weather. Position spacing is nonlinear.
3. Press **Reset**. Select **Local API** and play. Each tick submits a six-vehicle batch to POST /demo/vehicles and reads GET /demo/awareness. At 8.5 s, 004 becomes unknown. A missing distance and speed display as dashes. Both clients use the server timestamp and a two-second exclusive expiry.
4. Pause and wait two seconds. Verify that rows disappear. Take the browser offline during playback. Restore connectivity and press Play again. On failure the source stays selected. Select **Local replay** yourself to run without the API. Reset starts the clock at zero. Stop the terminal with Ctrl+C to clear the session.
5. On the Android **Parked simulation** screen, **Replay two seconds** uses the bundled #31 expected results. Only the previously reviewed missing-traffic phrase can be auditioned with the installed offline English or Tamil voice after steady sensor readings and parked confirmation. Vehicle descriptions stay silent. Motion, leaving the screen or muting cancels playback. API playback also stops on expiry, invalid input or disconnect. In local mode the voice check is independent of the two-second fixture.

The dashboard is available only on loopback. The relay binds a separate read-only stream to 127.0.0.1:4184. It echoes only demo results from the authenticated GET. No credential, phone identifier, location or road report enters the stream. Only use a trusted development host. No traffic or public warning publisher subscribes to it.

## Stationary phone procedure

Use a paired build on a stationary phone. The read-only greeting anchors scenario time to Android elapsed time. The app rejects handshakes taking a second or longer and counts the handshake against freshness. With a trusted USB debugging connection, the optional development bridge is `adb reverse localabstract:queuewatch35 tcp:4184`. Open **Parked simulation**, select **Connect to API relay**, then start **Local API** on the browser. Reconnect explicitly after a socket loss. Verify visual agreement, motion gating, default mute, interruption, language selection and actual display timing. Remove only that temporary bridge with `adb reverse --remove localabstract:queuewatch35` after the test.

## Stationary phone results · 20 December 2026

The paired Android 0.4 build and Chrome consumed the same synthetic NH 65 batches through the local #32 API. Both showed simulation labels. The phone started muted, required parked confirmation and paused on movement. Disconnecting cleared the rows and stopped the active Tamil sample before completion. Reconnect restored fresh rows. Pausing let both displays expire. Returning to bundled replay required an explicit selection. The USB relay was removed.

The first voice test clipped the ending because speech inherited the remaining two-second batch lifetime. The revised offline test uses an eight-second watchdog with immediate cancellation on motion or mute. In API mode fresh batches must continue throughout. Android reported normal completion for both reviewed samples and the listener confirmed both finished clearly. Neither language speaks synthetic vehicle descriptions.

| Final run, 25 common submissions | Median | p95 | Max |
| --- | ---: | ---: | ---: |
| Chrome, second animation frame | 9 ms | 16 ms | 18 ms |
| Android, frame commit callback | 31 ms | 44 ms | 53 ms |

Match submission timestamps across the browser table and debug QWLab commits. The browser rendered 34 batches including the deliberate phone disconnect. Use only paired samples for timing. All 25 agreed on five peers and presence of unknown results (nine batches). For each client subtract the lab submission time from its frame timestamp and use nearest-rank p95. Android times include a +1,405 ms host clock correction estimated from the five fastest of 25 USB round trips before playback. The end check measured +1,404 ms. Fastest round trips were about 16 ms, so allow roughly 8 ms clock uncertainty. These timings estimate rendering, excluding physical pixel illumination and speaker latency.

A separate repeat of the full browser and JVM comparison passed 19 batches including distances and closing speeds. This run did not use a deployed #32 stack, publish road events or validate driving performance.

## Repeatable checks

| Command | What it checks |
|---|---|
| `npm run check` | Node regression tests and direct web build |
| `npm run test:lab` | Actual Chrome, local fixture, local API, expiry, offline state and recovery |
| `gradle -p android testDebugUnitTest assembleDebug` | JVM logic and APK assembly |
| `npm run test:lab -- --android` | Launches the local API, Chrome and a Gradle JVM receiver together. Requires JDK 17, Android SDK 36, Gradle 8.11.1 on PATH and warmed Android dependencies. No ADB required. |
| `python tests/parked_aws_test.py` | Optional SigV4 relay contract with stubbed transports. Requires boto3. |

Stop any interactive lab before the combined test to free port 4184. The test writes screenshots and a summary under .local, and a synthetic trace under android/build. It never starts the cloud adapter.

## Evidence from the final combined run

| Timing boundary | Matched samples | Median | p95 |
|---|---:|---:|---:|
| Local batch creation to Chrome double animation frame after table update | 19 | 13 ms | 36 ms |
| Local batch creation to Kotlin presenter formatting the rows on JVM | 19 | 3 ms | 65 ms |

The workstation UTC clock timestamps the batch immediately before generation and submission. Both clients run on that workstation. Browser timings approximate a paint opportunity. Kotlin timings end before Compose layout, drawing, device transport and audio. Percentiles use nearest rank. These samples do not estimate real driving performance.

- All 19 shared snapshots matched on peer ID, relation, distance, signed closing speed and expiry. The opening batch used the pinned forward answers. Subsequent ticks used the #31 engine with the same scenario offset. This checks client agreement, not independent detection accuracy.
- Chrome passed at 1240 × 850 and 360 × 800. The simulation badge stayed visible. Pause expired the rows, socket loss cleared the presenter and a new connection received fresh data. Stopping the local API produced unavailable states in both clients. Only explicit source selection restarted offline replay.
- The Kotlin tests covered initial mute, confirmation, repeat suppression, malformed input and the stop callback on loss, motion and expiry. They do not verify physical sound. The browser issued requests only to the lab origin. The approved video and live dashboard were unchanged.

## Cloud boundary

The [earlier Mumbai probe](DEMO-TELEMETRY.md) exercised #32 separately. Its stack was removed. This integration used the actual local HTTP API and stubbed the AWS signing transport separately. No cloud deployment, AWS request or additional AWS cost was incurred for #35.

For a separately approved temporary #32 stack only, the optional operator command is `npm run demo:lab -- --aws <stack-name> <request-limit>`. Use the temporary stack naming convention and purpose tag from #32. The operator process uses Python with boto3 and existing temporary credentials. Set QW_PYTHON to the desired interpreter and AWS_PROFILE to an authorised profile. No credentials go to either client. The dashboard labels the source **AWS API**. Each tick budgets one POST and one GET. The per-process limit is 2–250 API requests plus stack discovery. It is not a billing cap. Clock skew can cause rejection. Never retimestamp stale observations or use real vehicle records.
