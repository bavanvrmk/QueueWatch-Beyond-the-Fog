# Sources, tools and attribution

[Home](README.md)

## Contributors

| Contributor | Project work |
| --- | --- |
| [Bavan](https://github.com/bavanvrmk) | Android integration, AWS pilot, physical device testing and release engineering |
| [Pramit](https://github.com/pramitm1910-droid) | Bus observation collection, slowdown detection and cooperative replay |
| [Sasha](https://github.com/sasha45-51) | [Five-corridor coverage audit](docs/DATA.md#corridor-coverage), road direction references, [awareness modes](docs/DATA.md#awareness-modes) and evidence definitions |
| [Anusha](https://github.com/anushabhangale) | State coverage gaps and submission verification |

The public release contains reviewed source snapshots. Its commit counts reflect publication history and omit work done in the original team repository.

## Research

- [Times of India, 13 December 2025](https://timesofindia.indiatimes.com/city/noida/morning-fog-triggers-multi-vehicle-pile-ups-on-epe-halts-traffic-for-2-hrs/articleshow/125950757.cms) describes the Eastern Peripheral Expressway incidents that motivate the project. No incident telemetry was obtained.
- [Federal Highway Administration, Responder and Motorist Safety](https://ops.fhwa.dot.gov/tim/about/rms.htm) discusses both the incident scene and the upstream queue.
- [Press Information Bureau, NHAI and Jio announcement](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2197466&lang=2&reg=48) provides Indian highway alert context. The project has no relationship with those organizations.
- [AWS Winter Hacks](https://www.wemakedevs.org/aws/winter) and [tour rules](https://www.wemakedevs.org/aws/rules) inform the submission plan.

## Data

- [Reclaim Chennai and reclaim.city](https://api.reclaim.city/docs/) supply observations from TGSRTC, APSRTC, MTC and Delhi bus networks and traffic police reports. See the [source guide](docs/DATA.md) for coverage and filters.
- Highway coordinates in [roads.mjs](src/roads.mjs) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). We selected contiguous sections from [OSRM](https://project-osrm.org/) driving routes. The geometry file contains the extracted coordinates and is available under that license.

## Software and artwork

- [AWS Lambda Powertools for TypeScript](https://github.com/aws-powertools/powertools-lambda-typescript) supplies the metrics package. Its license and transitive dependency metadata are recorded in the lockfile and published packages.
- [Playwright](https://github.com/microsoft/playwright) drives local Chrome for repeatable interaction tests and captures. [Prettier](https://prettier.io/) formats source.
- The cover is an original SVG. The road schematic is an illustration. No map tiles, driver records or third-party screenshots are included.

## AI disclosure

OpenAI Codex assisted with research, naming, planning, implementation, test creation, visual design, demo capture and writing. Traffic evaluation uses deterministic rules. The optional Android planner uses Bedrock with four readiness flags. It cannot decide hazards. The local demo uses real public data, a clearly labelled test envelope for a historic measurement and earlier AWS pilot counts.

The [control distances](aws/controls.mjs) dated 19 December 2026 at 14:52:21 UTC and the [control audit](docs/CONTROL-AUDIT.json) include © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [Refresh and limitations](docs/FIELD.md).

The original project has no open-source license selected yet. Third-party components retain their own terms.

## Parked awareness evaluation

- Hoonhee Cho, Jae-Young Kang, Yuhwan Jeong, Yunseo Yang, Wonyoung Lee, Youngho Kim and Kuk-Jin Yoon, KAIST, [DSERT-RoLL](https://jeongyh98.github.io/dsert-roll/), CVPR 2026. The [dataset](https://huggingface.co/datasets/jeongyh98/DSERT-RoLL/tree/a8e1162b1cc5c95e50ff2020d206af965758ddef) is marked [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Evaluation converted RGB to luminance locally. Only aggregate measurements are reported. No images are bundled.
- The [offline road package](docs/offline/nh65.json) contains geometry via OSRM, derived bends and signal areas derived from the dated pilot extract, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The packaged data is available under that license.
- AndroidX CameraX supplies the one-frame analysis interface. No model or device video is distributed.

## India expansion

- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via Overpass, 20 December 2026. The osm.qwr database and OSM-derived display data are supplied under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [Database and build instructions](docs/INDIA.md).
- [MoRTH via India Geodata](https://yashveeeeeeer.github.io/india-geodata/datasets/infra-national-highways/), GatiShakti highway Parquet, listed as CC0 1.0. The separate india.qwr package filters and simplifies existing identified roads.
- [Reclaim traffic](https://api.reclaim.city/docs/#traffic) aggregates police publications in Hyderabad, Bengaluru, Chennai, Delhi, Mumbai, Chandigarh and Pune. Only aggregate counts are recorded in the evaluation.
- Amazon Location Routes V2 provided the signed departure-time tests and a separate on-device estimate. TomTom Traffic Flow is an optional authenticated connector. Provider terms apply. No provider keys are distributed.
- Python preparation uses DuckDB, Shapely and ijson. The optional network test uses JSON-java. The Android preview screenshot is from the team's prior NH 44 device test.

### Android replay voice

The five English driver cue WAVs were synthesized offline with Piper 1.3.0 using the [US English LJSpeech medium model](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD) trained on the [public-domain LJ Speech dataset](https://keithito.com/LJ-Speech-Dataset/). The app includes the short rendered phrases with original two-tone chimes. It does not ship the Piper engine or voice model. Tamil cues use an installed offline device voice.
