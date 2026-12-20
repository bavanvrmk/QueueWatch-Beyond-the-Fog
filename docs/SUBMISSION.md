# QueueWatch — Beyond the Fog

## Short write-up

Two buses on NH 65 slowed from 37 to 4 and 29 to 9 km/h. In winter fog, that could look like a queue. A stop and a signal overlapped the observations, so QueueWatch withheld the warning.

Our Android prototype checks GPS against 1,330 Indian road labels offline. It filters same-direction bus observations up to 5 km ahead on five mapped corridors. Seven city police feeds add local context. The browser shows which data is fresh. We reject stale readings and keep missing traffic unknown.

We tested five traffic-aware car routes with Amazon Location. Near Medchal the departure estimate was 24 min 45 s against a best case of 17 min 56 s. An earlier Mumbai pilot used EventBridge, SQS, Lambda, DynamoDB and API Gateway to collect and serve short-lived observations. Bedrock reviewed phone capability flags separately.

We tested an earlier Android preview on a real phone and the new national indexes and police parser locally. The latest APK still needs field verification. QueueWatch cannot confirm visibility or a safe speed. OpenAI Codex assisted with research, code, tests, design, writing and demo production.

[Public source](https://github.com/bavanvrmk/QueueWatch-Beyond-the-Fog) · [Dashboard](https://bavanvrmk.github.io/QueueWatch/) · [India coverage](https://bavanvrmk.github.io/QueueWatch/india.html)

[Evidence](INDIA.md) · [AWS pilot](AWS-PILOT.md) · [Phone tests](DEVICE-TEST.md) · [Credits](../CREDITS.md) · [Remaining work](FINAL-TASKS.md)
