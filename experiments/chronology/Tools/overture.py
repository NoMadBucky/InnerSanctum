"""Render the Milestones cue with acoustic recordings from VSCO 2 CE (CC0)."""
from functools import lru_cache
from urllib.parse import quote
from urllib.request import urlopen

import numpy as np
import soundfile as sf


PIZZ_BEAT = 1.04


def render(seconds, reveal, impact, cache, rate=48000, *, interlude=None):
    cache.mkdir(parents=True, exist_ok=True)
    base = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/440300901dfe9275fd84e0b7763af1f8443ae62e/"
    mix = np.zeros((round(seconds * rate), 2))

    @lru_cache(None)
    def sample(path):
        file = cache / path.rsplit("/", 1)[1]
        if not file.exists():
            with urlopen(base + quote(path), timeout=30) as response:
                file.write_bytes(response.read())
        audio, hz = sf.read(file, always_2d=True)
        return audio / max(.001, np.max(np.abs(audio))), hz

    def play(path, at, length, gain, semitones=0, pan=0, release=.17, destination=None):
        destination = mix if destination is None else destination
        audio, hz = sample(path)
        start = round(at * rate)
        step = hz / rate * 2 ** (semitones / 12)
        n = min(round(length * rate), len(mix)-start, int((len(audio)-1)/step))
        idx = np.arange(n)*step
        envelope = gain * np.minimum(1, np.arange(n)[::-1] / (release * rate))
        for channel, balance in enumerate([1-pan, 1+pan]):
            destination[start:start+n, channel] += envelope * balance * np.interp(
                idx, np.arange(len(audio)), audio[:, channel % audio.shape[1]])

    # Short tongued pickups, then sustained horn notes with their recorded attack.
    for at, pitch, articulation, length, gain in [
        (0, "D2", "stac", .34, .22), (.29, "A2", "stac", .37, .22),
        (.61, "C3", "sus", 1.45, .26), (reveal, "A2", "sus", .57, .20),
        (reveal+.50, "C3", "sus", .75, .24), (reveal+1.16, "F4", "sus", 1.8, .21),
    ]:
        suffix = "v1_1" if articulation == "sus" else "v2_rr1"
        play(f"Brass/F Horn/{articulation}/MOHorn_{articulation}_{pitch}_{suffix}.wav",
             at, length, gain, {"C3": 2, "F4": -11}.get(pitch, 0), -.18)

    chords = [
        (0, reveal*.5, "D2", "F2", 0),
        (reveal*.5, reveal, "A2", "E3", 0),
    ]
    if interlude:
        # Answer the spoken title in the gap before the train. Move to A
        # under the horn, then resolve back to D as the picture changes.
        begin, end = interlude
        chords.extend([(reveal, begin, "D2", "F2", 1), (begin, end, "A2", "E3", 0)])
        for at, shift, length in [(0, 4, 1.42), (1.3, 1, 1.1), (2.3, -3, 1.65)]:
            play("Brass/F Horn/sus/MOHorn_sus_C3_v1_1.wav", begin+at, length, .14,
                 semitones=shift, pan=-.18, release=.42)
        reveal = end
    chords.append((reveal, seconds-2.8, "D2", "F2", 1))
    for begin, end, bass, upper, shift in chords:
        # Rebow sustained parts and alternate pizzicato takes.
        for beat, at in enumerate(np.arange(begin, end-.18, PIZZ_BEAT)):
            play(f"Strings/Cello Section/pizzT/pizzT_{bass}_v1_RR{1+beat%2}.wav",
                 at, min(.96, end-at), .105 if beat % 2 == 0 else .075, pan=.21)
        for at in np.arange(begin, end-.18, 2.8):
            play(f"Strings/Cello Section/susvib/susvib_{upper}_v1_1.wav",
                 at, min(2.92, end-at), .12, shift, .12)
        play("Percussion/Timpani/Timpani1_Hit_v1_rr1_Sum.wav", begin, 1.65, .24)

    if impact is not None:
        play("Percussion/Anvil_Hit1_v1_Sum.wav", impact, 1.7, .29, pan=.10, release=.42)

    # Leave the final register to the horn. Give its release a stereo room tail
    # instead of playing a sustained sample right up to the last video frame.
    horn = np.zeros_like(mix)
    play("Brass/F Horn/sus/MOHorn_sus_C3_v1_1.wav", seconds-3.65, 2.6, .23,
         semitones=2, pan=-.18, release=1.25, destination=horn)
    mix += horn
    for channel, spacing in enumerate((.073, .089)):
        for bounce in range(1, 15):
            lag = round(rate*spacing*bounce)
            mix[lag:, channel] += horn[:-lag, channel] * .20 * .72**(bounce-1)
    mix *= np.minimum(1, np.arange(len(mix))[::-1] / (.12 * rate))[:, None]
    return mix
