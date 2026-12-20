![QueueWatch — Beyond the Fog](docs/media/cover.svg)

[**Check this device while parked**](https://bavanvrmk.github.io/QueueWatch/pilot.html) · [**Open the live dashboard**](https://bavanvrmk.github.io/QueueWatch/) · [Field checks](docs/VALIDATION.md) · [Data sources](docs/DATA.md) · [AWS](docs/AWS.md)

# QueueWatch — Beyond the Fog

Two buses slow near the same signal. Is a queue forming? QueueWatch checks nearby stops, traffic police updates and observation times before interpreting a slowdown.

**[Two-minute judges’ demo](docs/JUDGES.md)** · [Local simulator setup](docs/PARKED-INTEGRATION.md) · Synthetic positions only. Fog changes the drawing, and vehicle descriptions stay silent.

**[India road explorer](https://bavanvrmk.github.io/QueueWatch/india.html)** · [Live data and test results](docs/INDIA.md) · [Submission](docs/SUBMISSION.md) · [Final tasks](docs/FINAL-TASKS.md)

Android searches 1,330 road labels offline. The browser can check seven city police feeds and five live bus corridors. Amazon Location adds on-demand car-route estimates. An empty feed cannot establish a clear road. [Stationary checks](docs/DEVICE-TEST.md) passed. Moving-road accuracy remains unverified.

**[Try the parked simulation](docs/PARKED-INTEGRATION.md)** · With Node 22+, run `npm ci --ignore-scripts` and `npm run demo:lab`. The six synthetic vehicles are isolated from live observations. [State audit](docs/STATE-AUDIT.md) · [Field protocol](docs/PROTOCOL.md)

**Today** · A [native Android phone check](android/README.md) with [private road reports](docs/ROAD-EVENTS.md), highway dashboard, opt-in browser check for location and motion, and a [completed AWS Mumbai pilot](docs/AWS-PILOT.md). The public site uses direct feeds.

**[Phone test results](docs/DEVICE-TEST.md)** · [Operator and field results](docs/FIELD.md) · [Release evidence](docs/ISSUE-REVIEW.md) · [Reproduce the demonstration](docs/DEMO.md)

The [Bedrock review pilot](aws/planner/README.md) previously returned validated cards over mobile data. This build adds parked camera detail checks, an offline NH 65 road package and draft speech. [Vehicle support](docs/RESEARCH.md) remains a compatibility study. The default build needs no AWS credentials. No mapped stretch currently qualifies for queue escalation.

QueueWatch plots recent bus GPS fixes along five Indian national highway stretches. Select a direction and a pair of stops to see where buses have slowed relative to the same hour over the past week. The page shows sample counts, observation times and active police reports where available.

| Open a highway | Stretch | Network |
|---|---|---|
| [NH 65 · Hyderabad](https://bavanvrmk.github.io/QueueWatch/#mumbai-road) | Hydernagar → Patancheru | TGSRTC |
| [NH 44 · Hyderabad](https://bavanvrmk.github.io/QueueWatch/#medchal) | Kompally approach → Medchal | TGSRTC |
| [NH 44 · Delhi](https://bavanvrmk.github.io/QueueWatch/#delhi) | Mukarba Chowk → Alipur approach | DTC + Cluster |
| [NH 32 · Chennai](https://bavanvrmk.github.io/QueueWatch/#gst) | Perungalathur → Urapakkam | MTC |
| [NH 16 · Andhra Pradesh](https://bavanvrmk.github.io/QueueWatch/#guntur) | Mangalagiri → Guntur approach | APSRTC |

**Limits** · Bus journeys include stops, signals and sometimes nearby service roads. Coverage varies with schedules. These feeds cannot establish all-vehicle speeds, visibility or a precise queue boundary. Research use only.

[Parked pilot walkthrough and live results](docs/PILOT.md)

## Run it

Use Node.js 22+ and a network connection. The dashboard reads the [public reclaim.city APIs](https://api.reclaim.city/docs/) directly without an API key.

```sh
npm ci --ignore-scripts
npm start
```

Open [localhost](http://127.0.0.1:4173). For one real observation batch, run `npm run demo -- medchal --json`. Run `npm run evaluate -- --all` to exercise the private Lambda handler locally against all five corridors.

## Contributors

[Bavan](https://github.com/bavanvrmk) · [Pramit](https://github.com/pramitm1910-droid) · [Sasha](https://github.com/sasha45-51) · [Anusha](https://github.com/anushabhangale)

[Team contributions](CREDITS.md#contributors) · [Sasha’s corridor coverage and awareness modes](docs/DATA.md#road-coverage-and-phone-capability)

<details>
<summary>Five highway corridors and their direction references · Sasha</summary>

| Id | Road | Directions (`dir: 1` / `dir: -1`) | Distance origin | Operator | Length (km) |
|---|---|---|---|---|---|
| `mumbai-road` | NH 65, Hyderabad | Hydernagar to Patancheru, Patancheru to Hydernagar | Hydernagar | TGSRTC | 13.98 |
| `medchal` | NH 44, Hyderabad | Kompally approach to Medchal, Medchal to Kompally approach | Kompally approach | TGSRTC | 13.74 |
| `delhi` | NH 44, Delhi | Mukarba Chowk to Alipur approach, Alipur approach to Mukarba Chowk | Mukarba Chowk | DTC + Cluster | 6.81 |
| `gst` | NH 32, Chennai | Perungalathur to Urapakkam, Urapakkam to Perungalathur | Perungalathur | MTC | 8.16 |
| `guntur` | NH 16, Andhra Pradesh | Mangalagiri to Guntur approach, Guntur approach to Mangalagiri | Mangalagiri | APSRTC | 12.62 |

</details>

## Inside the project

- [Demo guide](docs/DEMO.md) · [Design and estimator limits](docs/DESIGN.md) · [Validation](docs/VALIDATION.md)
- [Road geometry](src/roads.mjs) · [Feed filters](src/traffic.mjs) · [Browser](web/ui.mjs) · [Lambda](aws/handler.mjs)
- [Roadmap](docs/PLAN.md) · [Hackathon write-up](docs/SUBMISSION.md) · [Credits and AI disclosure](CREDITS.md) · [Contributing](CONTRIBUTING.md)

Data via Reclaim Chennai and transit operators. Road geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via OSRM.
