# Parked awareness verification

The baseline check below analyzes one rear-camera frame. The opt-in [continuous vision trial](VISION-TRIAL.md) is separate. It cannot identify a hidden vehicle, fog, a safe route or a visibility distance. The device never controls a vehicle.

## Real road frames

The [DSERT-RoLL validation split](https://huggingface.co/datasets/jeongyh98/DSERT-RoLL/blob/a8e1162b1cc5c95e50ff2020d206af965758ddef/split/val.txt) supplies recording sequences labelled by weather. See [credits and licence](../CREDITS.md). One frame per sequence was selected using the first image in the left rectified RGB directory at a pinned revision. All 58 selections passed repository digest checks and decoded. No sequence was used for training or tuning. Adjacent sequences may come from the same journey. This evaluation has a validation set only and makes no independent journey generalisation claim.

| Weather label | Frames | Very dark | Bright clipping | Texture present | Weather abstentions |
|---|---:|---:|---:|---:|---:|
| Fog | 9 | 0 | 8 | 1 | 9 |
| Clear | 30 | 9 | 5 | 16 | 30 |
| Heavy rain | 6 | 3 | 0 | 3 | 6 |
| Light rain | 5 | 1 | 1 | 3 | 5 |
| Heavy snow | 2 | 1 | 1 | 0 | 2 |
| Light snow | 6 | 0 | 1 | 5 | 6 |
| Total | 58 | 14 | 16 | 28 | 58 |

No real sample triggered the flat, low-detail, motion or invalid-frame branches. A bright region can be caused by sky, exposure, reflection or fog. Even visible texture can coexist with fog. The labels describe the weather, not camera usability. There is no calibrated accuracy claim. No suitable labels for an obstructed lens, poor mounting or field of view were available. No LiteRT classifier was trained.

The desktop evaluator converts RGB to approximate luminance and runs the Android function on a 64 × 48 sample grid. Analysis took 35 µs median and 490 µs at the 95th percentile in one JVM run, excluding decoding and colour conversion. These are desktop timings. CameraX records frame analysis time on the parked screen. Thermal status is displayed and severe or unknown heat pauses probes. [Physical results](DEVICE-TEST.md) include on-device analysis timings and thermal status. Sustained energy and heat effects remain unmeasured.

From the project root with Python 3, curl, a JDK and the Kotlin compiler, run the following to reproduce. The downloader uses only the validation split and stores inputs under the ignored .local directory.

```sh
python3 tools/sample-frames.py
kotlinc android/src/main/java/org/queuewatch/parked/FrameQuality.kt tools/EvaluateFrames.kt -include-runtime -d .local/frames.jar
java -Djava.awt.headless=true -jar .local/frames.jar
```

## NH 65 offline package

Run `node tools/pack-road.mjs` to rebuild the two files in [docs/offline](offline/) and the Android hash pin. Run `npm run build` to copy them to the static output. `npm start` serves /offline/manifest.json and /offline/nh65.json locally. No deployment is required for a cold start on Android. The APK bundles the package and checks its digest against the compiled pin. The JS cache accepts only the exact bytes in its trusted bundled manifest. Changing the payload requires a new trusted release. Keep live results out of that package.

The 13,976 m axis starts at Hydernagar and increases toward Patancheru. The geometry was committed 19 December 2026. Its original OSM extraction time is unknown. The control extract is dated 19 December 2026 14:52:21 UTC. Version 2026-12-19.1 expires on 18 January 2027 at 14:52:21 UTC. The 30-day lifetime is a project assumption. Five changes of at least 15 degrees between roughly 100 m chords and two groups of signal nodes are schematic features. They do not prove junction access. The supplemental Overpass requests failed. Verified exits, legal entrances, carriageway access and rest area capacity remain unknown. No stopping location is listed. Neither a bus stop nor a signal is a rest area. The [control audit](CONTROL-AUDIT.json) for #1 and #3 matches the pack axis, length, timestamp and both signal areas. Its 16 bus stops and six signal nodes have unknown direction. None establish a rest entrance or exit. For each proposed entrance, require dated evidence of the connected carriageway, permitted approach direction and legal entry before inclusion. Availability cannot be guaranteed.

Offline lookup returns bends and signal areas ahead in travel order. A competing edge inside 20 m plus GPS uncertainty can invalidate the nearest match. This deliberately loses some fixes near sharp bends. Unmapped or similarly aligned parallel roads remain indistinguishable.

The offline tests reopen the store after a failed update, check the opposite direction and reject ambiguous matches, stale positions, bad digests, expired packs and attempted live-data insertion. A position with a large accuracy radius or uncertain heading cannot support a route cue. Parallel roads can still be indistinguishable. The app is for stationary evaluation only.

## Speech and connectivity

The [regional bus feeds](../android/README.md#live-traffic-ahead) support local directional filtering. The retired fixed AWS snapshot lacks individual positions and cannot supply this view. Neither the planner nor a manual preview can create a traffic warning.

Keep the device stationary. Confirm the parked demo before enabling speech. English and Tamil drafts are in [Advisory.kt](../android/src/main/java/org/queuewatch/parked/Advisory.kt). Tamil needs a fluent local reviewer to check both the text and the selected offline voice. Test each language with its voice pack present and missing. Verify that mute stops speech, audio focus loss interrupts it, identical notices do not repeat, and no stale utterance survives pausing. Test a disconnected start, reconnection, missing position, conflicting headings, expiry and fresh restoration. Missing evidence must never produce reassurance. Record only counts, language, elapsed time bands and pass/fail outcomes. [Stationary checks](DEVICE-TEST.md) verified the two missing-traffic phrases. More extensive language and interruption testing remains open.

## Parked repeat checks

Keep the phone stationary. Compare a camera-disabled run with a camera-enabled run of equal duration under the same screen, charging and ambient conditions. Record the number of completed checks, analysis latency bands and thermal transitions from the displayed initial and current bands. A short check cannot establish sustained heat or energy impact. A motion event invalidates the single sample until a new check. Missing motion readings suppress the detail result.

Speech requires four seconds of steady sensor readings, normal thermal status and parked confirmation. Interrupt a phrase by muting and separately by losing audio focus. Pause the app and verify that returning requires confirmation. With networking disabled expect offline status. After reconnection expect missing evidence until a fresh response arrives. The default build has no live service. The JVM test exercises a synthetic directional cue after the repeat delay and rejects an expired cue. It does not verify platform audio or authorise spoken traffic predictions.
