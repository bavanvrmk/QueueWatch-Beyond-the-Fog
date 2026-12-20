# Private road reports · #18

**Pilot status** · Single paired phone. Submissions are private. There is no read route, publication path, queue detector input or driving advice. No Bedrock calls are made for reports. Do not enable public use until independent corroboration, abuse handling and a separate privacy review have been completed.

## While parked

1. Open **Road reports**. Nothing is shared on launch. A private check can confirm the intake flow without a road name. A check requires four seconds of steady accelerometer and gyroscope readings with normal thermal status. Stillness does not establish a mounted phone or a parked vehicle.
2. To report an observation, grant location access from Phone check. Two distinct, non-mock fixes must agree on exactly one supported corridor. Each must be at most 10 seconds old, have positive reported uncertainty at most 20 metres and fit within 35 metres of the road centerline including that uncertainty. The matching code retains the road label and sample age. Approximate, stale and ambiguous matches cannot authorize a hazard report.
3. Choose **Reduced visibility**, **Standing water** or **Road debris** only if you personally observed it. These are voluntary reports. The phone does not detect these conditions. Review the full corridor label, tick **Allow this report once** and tap **Send private report**. Consent resets immediately. There is no automatic resend, offline queue or background upload.
4. **Delete and revoke** can be used even without location or motion readings. Wait for server confirmation. If disconnected, retry once online. Withdrawal removes the current and preceding window's payloads and blocks new reports in this window. A later window still requires a new opt-in. Delete before uninstalling, clearing app data or replacing the pairing.

## Privacy and reliability review

- **Data minimization.** The exact payload is version, affirmative consent, UTC five-minute bucket, corridor code, category and coarse fix band. Diagnostics always use road `none`. No finer distance, user text, images, raw traces, speed, exact fix time, identity or precise coordinates are accepted. Corridor geometry from OpenStreetMap via OSRM is packaged on the handset. Regenerate with `node tools/build-phone-roads.mjs`. See [credits](../CREDITS.md).
- **Authentication.** Dedicated POST and DELETE routes at `/events` share the paired phone's HTTPS gateway. A separate Lambda verifies the bearer secret against the configured fingerprint. Its only execution role permission is PutItem on its own on-demand table. Neither the planner nor public dashboard can query reports. Log neither headers nor bodies. No API keys are embedded in the app.
- **Linkability.** A domain-separated HMAC of the pairing secret and bucket becomes the temporary row key. It changes every five minutes. The credential itself stays stable until re-pairing and is visible to the authentication service. The operator can link requests through pairing, timing or network metadata. Sparse roads, repeated journeys, service metadata and a single participant can reveal patterns. This pilot does not provide anonymity. It must not be used for individual tracking.
- **Retention.** An observation becomes ineligible at the next UTC five-minute boundary. Explicit withdrawal overwrites recent payloads with only a rotating alias, a revocation flag and expiry. These replay blockers expire at the end of the following bucket. Older expired rows can remain pending [DynamoDB TTL cleanup](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html), typically for days. Expiry is enforced by bucket independently of physical cleanup.
- **Abuse.** One conditional write per pairing per bucket. A second report, including a different category, cannot overwrite an existing vote or revocation. The gateway also targets one request per five seconds with burst two. Throttling is best effort. A compromised client could still misrepresent a location or category. App sensor bands are claims, not remote attestation.
- **Evidence.** The research gate requires three distinct authenticated aliases for the same category, whole corridor and current bucket, plus independently verified external evidence. Diagnostics, weak fixes, expired rows and withdrawn reports are excluded. The gate is deliberately disconnected from production alerts. This pilot has only one paired installation and no external verification input. Future deployments must establish contributor independence beyond credentials and evaluate false positives before release.
- **Cost.** Reuses the existing Mumbai HTTP API. [API Gateway](https://aws.amazon.com/api-gateway/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/) and [DynamoDB](https://aws.amazon.com/dynamodb/pricing/on-demand/) are metered separately. No scheduled job, provisioned concurrency, polling, model inference or database scans in the deployed path. Duplicate conditional writes can still consume capacity. The throttle is not an account spending cap.

## Physical verification · 20 December 2026

The paired Android 16 phone ran QueueWatch 0.3 with mobile data and the existing private intake service. The app required steady motion readings and explicit consent for the diagnostic category. The [parked test](DEVICE-TEST.md) used no road, coordinates, images or hazard categories.

| Step in the final five-minute window | Phone response | Consent |
|---|---|---|
| Private stationary check | 201 accepted | Off |
| Second consent and repeat | 409 duplicate | Off |
| Delete and revoke | 204 confirmed | Off |

The first trial also returned 201 and 204. Consent had reset before its second send, so duplicate handling was tested in a fresh window. The final deletion notice confirmed the window was blocked. These responses establish the phone-to-service flow. No database read was made during the phone test. The earlier isolated test below checked physical record counts. No test report entered a public output.

## Historical replay · 19 December 2026

The phone was unavailable for the new build. With permission, we replayed an earlier real Android 16 capability snapshot. Its motion and location flags were true. The replay used the current test bucket, a disposable pairing and the private diagnostic category. It does not establish four seconds of continuous stillness or a real highway location. No historical sample was published as a current hazard.

| Isolated Mumbai Lambda and DynamoDB test | Response | Event payloads remaining |
|---|---:|---:|
| Saved flags converted to a private check | 201 | 1 |
| Duplicate of that request | 409 | 1 |
| Withdraw and revoke | 204 | 0 |
| Replay after withdrawal | 409 | 0 |

The replay invoked the intake Lambda directly using an API Gateway-shaped event. Strongly consistent table reads verified each count and the absence of report fields after withdrawal. The deployed HTTPS endpoint separately returned 401 for an unpaired request. The subsequent physical verification is documented above.

Policy tests use isolated fixtures, never live reports. A hundred copies of one vote remained below threshold. Two valid votes plus a hundred copies of a limited fix also failed. Three distinct qualifying votes alone failed without independent evidence. Road tests checked all five real centerlines, duplicate fix timestamps, stale fixes and loss of accuracy.

Run `python -m unittest discover -s aws/planner` and the [Android tests](../android/README.md). For an explicitly authorized replay, run `python aws/planner/replay_events.py path/to/private-v1-flags.json` with temporary AWS credentials. This creates a short-lived, isolated Lambda, role and table, verifies counts, then removes the stack. Never commit private input files. The production stack uses the [existing phone deployment](../aws/planner/README.md).
