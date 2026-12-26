"""Disposable credentials and protocol doubles only. No household device calls."""

import asyncio
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import AsyncMock, Mock, call, patch

from androidtvremote2.remote import Feature, RemoteKeyCode, RemoteProtocol
from pychromecast.config import APP_MEDIA_RECEIVER
from pychromecast.controllers.media import MediaStatus

import controller
import device


RECEIVER = "abcd1234-0000-0000-0000-111111111111"
HOST = "192.168.0.10"


class Pairing(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.store = Path(folder.name) / "projector"

    async def setup_pair(self, cancel=False, store=None):
        async def start(tv):
            tv._pairing_message_protocol = Mock()

        with (patch.object(device, "check_receiver"), patch.object(device, "peer", return_value="a" * 64),
              patch.object(device.AndroidTVRemote, "async_start_pairing", start),
              patch.object(device.AndroidTVRemote, "async_finish_pairing", new_callable=AsyncMock) as finish,
              patch.object(device, "prompt", return_value="ABCDEF", side_effect=device.DeviceError if cancel else None)):
            await device.pair(HOST, RECEIVER, store or self.store)
            finish.assert_awaited_once_with("ABCDEF")

    async def test_cancel_removes_unpaired_keys(self):
        with self.assertRaises(device.DeviceError):
            await self.setup_pair(cancel=True)
        self.assertEqual(list(self.store.parent.iterdir()), [])

    async def test_homatics_has_its_own_pairing_and_cannot_replace_the_projector(self):
        await self.setup_pair()
        original = {name: (self.store / name).read_bytes() for name in device.FILES}
        dongle = self.store.parent / "homatics"
        with (patch.object(device, "HOMATICS", dongle), patch.object(device, "check_homatics") as check):
            with self.assertRaises(device.DeviceError):
                await self.setup_pair(cancel=True, store=dongle)
            self.assertFalse(dongle.exists())
            await self.setup_pair(store=dongle)
            check.assert_called_with(HOST, RECEIVER)
            self.assertEqual(device.load(dongle)["target"], "homatics")
            self.assertNotEqual((dongle / "key.pem").read_bytes(), original["key.pem"])
            with self.assertRaises(device.DeviceError):
                await self.setup_pair(store=dongle)
            device.forget(dongle)
            self.assertFalse(dongle.exists())
        self.assertEqual(original, {name: (self.store / name).read_bytes() for name in device.FILES})
        with patch.object(device, "HOMATICS", self.store), self.assertRaises(device.DeviceError):
            device.load(self.store)

    def test_homatics_checks_model_and_cast_identity_before_prompting(self):
        info = {"ssdp_udn": f"uuid:{RECEIVER}", "model_name": "Dongle Q", "manufacturer": "SEI Robotics"}
        with patch.object(device.http.client, "HTTPSConnection") as make:
            conn = make.return_value
            response = conn.getresponse.return_value
            response.status = 200
            response.read.return_value = json.dumps({"device_info": info})
            device.check_homatics(HOST, RECEIVER)
            conn.request.assert_called_once_with("GET", "/setup/eureka_info?params=device_info")
            for change in [{"model_name": "Other TV"}, {"ssdp_udn": "wrong"}, {"manufacturer": "Other"}]:
                response.read.return_value = json.dumps({"device_info": {**info, **change}})
                with self.assertRaises(device.DeviceError):
                    device.check_homatics(HOST, RECEIVER)
            self.assertEqual(conn.close.call_count, 4)

    async def test_remote_worker_uses_only_selected_store_and_never_casts_a_movie_to_homatics(self):
        tv = Mock()
        tv._transport.get_extra_info.return_value = None
        with (patch.object(device, "load", return_value={"host": HOST, "target": "homatics"}) as load,
              patch.object(device, "client", return_value=tv) as client,
              patch.object(device, "connect", new_callable=AsyncMock),
              patch.object(controller, "remote_info", return_value={}),
              patch.object(controller, "cast_request", return_value={}) as cast):
            for action in ["tour", "wakeLan", "TV_INPUT", "TV_INPUT_HDMI_1", "TV_ZOOM_MODE", "3D_MODE", "BRIGHTNESS_UP"]:
                with self.assertRaises(controller.Unavailable):
                    await controller.run({"action": action}, store=device.HOMATICS)
            client.assert_not_called()
            await controller.run({"action": "status"}, store=device.HOMATICS)
            load.assert_called_with(device.HOMATICS)
            client.assert_called_once_with(device.HOMATICS, HOST)
            cast.assert_called_once()
            tv.send_key_command.assert_not_called()
            tv.disconnect.assert_called_once()

    async def test_owner_only_setup_no_overwrite_or_code_retention(self):
        await self.setup_pair()
        self.assertEqual(device.load(self.store), {"host": HOST, "receiver": RECEIVER, "peer": "a" * 64})
        with self.assertRaises(device.DeviceError):
            await self.setup_pair()
        key = self.store / "key.pem"
        key.chmod(0o644)
        with self.assertRaises(device.DeviceError):
            device.load(self.store)
        key.chmod(0o600)
        device.forget(self.store)
        self.assertFalse(self.store.exists())

    async def test_wrong_server_cannot_receive_keys(self):
        tv = Mock(async_connect=AsyncMock())
        with patch.object(device, "peer", return_value="wrong"), self.assertRaises(device.DeviceError):
            await device.connect(tv, {"peer": "right"})
        tv.disconnect.assert_called_once()
        tv.send_key_command.assert_not_called()

    def test_device_matching(self):
        for host in ["127.0.0.1", "8.8.8.8", "169.254.1.1"]:
            with self.assertRaises(device.DeviceError):
                device.validate_host(host)
        with patch.object(device.socket, "gethostbyname_ex", return_value=("", [], [HOST, "192.168.0.1"])):
            with self.assertRaises(device.DeviceError):
                device.check_receiver(HOST, RECEIVER)


class LivingRoom(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tv = Mock(is_on=True, current_app="com.silicondust.view")
        self.tv._transport.is_closing.return_value = False
        self.tv._remote_message_protocol._active_features = Feature.KEY | Feature.APP_LINK
        self.channel = {"action": "channel", "value": "5.10", "confirm": True}
        self.movie = {"action": "movieNight", "confirm": True}

    async def test_worker_rechecks_the_pairing_before_connecting(self):
        expected = {"host": HOST, "peer": "a" * 64, "receiver": RECEIVER}
        for store in (device.STORE, device.HOMATICS):
            with (patch.object(device, "load", return_value={**expected, "peer": "b" * 64}),
                  patch.object(device, "client") as client):
                for command in [self.channel, self.movie, {"action": "launch", "value": "com.plexapp.android"}]:
                    with self.assertRaises(device.DeviceError):
                        await controller.run({**command, "paired": expected}, store=store)
                client.assert_not_called()
            with (patch.object(device, "load", return_value=expected),
                  patch.object(device, "client", return_value=self.tv),
                  patch.object(device, "connect", new_callable=AsyncMock),
                  patch.object(controller, "remote_info", return_value={}),
                  patch.object(controller.asyncio, "sleep", new_callable=AsyncMock)):
                self.tv._transport.get_extra_info.return_value = None
                with self.assertRaises(device.DeviceError):
                    await controller.run(self.movie, store=store)
                await controller.run({**self.movie, "paired": expected}, store=store)
                self.tv.send_launch_app_command.assert_called_once_with("com.plexapp.android")
                self.tv.reset_mock()

    async def test_channel_keys_require_continuous_focus_and_confirmation(self):
        with patch.object(controller.asyncio, "sleep", new_callable=AsyncMock):
            for command in [{**self.channel, "confirm": False}, {**self.channel, "value": "5;ENTER"},
                            {**self.channel, "value": "5.10\n"}, {**self.channel, "value": 5}]:
                with self.assertRaises(controller.Unavailable):
                    await controller.living_room(self.tv, command)
            for app in [None, "com.plexapp.android", "com.silicondust.view.fake"]:
                self.tv.current_app = app
                with self.assertRaises(controller.Unavailable):
                    await controller.living_room(self.tv, self.channel)
            self.tv.send_key_command.assert_not_called()
            self.tv.current_app = "com.silicondust.view"
            await controller.living_room(self.tv, self.channel)
            self.assertEqual(self.tv.send_key_command.call_args_list,
                             [call("5"), call("PERIOD"), call("1"), call("0"), call("ENTER")])
            self.tv.send_key_command.reset_mock()
            self.tv.send_key_command.side_effect = lambda _: setattr(self.tv, "current_app", "launcher")
            with self.assertRaises(controller.Unavailable):
                await controller.living_room(self.tv, self.channel)
            self.tv.send_key_command.assert_called_once_with("5")
            self.tv.send_launch_app_command.assert_not_called()

    async def test_transient_focus_and_power_changes_or_disconnection_stop_the_keys(self):
        for event in ["app", "power", "connection"]:
            self.tv.reset_mock()
            self.tv._transport.is_closing.return_value = False

            def interrupt(delay):
                if event == "connection":
                    self.tv._transport.is_closing.return_value = True
                elif event == "app":
                    callback = self.tv.add_current_app_updated_callback.call_args.args[0]
                    callback("launcher")
                    callback(self.tv.current_app)
                else:
                    callback = self.tv.add_is_on_updated_callback.call_args.args[0]
                    callback(False)
                    callback(True)

            with patch.object(controller.asyncio, "sleep", side_effect=interrupt), self.assertRaises(controller.Unavailable):
                await controller.living_room(self.tv, self.channel)
            self.tv.send_key_command.assert_called_once_with("5")
            self.tv.remove_current_app_updated_callback.assert_called_once_with(
                self.tv.add_current_app_updated_callback.call_args.args[0])
            self.tv.remove_is_on_updated_callback.assert_called_once_with(self.tv.add_is_on_updated_callback.call_args.args[0])

    async def test_pinned_protocol_encodes_subchannel_and_app_shortcuts_without_a_socket(self):
        loop = asyncio.get_running_loop()
        tv = device.client(Path("/example"), HOST)
        protocol = RemoteProtocol(loop.create_future(), loop.create_future(), tv._on_is_on_updated,
                                  tv._on_current_app_updated, tv._on_volume_info_updated, loop, True, False)
        tv._remote_message_protocol = protocol
        tv._transport = Mock()
        tv._transport.is_closing.return_value = False
        protocol.is_on = True
        self.addCleanup(protocol.close)

        def focus(delay):
            protocol.current_app = "com.silicondust.view"
            tv._on_current_app_updated(protocol.current_app)

        with patch.object(protocol, "_send_message") as send, patch.object(controller.asyncio, "sleep", side_effect=focus):
            await controller.living_room(tv, self.channel)
            self.assertEqual([RemoteKeyCode.Name(c.args[0].remote_key_inject.key_code) for c in send.call_args_list],
                             ["KEYCODE_5", "KEYCODE_PERIOD", "KEYCODE_1", "KEYCODE_0", "KEYCODE_ENTER"])
            send.reset_mock()
            await controller.living_room(tv, self.movie)
            controller.send_remote(tv, "launch", "com.silicondust.view")
            self.assertEqual([c.args[0].remote_app_link_launch_request.app_link for c in send.call_args_list],
                             ["market://launch?id=com.plexapp.android", "market://launch?id=com.silicondust.view"])

    async def test_movie_night_waits_for_power_and_never_toggles(self):
        for power in [None, False]:
            self.tv.is_on = power
            with patch.object(controller.asyncio, "sleep", new_callable=AsyncMock), self.assertRaises(controller.Unavailable):
                await controller.living_room(self.tv, self.movie)
        self.tv.send_key_command.assert_called_once_with("WAKEUP")
        self.tv.send_launch_app_command.assert_not_called()
        self.tv.send_key_command.reset_mock()
        with patch.object(controller.asyncio, "sleep", side_effect=lambda _: setattr(self.tv, "is_on", True)):
            await controller.living_room(self.tv, self.movie)
            await controller.living_room(self.tv, self.movie)
        self.tv.send_key_command.assert_called_once_with("WAKEUP")
        self.assertEqual(self.tv.send_launch_app_command.call_args_list, [call("com.plexapp.android")] * 2)
        self.tv._remote_message_protocol._active_features = Feature.KEY
        self.tv.is_on = False
        with self.assertRaises(controller.Unavailable):
            await controller.living_room(self.tv, self.movie)
        self.tv.send_key_command.assert_called_once_with("WAKEUP")


class Commands(unittest.TestCase):
    def setUp(self):
        self.tv = Mock()
        self.tv._remote_message_protocol._active_features = Feature.KEY | Feature.APP_LINK | Feature.IME
        self.cast = Mock(app_display_name="Demo", app_id="DEMO", is_idle=False)
        self.cast.status = Mock(volume_control_type="master", volume_level=0.22, volume_muted=False, session_id="private")
        self.media = self.cast.media_controller
        self.media.status = MediaStatus()
        self.media.status.update({"status": [{"mediaSessionId": 8, "supportedMediaCommands": 207,
            "media": {"duration": 23, "contentId": "private URL", "metadata": {"title": "Example"}}}]})
        self.session = controller.cast_info(self.cast)["session"]

    def send(self, action, value=None):
        controller.send_cast(self.cast, {"action": action, "session": self.session, "value": value})

    def test_negotiated_keys_apps_and_text(self):
        controller.send_remote(self.tv, "DPAD_UP", None)
        controller.send_remote(self.tv, "launch", "org.example.player")
        controller.send_remote(self.tv, "text", "search")
        self.tv.send_key_command.assert_called_once_with("DPAD_UP")
        self.tv.send_launch_app_command.assert_called_once_with("org.example.player")
        self.tv.send_text.assert_called_once_with("search")
        self.tv._remote_message_protocol._active_features = Feature.KEY
        with self.assertRaises(controller.Unavailable):
            controller.send_remote(self.tv, "text", "test")

    def test_homatics_netflix_shortcut_uses_only_a_fixed_app_link(self):
        controller.send_remote(self.tv, "launch", "com.netflix.ninja", homatics=True)
        self.tv.send_launch_app_command.assert_called_once_with("netflix://")
        for value in ["netflix://", "https://example.com", "netflix://title/99"]:
            with self.assertRaises(controller.Unavailable):
                controller.send_remote(self.tv, "launch", value, homatics=True)
        self.tv.send_launch_app_command.reset_mock()
        controller.send_remote(self.tv, "launch", "com.netflix.ninja")
        self.tv.send_launch_app_command.assert_called_once_with("com.netflix.ninja")

    def test_filtered_privacy(self):
        data = {"device_info": {"ssdp_udn": f"uuid:{RECEIVER}", "secure_pairing_enabled": False,
                                "mac_address": "private"}, "opt_in": {"stats": True, "cloud_ipc": "false"}}
        self.assertEqual(controller.privacy(data, RECEIVER),
                         {"statistics": True, "securePairing": False, "cloud": None, "ethernet": None})
        with self.assertRaises(device.DeviceError):
            controller.privacy(data, "wrong")

    def test_usage_socket_is_scoped_to_local_stream_and_filters_data(self):
        address = "192.0.2.19"
        url = f"http://{address}:12345/{'s' * 43}.mp4"
        token = hashlib.sha256(url.encode()).hexdigest()[:20]
        store = Path("/example")
        with patch.object(controller.socket, "socket") as make:
            self.assertEqual(controller.local_movie(url, "192.0.2.21", store), {})
            self.assertEqual(controller.local_movie(url + "?other", address, store), {})
            make.assert_not_called()
            client = make.return_value.__enter__.return_value
            client.makefile.return_value = io.BytesIO(b'{"sent":89,"size":60,"secret":"hidden"}')
            self.assertEqual(controller.local_movie(url, address, store),
                             {"localMovie": True, "tourUsage": {"sent": 89, "size": 60}})
            client.connect.assert_called_once_with(str(store / f"loop-{token}"))
            client.makefile.return_value = io.BytesIO(b'{"sent":-2,"size":60}')
            self.assertEqual(controller.local_movie(url, address, store), {"localMovie": True})
            client.connect.side_effect = FileNotFoundError
            self.assertEqual(controller.local_movie(url, address, store), {"localMovie": True})

    def test_cast_session_limits_and_volume(self):
        status = controller.cast_info(self.cast)
        self.assertNotIn("private", json.dumps(status))
        self.assertEqual(status["media"]["title"], "Example")
        self.send("volume", 25)
        self.cast.set_volume.assert_called_once_with(0.25, timeout=3)
        self.send("seek", 10)
        self.media.seek.assert_called_once_with(10, timeout=3)
        for action, value in [("seek", 100), ("speed", 2), ("subtitles", 1)]:
            with self.assertRaises(controller.Unavailable):
                self.send(action, value)
        self.media.status.media_session_id = 9
        with self.assertRaises(controller.Unavailable):
            self.send("pause")
        self.media.pause.assert_not_called()

    def test_idle_cast_session_is_bound_to_one_receiver(self):
        self.media.status = MediaStatus()
        self.cast.status.session_id = None
        self.cast.uuid = RECEIVER
        session = controller.cast_info(self.cast)["session"]
        self.cast.uuid = "other"
        with self.assertRaises(controller.Unavailable):
            controller.send_cast(self.cast, {"action": "volume", "value": 20, "session": session})
        self.cast.set_volume.assert_not_called()

    def test_stream_volume_targets_media_session(self):
        def sent(payload, *, inc_session_id, callback_function):
            self.assertTrue(inc_session_id)
            self.assertEqual(payload, {"type": "SET_VOLUME", "mediaSessionId": 8, "volume": {"muted": True}})
            callback_function(True, {"type": "MEDIA_STATUS"})

        self.media.send_message.side_effect = sent
        self.send("stream_mute", True)
        self.cast.set_volume_muted.assert_not_called()

    def test_tour_requires_session_then_waits_for_default_receiver_and_playback(self):
        command = {"action": "tour", "session": self.session, "tourUrl": "local movie",
                   "tourTitle": "Winter holiday", "confirm": True}
        for wrong in [{"session": "stale"}, {"confirm": False}]:
            with self.assertRaises(controller.Unavailable):
                controller.send_cast(self.cast, {**command, **wrong})
        self.cast.start_app.assert_not_called()

        def start(app_id, timeout):
            self.assertEqual(app_id, APP_MEDIA_RECEIVER)
            self.cast.app_id = app_id

        def send(payload, *, inc_session_id, callback_function):
            self.assertEqual(self.cast.app_id, APP_MEDIA_RECEIVER)
            self.assertEqual((payload["type"], payload["repeatMode"]), ("QUEUE_LOAD", "REPEAT_ALL"))
            self.assertEqual([item["media"]["contentId"] for item in payload["items"]], ["local movie"])
            self.assertEqual(payload["items"][0]["media"]["metadata"]["title"], "Winter holiday")
            self.assertTrue(inc_session_id)
            callback_function(True, {"type": "MEDIA_STATUS"})
            listener = self.media.register_status_listener.call_args.args[0]
            self.assertFalse(listener.started)
            listener.new_media_status(Mock(player_state="PLAYING", content_id="local movie"))

        self.cast.start_app.side_effect = start
        self.media.send_message_nocheck.side_effect = send
        listener = controller.send_cast(self.cast, command)
        self.assertTrue(listener.started)
        listener.new_media_status(Mock(player_state="IDLE", idle_reason="FINISHED", content_id="local movie"))
        self.assertFalse(listener.ended.is_set())
        listener.new_media_status(Mock(player_state="PLAYING", content_id="other movie"))
        self.assertTrue(listener.ended.is_set())

    def test_no_wake_without_explicit_ethernet_identity(self):
        for mac in ["01:00:00:00:00:00", "00:00:00:00:00:00", "02:00:00:00:00:00", "not an address"]:
            with self.assertRaises(device.DeviceError):
                device.validate_mac(mac)
        self.assertEqual(len(device.validate_mac("02:00:00:00:00:01")), 6)
