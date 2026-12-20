import json
import unittest
from handler import proposal, valid, request_body, handler


class ContractTest(unittest.TestCase):
    flags = dict(v=1, location=False, camera=False, motion=True, playback=True)

    def result(self, modules):
        return {"choices": [{"finish_reason": "tool_calls", "message": {
            "role": "assistant", "content": None, "tool_calls": [{"type": "function",
                "function": {"name": "select_checks", "arguments": json.dumps(dict(zip(("first", "second"), modules + ["none"])))}}]}}]}

    def test_request_contract(self):
        body = request_body(self.flags)
        self.assertEqual(body["model"], "openai.gpt-oss-20b")
        self.assertLessEqual(body["max_tokens"], 192)
        self.assertTrue(body["tools"][0]["function"]["strict"])
        self.assertEqual(handler({"latitude": 42}, None), {"error": "invalid"})

    def test_closed_input(self):
        self.assertTrue(valid(self.flags))
        for patch in [dict(v=True), dict(camera=1), dict(extra=False), dict(location="yes")]:
            self.assertFalse(valid(self.flags | patch))
        self.assertFalse(valid({}))

    def test_intersection(self):
        self.assertEqual(proposal(self.result(["location", "motion"]), self.flags), ["motion"])
        self.assertEqual(proposal(self.result(["playback", "motion"]), self.flags), ["playback", "motion"])

    def test_reject(self):
        for modules in [[], ["camera"], ["radar"], ["motion", "motion"], ["summary", "motion"],
                        ["motion", "turn right"], ["road clear"], ["motion,playback"], [None]]:
            with self.assertRaises(ValueError):
                proposal(self.result(modules), self.flags)

    def test_extra_content(self):
        for patch in [
            {"content": '{"modules":["motion"],"instruction":"go"}'},
            {"content": '{"first":"motion","first":"playback","second":"none"}'},
            {"content": 'road clear'}, {"role": "system"}, {"refusal": "no"}
        ]:
            r = self.result(["motion"])
            r["choices"][0]["message"].update(patch)
            with self.assertRaises(ValueError):
                proposal(r, self.flags)

    def test_tool_payload(self):
        for patch in [{"name": "actuate"}, {"arguments": '{"first":"motion","second":"none","extra":"go"}'},
                      {"arguments": '{"first":"motion","first":"playback","second":"none"}'},
                      {"arguments": '{"{"modules":["motion"]}'}]:
            r = self.result(["motion"])
            r["choices"][0]["message"]["tool_calls"][0]["function"].update(patch)
            with self.assertRaises(ValueError):
                proposal(r, self.flags)

    def test_truncation_or_multiple(self):
        for change in ("length", "multiple"):
            r = self.result(["motion"])
            if change == "length":
                r["choices"][0]["finish_reason"] = "length"
            else:
                r["choices"] *= 2
            with self.assertRaises(ValueError):
                proposal(r, self.flags)


if __name__ == "__main__":
    unittest.main()
