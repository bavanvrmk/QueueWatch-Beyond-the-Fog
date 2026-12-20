# Release evidence

[Phone tests](DEVICE-TEST.md) · [Live feed runs](FIELD.md) · [Cloud evidence](AWS-PILOT.md) · [Validation log](VALIDATION.md)

This source snapshot includes a public bus dashboard, a parked Android app, a read-only traffic pilot and separately deployed private phone services. The default build uses direct public bus feeds and no cloud credentials.

| Area | What was verified | Limits |
|---|---|---|
| Dashboard | Five corridor links, direction changes, aggregate exports and offline recovery | Sparse bus samples and absent speed fields |
| Detection | A historical two-bus slowdown was suppressed near a signal and stop | No independent queue labels, no approved control span for escalation |
| Android | Physical camera checks, movement pause, offline geometry, English and Tamil voice checks | No visibility distance, car connection or verified rest-area access |
| Contribution | [Private check, duplicate rejection and withdrawal](ROAD-EVENTS.md) | No public contribution feed |
| AWS | Retired scheduled traffic pilot and optional private review service | No AWS credentials, paired devices or deployed endpoint identifiers are included |

See [future work](PLAN.md) and [vehicle feasibility](RESEARCH.md). This project is experimental and must not be used for driving decisions.
