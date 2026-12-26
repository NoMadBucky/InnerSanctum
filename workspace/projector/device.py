"""Local setup for the Home projector and Homatics. Never accept a target from the web."""

import argparse
import asyncio
import hashlib
import http.client
import ipaddress
import json
import logging
import os
from pathlib import Path
import re
import socket
import ssl
import stat
import subprocess
import sys
import tempfile
from uuid import UUID

from androidtvremote2 import AndroidTVRemote, InvalidAuth
from androidtvremote2.remote import Feature


STORE = Path.home() / "Library/Application Support/Inner Sanctum Projector"
HOMATICS = STORE.with_name("Inner Sanctum Homatics")
FILES = ("device.json", "client.pem", "key.pem")
LAN = tuple(map(ipaddress.ip_network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")))


class DeviceError(Exception):
    """Only fixed messages may cross the CLI boundary."""


def validate_host(host):
    address = ipaddress.IPv4Address(host)
    if not any(address in network for network in LAN):
        raise DeviceError("Expected the device's private IPv4 address.")
    return str(address)


def check_receiver(host, receiver):
    # Both services were found on the same device. A DHCP change must not
    # redirect commands to another receiver or a similarly named TV.
    addresses = set(socket.gethostbyname_ex(f"{UUID(receiver)}.local.")[2])
    if addresses != {validate_host(host)}:
        raise DeviceError("The Cast receiver no longer matches the configured address.")


def check_homatics(host, receiver):
    # Recheck the discovery result before asking for an on-screen code. Cast
    # identification is self-reported; the code and pinned Remote certificate
    # authenticate the device. No credentials go to the Cast setup interface.
    conn = http.client.HTTPSConnection(host, 8443, timeout=3, context=ssl._create_unverified_context())
    try:
        conn.request("GET", "/setup/eureka_info?params=device_info")
        response = conn.getresponse()
        if response.status == 200:
            info = json.loads(response.read(65536))["device_info"]
            if (info.get("ssdp_udn", "").removeprefix("uuid:").lower() == receiver
                    and info.get("model_name") == "Dongle Q" and info.get("manufacturer") == "SEI Robotics"):
                return
        raise DeviceError("Expected the Homatics Dongle Q. Check both Bonjour records.")
    finally:
        conn.close()


def cast_client(host, receiver):
    from pychromecast import Chromecast
    from pychromecast.models import CastInfo, HostServiceInfo

    target = CastInfo({HostServiceInfo(host, 8009)}, UUID(receiver), None, None,
                      host, 8009, "cast", None)
    return Chromecast(target, tries=1, timeout=3, retry_wait=0.2)


def load(store=STORE):
    directory = store.lstat()
    if not stat.S_ISDIR(directory.st_mode) or directory.st_uid != os.getuid() or directory.st_mode & 0o077:
        raise DeviceError("Check the private remote directory.")
    for name in FILES:
        info = (store / name).lstat()
        if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_uid != os.getuid()
                or info.st_mode & 0o077 or info.st_size > 8192):
            raise DeviceError("Check the private remote files.")
    config = json.loads((store / "device.json").read_text())
    validate_host(config["host"])
    UUID(config["receiver"])
    expected = "homatics" if store == HOMATICS else "projector"
    if config.get("target", "projector") != expected or not re.fullmatch(r"[a-f0-9]{64}", config["peer"]):
        raise DeviceError("Invalid remote identity.")
    if "ethernet" in config:
        validate_mac(config["ethernet"])
    return config


def validate_mac(value):
    if not re.fullmatch(r"(?:[0-9a-f]{2}:){5}[0-9a-f]{2}", value):
        raise DeviceError("Use the Ethernet MAC shown in the projector settings.")
    raw = bytes.fromhex(value.replace(":", ""))
    if raw[0] & 1 or not any(raw[1:]):
        raise DeviceError("No usable Ethernet address supplied.")
    return raw


def configure_wake(store=STORE):
    config = load(store)
    value = input("Projector Ethernet MAC (blank to disable Wake-on-LAN): ").strip().lower()
    if value:
        validate_mac(value)
        config["ethernet"] = value
    else:
        config.pop("ethernet", None)
    with tempfile.NamedTemporaryFile(dir=store, mode="w", delete=False) as output:
        json.dump(config, output)
    os.replace(output.name, store / "device.json")


def client(store, host):
    return AndroidTVRemote("Inner Sanctum", str(store / "client.pem"), str(store / "key.pem"), host)


def peer(transport):
    # androidtvremote2 authenticates the client. Pin the TV certificate
    # from the code-confirmed pairing session before allowing remote keys.
    return hashlib.sha256(transport.get_extra_info("ssl_object").getpeercert(True)).hexdigest()


async def connect(tv, config):
    await asyncio.wait_for(tv.async_connect(), 4)
    if peer(tv._transport) != config["peer"]:
        tv.disconnect()
        raise DeviceError("The Android TV identity changed. Verify the device before pairing again.")


def features(tv):
    # Negotiated flags and TLS transport are internal to the pinned library.
    active = tv._remote_message_protocol._active_features
    return [flag.name for flag in (Feature.KEY, Feature.IME, Feature.POWER, Feature.VOLUME, Feature.APP_LINK)
            if flag in active]


def prompt(store):
    name = "Homatics Dongle Q" if store == HOMATICS else "Home projector"
    script = '''
    activate
    set answer to display dialog "Enter the six characters shown for Inner Sanctum on the DEVICE." with title "Inner Sanctum · Pair DEVICE" default answer "" with hidden answer buttons {"Cancel", "Pair"} default button "Pair" cancel button "Cancel" giving up after 120
    if gave up of answer then return ""
    return text returned of answer
    '''.replace("DEVICE", name)
    result = subprocess.run(["/usr/bin/osascript", "-e", script], capture_output=True, text=True, timeout=130)
    code = result.stdout.strip().upper()
    if result.returncode or not re.fullmatch(r"[0-9A-F]{6}", code):
        raise DeviceError("Pairing cancelled, timed out or no valid six-character code entered.")
    return code


async def pair(host, receiver, store=STORE):
    if os.path.lexists(store):
        raise DeviceError("Remote files already exist. Check status before replacing any pairing.")
    check_receiver(host, receiver)
    if store == HOMATICS:
        check_homatics(host, receiver)
    with tempfile.TemporaryDirectory(dir=store.parent, prefix=".remote-") as stage:
        folder = Path(stage)
        tv = client(folder, host)
        try:
            await tv.async_generate_cert_if_missing()
            for name in ("client.pem", "key.pem"):
                (folder / name).chmod(0o600)
            await asyncio.wait_for(tv.async_start_pairing(), 12)
            config = {"host": host, "receiver": receiver, "peer": peer(tv._pairing_message_protocol.transport)}
            if store == HOMATICS:
                config["target"] = "homatics"
            code = await asyncio.to_thread(prompt, store)
            await asyncio.wait_for(tv.async_finish_pairing(code), 12)
            with (folder / "device.json").open("x") as file:
                json.dump(config, file)
            (folder / "device.json").chmod(0o600)
            folder.rename(store)
        finally:
            tv.disconnect()
    print("Pairing accepted. Checking a new connection.", flush=True)


async def verify(store=STORE):
    config = load(store)
    tv = client(store, config["host"])
    try:
        await connect(tv, config)
        # Do not print viewing activity, addresses, identifiers or credentials.
        print(json.dumps({"connected": True, "features": features(tv),
                          "volumeReported": tv.volume_info is not None, "appReported": bool(tv.current_app)}))
    finally:
        tv.disconnect()


def forget(store=STORE):
    load(store)
    for name in FILES:
        (store / name).unlink()
    store.rmdir()
    print("Local pairing removed. Revoke Inner Sanctum on the TV too if that option is available.")


def main():
    os.umask(0o077)
    logging.disable(logging.CRITICAL)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--homatics", action="store_true", help="Use the separate Homatics Dongle Q pairing")
    commands = parser.add_subparsers(dest="action", required=True)
    setup = commands.add_parser("pair")
    setup.add_argument("host")
    setup.add_argument("receiver", help="Cast UUID from the receiver's .local hostname")
    commands.add_parser("verify")
    commands.add_parser("forget")
    commands.add_parser("configure-wake")
    args = parser.parse_args()
    store = HOMATICS if args.homatics else STORE
    name = "Homatics" if args.homatics else "Projector"
    try:
        if args.action == "forget":
            forget(store)
            return
        if args.action == "configure-wake":
            if args.homatics:
                raise DeviceError("Ethernet wake is only available for the projector.")
            configure_wake()
            return
        if args.action == "pair":
            asyncio.run(pair(validate_host(args.host), str(UUID(args.receiver)), store))
        asyncio.run(verify(store))
    except DeviceError as error:
        sys.exit(str(error))
    except InvalidAuth:
        sys.exit(f"Android TV rejected the code or credential. Check the {name}.")
    except FileNotFoundError:
        sys.exit(f"{name} setup is missing or incomplete.")
    except Exception as error:
        sys.exit(f"{name} {args.action} failed ({type(error).__name__}). Check the Mac and the device.")


if __name__ == "__main__":
    main()
