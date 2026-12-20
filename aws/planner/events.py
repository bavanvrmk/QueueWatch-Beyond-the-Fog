"""Isolated, private contribution intake. No read API, inference or public output."""
import hashlib
import hmac
import json
import os
import time

WINDOW = 300
ROADS = {"mumbai-road", "medchal", "delhi", "gst", "guntur"}
HAZARDS = {"debris", "water", "low_visibility"}
CHECK = "stationary_check"


def unique(pairs):
    if len(pairs) != len(dict(pairs)):
        raise ValueError()
    return dict(pairs)


def valid(data, window):
    if (type(data) is not dict or set(data) != {"v", "consent", "window", "road", "kind", "fix"}
            or type(data["v"]) is not int or data["v"] != 1 or data["consent"] is not True
            or type(data["window"]) is not int or data["window"] != window
            or any(type(data[k]) is not str for k in ("road", "kind", "fix"))):
        return False
    if data["kind"] == CHECK:
        return data["road"] == "none" and data["fix"] in {"good", "limited", "absent"}
    return data["kind"] in HAZARDS and data["road"] in ROADS and data["fix"] == "good"


def alias(secret, window):
    return hmac.new(secret.encode(), f"road-event-v1/{window}".encode(), hashlib.sha256).hexdigest()


def eligible(rows, window, road, kind, *, independently_verified=False):
    """Private research gate. Never wired to alerts. Rows must come from trusted intake."""
    if not independently_verified or road not in ROADS or kind not in HAZARDS:
        return False
    distinct = {r["alias"] for r in rows if r.get("alias") and r.get("window") == window
                and r.get("expires") == (window + 1) * WINDOW and r.get("road") == road
                and r.get("kind") == kind and r.get("fix") == "good" and not r.get("revoked")}
    return len(distinct) >= 3


def store(table, token, window, data):
    def base(w):
        return {"alias": alias(token, w), "expires": (w + 1) * WINDOW}

    if data is None:
        # Replace the whole record. A concurrent put can never restore a deleted event.
        for w in (window, window - 1):
            table.put_item(Item={**base(w), "revoked": True, "expires": (w + 2) * WINDOW})
        return 204
    try:
        table.put_item(Item={**base(window), "window": window, "kind": data["kind"],
                             "road": data["road"], "fix": data["fix"]},
                       ConditionExpression="attribute_not_exists(#key)",
                       ExpressionAttributeNames={"#key": "alias"})
        return 201
    except table.meta.client.exceptions.ConditionalCheckFailedException:
        return 409


def http(event, context):
    def reply(code):
        return {"statusCode": code, "headers": {"cache-control": "no-store"}, "body": ""}

    route = event.get("routeKey")
    if route not in {"POST /events", "DELETE /events"}:
        return reply(404)
    auth = event.get("headers", {}).get("authorization", "")
    token = auth[7:]
    if (not auth.startswith("Bearer ") or len(token) != 64 or not hmac.compare_digest(
            hashlib.sha256(token.encode()).hexdigest(), os.environ.get("DEVICE_DIGEST", ""))):
        return reply(401)
    body = event.get("body") or ""
    if event.get("isBase64Encoded") or event.get("rawQueryString") or len(body) > 150:
        return reply(400)
    window = int(time.time()) // WINDOW
    data = None
    if route == "POST /events":
        try:
            data = json.loads(body, object_pairs_hook=unique)
        except (ValueError, TypeError):
            return reply(400)
        if not valid(data, window):
            return reply(422)
    elif body:
        return reply(400)
    try:
        import boto3
        from botocore.config import Config
        table = boto3.resource("dynamodb", config=Config(
            connect_timeout=1, read_timeout=2, retries={"total_max_attempts": 1}
        )).Table(os.environ["EVENT_TABLE"])
        return reply(store(table, token, window, data))
    except Exception:
        return reply(503)
