"""Exercise the optional signing relay offline. All AWS transports are test doubles."""
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
from runpy import run_path
import unittest
from unittest.mock import patch

from botocore.credentials import Credentials

main = run_path(str(Path(__file__).resolve().parents[1] / "tools/parked-aws.py"))["main"]


class RelayTest(unittest.TestCase):
    @patch("http.client.HTTPSConnection")
    @patch("boto3.Session")
    def test_signed_demo_only(self, session, connection):
        stack = {
            "StackStatus": "CREATE_COMPLETE",
            "Tags": [{"Key": "Purpose", "Value": "QueueWatch32Temporary"}],
            "Outputs": [{"OutputKey": "Endpoint",
                         "OutputValue": "https://abcdefghij.execute-api.ap-south-1.amazonaws.com/demo32"}],
        }
        session.return_value.client.return_value.describe_stacks.return_value = {"Stacks": [stack]}
        session.return_value.get_credentials.return_value = Credentials("example", "example")
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = b'{"simulated":true}'
        calls = [["/demo/vehicles", {"x-demo-session": "example-session-1"}, "[]"],
                 ["/demo/awareness", {"x-demo-session": "example-session-1"}, None],
                 ["/other", {}, None]]
        stream = StringIO("".join(json.dumps(c)+"\n" for c in calls))
        out = StringIO()
        with patch("sys.stdin", stream), redirect_stdout(out):
            main("qw32-test-offline")
        sent = connection.return_value.request.call_args_list
        self.assertEqual([c.args[:2] for c in sent],
                         [("POST", "/demo32/demo/vehicles"), ("GET", "/demo32/demo/awareness")])
        for call in sent:
            self.assertIn("/ap-south-1/execute-api/aws4_request", call.args[3]["Authorization"])
        self.assertNotIn("Authorization", out.getvalue())
        stack["Tags"] = []
        with self.assertRaises(ValueError):
            main("qw32-test-offline")
        self.assertEqual(connection.call_count, 1)


if __name__ == "__main__":
    unittest.main()
