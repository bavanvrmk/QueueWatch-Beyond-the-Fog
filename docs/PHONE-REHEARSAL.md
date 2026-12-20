# Parked Samsung rehearsal

QueueWatch 0.4 debug build (4), Android 17, physical phone. A cold launch took 750 ms in one run.

- Local synthetic NH 65 replay with simulated fog showed oncoming at 2.5 s (210 m, 130 km/h closing), behind at 5 s (58 m, 30 km/h closing) and ahead at 9 s (100 m, 20 km/h closing). Oncoming cleared to Unknown after the pass.
- Browser API replay reached the phone over a temporary USB relay. The phone displayed multiple synthetic tracks with changing gaps. The USB mapping was removed after testing.
- The user heard the English and Tamil offline traffic-unavailable samples clearly. Leaving voice setup returned to muted. Vehicle-specific simulation cues remain visual.
- Rear camera, accelerometer, gyroscope, silent playback and thermal checks passed. The rear frame was classified Very dark and mist remained unknown. No fog classification accuracy was tested.
- The saved NH 65 view showed a 13.98 km section. A manual live preview toward Patancheru displayed three time-stamped bus reports. Distances in this view are measured from the section start. Old reports dropped out as they aged.

This stationary check cannot establish a vehicle's distance from the phone, direction of travel, private-car coverage, or road safety performance. No road reports were submitted. No camera images or device coordinates are included.

The manual bus preview refreshed automatically. After system location was enabled the fix remained Limited, below the app's quality requirement. Automatic road matching was unverified. Camera and both location grants were checked as off after the test.

## Revised replay graphics

Reinstalled the revised debug APK. Cold launch was 618 ms in one run. The synthetic scene uses a teal observer car, motorcycle (002), truck (004) and bus (005). Traffic classes are illustrative. The phone displayed the behind reading of 58 m at 30 km/h closing during replay. Android gfxinfo sampled 1,099 frames with 33 janky frames (3.00%, legacy metric 86.53%), median 11 ms, p95 18 ms and p99 34 ms. This short debug sample does not establish parity with the browser. Android unit tests had 38 passes and two skips.

## Follow-up checks

Replayed the 58 cached DSERT-RoLL validation images from the [documented sample](AWARENESS.md) through the debug build's FrameQualityKt with tools/EvaluateFrames.kt on the desktop. The outputs are quality categories.

| Weather | Dark | Bright clipping | Visible texture |
| --- | ---: | ---: | ---: |
| Fog | 0 | 8 | 1 |
| Clear | 9 | 5 | 16 |
| Heavy rain | 3 | 0 | 3 |
| Light rain | 1 | 1 | 3 |
| Heavy snow | 1 | 1 | 0 |
| Light snow | 0 | 1 | 5 |

Eight of 49 non-fog frames also had bright clipping. Texture occurred in a fog frame. Neither observation establishes visibility distance or fog. No live fog exposure was confirmed.

On the parked Samsung the initial Very dark reading changed to Visible texture (3,222 µs) after repositioning toward a brighter view. The app paused checks during motion. Precise location reached Verified intermittently and returned to Limited. No automatic road and direction match was observed. Both camera and location permissions expired after stopping the app.

### Graphics follow-up

Ten-second gfxinfo samples during local replay, starting from the play button. Times in milliseconds.

| Build | Frames | Janky | Legacy janky | Median | p95 | p99 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous, clear | 1189 | 1.51% | 11.94% | 8 | 10 | 22 |
| Vehicle cache only, clear | 1142 | 2.89% | 77.58% | 11 | 18 | 36 |
| Final, clear | 1160 | 2.41% | 20.95% | 7 | 14 | 34 |
| Final, simulated fog | 1153 | 2.08% | 40.59% | 10 | 14 | 40 |

Excluded a zero-frame attempt with the app out of the foreground. The final build improved median clear replay time but missed more frame deadlines than the previous build. No equivalent previous fog run. The overlay is synthetic.

## Continuous vision and alert follow-up

The [camera trial](VISION-TRIAL.md) documents the new experimental model, split, individual-frame results and tracking limitations. No phone camera or location grant was used in this round.

The previous replay placed its alert history below the fold and restricted audio to a missing-traffic audition. Replay now has a visible event list above the road and a cue over the animation. The top list preserves simultaneous matches. Use **Parked · Enable spoken alerts** before **Play simulation**. Keep the phone still. Leaving the page or losing the parked state stops the demo.

The user reported all three utterances clipped with the original two-second lifetime. With shorter phrases and a separate speech deadline, the user confirmed all three finished. The replay monitor still stops speech on loss of fresh frames. The subsequent wording revision limits the spoken simulation introduction to the first cue. The visual label remains throughout. These synthetic phrases are unrelated to camera detection.

Final installation cold launch was 518 ms. With simulated fog enabled, the phone accessibility tree showed an in-scene DEMO ALERT for oncoming (192 m at 130 km/h closing), behind (54 m at 30 km/h) and ahead (94 m at 20 km/h). These are sampled display values after activation. The speech service reported completion. The short fog run with UI polling recorded 1,246 frames, 41 janky (3.29%, legacy 25.20%), 8 ms median, 16 ms p95 and 38 ms p99. Stutter remains. Motion paused checks. Reset was verified on the preceding build. Android tests had 43 passes and two skips (publicCityReads, sharedLoopback). All 103 Node tests passed.
