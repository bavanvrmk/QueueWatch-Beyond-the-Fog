# NH 65 cloud pilot · 19 December 2026

Issue 6 · [Deployment instructions](AWS.md) · [Worker source](../aws/worker.mjs)

The Mumbai stack collected public TGSRTC GPS without an open dashboard. CloudWatch recorded three dispatcher invocations and eight distinct published source updates. The operator-facing API was queried separately from the command line. These are actual observations, collected on NH 65 between Hydernagar and Patancheru in both directions.

## Four API samples

| Collection time IST | Buses with speed | Median including stops (km/h) | Age of newest fix at collection |
|---|---:|---:|---:|
| 21:58:18 | 6 | 28.5 | 32 s |
| 21:58:29 | 15 | 32.0 | 23 s |
| 21:58:52 | 10 | 37.0 | 16 s |
| 21:59:07 | 6 | 38.3 | 21 s |

Each sample had a different provider timestamp. The participating buses can change between reads. No group met the evidence threshold. Queue tail and visibility remained unknown. These results test the service, not field accuracy.

## Deployment evidence

- AWS SAM lint and build passed. The cloud scheduler additionally required an explicit UTC suffix and milliseconds. Two unsuccessful attempts rolled back before the successful deployment. The final stack reached CREATE_COMPLETE with 19 resources.
- Lambda REPORT records included Init Duration for the dispatcher, ingestion worker and reader. The aggregate log recorded consecutive slot numbers with 6, 15, 9, 10, 6, 9, 9 and 9 qualifying fixes. A slot is a targeted polling interval, not a guarantee of fresh GPS every 15 seconds.
- The public endpoint initially returned 503, then 200 with fresh observations, Cache-Control no-store and the Pages CORS origin. The verifier required an exact allowlist match. An unknown corridor and an attempted URL override both returned 404.
- The reader role's IAM policy simulation allowed GetItem on snapshots and returned implicit deny on history. Both DynamoDB tables reported TTL enabled. No raw vehicle IDs, traces, account details or endpoint identifiers are included in this report.
- The one-minute schedule dispatched four delayed jobs per cycle. Collection was disabled before the 15-minute deadline to limit cost. The SQS consumer was disabled too.
- The first expiry check ran 72 seconds after the disable request. It still returned a valid snapshot because in-flight work published at 21:59:54 IST. The last row expired at 22:00:54. The endpoint returned HTTP 503 after expiry and the expired DynamoDB row was still present ten seconds past its deadline. The verifier now accounts for in-flight work and checks the lifetime of each returned row.
- The last CloudWatch sample contained 3 dispatcher, 10 ingestion and 18 read invocations. It showed two worker cold starts and one each for dispatcher and reader. The worker billed 14,595 ms in total. Only eight ingestion slots published distinct snapshots. Invocation counts include processing that did not publish a new observation.

## Teardown

CloudFormation reported DELETE_COMPLETE on the successful stack and all 19 listed resources. We also verified that the dedicated deployment bucket returned 404, the pilot secret was absent and no matching log groups or queues remained. The test endpoint is retired. Earlier failed attempts were rolled back. Actual billing was not available during the run.

## Scope

This was a temporary service test. The 15-minute cutoff was a safety limit. The public Pages site uses direct feeds. The cloud run did not establish queue accuracy, fog visibility, physical device access or a sustained availability guarantee.
