import hashlib
import json
import unittest
from unittest.mock import patch

import handler


class PhoneTest(unittest.TestCase):
    def setUp(self):
        secret = "a" * 64
        self.event = {"routeKey": "POST /review", "headers": {"authorization": "Bearer " + secret},
                      "body": json.dumps(dict(v=1, location=False, camera=False,
                                              motion=True, playback=True))}
        env = patch.dict("os.environ", DEVICE_DIGEST=hashlib.sha256(secret.encode()).hexdigest())
        env.start()
        self.addCleanup(env.stop)

    @patch("handler.reserve")
    def test_reject_before_budget(self, reserve):
        for change, code in [({"headers": {}}, 401),
                              ({"headers": {"authorization": "Bearer " + "b" * 64}}, 401),
                              ({"body": self.event["body"][:-1] + ', "v":1}'}, 400),
                              ({"body": '{"coordinates":1}'}, 400),
                              ({"isBase64Encoded": True}, 400)]:
            self.assertEqual(handler.http(self.event | change, None)["statusCode"], code)
        reserve.assert_not_called()

    @patch("handler.invoke")
    @patch("handler.reserve", side_effect=[False, RuntimeError(), True])
    def test_fail_closed_and_strip_usage(self, reserve, invoke):
        invoke.return_value = {"modules": ["motion", "playback"], "input": 228}
        for status in [429, 503]:
            self.assertEqual(handler.http(self.event, None)["statusCode"], status)
            invoke.assert_not_called()
        result = handler.http(self.event, None)
        self.assertEqual(result["body"], "motion,playback")
        self.assertEqual(result["headers"]["cache-control"], "no-store")
        invoke.assert_called_once()
