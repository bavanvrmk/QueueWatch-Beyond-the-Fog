# QueueWatch · Two-minute judges’ demo

**Live rehearsal.** The 88-second video is a shorter walkthrough. One person speaks, one operates the laptop, one keeps time and one handles questions. Budget about 110 spoken words per minute including pauses. Use the clock cues below.

## Before the timer

From a checkout containing tools/parked-lab.mjs with the locked dependencies installed, run `npm run demo:lab`. Use the default local mode. Open [the simulator](http://127.0.0.1:4183/), select **Local replay** and press **Reset**. Start with fog off. The speaker button enables optional browser chimes. Leave it muted for narration. Fit the road and all five rows on screen. Have the [NH 65 observation](FIELD.md) and [recorded AWS evidence](DEMO-TELEMETRY.md) open in separate tabs. Scroll the evidence to the Mumbai request results. No cloud sign-in, location access or phone is needed.

## Spoken script and operator cues

**0:00–0:17 · Show the NH 65 observation.**

> On NH 65, two buses slowed sharply. One went from 37 to 4 kilometres an hour. A nearby stop and signal could explain both slowdowns. QueueWatch withheld the warning.

**0:17–0:34 · Switch to the simulator. Point to the simulation badge.**

> In fog, what could we learn if vehicles shared their positions? Here’s our parked simulation. Number one is our observer. Five other simulated vehicles are sharing data.

**0:34–0:53 · Press Play. Point to the three timeline entries as they light up at 2.5, 5 and 9 seconds. Toggle Fog on.**

> Watch the timeline. First, oncoming traffic. Then a car catching us from behind. Finally, a slower car ahead. Each browser alert needs both a small enough gap and a fast enough approach.

**0:53–1:12 · Select Local API and press Play immediately. Point to 004. At 8.5 seconds on the simulator clock, highlight the dashes.**

> Four approaches at a closing speed of 130 kilometres an hour. The alert fires at 210 metres. Now the relationship becomes uncertain. Watch the alert clear while the timeline keeps its history.

**1:12–1:27 · Press Pause. Wait two seconds for Expired and the empty table.**

> What if updates stop? After two seconds, every reading expires. An empty table means we’ve lost evidence. It doesn’t mean the road is clear.

**1:27–1:47 · Show the recorded Mumbai results, including the successful write, read and expired request.**

> Today’s demo runs locally. In Mumbai, we tested Amazon API Gateway, Lambda and DynamoDB separately. Both the write and read returned five matching results. CloudWatch recorded the requests. We removed the temporary stack afterwards.

**1:47–2:00 · Return to the simulator and point to the simulation badge.**

> QueueWatch helps explain what’s approaching and when evidence runs out. It can’t track nonparticipants, and close parallel roads can still fool it.

## If a judge asks

- **What was verified on Android?** The browser and Kotlin presenter agreed on 20 shared snapshots in a local JVM run. Android has a separate visual demo timeline. Chimes stay on the laptop. Live bus positions are delayed reports, and no live proximity alerts are issued. Select **Parked · Voice on** before starting the simulation. Synthetic cues are separate from camera tracking.
- **What if the API fails?** Show Unavailable, then explicitly switch to Local replay and press Play. This replays synthetic fixtures only. If the tab itself fails, show the rehearsal screenshots and describe them as recordings of a prior test.
- **How accurate is it?** In 10,000 intentionally difficult synthetic cases the tracker produced 1,683 false positives and missed 283 positives. Close parallel roads, believable forged tracks and delays matter. These figures do not estimate real-world performance. See the [breakdown](COOPERATIVE-STRESS.md).
- **What did Codex do?** It helped with research, implementation, tests, documentation and demo preparation. The team is responsible for reviewing the evidence and claims.
