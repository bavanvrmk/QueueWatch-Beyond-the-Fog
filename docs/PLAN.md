# QueueWatch — Beyond the Fog

[Project](../README.md) · [Roadmap evidence](ISSUE-REVIEW.md) · [Validation log](VALIDATION.md)

A driver with an older car and a phone should be able to tell which road information is available before setting out. The operator needs to know which observations support it. Our first pilot follows NH 65 from Hydernagar towards Patancheru. Use stationary demonstrations only.

## Final work

[Remaining validation tasks](FINAL-TASKS.md) · [India evidence](INDIA.md)

## Delivery order

| Workstream | Deliverable | Issues |
|---|---|---|
| Public evidence | Check five stretches, deduplicate GPS and map routine controls | 1, 2, 3 |
| Detection | Measure per-bus drops and screen groups for routine stops, signals and gaps | 4, 5 |
| Continuous service | Collect without an open browser, expire snapshots, monitor failures and spend | 6, 7 |
| Operator and pilot | Show source quality, validate with independent observations and document the demo | 8, 9, 10 |
| Android | Verify sensor delivery locally, then evaluate optional read-only car speed | 12, 17 |
| Adaptive configuration | Compare a deterministic fallback with constrained Bedrock proposals and research local camera quality | 13, 14 |
| Disconnected operation | Package reviewed geometry and test hands-free templates while parked | 15, 16 |
| Research gates | Validate the [private reporting pilot](ROAD-EVENTS.md) and review visibility uncertainty before considering driver-facing changes | 18, 19 |

The numbers are workstream references. See [release evidence](ISSUE-REVIEW.md) for results.

## Proposed end-to-end design

```mermaid
flowchart LR
  GPS[Public bus feeds] --> Lambda[Scheduled AWS collector]
  Lambda --> DDB[(Expiring aggregates)]
  DDB --> API[Read-only HTTP API]
  API --> View[Operator and pre-trip views]
  Android[Local sensor and permission checks] --> Gate[Local capability rules]
  Android -. Optional capability flags .-> Planner[Bedrock workflow proposal]
  Planner --> Gate
  Maps[Reviewed offline route package] --> Gate
  Gate --> View
```

## Operating rules

- Treat sensor availability, permission and recent usable measurements as separate states. A car model or browser feature alone cannot prove access. No control of brakes, steering or vehicle systems.
- A model may recommend only predefined modules. Local checks reject unavailable features, malformed output and stale profiles. Do not send raw video, vehicle IDs or individual journeys to Bedrock.
- Use source timestamps. A stopped bus and a missing speed are different. Never derive a braking force from minute-apart readings. Withhold the queue boundary without corroborating evidence.
- During an outage expire live evidence. Retain only verified static context with clear provenance. No inferred clear road, reconstructed obstacles, safe speed or instruction to continue through fog.
- Before any field claims, publish labelled positive and negative cases, missed events, false alarms, latency and abstentions. Ground truth cannot be inferred from an empty police feed.

## Technical references

[Android sensor discovery](https://developer.android.com/develop/sensors-and-location/sensors/sensors_overview) · [Car Hardware APIs](https://developer.android.com/training/cars/apps/library/car-hardware-api) · [Bedrock structured output](https://aws.amazon.com/about-aws/whats-new/2026/02/structured-outputs-available-amazon-bedrock/)
