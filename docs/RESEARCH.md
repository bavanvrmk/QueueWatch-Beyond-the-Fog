# Vehicle compatibility and stopping-distance review

## #17 · Retain phone-only operation

[Android for Cars](https://developer.android.com/training/cars/apps/library/car-hardware-api?hl=en) exposes speed to supported apps from Car App API 3. The [host category and service rules](https://developer.android.com/training/cars/apps/library/set-up-project?hl=en) must be met independently. QueueWatch has no established qualifying car app category or approved host. This revision registers no car service, requests no vehicle permission and consumes no vehicle data.

| Path | Software status | Evidence and missing checks |
|---|---|---|
| Phone | Verified on Android 16 | The [physical test](DEVICE-TEST.md) confirmed phone-only fallback, unavailable route matching and motion gating. No car host was attached. |
| Android Auto | Unavailable in this build | No eligible host integration or com.google.android.gms.permission.CAR_SPEED. Vehicle and phone OS pairing untested. |
| Android Automotive OS | Unavailable in this build | No embedded app or android.car.permission.CAR_SPEED. Host OS and vehicle variant untested. |
| Desktop head unit / emulator | Untested | Pure JVM tests cannot establish host support. |
| Radar, car cameras, vehicle control and proprietary data | Excluded | No probes or fallback to undocumented interfaces. |

For any future authorised parked test, record host type, API level, OS, model year and variant without VINs. Confirm category, permission and successful hardware status before accepting a callback. Compare raw speed in m/s with quality-checked GNSS speed. Exclude display speed. Verify a common elapsed-realtime clock and units before passing samples to [VehicleReview](../android/src/main/java/org/queuewatch/parked/VehicleReview.kt). If those checks are impossible, withhold the comparison.

The experimental comparison rejects negative, non-finite, implausible, future and over-two-second-old values. A skew over 500 ms yields no comparison. Differences above 2 m/s flag disagreement. These are engineering test limits with no safety validation. A disconnect must unregister the listener and discard pending samples. The comparator retains no state. No comparison result changes the phone workflow or activates an advisory.

## #19 · Decision to withhold a risk indicator

The [FHWA design discussion of stopping sight distance](https://www.fhwa.dot.gov/publications/research/safety/00067/000676.pdf#page=33) treats perception and braking as separate contributions. A design assumption for response time cannot represent a specific driver's attention. The available deceleration also depends on friction, tyres, surface water, grade and vehicle condition. Uncertain speed, lag and clock differences compound the error. The [UK adverse weather guidance](https://www.gov.uk/guidance/the-highway-code/driving-in-adverse-weather-conditions-226-to-237) illustrates why wet and foggy conditions matter. Neither source validates a local driving intervention in India.

In the [58-frame review](AWARENESS.md) the baseline abstained on weather for every frame. Glare, darkness, obstruction, mounting and automatic exposure can all change contrast independently of sight distance. The [field measurements](FIELD.json) contain neither visibility measurements nor independent queue labels. Bus speed cannot substitute for the driver's speed. Even agreement between two speeds would leave visibility and friction unknown.

Keep the feature out of all interfaces. Reconsider only after independently calibrated, time-synchronised visibility measurements with documented uncertainty, separate journeys and held-out conditions, verified grade and surface inputs, and review of failure cases by a transport safety specialist. Require an agreed abstention policy and review of human factors including false reassurance. No specialist sign-off, physical vehicle trial or calibrated range data exists for this revision.
