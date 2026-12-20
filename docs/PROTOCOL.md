# Queue validation protocol · version 1

These exploratory rules are fixed before inspecting the new evaluation runs. Prior NH 65 observations, including the 7.36–7.48 km pair, are development evidence only. Never count dashboard replays as field observations.

## Observation unit

Use a non-overlapping UTC five-minute window on one corridor in one named direction. Require a distinct eligible speed comparison in that direction to count a monitored window. Count a candidate once per window. Repeated headers, a duplicated observation, a recovered bus and observations from another direction contribute no additional vote. Record poll count, distinct GPS headers, header gaps, eligible comparisons, active group counts, coarse and rapid events, suppression, control coverage and outages. Classify traffic level only by measured sample density, never by time of day alone. No observation means unknown.

## Independent review

Before inspecting detector outputs, a reviewer records a public source URL, review notes, observation time, road, distance from the documented origin, direction and explicit queue or explicit absence. Require a timestamped official report specifically describing a queue, or independent time-matched camera review with adequate coverage. A collision, an unlabelled slowdown, a missing report and a camera outage are unknown. Do not publish images, plates, GPS traces, participant keys or police report text.

Match within the same window, same road and direction, at most 120 seconds apart, at most 450 m from the observed span. An explicit negative must cover the observed area and time. Exclude conflicting labels, wrong direction, missing references and unmatched windows from precision and recall. Report unevaluable labels separately. Record routine dwell, traffic-light release, queue away from controls, spillback at a junction and opposing traffic as separate contexts. Keep tuning and evaluation windows disjoint. Do not change thresholds after seeing a result without starting a new evaluation.

## Reporting

Score one reference per road, direction and window. Count missed labelled queues including detector abstentions where comparisons exist. Report false alarms over explicit negatives, recall over confirmed positives and precision over labelled candidates. Report signed delay from independently recorded onset only for matched positives. Empty denominators remain unverified. Never generalize from an isolated case. Local tests of device denial, loss of connectivity, missing voices and stale events establish software behavior only. Device latency, thermal impact, camera confounders and live contribution handling require separate parked tests.
