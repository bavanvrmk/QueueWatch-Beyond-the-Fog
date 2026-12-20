# AWS implementation

## Beyond the Fog · scheduled NH 65 pilot

[Live results](PILOT.md) · [Pilot template](../pilot.yaml) · [Handlers](../aws/pilot.mjs)

This branch integrates the shared detector from PR #11. The [bounded AWS run](AWS-PILOT.md) verified scheduled collection and the read API. GitHub Pages defaults to direct observations.

1. EventBridge invokes a dispatcher every minute. A batch of four SQS messages requests polls at 0, 15, 30 and 45 seconds. Timing is approximate. The [worker](../aws/worker.mjs) rejects late jobs, duplicates and slots beyond the UTC deadline.
2. A conditional DynamoDB update leases the road for the 14-second worker timeout. The previous state resumes only within the same five-minute pseudonym window and a 75-second continuity limit. A Secrets Manager key derives rotating identifiers. Rotation can miss a pair at a window boundary.
3. The private table retains the latest track and detector state per pseudonym. The API Lambda reads only the public snapshot table. Application expiry is independent of asynchronous DynamoDB TTL cleanup. Aggregate evidence can expire before the snapshot. The detector accepts source fixes up to 120 seconds old, while the displayed counts apply a stricter 60-second admission limit.
4. Provisional screening compares same-direction drops within 450 m and 120 seconds. The [pilot controls](../aws/controls.mjs) are OpenStreetMap points extracted on 19 December 2026 within 90 m of the route, supplemented by stop-pair endpoints. Controls and missing context suppress queue classification. Reconcile this screen with #5 before field claims.

```sh
npm run build
node tools/check-worker.mjs
sam validate --lint --template-file pilot.yaml --region ap-south-1
sam build --template-file pilot.yaml
```

Inspect the staged files under `dist/pilot`. The Lambda Node runtime supplies AWS SDK clients. Use a dedicated stack in Mumbai and set `StopAtUTC` to a future UTC time in YYYY-MM-DDTHH:MM:SS format. Both the scheduler and SQS consumer default to disabled. Set EnablePilot to true only for a bounded test. The HTTP endpoint is public with throttling and Pages CORS.

Leave the browser closed. Run `node tools/verify-api.mjs <Endpoint>` using the stack output. Check dispatcher logs for two scheduled invocations and a worker REPORT with Init Duration. Verify the source time changes. After disabling the scheduler and queue consumer, wait at least 61 seconds after the last published observation and repeat with `--expired` to verify HTTP 503. A local worker reimport cannot verify Lambda cold starts, IAM or SQS delivery. The optional browser build uses `QUEUEWATCH_ENDPOINT`.

Disable EnablePilot to stop early. After testing retire the dedicated stack and its deployment artifacts. Verify removal in CloudFormation and preserve shared SAM resources. The deadline stops scheduling but does not remove the API, queue consumer, secret or logs.

## Local monitoring check

The scheduled worker logs aggregate counters only. Run `node tools/check-worker.mjs` for six real public reads against the local handler with in-memory storage. The first run lost four polls. After a bounded retry change, the next run had six distinct headers, one matched update and zero failed polls. The reader returned 503 at expiry and 200 on fresh input. A successful local record follows.

~~~json
{"at":1797705319,"PollFailures":0,"MissedSlots":0,"SourceAge":2,"FreshFixes":2,"UsablePairs":1,"RapidDrops":0,"SuppressedGroups":0,"PossibleQueues":0}
~~~

SourceAge is in seconds. Group counts cover one representative per direction per poll and can repeat. A missed slot is a delivered job outside its allowed time. Completely absent deliveries instead leave gaps in SourceAge. The operator clock test stops successful refreshes, advances past the evidence and snapshot lifetimes, disconnects the browser, exercises a 503, then restores a successful response. No actual AWS schedule was changed.

For local inspection only, generate the optional monitoring stack with the following command.

~~~sh
node --input-type=module -e "import {monitoring} from './aws/metrics.mjs'; console.log(JSON.stringify(monitoring(),null,2))"
~~~

The stack defines three charts and three alarms with no actions. It requires worker environment PILOT_METRICS=emf and a raw JSON log stream for metric extraction. Missing age data is breaching, including after scheduled shutdown. Keep monitoring scoped to an authorised run. Default builds emit plain counters. The existing pilot template keeps logs for seven days. No metrics, alarms or notifications were provisioned here.

| Symptom | Operator response |
|---|---|
| Fresh positions with missing speeds | Check speedCount. Retain position-only mode. Hourly links cannot replace vehicle speeds. |
| Few buses or usable pairs | Inspect sample age and direction. Wait for new evidence within the run limit. |
| HTTP 429 or transient failure | Respect throttling. The worker retries a network or server failure once within 9.5 seconds. Inspect the next scheduled poll. |
| Expired snapshot or reader 503 | Clear the panel. Check source time, schedule cutoff and missing slots. Resume only with a fresh response. |

A full pilot hour schedules 60 dispatches and 240 worker slots. Expect 240 GPS reads before retries, about 30 context requests with continuous caching plus rotation or restart refreshes, and up to 120 reads per open 30-second dashboard. Scaling the compute and write estimates below gives roughly USD 0.0053 per hour for those two components alone. Secret storage, logging, requests, custom metrics, dashboard and alarm costs are additional. Before any future run, review current pricing and arrange a small actual-spend budget notification with an approved recipient. Budget alerts do not enforce a cap. Keep EnablePilot false outside the approved window.

## Cost model

Mumbai on-demand estimates for a 15-minute run with 60 polls, three seconds of 256 MB ARM compute per poll, two 8 KB state writes and one 1 KB snapshot write per poll and little API traffic are below USD 0.01 with prompt teardown. This excludes tax and is not a spending cap.

At 172,800 polls per 30 days those assumptions yield approximately USD 1.73 in worker compute, USD 2.09 in database writes and USD 0.40 in secret storage before credits. Add SQS including empty receives, Lambda invocations, dispatcher compute, log ingestion, API usage, storage and transfer. A 50-second waiting Lambda every minute would cost about USD 7.20 in compute alone. Measure real duration and history size before extending the pilot.

[Lambda](https://aws.amazon.com/lambda/pricing/) · [SQS](https://aws.amazon.com/sqs/pricing/) · [DynamoDB](https://aws.amazon.com/dynamodb/pricing/on-demand/) · [Secrets Manager](https://aws.amazon.com/secrets-manager/pricing/)

## Existing private Lambda entry point

[Home](../README.md) · [SAM template](../template.yaml) · [Handler](../aws/handler.mjs)

Run `npm run evaluate -- mumbai-road` locally with Node 22+ after `npm ci --ignore-scripts`. The invocation payload is `{"corridor":"mumbai-road"}`. Other allowed IDs are `medchal`, `gst`, `delhi` and `guntur`. The function constructs its own public feed URLs. It returns the same evidence format as the browser plus fetch errors.

AWS Lambda Powertools emits Embedded Metric Format logs for FreshFixes, MatchedLinks and MissingFeeds. Missing metrics differ from a measured zero. No individual vehicle records enter the metrics.

## Optional private deployment

Use `sam build` and inspect the generated package before `sam deploy --guided` in an authorized AWS account. Allow outbound HTTPS. The template sets a 30-second timeout, two reserved concurrent executions and seven-day log retention. It creates no public endpoint or scheduled trigger. Limit invocation to trusted principals. Check usage charges and remove unused resources with `sam delete`.

The older private batch input is documented in [Design](DESIGN.md). A dashboard download is an observation summary and cannot serve as a directional incident batch.

The live handler has been exercised locally. GitHub Pages reads the feeds directly and requires no AWS deployment.
