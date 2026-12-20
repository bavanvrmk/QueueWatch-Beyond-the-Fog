# Historical benchmark for issue #30

This is an offline sensitivity and data-coverage study. The datasets do not share a road, time and independent event review. Do not enter these results into the field scorer or use them to tune release thresholds.

## Athens bus trajectories

Source: [pNEUMA, Emmanouil Barmpounakis and Nikolas Geroliminis](https://doi.org/10.5281/zenodo.10491409), CC BY 4.0. The sample covers the five D1 files from 08:30 to 11:00 on 24 October 2018. All five compressed members passed their archive CRC checks. The 113 bus trajectories are file-local tracks, not necessarily distinct vehicles.

The replay runs the production single-bus detector independently on each trajectory. The original speed observations are 40 ms apart. Sample from the first observation of each track at the stated cadence. Integrate the original speeds with the trapezoid rule to approximate metres travelled and use positive path direction. No geographic map matching, cross-bus grouping, control suppression or live alerts are involved. The detector requires a loss of at least 20 km/h from at least 25 to at most 15 km/h.

| Sample interval | Tracks with pairs | Eligible pairs | Drops | Tracks with drops | Slow for next 10 s | Exceeded 15 km/h | Incomplete follow-up |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 s | 111 | 2,514 | 13 | 13 | 11 | 1 | 1 |
| 10 s | 110 | 971 | 40 | 33 | 31 | 7 | 2 |
| 30 s | 93 | 276 | 31 | 26 | 13 | 15 | 3 |
| 60 s | 65 | 112 | 8 | 8 | 5 | 1 | 2 |

Follow-up uses the next 250 original samples, withheld from the decision at that instant. A sustained slowdown can also occur at a stop or a red light. Shifting the 10-second sampling origin by 0 through 9 seconds yielded 40, 34, 33, 29, 30, 28, 26, 28, 39 and 43 drops. These are repeated views of the same data. A larger count does not establish a better sampling rate.

## Delhi

[Delhi Traffic Density Dataset](https://delhi-trafficdensity-dataset.github.io/): 40 days, six cameras per day, 180 non-overlapping five-minute windows per camera. Exclude the extra endpoint second at 22:00. Check consecutive timestamps and bounded stop and queue densities. Across 43,200 camera windows, mean queue density was 0.454 and mean stopped density was 0.330. At an illustrative density threshold of 0.30, 34,044 windows crossed or met the queue threshold. Of these, 6,975 (20.5%) were below the same stopped-density threshold. The measures capture different aspects of occupancy. The windows are neither independent incidents nor signal-phase labels.

[Delhi bus archive](https://bus-data.github.io/): 184 daily spreadsheets, 924,375 rows. The published files contain Node, Number, Route and Time. They lack measured speeds and coordinates. Group by file, vehicle and direction and sort distinct timestamps. Test elapsed time only. No conversion of node numbers into distances or inference of route geometry.

| Route | Rows | 4–30 s | Over 30 through 75 s | Over 75 s | Within timing limits |
| --- | ---: | ---: | ---: | ---: | ---: |
| 425 | 185,788 | 17,260 | 53,247 | 114,013 | 38.2% |
| 534 | 738,587 | 64,508 | 264,383 | 405,330 | 44.8% |

Of 918,741 successive intervals, 399,398 (43.5%) met the time limits alone. This cannot establish speed eligibility. The streams cannot be joined to estimate accuracy. False alarms, misses, abstention rate and latency remain unverified under the [independent review protocol](PROTOCOL.md).

## Reproduce locally

Use Node 22.2+ with zlib.crc32, Python 3 with NumPy and pandas, and curl. Keep downloaded data in the ignored directory. The pNEUMA byte offsets are specific to the pinned Zenodo archive. The Delhi bus reader checks the Git blob hash.

```sh
h=.local/historical
mkdir -p "$h"
curl -fsSL -r 182511258-277620913 --max-filesize 95109656 \
  'https://zenodo.org/records/10491409/files/pNEUMA_dataset.zip?download=1' -o "$h/d1"
curl -fsSL https://raw.githubusercontent.com/bus-data/bus-data.github.io/master/asset/dataset.zip -o "$h/bus.zip"
base=https://delhi-trafficdensity-dataset.github.io
curl -fsSL "$base/" | grep -oE '/dataset/[A-Za-z0-9]+.csv.gz' | sort -u > "$h/files"
while read -r path; do curl -fsSL "$base$path" -o "$h/${path##*/}" || exit 1; done < "$h/files"
node tools/historical-athens.mjs "$h/d1"
python3 tools/historical-delhi.py "$h" "$h/bus.zip"
```

The direct detector interface accepted negative and over-limit speeds, unlike the live GPS parser. It now breaks continuity on invalid speed inputs. A regression test exercises creation and persistence of invalid votes. Valid Athens counts were unchanged after the fix.
