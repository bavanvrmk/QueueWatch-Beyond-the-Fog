# Parked telemetry exchange · #32

[Shared engine](COOPERATIVE.md) · [Fixture requests and expected results](../fixtures/cooperative.json) · [Test probe](../tools/probe-demo.py)

This is a synthetic NH 65 rehearsal for #33, #34 and #35. No part of this service reads GPS, routes events into live traffic, creates public warnings or changes the approved video. The Mumbai test stack was removed. Use the local option by default.

## Client contract

Use the [fixture](../fixtures/cooperative.json) for offline work. Select the forward or reverse scenario and retain its scenario clock. The expired scenario is an engine test, and the API rejects expired uploads. For a fresh run use `demoBatch(startUtcMs, elapsedMs, direction)` from [the replay generator](../src/cooperative-replay.mjs). Set direction to 1 or −1. Do not retimestamp delayed data. Use a new random session for each run.

| Request | Contract |
|---|---|
| Both | Send a random X-Demo-Session value of 16–64 letters, digits, underscores or hyphens. Use a single authenticated principal per session. |
| POST /demo/vehicles | JSON array of two to six unique generated records including sim-001. Use application/json. X-Demo-Elapsed-Ms is the integer tick offset from 0 to 60000, default 0. Maximum body 4096 bytes. |
| GET /demo/awareness | Read the newest accepted tick in that session. No request body. No polling after leaving the demo. |
| Success | HTTP 200 with simulated=true, timestamp, expiresAt and results. Both times are UTC milliseconds. Each peer result follows #31. Unknown relations have null estimates. |
| Failure | 400 malformed/session, 403 unsigned or unauthorized, 404 missing, 409 duplicate or older, 410 expired, 413 oversized, 415 wrong media type, 422 invalid scenario/time, 429 throttled, 503 unavailable. Gateway errors may have different bodies. |

For a mock success response use the forward fixture's expected array as results, its now value as timestamp, now + 2000 as expiresAt and simulated=true. sim-002 is 150 m ahead, sim-003 is 100 m behind and sim-004 is oncoming at 300 m. A positive closing speed means shrinking separation. See [limitations](COOPERATIVE-STRESS.md).

Clear the display and stop draft speech on loss, expiry or any error. Enforce expiry on the client even if a request is still in flight. Use a synchronised clock. Label all states as simulation. Switching to offline fixtures must be explicit. Never put permanent credentials in Android, browser bundles, logs or URLs. For web use a trusted same-origin development backend for signing or bearer authentication. The service does not permit cross-origin browser calls. Do not grant new access just to replay the fixture.

## Run locally

From the project root with Node 22+, run `npm ci --ignore-scripts`. The following PowerShell commands start the server on loopback. Supply the same temporary environment variable to the probe process. It needs only standard Python in local mode.

~~~powershell
$env:QW_DEMO_TOKEN = node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
$job = Start-Job -WorkingDirectory $PWD.Path -ScriptBlock {
    $env:QW_DEMO_TOKEN = $using:env:QW_DEMO_TOKEN
    node tools/demo-local.mjs
}
try {
    Start-Sleep -Seconds 2
    python tools/probe-demo.py
} finally {
    Stop-Job -Job $job
    Remove-Job -Job $job
    Remove-Item Env:QW_DEMO_TOKEN
}
~~~

The local base is http://127.0.0.1:4182. The local server caps requests at six per second and keeps up to 128 sessions in memory. Restart to discard state. `node --test tests/demo*.test.mjs` exercises the exchange and local HTTP listener without AWS.

## AWS design and bounds

API Gateway HTTP API with IAM signing → on-demand Lambda → on-demand DynamoDB. There are only two routes and no scheduler, background workers, provisioned capacity or artifact bucket. The generated inline function uses the Lambda Node.js runtime SDK. The role can read and conditionally write only the demo table and write only the dedicated one-day log group. Route targets permit four requests per second with a burst of six each. Gateway throttles are best effort, not a spending cap.

The client must sign for execute-api in ap-south-1 with existing authorised temporary AWS credentials. Use the Endpoint output including the demo32 stage. Session keys bind the caller and session. The server regenerates the shared fixture and checks every field. Coordinates and arbitrary telemetry cannot be persisted. DynamoDB stores the tick parameters, synthetic IDs, sample time, hashed session key and TTL. A conditional write prevents races. Consistent reads recompute the results with current time. The two-second validity check is independent of asynchronous DynamoDB deletion. Deleted sessions may return 404 rather than 410.

## Temporary cloud reproduction

Only run in a separately approved account and window. Use AWS CLI v2 and a Python environment with boto3 and botocore. Choose a unique stack name. The disposable template deletes its own test records and logs on removal. Never reuse another stack. Use a named profile through AWS_PROFILE and an explicit Mumbai region.

~~~powershell
npm run demo:template
cfn-lint .aws-sam/demo32.json -r ap-south-1
$stack = 'qw32-test-' + [guid]::NewGuid().ToString('N').Substring(0,10)
aws cloudformation create-stack --region ap-south-1 --stack-name $stack --template-body file://.aws-sam/demo32.json --capabilities CAPABILITY_IAM --on-failure DELETE --timeout-in-minutes 10 --tags Key=Purpose,Value=QueueWatch32Temporary
if ($LASTEXITCODE) { throw 'Stack creation failed' }
try {
    aws cloudformation wait stack-create-complete --region ap-south-1 --stack-name $stack
    if ($LASTEXITCODE) { throw 'Stack did not become ready' }
    python tools/probe-demo.py --stack $stack
    aws logs filter-log-events --region ap-south-1 --log-group-name "/aws/lambda/$stack-demo" --filter-pattern latencyMs --query 'events[].message'
} finally {
    aws cloudformation delete-stack --region ap-south-1 --stack-name $stack
    aws cloudformation wait stack-delete-complete --region ap-south-1 --stack-name $stack
}
~~~

A normal probe sends nine HTTP requests. Wait for log ingestion before checking metrics. Record only aggregate results. Do not repeat calls beyond the approved budget.

## Verification · 20 December 2026

- The loopback probe passed nine requests. The full Node suite passed 87 tests. The shared fixture engine was merged at de865c3. No physical phone was used.
- Mumbai received 11 HTTP requests within the approved ceiling of 12. One unsigned request returned 403 before Lambda. The first signed write was rejected for clock skew. The probe anchored a fresh synthetic batch to the server Date header. The expiry rule stayed unchanged.
- The corrected POST and GET each returned 200 and exactly matched all five expected peers. Client round trips were 156 ms and 78 ms respectively, one sample each. This does not measure display latency. A second session returned 404, an older tick 409, an expired read 410 and a stale submission 422. A non-simulated batch was rejected with 422.
- CloudWatch showed ten application records. Counts by status were 200 × 2, 404 × 3, 409 × 1, 410 × 1 and 422 × 3. The application logged only status, result count and elapsed milliseconds. The two 200 records contained five results each. No payloads or session tokens were logged by the handler.
- CloudFormation reported DELETE_COMPLETE. No matching table or log group remained. Billing was not measured. Web and Android end-to-end evidence remains under #35. The stack is not a live service.

## Local #31 and #32 compatibility checks

The API preserves the submitted order of peer IDs, omitting the observer even if it is not the first row. A GET with a nonempty body returns 400. The batch contract uses the five #31 result fields. Tracker history and confidence are local to the client.

Run `node --test tests/cooperative*.test.mjs tests/demo*.test.mjs` to exercise both directions, reordered partial fleets, later ticks, expiry, ordering and loopback isolation. The loopback tests use synthetic records, ephemeral credentials and no deployed resources. The nine-request probe above additionally checks the pinned forward example through the standalone local server.
