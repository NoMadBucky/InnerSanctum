"""One signed-in dashboard request. A movie sender stays until playback ends."""

import asyncio
import http.client
import hashlib
import json
import logging
import os
import re
import socket
import ssl
import struct
import sys
import threading

import device


class Unavailable(Exception):
    pass


class Playback:
    """The receiver acknowledges a queue before it has opened the movie."""

    def __init__(self, url, session, looping):
        self.url = url
        self.session = session
        self.looping = looping
        self.event = threading.Event()
        self.ended = threading.Event()
        self.started = False

    def new_cast_status(self, status):
        if status.session_id != self.session:
            self.ended.set()

    def new_media_status(self, status):
        if status.content_id == self.url and status.player_state == "PLAYING":
            self.started = True
            self.event.set()
        elif self.started and (status.content_id != self.url or (
                status.player_state == "IDLE" and (not self.looping or status.idle_reason in ("CANCELLED", "ERROR", "INTERRUPTED")))):
            self.ended.set()

    def load_media_failed(self, queue_item_id, error_code):
        self.event.set()
        self.ended.set()


def traffic(sock):
    """macOS netinet/tcp.h: tcpi_txbytes and tcpi_rxbytes on our own socket."""
    try:
        info = sock.getsockopt(socket.IPPROTO_TCP, socket.TCP_CONNECTION_INFO, 112)
        sent, received = struct.unpack_from("=Q16xQ", info, 64)
        return {"sent": sent, "received": received}
    except (AttributeError, OSError, struct.error):
        return None


def label(value):
    return value[:160] if isinstance(value, str) else None


def flag(value):
    return value if isinstance(value, bool) else None


def privacy(data, receiver):
    info = data["device_info"]
    if info.get("ssdp_udn", "").removeprefix("uuid:").lower() != receiver:
        raise device.DeviceError("Unexpected Cast receiver.")
    options = data.get("opt_in", {})
    return {"ethernet": flag(data.get("net", {}).get("ethernet_connected")),
            "statistics": flag(options.get("stats")), "cloud": flag(options.get("cloud_ipc")),
            "securePairing": flag(info.get("secure_pairing_enabled"))}


def read_privacy(config, usage):
    # Local Cast metadata has a self-signed certificate. Send no credentials,
    # follow no redirects and keep only the self-reported booleans.
    conn = http.client.HTTPSConnection(config["host"], 8443, timeout=2, context=ssl._create_unverified_context())
    try:
        conn.request("GET", "/setup/eureka_info?params=device_info,opt_in,net")
        response = conn.getresponse()
        if response.status != 200:
            return None
        data = json.loads(response.read(65536))
        return privacy(data, config["receiver"])
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError, AttributeError):
        return None
    finally:
        usage["metadata"] = traffic(conn.sock)
        conn.close()


def remote_info(tv):
    info = tv.device_info or {}
    return {"maker": label(info.get("manufacturer")), "model": label(info.get("model")),
            "service": label(info.get("sw_version")), "power": tv.is_on, "app": label(tv.current_app),
            "volume": tv.volume_info, "features": device.features(tv)}


def send_remote(tv, action, value, *, homatics=False):
    if action == "launch":
        if "APP_LINK" not in device.features(tv) or not re.fullmatch(r"[a-zA-Z]\w*(?:\.[a-zA-Z]\w*)+", value):
            raise Unavailable
        # Package launches depend on Play Store support. The dongle's
        # Netflix shortcut has a documented app link. Never take a URI
        # or a title identifier from the browser.
        tv.send_launch_app_command("netflix://" if homatics and value == "com.netflix.ninja" else value)
    elif action == "text":
        if "IME" not in device.features(tv) or not 1 <= len(value) <= 256 or not value.isprintable():
            raise Unavailable
        tv.send_text(value)
    elif "KEY" in device.features(tv) and re.fullmatch("[A-Z0-9_]+", action):
        # The workspace admits only the keys in the remote's button list.
        tv.send_key_command(action)
    else:
        raise Unavailable


async def living_room(tv, command):
    """Only fixed shortcuts on the already paired connection."""
    if command.get("confirm") is not True or tv._transport.is_closing():
        raise Unavailable
    if command["action"] == "movieNight":
        if "APP_LINK" not in device.features(tv) or tv.is_on is None:
            raise Unavailable
        if not tv.is_on:
            send_remote(tv, "WAKEUP", None)
            for _ in range(20):
                await asyncio.sleep(0.2)
                if tv.is_on:
                    break
            if not tv.is_on or tv._transport.is_closing():
                raise Unavailable
        send_remote(tv, "launch", "com.plexapp.android")
        return
    number = command.get("value")
    if command["action"] != "channel" or not isinstance(number, str) or not re.fullmatch(r"[0-9]{1,5}(?:\.[0-9]{1,4})?", number):
        raise Unavailable
    # Android can report the initial foreground app just after remote_start.
    # Once focus is known, even a brief loss between two keys ends the entry.
    app = "com.silicondust.view"
    lost = False

    def foreground(value):
        nonlocal lost
        if value != app:
            lost = True

    def power(value):
        nonlocal lost
        if value is not True:
            lost = True

    tv.add_current_app_updated_callback(foreground)
    tv.add_is_on_updated_callback(power)
    try:
        if tv.is_on is True and tv.current_app == "":
            await asyncio.sleep(0.2)
        for key in [*number, "ENTER"]:
            if lost or tv.current_app != app or tv.is_on is not True or tv._transport.is_closing():
                raise Unavailable
            send_remote(tv, "PERIOD" if key == "." else key, None)
            await asyncio.sleep(0.12)
    finally:
        tv.remove_is_on_updated_callback(power)
        tv.remove_current_app_updated_callback(foreground)


def cast_info(cast):
    from pychromecast.controllers import media as commands

    receiver = cast.status
    media = cast.media_controller.status
    active = media.media_session_id is not None
    supported = []
    if receiver.volume_control_type != "fixed":
        supported.extend(["volume", "mute"])
    if cast.app_id and not cast.is_idle:
        supported.append("quit")
    tracks = []
    if active:
        supported.extend(["play", "stop"])
        for verb in ("pause", "seek", "queue_prev", "queue_next", "stream_volume", "stream_mute"):
            if getattr(media, "supports_" + verb):
                supported.append(verb)
        if media.supported_media_commands & commands.CMD_SUPPORT_PLAYBACK_RATE:
            supported.append("speed")
        if media.supported_media_commands & commands.CMD_SUPPORT_EDIT_TRACKS:
            tracks = [{"id": t["trackId"], "name": label(t.get("name") or t.get("language"))}
                      for t in (media.subtitle_tracks or []) if isinstance(t, dict) and t.get("type") == "TEXT"
                      and type(t.get("trackId")) is int][:32]
            if tracks:
                supported.append("subtitles")
    # Two idle receivers can report the same pair of empty session IDs.
    session = f"{cast.uuid}:{receiver.session_id}:{media.media_session_id}"
    return {"app": label(cast.app_display_name), "volume": round(receiver.volume_level * 100),
            "muted": receiver.volume_muted, "actions": supported, "tracks": tracks,
            "session": hashlib.sha256(session.encode()).hexdigest()[:24],
            "media": {"title": label(media.title), "artist": label(media.artist), "state": label(media.player_state),
                      "position": media.adjusted_current_time, "duration": media.duration,
                      "volume": round(media.volume_level * 100), "muted": media.volume_muted} if active else None}


def local_movie(url, address, store=device.STORE):
    """Match only this Mac's temporary movie URL. Never return it to the UI."""
    if not isinstance(url, str) or not re.fullmatch(
            rf"http://{re.escape(address)}:[0-9]{{1,5}}/[a-zA-Z0-9_-]{{43}}\.mp4", url):
        return {}
    result = {"localMovie": True}
    # A previous sender may have no usage socket. Its absence is harmless.
    token = hashlib.sha256(url.encode()).hexdigest()[:20]
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
            client.settimeout(0.3)
            client.connect(str(store / f"loop-{token}"))
            with client.makefile("rb") as reply:
                data = json.loads(reply.read(128))
        counts = {name: data[name] for name in ("sent", "size")}
        if all(type(n) is int and 0 <= n < 2**53 for n in counts.values()) and counts["size"] > 0:
            result["tourUsage"] = counts
    except (OSError, ValueError, TypeError, KeyError):
        pass
    return result


def send_cast(cast, command):
    from pychromecast.config import APP_MEDIA_RECEIVER
    from pychromecast.response_handler import WaitResponse

    action = command["action"]
    value = command.get("value")
    current = cast_info(cast)
    media = cast.media_controller
    if action in ("load", "tour"):
        if not command.get("confirm"):
            raise Unavailable
        if command.get("session") != current["session"]:
            raise Unavailable
        # Spotify also speaks the media namespace. Only send our URL to the
        # default receiver, even when another app was already playing media.
        cast.start_app(APP_MEDIA_RECEIVER, timeout=8)
        if cast.app_id != APP_MEDIA_RECEIVER:
            raise Unavailable
        response = WaitResponse(10, "load")
        playback = Playback(command.get("tourUrl") or value, cast.status.session_id, action == "tour")
        cast.register_status_listener(playback)
        media.register_status_listener(playback)
        if action == "tour":
            item = {"autoplay": True, "startTime": 0, "preloadTime": 4, "media": {
                "contentId": command["tourUrl"], "streamType": "BUFFERED", "contentType": "video/mp4",
                "metadata": {"metadataType": 1, "title": command.get("tourTitle", "SimLake · Drone lake tour")}}}
            media.send_message_nocheck({"type": "QUEUE_LOAD", "items": [item], "startIndex": 0,
                                        "repeatMode": "REPEAT_ALL"}, inc_session_id=True,
                                       callback_function=response.callback)
        else:
            cast.play_media(value, command["type"], stream_type="BUFFERED", callback_function=response.callback)
        response.wait_response()
        if (response.response or {}).get("type") != "MEDIA_STATUS":
            raise Unavailable
        playback.event.wait(10)
        if not playback.started:
            raise Unavailable
        return playback
    if action not in current["actions"] or command.get("session") != current["session"]:
        raise Unavailable
    if action == "volume":
        cast.set_volume(value / 100, timeout=3)
    elif action == "mute":
        cast.set_volume_muted(value, timeout=3)
    elif action == "quit":
        cast.quit_app(timeout=3)
    elif action in ("play", "pause", "stop", "queue_prev", "queue_next"):
        getattr(media, action)(timeout=3)
    elif action == "seek":
        if media.status.duration and value > media.status.duration:
            raise Unavailable
        media.seek(value, timeout=3)
    elif action == "speed":
        media.set_playback_rate(value, timeout=3)
    elif action == "subtitles":
        if value == -1:
            media.disable_subtitle(timeout=3)
        elif any(t["id"] == value for t in current["tracks"]):
            media.enable_subtitle(value, timeout=3)
        else:
            raise Unavailable
    elif action in ("stream_volume", "stream_mute"):
        volume = {"level": value / 100} if action == "stream_volume" else {"muted": value}
        response = WaitResponse(3, "stream volume")
        media.send_message({"type": "SET_VOLUME", "mediaSessionId": media.status.media_session_id,
                            "volume": volume}, inc_session_id=True, callback_function=response.callback)
        response.wait_response()
        if (response.response or {}).get("type") != "MEDIA_STATUS":
            raise Unavailable
    else:
        raise Unavailable


def cast_request(config, command, usage, sender=None):
    from pychromecast.config import APP_MEDIA_RECEIVER
    from pychromecast.response_handler import WaitResponse

    host = config["host"]
    if command["action"] == "tour" and command.get("tourHost") != host:
        raise Unavailable
    device.check_receiver(host, config["receiver"])
    options = read_privacy(config, usage) if command["action"] == "status" else None
    cast = device.cast_client(host, config["receiver"])
    try:
        cast.wait(timeout=3)
        if "urn:x-cast:com.google.cast.media" in cast.status.namespaces:
            cast.media_controller.block_until_active(timeout=0.75)
        if command["action"] != "status":
            playback = send_cast(cast, command)
            if playback and sender is not None:
                sender.append((cast, playback))
        info = cast_info(cast)
        if info["media"] and cast.app_id == APP_MEDIA_RECEIVER and command["action"] in ("status", "load", "tour"):
            # The library's MediaStatus omits repeatMode. Only ask the
            # already-running receiver; never launch an app to read status.
            response = WaitResponse(1, "queue mode")
            try:
                cast.media_controller.send_message_nocheck({"type": "GET_STATUS"}, callback_function=response.callback)
                response.wait_response()
                mode = response.response["status"][0].get("repeatMode")
                info["media"]["repeat"] = {"REPEAT_ALL": "Repeat all", "REPEAT_SINGLE": "Repeat one"}.get(mode)
            except Exception:
                pass
        result = {"cast": info}
        if command["action"] == "status":
            result["privacy"] = options
            if (config.get("target", "projector") == "projector" and info["media"]
                    and cast.app_id == APP_MEDIA_RECEIVER and cast.socket_client.socket):
                result.update(local_movie(cast.media_controller.status.content_id, cast.socket_client.socket.getsockname()[0]))
        return result
    finally:
        usage["cast"] = traffic(cast.socket_client.socket)
        if not sender:
            cast.disconnect(timeout=1)


async def run(command, sender=None, store=device.STORE):
    config = device.load(store)
    action = command["action"]
    # Dashboard requests carry the startup pairing over the private pipe.
    # Standalone projector clients predate this check and read their own pin.
    if "paired" in command or action in ("movieNight", "channel"):
        if command.get("paired") != {key: config[key] for key in ("host", "peer", "receiver")}:
            raise device.DeviceError("Remote pairing changed.")
    if store == device.HOMATICS and (action.startswith("TV_INPUT") or action in (
            "tour", "wakeLan", "BRIGHTNESS_DOWN", "BRIGHTNESS_UP", "TV_ZOOM_MODE", "3D_MODE")):
        raise Unavailable
    if action == "wakeLan":
        if "ethernet" not in config:
            raise Unavailable
        mac = device.validate_mac(config["ethernet"])
        # A single unicast packet to the configured address, never a LAN broadcast.
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.sendto(b"\xff" * 6 + mac * 16, (config["host"], 9))
        return {"wakeSent": True}
    tv = device.client(store, config["host"])
    usage = {}
    result = {"usage": usage, "address": config["host"]}
    try:
        await device.connect(tv, config)
        if action in ("movieNight", "channel"):
            await living_room(tv, command)
            await asyncio.sleep(0.12)
        elif action in ("text", "launch") or action.upper() == action:
            if action == "text":
                await asyncio.sleep(0.1)  # Accept the focused field's IME counters.
            send_remote(tv, action, command.get("value"), homatics=store == device.HOMATICS)
            await asyncio.sleep(0.12)  # Keys are buffered; allow a state change to arrive.
        else:
            try:
                result.update(await asyncio.to_thread(cast_request, config, command, usage, sender))
            except Exception:
                if action != "status":
                    raise
                result.update(cast=None, privacy=None)
        # The pinned library silently discards buffered keys on a closing
        # socket. Don't report a successful send if we already lost it.
        if action in ("movieNight", "channel", "launch") and tv._transport.is_closing():
            raise Unavailable
        usage["remote"] = traffic(tv._transport.get_extra_info("socket"))
        result["remote"] = remote_info(tv)
        return result
    finally:
        tv.disconnect()


if __name__ == "__main__":
    os.umask(0o077)
    logging.disable(logging.CRITICAL)
    owner = os.getppid()
    sender = []
    try:
        # Only a fixed worker argument can select the second credential set.
        # Existing standalone projector clients invoke this script without one.
        if sys.argv[1:] not in ([], ["--homatics"]):
            raise Unavailable
        store = device.HOMATICS if sys.argv[1:] else device.STORE
        result = asyncio.run(run(json.load(sys.stdin), sender, store))
        print(json.dumps(result, allow_nan=False), flush=True)
        if sender:
            cast, playback = sender[0]
            # Keep this receiver connected. Never restart it after Stop,
            # a different selection, loss of the parent, or a lost socket.
            while not playback.ended.wait(3):
                if os.getppid() != owner or not cast.socket_client.is_alive():
                    break
    except (device.DeviceError, device.InvalidAuth):
        print('{"error":"identity"}')
    except Unavailable:
        print('{"error":"unsupported"}')
    except Exception:
        print('{"error":"unavailable"}')
    finally:
        if sender:
            sender[0][0].disconnect(timeout=1)
