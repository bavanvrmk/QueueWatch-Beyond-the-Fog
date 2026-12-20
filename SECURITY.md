# Responsible handling

The Beyond the Fog pilot is for stationary evaluation. Keep phone checks optional. Never publish raw sensor data, precise device coordinates, video, identifiers or individual routes. Reject model output that requests a capability outside the verified local allowlist. Disable experimental contributions by default.

This dashboard contacts reclaim.city directly. The provider receives the browser IP address and requested corridor. Keep operational infrastructure, private incident data and personal location traces out of it.

- The demo server binds to 127.0.0.1. Live observations require a network connection.
- Do not put tokens, account IDs, raw GPS tracks, vehicle registrations or identifiable media into issues, commits or demos.
- Exports contain public stop summaries, alert metadata and counts. Retain no individual GPS histories.
- The SAM stack provides a private function with no public API. Restrict invocation to trusted principals. Input shape checks do not authenticate the feed.
- Share suspected vulnerabilities privately with the repository owner. Use private vulnerability reporting if enabled. Avoid publishing sensitive evidence.

QueueWatch has no verified braking, warning, routing or emergency response capability. Never stage a traffic hazard to test it.
