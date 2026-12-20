# Beyond the Fog · parked demonstration

For the new simulator use the [two-minute judges’ script](JUDGES.md) and [parked integration guide](PARKED-INTEGRATION.md). The 88-second film is the Winter Hacks entry.

## Video handoff · 20 December 2026

Pramit supplied the unlisted 88-second video. Signed-out playback was spot-checked in a private window. The parked voice demonstration at 0:10 and the simulated driver view at 0:20 are distinct. The AWS section at 1:08 reports three dispatcher invocations and eight source updates from the retired [pilot](AWS-PILOT.md). The closing section at 1:18 identifies independent road review as pending.

The source MP4 decoded fully and matched SHA-256 `5c050035569dd220730f1e943e958ecc1b2fdca57e34f6eefe72ba6f92bb0db9`. The Android driver view uses synthetic traffic. The parked phone sequence and later JVM checks are separate observations. Neither establishes road accuracy.

## Separate 112-second recording

The local captioned film runs 112 seconds. It uses a fresh public feed capture, a browser permission denial, the recorded NH 65 slowdown in a controlled local envelope, a deliberate browser outage and the earlier AWS deployment record. It also shows the offline India network, a previous Android 16 NH 44 preview, a real Amazon Location departure estimate and the seven-city police feed test. The [latest phone checks](PARKED-INTEGRATION.md) were completed after filming. Do not stage hazards.

## India coverage

Open [India coverage](india.html) in Chrome. Select NH 27, then SH 1. Each label can cover disconnected stretches. Check a city feed and watch its source age. Switching cities clears the result. The city selection is independent of the road. The [Amazon Location reproduction](INDIA.md) requires credentials and makes one billable request.

## Clean walkthrough

Use a fresh checkout of the release source. Install Node 22 or newer and desktop Chrome. Leave QUEUEWATCH_ENDPOINT unset. Run the following from the project root.

~~~sh
npm ci --ignore-scripts
npm run check
npm run test:ui
npm run test:operator
node tools/check-parked.mjs
npm run test:live
node tools/check-session.mjs
node tools/check-worker.mjs
~~~

The final three commands read real public feeds. Sparse service can leave the session waiting for comparison and can fail a live test. Never substitute a replay for a successful live check. Run `npm start` for the local site or open dist/index.html and dist/pilot.html. Android instructions are in the [phone guide](../android/README.md).

1. Open NH 65 and check the source, timestamp and number of speed reports. Change direction and compare the exported aggregate. The hourly table includes stop dwell.
2. Check the parked page in a browser with no location access. Missing device data leaves bus observations independent. Avoid granting permissions for this walkthrough.
3. Inspect the [two-bus replay](../tests/operator-fixture.mjs) with `npm run test:operator`. The measured drops overlap a stop and a signal. A controlled clock ages out evidence before the complete snapshot expires.
4. Compare Delhi or Chennai with Hyderabad. When speed is absent, keep the dash. Disconnect the browser in its test context and inspect clearing, disabled export and fresh recovery.
5. Show the [retired AWS pilot](AWS-PILOT.md) and [local counters](AWS.md). The local worker uses memory for its reader and contacts public feeds only.

To rebuild the film, install FFmpeg with libx264 and run `node tools/film.mjs` after the direct build. Output is .local/film/QueueWatch.mp4. The capture needs an available public GPS header. It stops on a failed check. The final slide describes the [dated field review](FIELD.md), separate from the current capture.

[Issue status](ISSUE-REVIEW.md) · [Release checklist](SUBMISSION.md) · [Project](../README.md)
