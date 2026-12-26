# /// script
# requires-python = ">=3.14.2,<3.15"
# dependencies = ["homeassistant==2026.12.3"]
# ///
"""Exercise the blueprint in a temporary, in-memory Home Assistant core.

Run with `uv run --no-project workspace/check-movie-night.py`. No server,
device integration, discovery, credential store or real configuration.
"""

import asyncio
import logging
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
from unittest.mock import patch

from homeassistant import bootstrap, config_entries, core, loader
from homeassistant.components.automation.config import async_validate_config_item
from homeassistant.helpers import script, trigger

PLAYER = "media_player.plex_sample"
LAMP = "light.sample"
ARMED = "input_boolean.movie_night"
MOVIE = {"media_content_type": "movie", "media_content_id": 123}
FINAL = "plexex_final_credits_started"


async def exercise(hass, credits):
    inputs = {"player": PLAYER, "lamp": LAMP, "armed": ARMED}
    if credits:
        inputs["final_credits"] = True
    instance = {"alias": "Test", "use_blueprint": {"path": "example/movie.yaml", "input": inputs}}
    config = await async_validate_config_item(hass, "automation", instance)
    assert config["trace"]["stored_traces"] == 0
    automation = script.Script(
        hass, config["actions"], "Test", "automation", variables=config["variables"],
        script_mode=config["mode"], max_exceeded=config["max_exceeded"],
    )
    calls = []
    steps = asyncio.Queue()
    tasks = []
    listen = trigger.async_initialize_triggers

    async def ready(*args, **kwargs):
        # Wait for the real HA subscriptions before sending the next event.
        remove = await listen(*args, **kwargs)
        steps.put_nowait("listening")
        return remove

    async def start(variables, context=None):
        task = asyncio.create_task(automation.async_run(variables, context or core.Context()))
        tasks.append(task)
        task.add_done_callback(lambda result: steps.put_nowait(result))

    async def step(expected, levels):
        result = await asyncio.wait_for(steps.get(), 3)
        if isinstance(result, asyncio.Task):
            result.result()
            result = "done"
        assert result == expected, (result, expected)
        assert calls == levels, (calls, levels)
        calls.clear()

    def player(state, metadata=MOVIE, entity=PLAYER):
        hass.states.async_set(entity, state, metadata)

    def light(level, *, context=None, **attrs):
        hass.states.async_set(LAMP, "on" if level else "off",
                              {"color_mode": "brightness", "brightness": level, **attrs}, context=context)

    def final(entity=PLAYER, movie=123):
        hass.bus.async_fire(FINAL, {"player_id": entity, "rating_key": movie})

    def report(level):
        attrs = dict(hass.states.get(LAMP).attributes)
        attrs.pop("brightness")
        light(level, **attrs)

    acknowledge = report

    async def turn_on(call):
        assert call.data["entity_id"] == [LAMP] and set(call.data) == {"entity_id", "brightness"}, call.data
        level = call.data["brightness"]
        calls.append(level)
        acknowledge(level)

    hass.services.async_register("light", "turn_on", turn_on)
    player("idle", {})
    light(185)
    hass.states.async_set(ARMED, "off")
    remove = await listen(hass, config["triggers"], start, "automation", "Test", logging.log)
    try:
        with patch.object(trigger, "async_initialize_triggers", ready):
            player("playing")
            await step("done", [])
            # A change just after playback starts, before the trigger's
            # action task runs, must not arm the already playing movie.
            player("idle", {})
            player("playing")
            hass.states.async_set(ARMED, "on")
            await step("done", [])
            player("idle", {})
            player("playing")
            light(155)
            await step("done", [])
            player("idle", {})
            player("playing")
            player("playing", {**MOVIE, "media_content_id": 456})
            await step("done", [])
            await automation.async_run({}, core.Context())  # Run actions without a player event
            player("playing", entity="media_player.somewhere_else")
            for meta in [{}, {**MOVIE, "media_content_type": "music"}, {"media_content_type": "movie"}]:
                player("idle", {})
                player("playing", meta)
                await step("done", [])
            for invalid in [None, "unknown", "", " ", 0, False, -1, 1.5]:
                player("idle", {})
                player("playing", {**MOVIE, "media_content_id": invalid})
                await step("done", [])
            for level, mode in [(0, None), (185, None), (185, "onoff"), (185, "unknown"),
                                (256, "brightness"), (True, "brightness"), ("invalid", "rgb")]:
                light(level, color_mode=mode)
                player("idle", {})
                player("playing")
                await step("done", [])

            light(185, color_mode="rgb", rgb_color=(255, 170, 128), effect="Solid")
            # Some Plex clients exist only during a session. Explicitly
            # arming while the player is absent should allow the first play.
            hass.states.async_set(ARMED, "off")
            player("unavailable", {})
            hass.states.async_set(ARMED, "on")
            player("playing", {**MOVIE, "media_content_id": "123"})
            await step("listening", [31])
            player("paused")
            await step("listening", [89])
            player("playing")
            await step("listening", [31])
            final("media_player.somewhere_else")
            final(movie=456)
            await step("listening", [])
            final()
            await step("done" if credits else "listening", [185] if credits else [])
            player("idle", {})
            if not credits:
                await step("done", [185])

            # The original brightness is a cap, including at pause.
            light(19)
            player("playing")
            await step("listening", [])
            player("paused")
            await step("listening", [])
            player("idle", {})
            await step("done", [])

            light(46)
            player("playing")
            await step("listening", [31])
            player("paused")
            await step("listening", [46])
            player("playing")
            await step("listening", [31])
            player("playing", {**MOVIE, "media_content_id": 456})
            await step("done", [46])

            # A light may round the requested level by one. A marker from
            # another movie must not repeat the previous brightness command.
            def rounded(level):
                light(level - 1)

            player("idle", {})
            light(185)
            acknowledge = rounded
            player("playing")
            await step("listening", [31])
            final(movie=456)
            await step("listening", [])
            acknowledge = report
            player("unavailable", {})
            await step("done", [185])
            player("playing")
            await step("done", [])

            # An interruption or an idle report that still carries the
            # movie is not a new viewing session after a manual override.
            player("idle", {})
            player("playing")
            await step("listening", [31])
            light(112)
            await step("done", [])
            player("unavailable", {})
            player("playing")
            await step("done", [])
            player("idle", MOVIE)
            player("playing")
            await step("done", [])
            assert hass.states.get(LAMP).attributes["brightness"] == 112

            # Even if a lamp returns to the expected brightness before the
            # service completes, an off/on cycle ends the automation's turn.
            def power_cycle(level):
                light(0)
                light(level)

            def toggle_helper(level):
                hass.states.async_set(ARMED, "off")
                light(level)
                hass.states.async_set(ARMED, "on")

            for acknowledge in [power_cycle, toggle_helper, lambda level: light(str(level)),
                                lambda level: light(level, color_mode="onoff"),
                                lambda level: light(level, color_mode="rgb"),
                                lambda level: light(level, effect="Manual"),
                                lambda level: light(level, context=core.Context(user_id="manual")),
                                lambda level: light(level + 10), lambda level: light(0)]:
                player("idle", {})
                light(185)
                player("playing")
                await step("done", [31])
                player("paused")
                player("idle", {})
                await hass.async_block_till_done()
                assert not calls and steps.empty()
            for mode, field, initial, changed in [
                ("rgb", "rgb_color", (255, 170, 128), (128, 170, 255)),
                ("color_temp", "color_temp_kelvin", 2700, 3500),
            ]:
                def acknowledge(level):
                    light(level, color_mode=mode, **{field: changed})

                player("idle", {})
                light(185, color_mode=mode, **{field: initial})
                player("playing")
                await step("done", [31])
            acknowledge = report

            for override in [lambda: light(73), lambda: light(31, effect="manual"),
                             lambda: light(0), lambda: hass.states.async_set(ARMED, "off")]:
                player("idle", {})
                light(185)
                hass.states.async_set(ARMED, "on")
                player("playing")
                await step("listening", [31])
                override()
                await step("done", [])
                player("paused")
                player("playing")
                final()
                player("idle", {})
                await hass.async_block_till_done()
                assert not calls and steps.empty()

            # Accelerate only the two blueprint deadlines. Home Assistant
            # still registers the real waits and handles their expiration.
            later = hass.loop.call_later
            deadlines = []

            def expire(delay, callback, *args, **kwargs):
                if delay in (5, 6 * 3600):
                    deadlines.append(delay)
                    delay = 0
                return later(delay, callback, *args, **kwargs)

            def no_readback(level):
                pass

            with patch.object(hass.loop, "call_later", expire):
                hass.states.async_set(ARMED, "on")
                light(185)
                acknowledge = no_readback
                player("playing")
                await step("done", [31])
                assert deadlines == [5]
                player("idle", {})
                acknowledge = report
                player("playing")
                await step("listening", [31])
                await step("done", [185])
                assert deadlines == [5, 6 * 3600]
    finally:
        remove()
        await automation.async_stop()
        await asyncio.gather(*tasks, return_exceptions=True)  # step() checks each result; preserve its failure on teardown.
        hass.services.async_remove("light", "turn_on")


async def main():
    with TemporaryDirectory() as directory:
        path = Path(directory) / "blueprints/automation/example/movie.yaml"
        path.parent.mkdir(parents=True)
        copyfile(Path(__file__).with_name("home-assistant-movie-night.yaml"), path)
        hass = core.HomeAssistant(directory)
        loader.async_setup(hass)
        hass.config.skip_pip = True
        hass.config_entries = config_entries.ConfigEntries(hass, {})
        try:
            assert await bootstrap.async_load_base_functionality(hass)
            for credits in (False, True):
                await exercise(hass, credits)
        finally:
            await hass.async_stop(force=True)
    print("Movie Night passed with simulated Plex, PlexEx and light events.")


if __name__ == "__main__":
    asyncio.run(main())
