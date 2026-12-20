# QueueWatch — Beyond the Fog

## Short write-up

Two buses on NH 65 slowed from 37 to 4 and 29 to 9 km/h. The bus observations alone could not tell us why. A stop and a signal overlapped the observations, so QueueWatch withheld the warning.

Our Android prototype checks GPS against 1,330 Indian road labels offline. It filters same-direction bus observations up to 5 km ahead on five mapped corridors. Seven city police feeds add local context. The browser shows which data is fresh. We reject stale readings and keep missing traffic unknown.

We tested five traffic-aware car routes from the CLI with Amazon Location. Near Medchal the departure estimate was 24 min 45 s against a best case of 17 min 56 s. An earlier Mumbai pilot used EventBridge, SQS, Lambda, DynamoDB and API Gateway to collect and serve short-lived observations. Bedrock reviewed phone capability flags separately.

In a separate parked simulation, six synthetic vehicles share positions along NH 65. The browser and Android Kotlin presenter agreed on 20 updates in a local JVM test. The browser shows when a simulated vehicle meets both the gap and closing speed limits. The parked Android replay includes the same visual rules. They never trigger on live bus reports. A temporary AWS test verified the telemetry API separately. The simulation cannot see through fog or locate vehicles that do not share their positions.

On a stationary phone we verified offline matching safeguards, feed recovery and a second Medchal estimate of 23 min 17 s. A separate synthetic replay tested display and voice interruption. Moving-road accuracy and queue detection need independent validation. QueueWatch cannot confirm visibility or a safe speed. OpenAI Codex assisted with research, code, tests, design, writing and demo production.

## Demo and verification

The 88-second Winter Hacks film shows parked voice checks, synthetic traffic, historical NH 65 observations and the retired Mumbai pilot. See the [chapter notes](DEMO.md) and [rehearsal steps](JUDGES.md). Independent passenger checks and labelled queue evaluation remain outstanding.

## Submission links and status

- [Public source](https://github.com/bavanvrmk/QueueWatch-Beyond-the-Fog) · [Dashboard](https://bavanvrmk.github.io/QueueWatch/) · [Parked checks](https://bavanvrmk.github.io/QueueWatch/pilot.html) · [India road explorer](https://bavanvrmk.github.io/QueueWatch/india.html)

[Evidence](INDIA.md) · [AWS pilot](AWS-PILOT.md) · [Phone tests](DEVICE-TEST.md) · [Credits](../CREDITS.md) · [Remaining work](FINAL-TASKS.md)
