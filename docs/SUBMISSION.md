# QueueWatch — Beyond the Fog

## Short write-up

Two buses on NH 65 slowed from 37 to 4 and 29 to 9 km/h. In winter fog, that could look like a queue. A stop and a signal overlapped the observations, so QueueWatch withheld the warning.

Our Android prototype checks GPS against 1,330 Indian road labels offline. It filters same-direction bus observations up to 5 km ahead on five mapped corridors. Seven city police feeds add local context. The browser shows which data is fresh. We reject stale readings and keep missing traffic unknown.

We tested five traffic-aware car routes from the CLI with Amazon Location. Near Medchal the departure estimate was 24 min 45 s against a best case of 17 min 56 s. An earlier Mumbai pilot used EventBridge, SQS, Lambda, DynamoDB and API Gateway to collect and serve short-lived observations. Bedrock reviewed phone capability flags separately.

On a stationary phone we verified offline matching safeguards, feed recovery and a second Medchal estimate of 23 min 17 s. A separate synthetic replay tested display and voice interruption. Moving-road accuracy and queue detection need independent validation. QueueWatch cannot confirm visibility or a safe speed. OpenAI Codex assisted with research, code, tests, design, writing and demo production.

## Submission links and status

- [Public source](https://github.com/bavanvrmk/QueueWatch-Beyond-the-Fog) · [Dashboard](https://bavanvrmk.github.io/QueueWatch/) · [Parked checks](https://bavanvrmk.github.io/QueueWatch/pilot.html) · [India road explorer](https://bavanvrmk.github.io/QueueWatch/india.html)
- The captioned demo runs 112 seconds. The team still needs a public or unlisted YouTube URL checked while signed out.
- [Winter Hacks](https://www.wemakedevs.org/aws/winter) lists Sunday 20 December 2026 at midnight IST as the cutoff. Use the form's controlling deadline. The [rules](https://www.wemakedevs.org/aws/winter/rules) require individual registration, student eligibility, one submission per team, a public repository, a YouTube video under three minutes showing AWS, and a short write-up with AI disclosure. Verify each member's eligibility and account status. No submission has been made.

[Evidence](INDIA.md) · [AWS pilot](AWS-PILOT.md) · [Phone tests](DEVICE-TEST.md) · [Credits](../CREDITS.md) · [Remaining work](FINAL-TASKS.md)
