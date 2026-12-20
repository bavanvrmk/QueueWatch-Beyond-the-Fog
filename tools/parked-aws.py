"""Optional operator-only SigV4 relay. No listener or credential output."""
import http.client
import json
import re
import sys

import boto3
from botocore.auth import SigV4Auth
from botocore.awsrequest import AWSRequest
from botocore.config import Config

REGION = "ap-south-1"


def main(name):
    if not re.fullmatch(r"qw32-test-[a-z0-9-]{1,32}", name):
        raise ValueError("Unexpected demo stack name")
    session = boto3.Session(region_name=REGION)
    config = Config(connect_timeout=4, read_timeout=5, retries={"total_max_attempts": 1})
    stacks = session.client("cloudformation", config=config)
    stack = stacks.describe_stacks(StackName=name)["Stacks"][0]
    if (stack["StackStatus"] != "CREATE_COMPLETE" or
            {"Key": "Purpose", "Value": "QueueWatch32Temporary"} not in stack["Tags"]):
        raise ValueError("Expected an approved temporary demo stack")
    url = next(x["OutputValue"] for x in stack["Outputs"] if x["OutputKey"] == "Endpoint")
    if not re.fullmatch(r"https://[a-z0-9]{10}\.execute-api\.ap-south-1\.amazonaws\.com/demo32", url):
        raise ValueError("Unexpected endpoint")
    conn = http.client.HTTPSConnection(url.split("/")[2], timeout=1.5)
    credentials = session.get_credentials()
    credentials.get_frozen_credentials()
    print("ready", flush=True)
    for raw in sys.stdin:
        path, headers, body = json.loads(raw)
        if path not in ("/demo/vehicles", "/demo/awareness"):
            break
        method = "POST" if path.endswith("vehicles") else "GET"
        data = (body or "").encode()
        request = AWSRequest(method=method, url=url+path, data=data, headers=headers)
        SigV4Auth(credentials.get_frozen_credentials(), "execute-api", REGION).add_auth(request)
        conn.request(method, "/demo32"+path, data, dict(request.headers))
        response = conn.getresponse()
        value = json.loads(response.read(8192)) if response.status == 200 else None
        if value is None:
            response.read()
        print(json.dumps(value), flush=True)
    conn.close()


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except Exception:
        sys.exit("AWS demo unavailable. Check approval, profile, stack and clock.")
