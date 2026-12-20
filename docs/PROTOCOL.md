# Queue validation protocol · version 1

These exploratory rules are fixed before inspecting the new evaluation runs. Prior NH 65 observations, including the 7.36–7.48 km pair, are development evidence only. Never count dashboard replays as field observations.

## Observation unit

Use a non-overlapping UTC five-minute window on one corridor in one named direction. Require a distinct eligible speed comparison in that direction to count a monitored window. Count a candidate once per window. Repeated headers, a duplicated observation, a recovered bus and observations from another direction contribute no additional vote. Record poll count, distinct GPS headers, header gaps, eligible comparisons, active group counts, coarse and rapid events, suppression, control coverage and outages. Classify traffic level only by measured sample density, never by time of day alone. No observation means unknown.

## Independent review

Before inspecting detector outputs, a reviewer records a public source URL, review notes, observation time, road, distance from the documented origin, direction and explicit queue or explicit absence. Require a timestamped official report specifically describing a queue, or independent time-matched camera review with adequate coverage. A collision, an unlabelled slowdown, a missing report and a camera outage are unknown. Do not publish images, plates, GPS traces, participant keys or police report text.

Match within the same window, same road and direction, at most 120 seconds apart, at most 450 m from the observed span. An explicit negative must cover the observed area and time. Exclude conflicting labels, wrong direction, missing references and unmatched windows from precision and recall. Report unevaluable labels separately. Record routine dwell, traffic-light release, queue away from controls, spillback at a junction and opposing traffic as separate contexts. Keep tuning and evaluation windows disjoint. Do not change thresholds after seeing a result without starting a new evaluation.

## Reporting

Score one reference per road, direction and window. Count missed labelled queues including detector abstentions where comparisons exist. Report false alarms over explicit negatives, recall over confirmed positives and precision over labelled candidates. Report signed delay from independently recorded onset only for matched positives. Empty denominators remain unverified. Never generalize from an isolated case. Local tests of device denial, loss of connectivity, missing voices and stale events establish software behavior only. Device latency, thermal impact, camera confounders and live contribution handling require separate parked tests.

## Scoring handoff for #30

For a miss or true negative the scorer requires an eligible comparison with a recorded span near the reference in the same time and direction. A count with a null span only demonstrates corridor activity. The current collector stores spans for groups, so isolated or ordinary monitoring polls without spans cannot establish local coverage. Report those limitations alongside metrics. Never add a span from the reference itself.

Keep private inputs out of Git. Run `node tools/score.mjs observations.ndjson reviews.json calibration.json` on the three reviewed inputs described in [FIELD.md](FIELD.md). Use Unix seconds. Record one context per reference using `routine-stop`, `signal`, `queue`, `spillback`, `opposing` or `other`. Older records without context appear under `unspecified`. An independent reviewer must verify source authenticity, the negative observation area and the evaluation split before scoring.

The first observation of each corridor, direction and GPS header takes precedence, including in calibration. A repeat crossing a window boundary cannot create a new vote. Calibration windows with references appear under excludedCalibration. In scored windows a withheld candidate counts as an abstention when no eligible comparison near the reference reported ordinary monitoring. Abstentions overlap misses or true negatives. The delaySeconds array preserves signed onset differences. An empty array supplies no latency estimate.

No paired independent references and eligible evaluation runs were available for this revision. Precision, recall, false alarm rate, abstentions and delay remain unverified. Historical counts in FIELD.md and the cooperative simulation do not fill these denominators.

## Passenger field record for #27

[Stationary checks](DEVICE-TEST.md) passed. Passenger observations are pending. Confirm the section against the [state audit](STATE-AUDIT.md) and [corridor endpoints](DATA.md) before using it. Keep live warnings disabled. Use only a passenger or independent observer on an ordinary journey. No driver interaction, staged incidents or deliberate outages. Skip conditions that cannot be observed independently. Keep the #35 demo separate.

### First field run

1. Start with the mapped NH 44 Kompally approach to Medchal or NH 65 Hydernagar to Patancheru. Record the two directions separately. Choose a normal journey without deliberately seeking fog or congestion.
2. While parked, have the passenger check precise location and position the device securely. Leave the app on Home with voice muted and sharing off. A manual preview cannot establish GPS accuracy.
3. The passenger compares the passive destination and remaining range against independently observed road signs. The moving summary has no controls. Mark a paused or missing display as an abstention when the road is independently known. Keep uncertain cases separate. Do not infer details about raw fixes or individual buses from an aggregate speed.
4. Observe a natural road transition or coverage boundary if available. On indexed roads outside the five corridors expect no bus speeds. Do not interrupt connectivity in transit. Record expiry only if the evidence age can be independently checked.
5. Finish the tally while parked. A wrong direction or retained old road requires investigation. Even a perfect trip supplies no independent queue labels for #30.

Use a separate aggregate sheet for each reviewed highway and direction. Record counts only, with no coordinates, traces, images, times or participant identifiers. A dash means untested. Count a withheld match as correct where the expected outcome explicitly requires withholding.

| Check | Expected result | Correct | Incorrect | Unexpected abstention | Unverifiable |
|---|---|---:|---:|---:|---:|
| Distinct fixes | Repeats alone cannot confirm the road | — | — | — | — |
| Road and direction | Match independent road signs and travel direction | — | — | — | — |
| Competing carriageways | Withhold uncertain direction | — | — | — | — |
| Road change | Clear old road before confirming another | — | — | — | — |
| Traffic ahead | Exclude opposing and behind traffic | — | — | — | — |
| Section end | Do not include observations beyond the section | — | — | — | — |
| Expiry | Discard old fixes and expired traffic | — | — | — | — |

The JVM HighwayTest and IndiaGridTest suites exercise software behavior on bundled geometry. They do not establish field accuracy.

## Independent source review for #30

The [archived field summary](FIELD.json) has one monitored window and one unlabelled window. These are the same window. The [two sessions](FIELD.md) on 19 December 2026 are development evidence. No independent evaluation run paired with an eligible review was available. False alarms, misses, abstentions and onset latency are therefore unverified. The absence of scored errors in the archive cannot establish accuracy.

| Public source reviewed | Decision for this evaluation |
|---|---|
| [Delhi Traffic Density Dataset](https://delhi-trafficdensity-dataset.github.io/) | Intersection density and stopped-vehicle measures from 2020 cannot be paired with the recorded runs. Density alone does not identify routine dwell or an explicit queue absence. |
| [IIT Roorkee Indian Traffic Dataset](https://github.com/teg-iitr/ITD-Indian-traffic-dataset) | Vehicle object annotations do not establish the timestamped queue, signal phase, routine stop and negative references needed here. |
| [TGSRTC open data](https://www.tgsrtc.telangana.gov.in/open-data) | Scheduled stops and routes can contextualise a corridor. They cannot independently confirm the presence or absence of a queue during a particular observation. |

For the next evaluation, reserve new windows before reviewing results. Pair the original detector NDJSON with separately reviewed references and calibration exclusions as described above. A syntactically valid URL does not verify the authority, content or independence of a review. Malformed candidate spans cannot establish a match. The collector rounds the span end up to the next ten metres.

The synthetic rehearsal in tests/validation.test.mjs deliberately includes a missed spillback, an explicit negative at a routine stop, a signal false alarm and a matched queue with known onset. It checks the scorer only. Never report these counts as field performance.

## Blind review packet

An empty or whitespace-only observations file yields an empty review packet, empty coverage and zero monitored windows. Precision, recall and false-alarm rate stay null. There are no latency samples. Treat this as missing evidence. Blank lines between records are allowed. A malformed nonblank line stops both tools so a damaged export cannot silently lose observations.

Keep passenger checks separate. A trip without polls leaves road matching unverified unless an independent observer recorded those checks. Never infer a correct road match or a clear road from missing data.

Before sharing scores, run `node tools/review-windows.mjs observations.ndjson calibration.json > windows.json`. Use an empty array only when no windows were used for tuning. Give the independent reviewer only windows.json and the source criteria above. The packet includes both directions for every sampled five-minute interval except calibration windows, even during outages. A sampled interval may have only partial coverage. Increasing distance runs from origin to end for +1. For −1 travel is reversed but metres still start at origin. Freeze independent reviews before matching. Leave unsupported cases out of reviews.json.

### Coverage check on 20 December 2026

Seven rounds across five corridors yielded 35 aggregate records in the 15:45–15:50 UTC window. Ten road-direction combinations were sampled. Only one had eligible comparisons and it lacked an independent label. No tuning was performed on this run. There were no scored cases. False alarms, misses, abstentions and latency remain unknown. Keep public alerts disabled.

## Offline passenger tally for #27

Run `node tools/passenger-tally.mjs > .local/sheet.json` once per highway and direction. Keep the sheet private. After the trip replace each observed null with four counts in table order [correct, incorrect, unexpected abstention, unverifiable]. Use no other fields. Run `node tools/passenger-tally.mjs .local/sheet.json`. Pending means no verifiable result. Investigate any incorrect outcome or unexpected abstention. The tally cannot certify independent observation.

For #30, coverage counts pairs and paired direction polls only on the first GPS header per direction for each distinct header value. Raw polling and reason counts still include repeats.
