"""Validate the offline speech timeline without a browser or a model download."""
import json
import unittest
from scripts.sources import SOURCE


class VoiceTimelineTests(unittest.TestCase):
    def test_character_bank(self):
        folder = SOURCE / "audio"
        cues = json.loads((folder / "voices.json").read_text())
        self.assertEqual([k for k in cues if k.startswith("kid")], [f"kid{i:02}" for i in range(40)])
        self.assertEqual(len({line for _, _, line, _, _ in cues.values()}), len(cues))
        self.assertTrue({"slow", "look", "walk", "reply", "car", "bus", "courier", "metro", "doors", "shop"} <= cues.keys())
        self.assertEqual(cues["nickname"][2], "妈妈叫我小猪沾，大家都很喜欢我。")
        family = [line for _, _, line, who, _ in cues.values()
                  if who == "我" and ("妹妹" in line or "方怡" in line)]
        self.assertEqual(len(family), 10)
        self.assertTrue(any("汪方怡" in line for line in family))
        end = 0
        for key, (start, duration, line, speaker, mood) in cues.items():
            with self.subTest(key=key):
                self.assertGreater(start, end)
                self.assertGreater(duration, 0)
                self.assertTrue(line and speaker)
                if key.startswith("kid"):
                    self.assertEqual(speaker, "我")
                    self.assertTrue(mood)
                end = start + duration
        # The bank uses 40 kbit/s CBR with a short silence after the last clip.
        size = (folder / "voices.mp3").stat().st_size
        self.assertLess(size, 1_000_000)
        self.assertAlmostEqual(size / 5000, end, delta=0.75)
