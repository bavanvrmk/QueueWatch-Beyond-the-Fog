"""Run the private diagnostic against disposable AWS resources using a consented v1 flag file."""
import hashlib
import json
import secrets
import sys
import time
from pathlib import Path

import boto3
from botocore.config import Config

from event_stack import add_events
from events import WINDOW


def run(path):
    flags = json.loads(Path(path).read_text(encoding="utf8"))
    if (set(flags) != {"v", "location", "motion", "playback", "camera"} or flags["v"] != 1
            or flags["motion"] is not True or type(flags["location"]) is not bool):
        raise ValueError("An existing v1 phone review with verified motion is required")
    # A historical profile is a diagnostic only. No position or road can be inferred.
    quality = "good" if flags["location"] else "absent"
    resources = {"Stage": {}}
    add_events(resources)
    template = {"Parameters": {"DeviceDigest": {"NoEcho": True, "Type": "String"}},
                "Resources": {k: resources[k] for k in ("Intake", "Events", "EventRole")}}
    token = secrets.token_hex(32)
    name = "qw-private-replay-" + secrets.token_hex(5)
    cfg = Config(region_name="ap-south-1", connect_timeout=5, read_timeout=15)
    cf = boto3.client("cloudformation", config=cfg)
    client = boto3.client("lambda", config=cfg.merge(Config(retries={"total_max_attempts": 1})))
    stack = cf.create_stack(StackName=name, TemplateBody=json.dumps(template),
                            Capabilities=["CAPABILITY_IAM"], OnFailure="DELETE",
                            Parameters=[{"ParameterKey": "DeviceDigest",
                                         "ParameterValue": hashlib.sha256(token.encode()).hexdigest()}])
    stack_id = stack["StackId"]
    print("Created isolated test", name, flush=True)
    try:
        cf.get_waiter("stack_create_complete").wait(StackName=stack_id, WaiterConfig={"Delay": 4})
        ids = {x["LogicalResourceId"]: x["PhysicalResourceId"]
               for x in cf.list_stack_resources(StackName=stack_id)["StackResourceSummaries"]}
        table = boto3.resource("dynamodb", config=cfg).Table(ids["Events"])
        if time.time() % WINDOW > WINDOW - 35:
            time.sleep(WINDOW - time.time() % WINDOW + 1)
        window = int(time.time()) // WINDOW
        data = {"v": 1, "window": window, "kind": "stationary_check",
                "road": "none", "fix": quality, "consent": True}

        def exercise(label, method, body, code, count):
            event = {"routeKey": method + " /events", "headers": {"authorization": "Bearer " + token},
                     "body": json.dumps(body) if body else ""}
            result = client.invoke(FunctionName=ids["Intake"], Payload=json.dumps(event).encode())
            status = json.load(result["Payload"]).get("statusCode")
            rows = table.scan(ConsistentRead=True)["Items"]
            events = [r for r in rows if "kind" in r]
            print(label, "status", status, "stored events", len(events), flush=True)
            assert status == code and len(events) == count
            for row in events:
                assert set(row) == {"alias", "window", "kind", "road", "fix", "expires"}
                assert row["road"] == "none" and row["fix"] == quality
            if method == "DELETE":
                assert rows and all(set(r) == {"alias", "revoked", "expires"} for r in rows)

        exercise("phone flags replay", "POST", data, 201, 1)
        exercise("same report again", "POST", data, 409, 1)
        exercise("withdraw", "DELETE", None, 204, 0)
        exercise("replay after withdrawal", "POST", data, 409, 0)
    finally:
        cf.delete_stack(StackName=stack_id)
        cf.get_waiter("stack_delete_complete").wait(StackName=stack_id, WaiterConfig={"Delay": 4})
        print("Disposable stack removed", flush=True)


if __name__ == "__main__":
    run(sys.argv[1])
