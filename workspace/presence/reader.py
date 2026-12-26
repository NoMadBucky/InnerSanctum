"""One short-lived ESPHome subscription per approved radar, shared by viewers."""

import asyncio
import json
import logging
import sys
import time

from aioesphomeapi import APIClient, BinarySensorInfo, SensorInfo, SwitchInfo, TextSensorInfo


# The older kits use text for presence. Newer Seeed firmware uses a binary sensor.
FIELDS = {
    "presence_information": (TextSensorInfo, BinarySensorInfo),
    "standard_heartbeat": TextSensorInfo,
    "heartbeat": TextSensorInfo,
    "body_movement_parameter": SensorInfo,
    "motion_information": TextSensorInfo,
    "active_reporting_of_proximity": TextSensorInfo,
    "underlying_open_function_info_output_switch": SwitchInfo,
}
HEARTBEAT_LIMIT = 24  # Three missed intervals on the reviewed kits.


class Radar:
    def __init__(self):
        self.clear("connecting")

    def clear(self, status):
        self.status = status
        self.beat = None
        self.values = {}

    def update(self, name, value):
        if name in ("standard_heartbeat", "heartbeat"):
            if value == "Normal" or (name == "heartbeat" and value == "Equipment Normal"):
                # ESPHome sends a cached value when the subscription opens.
                # Require a subsequent report from the radar itself.
                self.status = "connecting" if self.beat is None else "ready"
                self.beat = time.monotonic()
            else:
                self.clear("unavailable")
            return
        if name == "presence_information" and value is not True and value != "Someone":
            for field in ("active_reporting_of_proximity", "motion_information", "body_movement_parameter"):
                self.values.pop(field, None)
        if name == "motion_information" and value != "Active":
            self.values.pop("active_reporting_of_proximity", None)
        if name == "underlying_open_function_info_output_switch" and value is not False:
            for field in ("active_reporting_of_proximity", "motion_information", "body_movement_parameter"):
                self.values.pop(field, None)
        self.values[name] = value

    def reading(self):
        if self.beat is None:
            return {"state": self.status}
        age = int(time.monotonic() - self.beat)
        if age >= HEARTBEAT_LIMIT:
            return {"state": "unavailable"}
        if self.status != "ready":
            return {"state": self.status}
        presence = self.values.get("presence_information")
        clear = presence is False or presence == "Nobody"
        if not clear and presence is not True and presence != "Someone":
            return {"state": "unknown", "age": age}

        # Only standard mode reports stillness and direction. A power loss,
        # missing value or zero movement cannot establish an empty room.
        result = {"state": "clear" if clear else "present", "age": age}
        if self.values.get("underlying_open_function_info_output_switch") is False:
            motion = None if clear else self.values.get("motion_information")
            result["state"] = {"Active": "moving", "Motionless": "still"}.get(motion, result["state"])
            if motion == "Active":
                direction = self.values.get("active_reporting_of_proximity")
                result["direction"] = {"Close": "toward", "Away": "away"}.get(direction)
            score = self.values.get("body_movement_parameter")
            if isinstance(score, float) and score.is_integer() and 0 <= score <= 100 and (not clear or score == 0):
                result["movement"] = int(score)
        return result


async def listen(radar, device, client_factory=APIClient):
    mac = device["mac"]
    client = client_factory(device["host"], 6053, client_info="Inner Sanctum",
                            expected_mac=mac, keepalive=3, provide_time=False)
    stopped = asyncio.Event()

    async def disconnected(_expected):
        stopped.set()

    try:
        async with asyncio.timeout(7):
            await client.connect(on_stop=disconnected, login=True, log_errors=False)
            info = await client.device_info()
            # Legacy plaintext hellos may not carry a MAC. Check device info
            # on this same socket before requesting any states.
            if info.uses_password or info.mac_address.lower().replace(":", "") != mac:
                return
            entities, _ = await client.list_entities_services()
            fields = {}
            for entity in entities:
                name = entity.object_id
                if entity.device_id or name not in FIELDS or not isinstance(entity, FIELDS[name]):
                    continue
                if entity.key in fields or name in fields.values():
                    return
                fields[entity.key] = name
            heartbeats = {"standard_heartbeat", "heartbeat"} & set(fields.values())
            if "presence_information" not in fields.values() or len(heartbeats) != 1:
                return

            def received(state):
                if not state.device_id and state.key in fields:
                    value = None if getattr(state, "missing_state", False) else state.state
                    radar.update(fields[state.key], value)

            client.subscribe_states(received)
        # TCP can be healthy while the radar behind the Wi-Fi board is silent.
        # Discard its last reading and request fresh state on reconnection.
        started = time.monotonic()
        while not stopped.is_set():
            remaining = HEARTBEAT_LIMIT - (time.monotonic() - (radar.beat or started))
            if remaining <= 0:
                return
            try:
                await asyncio.wait_for(stopped.wait(), remaining)
            except TimeoutError:
                pass
    finally:
        radar.clear("unavailable")
        await client.disconnect(force=True)


async def monitor(radar, device):
    while True:
        try:
            await listen(radar, device)
        except Exception:
            # No device messages, addresses or household states in logs.
            radar.clear("unavailable")
        await asyncio.sleep(5)


async def main():
    # Bindings arrive on a private pipe, never in command arguments. The Mac
    # closes it when the last viewer leaves or the dashboard exits.
    devices = json.loads(sys.stdin.buffer.readline(1024))
    radars = [Radar() for _ in devices]
    loop = asyncio.get_running_loop()
    stopped = asyncio.Event()
    def stop():
        loop.remove_reader(sys.stdin)
        stopped.set()

    loop.add_reader(sys.stdin, stop)
    tasks = [asyncio.create_task(monitor(r, device)) for r, device in zip(radars, devices)]
    try:
        while not stopped.is_set():
            print(json.dumps([r.reading() for r in radars], allow_nan=False), flush=True)
            try:
                await asyncio.wait_for(stopped.wait(), 1)
            except TimeoutError:
                pass
    finally:
        loop.remove_reader(sys.stdin)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    asyncio.run(main())
