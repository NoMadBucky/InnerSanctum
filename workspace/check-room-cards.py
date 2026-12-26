# /// script
# requires-python = ">=3.12"
# dependencies = ["jinja2==3.1.6", "PyYAML==6.0.5"]
# ///
"""Render both Home Assistant examples with fictional entity states, offline."""

from pathlib import Path
import unittest

from jinja2 import StrictUndefined
from jinja2.sandbox import ImmutableSandboxedEnvironment
import yaml


def load(name):
    return yaml.safe_load(Path(__file__).with_name(name).read_text(encoding="utf-8"))


class RoomCards(unittest.TestCase):
    def setUp(self):
        self.env = ImmutableSandboxedEnvironment(undefined=StrictUndefined)
        sections = load("home-assistant-rooms.yaml")["views"][0]["sections"]
        self.native = [section["cards"][1] for section in sections]
        self.compact = load("home-assistant-mushroom.yaml")

    def test_card_boundaries(self):
        self.assertEqual(len(self.native), 2)
        for card in self.native:
            self.assertEqual(set(card), {"type", "content", "entity_id"})
            self.assertEqual(card["type"], "markdown")
            self.assertEqual(len(set(card["entity_id"])), 6)
            for entity in card["entity_id"]:
                self.assertRegex(entity, r"^(binary_sensor|sensor|switch)\.example_(elm|birch)_")
        self.assertEqual(self.compact["type"], "custom:mushroom-template-card")
        self.assertEqual(self.compact["entity_id"], self.native[0]["entity_id"])
        actions = {f"{target}{gesture}_action" for target in ("", "icon_") for gesture in ("tap", "hold", "double_tap")}
        self.assertEqual(set(self.compact) - actions,
                         {"type", "primary", "icon", "entity_id", "multiline_secondary", "color", "secondary"})
        for key in actions:
            self.assertEqual(self.compact[key], {"action": "none"})

    def test_report_states(self):
        for native in self.native:
            ids = native["entity_id"]
            compact = dict(self.compact, entity_id=ids)
            full = self.env.from_string(native["content"])
            short = self.env.from_string(compact["secondary"])
            color = self.env.from_string(compact["color"])
            for presence, health, label, token in [
                ("unavailable", "Normal", "Sensor unavailable", "amber"),
                ("Someone", "unavailable", "Sensor unavailable", "amber"),
                ("off", "unknown", "Sensor signal unconfirmed", "amber"),
                ("Nobody", "Equipment Abnormal", "Sensor signal unconfirmed", "amber"),
                ("unknown", "Normal", "Presence unknown", "amber"),
                ("", "Normal", "Presence unknown", "amber"),
                ("Nobody", "Normal", "No presence detected", "secondary-text"),
                ("off", "Equipment Normal", "No presence detected", "secondary-text"),
                ("Someone", "Normal", "Presence detected", "teal"),
                ("on", "Equipment Normal", "Presence detected", "teal"),
            ]:
                for mode, motion, direction, score in [
                    ("off", "Active", "Away", "34.0"),
                    ("off", "Active", "Close", "100"),
                    ("off", "Motionless", "Away", "1"),
                    ("off", "unknown", "Close", "0"),
                    ("off", "Active", "unknown", "unavailable"),
                    ("off", "Active", "None", "101"),
                    ("off", "Active", "Away", "0.5"),
                    ("on", "Active", "Away", "99"),
                    ("unknown", "Motionless", "Close", "1"),
                ]:
                    values = [presence, health, mode, motion, direction, score]
                    with self.subTest(entity=ids[0], values=values):
                        states = dict(zip(ids, values, strict=True)).__getitem__
                        self.assertEqual(color.render(config=compact, states=states).strip(), token)
                        standard = label == "Presence detected" and mode == "off"
                        for template, config in [(full, native), (short, compact)]:
                            text = template.render(config=config, states=states)
                            self.assertIn(label, text)
                            self.assertIn("Signal age unknown", text)
                            self.assertEqual("Moving" in text, standard and motion == "Active")
                            self.assertEqual("Still" in text, standard and motion == "Motionless")
                            for raw, word in [("Away", "Away from sensor"), ("Close", "Toward sensor")]:
                                self.assertEqual(word in text, standard and motion == "Active" and direction == raw)
                            self.assertEqual(" / 100" in text, standard and score in {"0", "1", "34.0", "100"})


if __name__ == "__main__":
    unittest.main()
