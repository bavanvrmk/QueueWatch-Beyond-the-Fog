"""One schema-constrained Bedrock Mantle request. No raw sensor data."""
import json
import hashlib
import hmac
import os
import time

MODEL = "openai.gpt-oss-20b"
REGION = "ap-south-1"
FLAGS = ("location", "camera", "motion", "playback")
MODULES = (*FLAGS, "summary")
SCHEMA = {
    "type": "object",
    "properties": {
        "first": {"type": "string", "enum": list(MODULES)},
        "second": {"type": "string", "enum": [*FLAGS, "none"]},
    },
    "required": ["first", "second"],
    "additionalProperties": False,
}


def valid(event):
    return (type(event) is dict and set(event) == {"v", *FLAGS}
            and type(event["v"]) is int and event["v"] == 1
            and all(type(event[k]) is bool for k in FLAGS))


def unique(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError()
    return data


def proposal(result, event):
    choices = result["choices"]
    if len(choices) != 1 or choices[0]["finish_reason"] != "tool_calls":
        raise ValueError()
    message = choices[0]["message"]
    if message["role"] != "assistant" or message.get("content") or message.get("refusal"):
        raise ValueError()
    calls = message["tool_calls"]
    if len(calls) != 1 or calls[0]["type"] != "function":
        raise ValueError()
    call = calls[0]["function"]
    if call["name"] != "select_checks":
        raise ValueError()
    payload = json.loads(call["arguments"], object_pairs_hook=unique)
    if type(payload) is not dict or set(payload) != {"first", "second"}:
        raise ValueError()
    items = [payload["first"]]
    if payload["second"] != "none":
        items.append(payload["second"])
    if (any(type(m) is not str or m not in MODULES for m in items)
            or len(set(items)) != len(items) or ("summary" in items and len(items) != 1)):
        raise ValueError()
    allowed = [m for m in items if m == "summary" or event[m]]
    if not allowed:
        raise ValueError()
    return allowed


def request_body(event):
    return {
        "model": MODEL, "max_tokens": 192, "temperature": 0, "reasoning_effort": "low",
        "messages": [{"role": "user", "content":
            "Call select_checks with up to two true flags for a parked phone review. "
            "Prefer location then camera, motion then playback. Use first=summary if none are true. Use second=none when fewer than two are true. "
            + json.dumps(event)}],
        "tools": [{"type": "function", "function": {
            "name": "select_checks", "description": "Select review modules",
            "parameters": SCHEMA, "strict": True}}],
        "tool_choice": {"type": "function", "function": {"name": "select_checks"}},
    }


def invoke(event):
    import boto3
    from botocore.auth import SigV4Auth
    from botocore.awsrequest import AWSRequest
    from botocore.httpsession import URLLib3Session

    req = AWSRequest(method="POST",
        url=f"https://bedrock-mantle.{REGION}.api.aws/v1/chat/completions",
        data=json.dumps(request_body(event)).encode(),
        headers={"Content-Type": "application/json"})
    credentials = boto3.Session().get_credentials().get_frozen_credentials()
    SigV4Auth(credentials, "bedrock", REGION).add_auth(req)
    response = URLLib3Session(timeout=(2, 6)).send(req.prepare())
    if response.status_code != 200:
        return {"error": f"model_{response.status_code}"}
    result = json.loads(response.content)
    usage = result["usage"]
    reply = {"input": usage["prompt_tokens"], "output": usage["completion_tokens"]}
    try:
        reply["modules"] = proposal(result, event)
    except (KeyError, ValueError, TypeError, IndexError):
        reply["error"] = "rejected"
    return reply


def handler(event, context):
    if not valid(event):
        return {"error": "invalid"}
    try:
        return invoke(event)
    except Exception:
        return {"error": "unavailable"}


def reserve():
    import boto3
    from botocore.config import Config
    db = boto3.client("dynamodb", config=Config(
        connect_timeout=1, read_timeout=1, retries={"total_max_attempts": 1}))
    day = int(time.time()) // 86400
    try:
        db.update_item(
            TableName=os.environ["BUDGET_TABLE"], Key={"slot": {"S": "reviews"}},
            UpdateExpression="SET #day=:today, used=if_not_exists(used,:zero)+:one",
            ConditionExpression="(attribute_not_exists(#day) OR #day=:today) AND "
                                "(attribute_not_exists(used) OR used<:limit)",
            ExpressionAttributeNames={"#day": "day"},
            ExpressionAttributeValues={":today": {"N": str(day)}, ":one": {"N": "1"},
                                       ":zero": {"N": "0"}, ":limit": {"N": "20"}})
    except db.exceptions.ConditionalCheckFailedException:
        try:
            db.update_item(TableName=os.environ["BUDGET_TABLE"], Key={"slot": {"S": "reviews"}},
                           UpdateExpression="SET #day=:today, used=:one",
                           ConditionExpression="#day<:today",
                           ExpressionAttributeNames={"#day": "day"},
                           ExpressionAttributeValues={":today": {"N": str(day)}, ":one": {"N": "1"}})
        except db.exceptions.ConditionalCheckFailedException:
            return False
    return True


def http(event, context):
    def reply(status, body=""):
        return {"statusCode": status, "headers": {"content-type": "text/plain",
                "cache-control": "no-store"}, "body": body}

    if event.get("routeKey") != "POST /review":
        return reply(404)
    auth = event.get("headers", {}).get("authorization", "")
    if not auth.startswith("Bearer ") or len(auth) != 71:
        return reply(401)
    expected = os.environ.get("DEVICE_DIGEST", "")
    if not hmac.compare_digest(hashlib.sha256(auth[7:].encode()).hexdigest(), expected):
        return reply(401)
    body = event.get("body") or ""
    if event.get("isBase64Encoded") or len(body) > 160:
        return reply(400)
    try:
        flags = json.loads(body, object_pairs_hook=unique)
        if not valid(flags):
            return reply(400)
    except (ValueError, TypeError):
        return reply(400)
    try:
        if not reserve():
            return reply(429)
        result = handler(flags, context)
        if "modules" in result:
            return reply(200, ",".join(result["modules"]))
    except Exception:
        pass
    return reply(503)
