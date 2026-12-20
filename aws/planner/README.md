# Standalone Android review · Mumbai

Open QueueWatch while parked and tap **Share flags for review**. This sends the current readiness of location, camera, motion and playback over the phone's own HTTPS connection. **Check again** starts a fresh local session. Sharing always needs a separate tap. Local checks remain available offline.

## Live results · 19 December 2026

The installed Android 16 debug build connected over mobile data. ADB automated taps and read redacted results. No reverse mapping or desktop data bridge was present. The unauthenticated endpoint returned HTTP 401. Both authenticated requests returned HTTP 200.

| Phone state | Actual readiness flags (location, camera, motion, playback) | Locally accepted cards |
|---|---|---|
| Camera and location denied | false, false, true, true | motion, playback |
| New qualifying fix and delivered rear frame | true, true, true, true | location, camera |

The phone's Location switch and both permissions were restored to off. All driving and braking decisions remain outside the model. This is a review of available phone features only.

## Access and data

- Each installation generates a 256-bit random bearer secret in Android's private no-backup directory. Only its SHA-256 fingerprint is configured in Lambda. Neither AWS credentials nor a shared access secret are compiled into the APK. A replacement installation needs pairing. Use a trusted device and disable debugging after testing. An authorized debugger can access private data in the debug build.
- The planner uses POST /review. [Road reports](../../docs/ROAD-EVENTS.md) use separate POST and DELETE routes with an isolated role, function and table. Lambda checks the bearer secret in constant time, rejects any other schema, then conditionally reserves a daily slot in DynamoDB. One row holds a UTC day and count. Neither sensor flags nor model replies are stored there. The HTTP service sees network metadata and the bearer credential. Never enable request-body or header logging.
- The execution role can update that table and invoke only `openai.gpt-oss-20b` in the Mumbai default [Bedrock Mantle](https://docs.aws.amazon.com/bedrock/latest/userguide/inference.html) project. No credentials, IP addresses, raw motion, coordinates or frames enter the model prompt. A forced function schema yields card IDs. Lambda validates the arguments and sends only allowed IDs. Android independently checks the current state, timeout and expiry before displaying its own fixed text.
- This is a single-phone pilot. Pairing another installation replaces the existing fingerprint. Protect the bearer token like a password. Rotate by pairing a new installation. Remove the stack to disable remote access.

## Cost controls

The HTTP stage targets one request per five seconds with burst two. Throttling is best effort. A separate atomic budget admits at most 20 inference attempts per UTC day across the stack, including failed attempts. Each gets one call with at most 192 output tokens. Budget failures block inference. No scheduled jobs, NAT gateway, provisioned concurrency or provisioned throughput.

Standard Mumbai AWS Price List API rates on 19 December 2026 were USD 0.00008 per 1,000 input and 0.00035 per 1,000 output tokens. At the previously measured 228 input tokens and the 192 output cap, 600 calls would cost about USD 0.0513 for [Bedrock](https://aws.amazon.com/bedrock/pricing/) before credits. [API Gateway](https://aws.amazon.com/api-gateway/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/) and [DynamoDB](https://aws.amazon.com/dynamodb/pricing/on-demand/) are metered separately. The model quota does not cap these charges, including traffic rejected at the public endpoint.

## Deploy or replace a phone

Use Python 3, boto3, AWS CLI v2 with a temporary developer profile, and the [Android build requirements](../../android/README.md). From the repo root in a POSIX shell:

```sh
export AWS_DEFAULT_REGION=ap-south-1
python -m unittest discover -s aws/planner
python aws/planner/stack.py > /tmp/queuewatch-phone.json
aws cloudformation deploy --stack-name queuewatch-phone --template-file /tmp/queuewatch-phone.json --capabilities CAPABILITY_IAM
api=$(aws cloudformation describe-stacks --stack-name queuewatch-phone --query 'Stacks[0].Outputs[0].OutputValue' --output text)
gradle -p android "-PreviewApi=$api" testDebugUnitTest assembleDebug
```

Install the APK, launch the app and try sharing. Before pairing, the app shows its fingerprint after a 401. Copy that fingerprint to the deployment operator. Never send the token. Set DEVICE_DIGEST to that 64-character lowercase hex fingerprint.

```sh
aws cloudformation deploy --stack-name queuewatch-phone --template-file /tmp/queuewatch-phone.json --capabilities CAPABILITY_IAM --parameter-overrides "DeviceDigest=$DEVICE_DIGEST"
```

Tap **Check again** followed by **Share flags for review**. Keep this stack deployed for standalone use. To retire it, run `aws cloudformation delete-stack --stack-name queuewatch-phone` in Mumbai.
