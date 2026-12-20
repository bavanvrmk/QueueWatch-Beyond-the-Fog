import hashlib
import json
import os
import unittest
from unittest.mock import patch

from events import WINDOW, alias, eligible, http, valid


class EventTests(unittest.TestCase):
    data = dict(v=1, consent=True, window=42, kind="water", road="gst", fix="good")

    def test_exact_schema(self):
        self.assertTrue(valid(self.data, 42))
        for extra in [dict(consent=1), dict(consent=False), dict(window=41), dict(window=43),
                      dict(v=True), dict(road="home"), dict(kind="brake"), dict(kind="queue"),
                      dict(lat=1), dict(id="x"), dict(video="x"), dict(fix="limited"), dict(fix="absent")]:
            self.assertFalse(valid(self.data | extra, 42))
        self.assertTrue(valid(self.data | dict(kind="stationary_check", road="none"), 42))
        self.assertFalse(valid(self.data | dict(kind="stationary_check"), 42))

    def test_unauthorized_and_duplicate_keys(self):
        token = "x" * 64
        event = {"routeKey": "POST /events", "body": '{"consent":true,"consent":false}'}
        with patch.dict(os.environ, DEVICE_DIGEST=hashlib.sha256(token.encode()).hexdigest()):
            self.assertEqual(http(event, None)["statusCode"], 401)
            event["headers"] = {"authorization": "Bearer " + token}
            self.assertEqual(http(event, None)["statusCode"], 400)
            event["routeKey"] = "GET /events"
            self.assertEqual(http(event, None)["statusCode"], 404)

    def test_alias_rotation(self):
        self.assertNotEqual(alias("a", 42), alias("a", 43))
        self.assertNotEqual(alias("a", 42), alias("b", 42))

    def test_independence_and_contamination(self):
        # Policy fixtures only. Never sent to the service or presented as observations.
        rows = [self.data | dict(alias=alias(t, 42), expires=43*WINDOW) for t in "abc"]
        def gate(items):
            return eligible(items, 42, "gst", "water", independently_verified=True)
        self.assertTrue(gate(rows))
        self.assertFalse(eligible(rows, 42, "gst", "water"))
        self.assertFalse(gate([rows[0]] * 100))
        self.assertFalse(gate(rows[:2] + [rows[2] | dict(fix="limited")] * 100))
        for change in [dict(road="delhi"), dict(window=41), dict(revoked=True),
                       dict(expires=42*WINDOW), dict(kind="stationary_check")]:
            self.assertFalse(gate(rows[:2] + [rows[2] | change]))
        self.assertFalse(eligible(rows, 43, "gst", "water", independently_verified=True))
