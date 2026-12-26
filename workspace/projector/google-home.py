"""Read or set volume on one operator-pinned Google Cast speaker or display."""

import json
import logging
import math
import re
import sys
from uuid import UUID

from zeroconf import IPVersion, Zeroconf

from device import DeviceError, cast_client, validate_host


def matches_receiver(info, host, receiver):
    if not info or info.port != 8009:
        return False
    model = info.properties.get(b"md", b"").decode("utf-8", errors="replace")
    serial = info.properties.get(b"id", b"").decode("ascii", errors="replace")
    return (serial.lower() == UUID(receiver).hex
            and set(info.parsed_addresses(IPVersion.V4Only)) == {host}
            and re.fullmatch(r"Google Home(?: Mini| Max)?|(?:Google )?Nest (?:Mini|Audio|Hub(?: Max| \(2nd gen\))?)", model, re.I))


def request(command):
    host = validate_host(command["host"])
    receiver = str(UUID(command["receiver"]))
    instance = command["instance"]
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,63}", instance):
        raise DeviceError("Invalid Google Cast service")
    action, value = command["action"], command.get("value")
    if action == "volume" and (type(value) is not int or not 0 <= value <= 100):
        return {"error": "unsupported"}
    if action == "mute" and type(value) is not bool:
        return {"error": "unsupported"}
    if action not in ("status", "volume", "mute"):
        return {"error": "unsupported"}

    service = "_googlecast._tcp.local."
    with Zeroconf(ip_version=IPVersion.V4Only) as mdns:
        info = mdns.get_service_info(service, f"{instance}.{service}", timeout=2500)
    if not matches_receiver(info, host, receiver):
        return {"error": "identity"}

    cast = cast_client(host, receiver)
    try:
        cast.wait(timeout=4)
        if not cast.status:
            return {"error": "unavailable"}
        fixed = cast.status.volume_control_type == "fixed"
        if fixed and action != "status":
            return {"error": "unsupported"}
        if action == "volume":
            cast.set_volume(value / 100, timeout=3)
        elif action == "mute":
            cast.set_volume_muted(value, timeout=3)
        level = cast.status.volume_level
        volume = round(100 * level) if isinstance(level, (float, int)) and math.isfinite(level) and 0 <= level <= 1 else None
        return {"volume": volume, "muted": cast.status.volume_muted,
                "adjustable": not fixed and volume is not None}
    finally:
        cast.disconnect(timeout=1)


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    try:
        result = request(json.load(sys.stdin))
        print(json.dumps(result, allow_nan=False))
    except DeviceError:
        print('{"error":"identity"}')
    except Exception:
        print('{"error":"unavailable"}')
