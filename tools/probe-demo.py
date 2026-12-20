"""One bounded, explicit smoke test for an isolated #32 stack or loopback replay."""
import argparse
import email.utils
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import time

parser = argparse.ArgumentParser()
parser.add_argument("--stack", help="Temporary Mumbai stack. Omit for loopback.")
parser.add_argument("--resume-after-rejection", action="store_true",
                    help="Skip auth and flag checks already run in this test window")
args = parser.parse_args()
region = "ap-south-1"
if args.stack:
    import boto3
    from botocore.auth import SigV4Auth
    from botocore.awsrequest import AWSRequest
    session = boto3.Session(region_name=region)
    stack = session.client("cloudformation").describe_stacks(StackName=args.stack)["Stacks"][0]
    if (stack["StackStatus"] != "CREATE_COMPLETE" or
            {"Key":"Purpose","Value":"QueueWatch32Temporary"} not in stack["Tags"]):
        raise ValueError("Only an approved temporary #32 test stack is supported")
    url = next(v["OutputValue"] for v in stack["Outputs"] if v["OutputKey"] == "Endpoint")
    if not re.fullmatch(r"https://[a-z0-9]{10}\.execute-api\.ap-south-1\.amazonaws\.com/demo32", url):
        raise ValueError("Unexpected stack output")
    host = url.split("/")[2]
    conn = http.client.HTTPSConnection(host, timeout=8)
    prefix = "/demo32"
    credentials = session.get_credentials().get_frozen_credentials()
else:
    token = os.environ["QW_DEMO_TOKEN"]
    host = "127.0.0.1:4182"
    conn = http.client.HTTPConnection(host, timeout=5)
    prefix = ""
fixture = json.loads(Path("fixtures/cooperative.json").read_text())[0]
key = secrets.token_hex(16)
statuses = []

def check(title, expected, rows=None, sid=key, signed=True):
    if len(statuses)>=12:
        raise ValueError("Request budget exhausted")
    method = "POST" if rows is not None else "GET"
    path = prefix + ("/demo/vehicles" if rows is not None else "/demo/awareness")
    body = json.dumps(rows, separators=(",",":")).encode() if rows is not None else b""
    headers = {"Host":host, "X-Demo-Session":sid, "Content-Type":"application/json"}
    if signed and args.stack:
        req = AWSRequest(method=method,url="https://"+host+path,data=body,headers=headers)
        SigV4Auth(credentials,"execute-api",region).add_auth(req)
        headers = dict(req.headers)
    elif signed:
        headers["Authorization"] = "Bearer "+token
    start = time.monotonic()
    conn.request(method,path,body,headers)
    res = conn.getresponse()
    payload = json.loads(res.read())
    if title == "missing":
        # Use the provider clock for the synthetic fixture only. Do not modify the host clock.
        server = email.utils.parsedate_to_datetime(res.getheader("Date"))
        return_time = int(server.timestamp()*1000)
    statuses.append(res.status)
    print(title,res.status,round((time.monotonic()-start)*1000),"ms",flush=True)
    assert res.status == expected, payload.get("error","unexpected status")
    if signed:
        assert payload.get("simulated") is True
    if expected != 200:
        assert "results" not in payload
    return return_time if title == "missing" else payload

rows = fixture["records"]
if not args.resume_after_rejection:
    check("unsigned",403,signed=False)
    check("real flag rejected",422,[dict(r,simulated=False) for r in rows])
if not args.stack:
    time.sleep(1.02)  # Stay within the loopback server's six-request window.
stamp = check("missing",404)
rows = [dict(r,timestamp=stamp) for r in rows]
sent = check("submit",200,rows)
read = check("read",200)
assert sent == read and sent["expiresAt"] == stamp+2000
assert sent["results"] == [dict(r,expiresAt=stamp+2000) for r in fixture["expected"]]
check("older",409,[dict(r,timestamp=stamp-1) for r in rows])
check("isolation",404,sid=secrets.token_hex(16))
time.sleep(2.05)
check("expired",410)
check("stale",422,rows)
conn.close()
print("Verified",len(statuses),"requests and",len(sent["results"]),"peer results")
