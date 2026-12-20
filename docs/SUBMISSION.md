# QueueWatch — Beyond the Fog

## Proposed write-up

In winter fog, a highway operator who sees two buses slow down needs to know how much that observation means. QueueWatch places public bus reports along five Indian highway stretches and separates fresh speeds from hourly travel times. On NH 65, two buses slowed near the same stop and signal. The observations were 70 and 60 seconds apart within their respective tracks. QueueWatch withheld a queue warning.

A bounded Mumbai pilot used EventBridge, SQS and Lambda to collect observations while dashboards were closed. DynamoDB stored short-lived state, and API Gateway served aggregate summaries. The pilot recorded eight distinct source updates and has since been retired. A separate earlier Android test used Bedrock to select review cards from four readiness flags. The model has no role in deciding road conditions.

The [Android 16 test](DEVICE-TEST.md) verified camera checks, offline geometry and two spoken messages. The current build provides a parked capability check, a single-frame detail assessment and an offline road package. It clears expired evidence. Two later public-feed sessions produced one usable comparison across 135 corridor observations. We lack independently labelled examples to estimate accuracy. The prototype cannot establish visibility, a clear route, or a safe driving speed.

[Architecture](DESIGN.md) · [AWS evidence](AWS-PILOT.md) · [Costs](AWS.md) · [Validation](FIELD.md) · [Roadmap](PLAN.md) · [Credits and Codex disclosure](../CREDITS.md)

[Public source](https://github.com/bavanvrmk/QueueWatch-Beyond-the-Fog) · [Dashboard](https://bavanvrmk.github.io/QueueWatch/) · [Parked check](https://bavanvrmk.github.io/QueueWatch/pilot.html)
