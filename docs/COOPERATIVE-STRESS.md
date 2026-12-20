# Issue 31 · synthetic stress results

Run `node tools/stress-cooperative.mjs` and `npm run check` at the repository root. The separate stress runner uses seed 310031 and 10,000 scenarios. No AWS calls, real GPS measurements or phone timings are involved.

Each case uses two simulated vehicles, three synchronised snapshots 500 ms apart and a final read at packet arrival. Ground truth comes from initial chainage, direction and integrated speed, independently of the engine projection. Coordinate generation uses the same NH 65 geometry. The reference holds final speeds constant during delivery. Speed inputs are exact except for deliberate tampering. Braking is −24 km/h over one second and acceleration is +12 km/h over one second. Noise reaches ±4 m along the axis and ±3 m laterally. Drift adds 10 m along the axis in one second despite a 5 m reported radius. Parallel offsets are synthetic displacements, not surveyed roads.

A positive is a genuine peer on this axis with a shrinking gap at arrival. The prediction is a positive closing rate, not a spoken warning. A forged record or conflicting snapshot should not yield a cue even if the reported movement looks plausible. Missing and unknown predictions count as negatives. Abstentions overlap the negative columns. The adversarial mix is deliberate and does not estimate real-world prevalence.

| Scenario | True positive | False positive | False negative | True negative | Abstained |
|---|---:|---:|---:|---:|---:|
| Clean |445|0|3|386|97|
| Noise |419|0|6|409|101|
| Drift |421|0|1|412|131|
| Braking |397|0|3|434|109|
| Acceleration |416|0|3|414|107|
| Delay 50–5,000 ms |146|0|252|435|579|
| Parallel 8 m |0|0|0|833|833|
| Parallel 3 m |0|833|0|0|0|
| Parallel 35 m |0|0|0|833|833|
| Conflicting or altered |0|17|0|816|816|
| Coherent forged telemetry |0|833|0|0|0|
| Delayed pass |3|0|15|815|830|
| Total |2247|1683|283|5787|4436|

The same seed before fixes produced 2,707 false positives and 283 false negatives. Tightening the offset check removed 833 errors at 8 m. Speed consistency reduced conflicting cases from 208 false positives to 17. Those remaining changes fall inside the allowed braking envelope. A separate check of the stateless API found 292 stale oncoming classifications after passing, now zero. The tracker already checked crossing age. It emitted no expired classifications.

Reported sample-time distance mean absolute error / 95th percentile in metres was 0.25 / 0.48 for 737 clean estimates, 2.72 / 6.44 for 733 noisy estimates and 10.01 / 10.45 for 703 drift estimates. Excludes unknowns. A plausible wrong position or consistent forged stream can still score highly. Require trusted source controls and independent road evidence before relying on this outside a parked demo. Tighter matching may miss real vehicles displaced from a road centreline.

## Fleet benchmark

Apple M2, Node 26.8.2. The former 64-row limit rejected every 100-row batch. After raising the cap to 100 including the observer, 1,000 snapshots at simulated 500 ms intervals produced 99,000 of 99,000 expected ahead classifications. Same-direction vehicles were spaced 35 m apart and moved at 36 km/h. One local run timed tracker updates at median 0.99 ms, p95 1.10 ms and p99 1.27 ms. CPU time including fleet generation was 1.075 s. Heap change was +3.52 MiB across the loop and peak resident memory was 96.11 MiB for the entire process including prior scenarios. Garbage collection affects these readings. This is neither a leak test nor an end-to-end latency measurement.
