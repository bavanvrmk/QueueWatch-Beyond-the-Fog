# Parked camera and replay trial

The app has two separate modes. **Highway simulation** uses synthetic NH 65 data. **Details → Start parked camera tracking** runs an experimental camera analysis after camera permission, a successful probe and steady sensor readings. No GPS, network inference or image storage is required. Leave Details or stop tracking to end the camera session. Movement, pause or loss of steady state removes the analyzer. Select English camera alerts separately if wanted.

## Experimental fog screen

The training script uses luminance statistics and gradients in two horizontal bands. The logistic model was fitted to 96 sequences (23 fog) in [DSERT-RoLL by jeongyh98](https://huggingface.co/datasets/jeongyh98/DSERT-RoLL/tree/a8e1162b1cc5c95e50ff2020d206af965758ddef), CC BY 4.0. Input names are in tools/fog-train.txt. The split uses different sequence names but the fog imagery overlaps by capture day. It does not establish generalization to another camera, country, lighting or journey.

The raw model flagged 7 of 9 fog frames on the existing validation set. The Kotlin screen also rejects dark, nearly saturated or uniform bands. With these checks, 6 of 9 fog frames scored at least 0.75, 2 fell below threshold and 1 was withheld. Of 49 other frames, 22 were below threshold and 27 withheld. No non-fog frame crossed threshold. A withheld frame is unknown. The model can respond to glare, sky, lens contamination and framing. The score is uncalibrated. Live display requires three consecutive positives. Single-frame counts cannot measure that temporal rule.

Use tools/sample-frames.py for validation. For training, use its sample function on the listed training sequences in a separate directory, preserving the split. Run these commands from the worktree with private data directories.

```sh
python3 tools/train-fog.py "$TRAIN" "$VALIDATION"
python3 tools/validation-luma.py "$VALIDATION"
QUEUEWATCH_VALIDATION="$VALIDATION" gradle -p android testDebugUnitTest --rerun-tasks
PYTHONPATH="$LITERT" python3 tools/check-detector.py "$VALIDATION"
```

## Vehicle candidates

The APK bundles Google's [EfficientDet Lite0 detection model](https://storage.googleapis.com/download.tensorflow.org/models/tflite/task_library/object_detection/android/lite-model_efficientdet_lite0_detection_metadata_1.tflite) (SHA-256 2e04c53bfeac0ac2a30c057c7e2a777594ce39baaac35a92f74fb1e8c4fc4e0b). Gradle resolves org.tensorflow:tensorflow-lite:2.17.0. The desktop check used ai-edge-litert 2.1.1, NumPy and Pillow. It found 15 car candidates in 14 of 58 images. No vehicle labels were available to judge correctness.

The tracker matches same-class boxes by overlap (minimum 0.35), one match per previous track, detector score at least 0.50 and three consecutive hits. IDs can change on occlusion and crossings. Gaps over 1.2 seconds reset evidence. Rectangles are normalized frame positions. No range, closing speed, hidden vehicle or direction is inferred. The only distance and closing-speed cues come from the synthetic replay. No message goes to another vehicle.

The phone test was audio-only. Camera ingestion, device inference speed, temporal detection accuracy, thermal endurance and field results remain unverified. Do not use these experimental results for driving decisions.
