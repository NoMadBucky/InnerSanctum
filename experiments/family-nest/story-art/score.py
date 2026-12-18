"""Render the four synchronized parts of Morning Song, 16 bars at 72 BPM."""

from pathlib import Path
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt

rate = 44100
beat = 60 / 72
length = round(rate * beat * 64)
mix = np.zeros((length, 2))
rng = np.random.default_rng(26)


def rolloff(x, hz, kind="lowpass"):
    return sosfilt(butter(2, hz, fs=rate, output="sos", btype=kind), x, axis=0)


def add(note, position, gain, pan=0):
    # Wrap the tails of the last bar into the first bar instead of cutting them.
    left = round(beat * rate * position) % length
    audio = gain * note[:, None] * np.sqrt([1 - pan, 1 + pan])
    n = min(length - left, len(note))
    mix[left:left+n] += audio[:n]
    mix[:len(note)-n] += audio[n:]


def key(at, pitch, duration, level, pan, instrument="felt"):
    t = np.arange(round((duration * beat + 1.35) * rate)) / rate
    f = 440 * 2 ** ((pitch - 69 + rng.normal(0, .022)) / 12)
    phase = 2 * np.pi * f * t + .083 * np.sin(2 * np.pi * 2.78 * t)
    release = np.exp(-5 * np.maximum(t - duration * beat, 0))
    if instrument == "bass":
        wave = np.sin(phase) + .24 * np.sin(2 * phase) + .12 * np.sin(3 * phase)
        env = (1 - np.exp(-58 * t)) * np.exp(-1.67 * t)
    elif instrument == "bell":
        wave = np.sin(phase + .19 * np.sin(phase * 2.004) * np.exp(-4 * t))
        wave += .09 * np.sin(phase * 3.98) * np.exp(-6 * t)
        env = (1 - np.exp(-94 * t)) * np.exp(-2.26 * t)
    elif instrument in ("reed", "flute", "cello"):
        # A slow breath and a hint of vibrato, growing into the sustained note.
        phase += .132 * np.sin(t * 2 * np.pi * 4.83) * np.minimum(t * 3, 1)
        wave = np.sin(phase)
        if instrument == "reed":
            wave += .19 * np.sin(3*phase) + .054 * np.sin(5*phase)
        elif instrument == "flute":
            wave += .104 * np.sin(2*phase) + .021 * np.sin(3*phase)
            wave += .023 * rolloff(rng.standard_normal(len(t)), [760, 3300], "bandpass")
        else:
            for harmonic in range(2, 8):
                wave += .85 * np.sin(phase*harmonic) / harmonic
        env = (1 - np.exp(-14*t)) * np.exp(-.68*t)
        release *= np.exp(-3.5 * np.maximum(t - duration * beat, 0))
    elif instrument in ("pluck", "marimba", "guitar"):
        wood = instrument == "marimba"
        wave = np.sin(phase) + .31*np.sin(phase*(4.013 if wood else 2.002))*np.exp(-6*t)
        wave += .13*np.sin(phase*(9.23 if wood else 3.01))*np.exp(-9*t)
        env = (1 - np.exp(-226*t)) * np.exp(-(2.7 if instrument == "guitar" else 5.6)*t)
    else:
        wave = .61 * np.sin(phase + .31 * np.sin(phase * 2.001) * np.exp(-3.5 * t))
        wave += .35 * np.sin(phase * 1.003) + .17 * np.sin(phase * 2.0007)
        wave += .085 * np.sin(phase * 3.006) * np.exp(-2 * t)
        env = (1 - np.exp(-79 * t)) * np.exp(-1.23 * t)
    add(env * wave * release, at, level, pan)


# A descending inner voice, with a little three-note call the children echo.
changes = [
    (38, (53, 57, 60, 64)), (43, (53, 57, 59, 64)),
    (36, (52, 55, 59, 62)), (45, (52, 55, 60, 64)),
    (41, (52, 57, 60, 67)), (40, (50, 55, 59, 62)),
    (38, (53, 57, 60, 64)), (43, (53, 57, 60, 62)),
    (36, (52, 55, 59, 64)), (35, (50, 55, 57, 62)),
    (33, (52, 55, 60, 64)), (36, (52, 55, 58, 62)),
    (41, (52, 57, 60, 67)), (40, (52, 55, 59, 62)),
    (38, (53, 57, 60, 64)), (43, (53, 55, 59, 62)),
]
calls = [
    [(1, 69), (1.57, 72), (2.56, 76)], [(1, 74), (2.57, 71)],
    [(0, 67), (1.56, 64), (2.56, 62)], [(1.54, 60)],
    [(0, 69), (.57, 72), (1.56, 76)], [(.57, 74), (2.6, 67)],
    [(.02, 65), (1.02, 64), (1.54, 60)], [(1.57, 62), (2.58, 59)],
]
for bar, (root, chord) in enumerate(changes):
    at = 4 * bar
    for i, note in enumerate(chord):
        key(at + i * .025, note, 2.35, .117 - .008 * i, -.37 + .2 * i)
        if i and bar % 4 != 3:
            key(at + 2.55 + i * .022, note + (12 if i == 1 else 0), .99, .057, .1 * i)
    key(at + .04, root, 2.23, .24, 0, "bass")
    key(at + 2.59, root + (7 if bar % 2 else 12), .77, .124, -.04, "bass")
    # One phrase shared between the blue bird's reed and the coral bird's flute.
    for i, (when, note) in enumerate(calls[bar % 8]):
        reply = (bar + (i == 2)) % 2
        key(at+when, note, .77 if i == 0 else 1.14, .089, .26 if reply else -.26,
            "flute" if reply else "reed")

# Tape echo and short room reflections on the melodic instruments.
for delay, level in [(.042, .063), (.091, .092), (.154, .059), (.302, .03), (.625, .075)]:
    mix += level * np.roll(mix[:, ::-1], round(delay * rate), axis=0)

for bar in range(16):
    light = .62 if bar < 2 or 8 <= bar < 10 else 1
    for when in ([0, 2.56] if bar % 2 else [0, 1.76, 2.54]):
        t = np.arange(19600) / rate
        kick = np.sin(2 * np.pi * (52 * t + 1.5 * (1 - np.exp(-46 * t))))
        add(kick * (1 - np.exp(-300 * t)) * np.exp(-12 * t), 4 * bar + when, .29 * light)
    for when in (1.04, 3.04):
        t = np.arange(13000) / rate
        brush = rolloff(rng.standard_normal(len(t)), [780, 4800], "bandpass")
        tap = .37 * np.sin(2 * np.pi * t * 193) * np.exp(-22 * t)
        add((tap + brush) * (1 - np.exp(-250*t)) * np.exp(-17*t), 4*bar + when, .128*light, -.12)
    for i in range(8):
        t = np.arange(7400) / rate
        hat = rolloff(rng.standard_normal(len(t)), [5800, 9500], "bandpass")
        add(hat * np.exp(-37*t), 4*bar + i/2 + .056*(i % 2) + rng.uniform(-.016, .016),
            (.042 if i % 2 else .025) * light, .29)

mix += rolloff(rng.standard_normal(mix.shape), 7000) * .0021
for _ in range(340):
    t = np.arange(400) / rate
    add(rng.standard_normal(len(t)) * np.exp(-810*t), rng.uniform(0, 64),
        rng.uniform(.001, .024), rng.uniform(-.82, .82))
parts = {"morning-song": rolloff(np.tanh(1.56 * mix), 9100)}
for group in ("fledglings", "partners", "grandchildren"):
    mix = np.zeros_like(mix)
    for bar, (root, chord) in enumerate(changes):
        at = 4 * bar
        phrase = calls[bar % 8]
        if group == "fledglings":
            # A quick pizzicato answer on the left, a wooden echo on the right.
            for i, (_, note) in enumerate(phrase):
                key(at + .51 + i*.51, note-12, .49, .144, -.53, "pluck")
            for i, note in enumerate((phrase[-1][1], phrase[0][1])):
                key(at + 2.61 + i*.49, note, .41, .109, .54, "marimba")
        elif group == "partners":
            key(at+.09, chord[0], 2.66, .059, -.38, "cello")
            for i, note in enumerate(chord[1:]):
                key(at+1.61+i*.51, note, .96, .081, .43, "guitar")
        else:
            # The third chick completes its siblings' little rising call.
            for i, pan in enumerate((-.44, .39, .05)):
                note = phrase[min(i, len(phrase)-1)][1] if i < 2 else chord[-1]+12
                key(at + (.13, 1.56, 2.58)[i], note + (12 if i < 2 else 0), .71, .044, pan, "bell")
    for delay, level in [(.078, .12), (.16, .093), (.613, .13)]:
        mix += level*np.roll(mix[:, ::-1], round(delay*rate), axis=0)
    parts[group] = rolloff(mix, 9100)

# Leave headroom even with all the families singing at once.
gain = .85 / max(np.abs(sum(parts.values())).max(), np.abs(parts["morning-song"]).max())
for name, part in parts.items():
    output = Path(__file__).resolve().parents[1] / f"site/assets/{name}.mp3"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(rate),
                    "-ac", "2", "-i", "-", "-metadata", "title=Morning Song · " + name, "-metadata",
                    "artist=Family Nest", "-c:a", "libmp3lame", "-q:a", "4", str(output)],
                   input=(gain*part).astype("<f4").tobytes(), check=True)
