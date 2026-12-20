# Five-corridor evidence review

Two independent collector sessions on 19 December 2026 ran from 23:50:48 to 23:54:06 IST and 23:55:21 to 23:56:10 IST. The 21 and 6 rounds gave 135 corridor observations. [Aggregate results and exact feed URLs](FIELD.json) include source age ranges, poll gaps, comparison exclusions, direction-level abstentions and a local metric example. TGSRTC was fetched once per round for both stretches. Each row is an observation opportunity and can repeat the previous GPS header.

| Dashboard axis from zero to increasing distance | Operator | m | First run fixes / speeds per poll | GPS age s | Distinct headers / max gap s | Stops / signal nodes / areas | Nearby stop endpoints / unique |
|---|---|---:|---|---|---|---|---|
| [Hydernagar → Patancheru](index.html#mumbai-road) | TGSRTC | 13976 | 6–10 / 6–10 | 7–20 | 15 / 22 | 16 / 6 / 2 | 31 / 129 |
| [Kompally approach → Medchal](index.html#medchal) | TGSRTC | 13737 | 2–10 / 2–10 | 7–20 | 15 / 22 | 4 / 0 / 0 | 7 / 66 |
| [Mukarba Chowk → Alipur approach](index.html#delhi) | DTC + Cluster | 6809 | 1–4 / 0 | 4–17 | 16 / 20 | 12 / 1 / 1 | 8 / 14 |
| [Perungalathur → Urapakkam](index.html#gst) | MTC | 8161 | 1–4 / 0 | 3–15 | 16 / 20 | 6 / 6 / 2 | 6 / 42 |
| [Mangalagiri → Guntur approach](index.html#guntur) | APSRTC | 12616 | 0–2 / 0–2 | 3–18 | 14 / 21 | 6 / 0 / 0 | 0 / 5 |

The reverse direction swaps endpoints. Direction +1 increases metres, −1 decreases them and zero in the operator selection combines both. No group mixes directions. Unknown vehicle heading cannot establish a vote. The source timestamps use Unix seconds. Compare observedAt with updates.gps, speeds and alerts independently. The aggregate includes corridor, observation time, source, direction, counts, state and group when available. Group endpoints are along-road metres, latest is the last observation and duration is in seconds. Expire each group with its weakest supporting sample or earlier session deadline. Keep queueTail null. See [source semantics](DATA.md).

## What happened

Only one of 270 directional polls had an eligible speed comparison, a coarse NH 65 pair of successive readings from one bus. There were zero qualifying drops. The sole monitored directional window was unlabelled. The second run had no usable comparison. No GPS header outage occurred in these two runs. Field results span different sample densities, with insufficient evidence for traffic-level comparisons. Delhi and Chennai returned positions without speed. Guntur had up to two fixes and sometimes none. Timing intervals alone do not imply usable speed pairs. Hourly links cannot fill a missing instantaneous speed. Null police coverage differs from a fresh count of zero.

The earlier NH 65 observation near 7.364–7.482 km is [replayed in tests](../tests/worker.test.mjs). The drops from 37 to 4 km/h over 70 s and 29 to 9 over 60 s were both coarse. The projected intervals overlap a stop and the 7.321–7.370 km signal area. The screen withholds a queue classification. This cannot distinguish a scheduled stop, red light or a queue spilling through the junction. Suppression can miss a real queue. The replay is excluded from evaluation.

No public, independent, direction- and time-matched queue or negative was established from the feeds or [Hyderabad traffic police](https://echallan.tspolice.gov.in/htp/). No labelled examples of ordinary dwell, signal release, opposite traffic, a mid-block queue or spillback were available. Precision, false alarm rate, recall, misses and detection delay remain unverified. Fog motivates the experiment and was never measured.

## Reproduce

Run from the repository root with Node 22+ in PowerShell. Save each session separately. These commands access public data without AWS. A later run will sample different conditions.

~~~powershell
npm run demo -- mumbai-road --json
node tools/validate.mjs 21 > run-a.ndjson
node tools/validate.mjs 6 > run-b.ndjson
node tools/field-report.mjs run-a.ndjson run-b.ndjson
npm run score -- run-a.ndjson
~~~

For [independent review](PROTOCOL.md), pass a second JSON file of references and optional third file of calibration windows to the scorer. Each reference needs corridor, dir, at, m, label (queue or negative), source (camera or official), url, notes and independent set to true. Optional onset is in Unix seconds. Calibration entries require corridor, dir and at. The reviewer remains responsible for provenance and sufficient spatial coverage.

## Control provenance and refresh

[The control audit](CONTROL-AUDIT.json) uses OpenStreetMap data dated 19 December 2026 14:52:21 UTC and a separate real hourly link sample with its own speedAt per road. An endpoint within 30 m of a mapped stop is a possible duplicate. Counts refer to unique axis positions and cannot establish physical stop identity. Signal areas bound nodes within 100 m of the first node. Direction and completeness remain unknown. Medchal and Guntur have zero extracted signals. Other stretches are partial. No stretch is approved for escalation.

Run `node tools/controls.mjs --queries` for the five bounded Overpass queries. Save dated JSON replies as each printed filename in a local directory. Run `node tools/controls.mjs --extract path/to/replies > candidate.mjs` and review the candidate against aws/controls.mjs. The extractor projects markers within 55 m, including platform centres. Check service roads, source date, completeness, duplicated platforms and carriageway direction manually before replacement. Run `npm run controls` for the offline axis check and `npm run controls -- --links` for the optional live endpoint audit. No Overpass call is required by the app. See [licensing](../CREDITS.md).
