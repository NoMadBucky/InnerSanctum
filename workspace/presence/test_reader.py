"""Fake ESPHome sockets and synthetic states. No network, settings or history."""

import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from aioesphomeapi import SensorInfo, SensorState, SwitchInfo, SwitchState, TextSensorInfo, TextSensorState

import reader


DEVICE = {"host": "192.168.0.10", "mac": "020000000001"}
MODE = "underlying_open_function_info_output_switch"


class RadarTest(unittest.TestCase):
    def setUp(self):
        self.radar = reader.Radar()
        self.update = self.radar.update
        self.reading = self.radar.reading
        self.update(MODE, False)
        self.update("standard_heartbeat", "Normal")
        self.update("standard_heartbeat", "Normal")

    def test_explicit_presence_only(self):
        for value in [None, "", "Unknown", "None", "Something", 0, 1]:
            self.update("presence_information", value)
            self.update("body_movement_parameter", 0.0)
            self.assertEqual(self.reading(), {"state": "unknown", "age": 0})
        for value in ["Nobody", False]:
            self.update("presence_information", value)
            self.assertEqual(self.reading(), {"state": "clear", "age": 0})
            self.update("body_movement_parameter", 0.0)
            self.assertEqual(self.reading()["movement"], 0)
        for value in ["Someone", True]:
            self.update("presence_information", value)
            self.assertEqual(self.reading()["state"], "present")

    def test_missing_scores_and_invalid_mode(self):
        self.update("presence_information", "Someone")
        for value in [None, "45", -1.0, 101.0, 3.5, False, float("nan"), float("inf")]:
            self.update("body_movement_parameter", value)
            self.assertEqual(self.reading(), {"state": "present", "age": 0})
        for value in [None, True]:
            self.update(MODE, value)
            self.update("motion_information", "Active")
            self.update("active_reporting_of_proximity", "Away")
            self.update("body_movement_parameter", 99.0)
            self.assertEqual(self.reading(), {"state": "present", "age": 0})

    def test_only_report_direction_while_moving(self):
        self.update("presence_information", "Someone")
        self.update("motion_information", "Active")
        self.update("body_movement_parameter", 73.0)
        for raw, expected in [("Close", "toward"), ("Away", "away"), ("None", None), ("other", None)]:
            self.update("active_reporting_of_proximity", raw)
            self.assertEqual(self.reading(), {"state": "moving", "movement": 73, "direction": expected, "age": 0})
        self.update("motion_information", "Motionless")
        self.update("body_movement_parameter", 1.0)
        self.assertEqual(self.reading(), {"state": "still", "movement": 1, "age": 0})
        self.update("presence_information", "Nobody")
        self.update("presence_information", "Someone")
        self.assertEqual(self.reading(), {"state": "present", "age": 0})

    def test_heartbeat_is_not_a_measurement(self):
        self.radar.clear("connecting")
        self.update("presence_information", "Nobody")
        self.update("heartbeat", "Equipment Normal")
        self.assertEqual(self.reading(), {"state": "connecting"})
        self.update("heartbeat", "Equipment Normal")
        self.assertEqual(self.reading(), {"state": "clear", "age": 0})
        with patch.object(reader.time, "monotonic", return_value=self.radar.beat + 24):
            self.assertEqual(self.reading(), {"state": "unavailable"})
        self.update("heartbeat", "Equipment Abnormal")
        self.assertEqual(self.reading(), {"state": "unavailable"})
        self.update("heartbeat", "Equipment Normal")
        self.update("heartbeat", "Equipment Normal")
        self.assertEqual(self.reading(), {"state": "unknown", "age": 0})


class FakeClient:
    def __init__(self):
        self.calls = []
        self.ready = asyncio.Event()
        self.info = SimpleNamespace(mac_address="02:00:00:00:00:01", uses_password=False)
        self.entities = [
            TextSensorInfo("presence_information", 1), TextSensorInfo("standard_heartbeat", 2),
            SensorInfo("body_movement_parameter", 3), SwitchInfo(MODE, 4), TextSensorInfo("product_id", 5),
        ]

    def __call__(self, host, port, **kwargs):
        self.calls.append(("create", host, port, kwargs))
        return self

    async def connect(self, *, on_stop, login, log_errors):
        self.calls.append(("connect", login, log_errors))
        self.stop = on_stop

    async def device_info(self):
        self.calls.append("identity")
        return self.info

    async def list_entities_services(self):
        self.calls.append("entities")
        return self.entities, []

    def subscribe_states(self, callback):
        self.calls.append("subscribe")
        self.emit = callback
        self.ready.set()

    async def disconnect(self, *, force):
        self.calls.append(("disconnect", force))


class SubscriptionTest(unittest.IsolatedAsyncioTestCase):
    async def test_identity_and_constrained_read_operations(self):
        client, radar = FakeClient(), reader.Radar()
        task = asyncio.create_task(reader.listen(radar, DEVICE, client))
        await asyncio.wait_for(client.ready.wait(), 1)
        send = client.emit
        send(TextSensorState(key=1, state="Someone"))
        send(SwitchState(key=4, state=False))
        send(SensorState(key=3, state=12.0))
        send(TextSensorState(key=5, state="private"))
        send(TextSensorState(key=1, device_id=55, state="Nobody"))
        send(TextSensorState(key=2, state="Normal"))
        self.assertEqual(radar.reading(), {"state": "connecting"})
        send(TextSensorState(key=2, state="Normal"))
        self.assertEqual(radar.reading(), {"state": "present", "age": 0, "movement": 12})
        self.assertNotIn("product_id", radar.values)
        send(TextSensorState(key=1, missing_state=True, state="Nobody"))
        self.assertEqual(radar.reading(), {"state": "unknown", "age": 0})
        await client.stop(False)
        await asyncio.wait_for(task, 1)
        self.assertEqual(radar.reading(), {"state": "unavailable"})
        self.assertEqual(radar.values, {})
        self.assertEqual(client.calls, [
            ("create", DEVICE["host"], 6053, {"expected_mac": DEVICE["mac"], "provide_time": False,
                                             "client_info": "Inner Sanctum", "keepalive": 3}),
            ("connect", True, False), "identity", "entities", "subscribe", ("disconnect", True),
        ])

    async def test_refuse_changed_mac_and_password(self):
        for field, value in [("uses_password", True), ("mac_address", "02:00:00:00:00:02")]:
            client, radar = FakeClient(), reader.Radar()
            setattr(client.info, field, value)
            await reader.listen(radar, DEVICE, client)
            self.assertEqual(client.calls[2:], ["identity", ("disconnect", True)])
            self.assertEqual(radar.reading(), {"state": "unavailable"})

    async def test_required_entities_must_be_unique_and_on_primary_device(self):
        for alternate in [[], [SensorInfo("presence_information", 1)],
                          [TextSensorInfo("presence_information", 1, device_id=2)],
                          [TextSensorInfo("presence_information", 2)],
                          [TextSensorInfo("presence_information", 1), TextSensorInfo("heartbeat", 32)]]:
            client, radar = FakeClient(), reader.Radar()
            client.entities[:1] = alternate
            await asyncio.wait_for(reader.listen(radar, DEVICE, client), 1)
            self.assertNotIn("subscribe", client.calls)
            self.assertEqual(client.calls[-1], ("disconnect", True))

    async def test_cancel_or_missing_heartbeat_releases_socket(self):
        for cancel in [True, False]:
            client, radar = FakeClient(), reader.Radar()
            with patch.object(reader, "HEARTBEAT_LIMIT", 0.05):
                task = asyncio.create_task(reader.listen(radar, DEVICE, client))
                await asyncio.wait_for(client.ready.wait(), 1)
                if cancel:
                    task.cancel()
                    with self.assertRaises(asyncio.CancelledError):
                        await task
                else:
                    await asyncio.wait_for(task, 1)
                self.assertEqual(client.calls[-1], ("disconnect", True))
                self.assertEqual(radar.reading(), {"state": "unavailable"})
