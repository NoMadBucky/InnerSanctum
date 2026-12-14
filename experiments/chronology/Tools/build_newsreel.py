"""Render the film plate and sound mix. The app composites live type and gameplay.

python3 Tools/build_newsreel.py DIRECTORY_WITH_ORIGINALS (see README)
"""
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import cv2
from kokoro_onnx import Kokoro
import numpy as np
import soundfile as sf

from hourglass import HourglassShot
from overture import render

root = Path(__file__).resolve().parents[1]
sources = Path(sys.argv[1]).resolve()
output = root / "Chronology/HowToPlay.mp4"
duration, fps, rate = 61, 30, 48000
size = 1440
# Keep in sync with StartupNewsreel. These timings leave the announcer room
# to breathe, particularly on the names and the two sides of the interval.
opening = [
    (0.62, "Blonien Productions presents.", 1.14),
    (4.05, "Milestones.", 1.06),
    (5.29, "A snap history game.", 1.15),
]
lesson = [
    (0.70, "How to play Milestones.", 1.05),
    (3.22, "Open Collections and choose a pack.", 1.09),
    (6.25, "Or tap Combine. Pick two or more packs to play together.", 1.12),
    (11.20, "In Standard, you get ten guesses.", 1.06),
    (14.55, "In Long Play, keep going until your third miss, or the last card.", 1.1),
    (20.08, "Start a new game. Your first card is dated. Draw another.", 1.12),
    (25.50, "Apollo Eleven lands on the Moon.", 1.04),
    (28.40, "Slide the timeline. Only the year counts.", 1.12),
    (31.72, "The Moon landing fits between the first flight and the fall of the Berlin Wall.", 1.15),
    (36.50, "Tap Place Here.", 1.08),
    (38.30, "Nineteen sixty-nine. One point!", 1.06),
    (41.33, "Draw the next card. Here's Sputnik.", 1.07),
    (44.61, "This time, a miss.", 1.04),
    (47.03, "Watch it return to the right spot. It won't join your timeline.", 1.13),
    (52.18, "Tap any dated card to learn more.", 1.07),
    (55.70, "At the end, see your results. Make the top five, and add your initials.", 1.18),
]


def narration(script, seconds):
    narrator = Kokoro(str(sources / "kokoro-v1.0.int8.onnx"), str(sources / "voices-v1.0.bin"))
    audio = np.zeros(seconds * rate)
    for i, (start, text, speed) in enumerate(script):
        # BLAH-nee-in; pre-ZENTS (verb).
        phones = ("blˈɑːniːɪn pɹədˈʌkʃənz pɹɪzˈɛnts:" if text.startswith("Blonien")
                  else narrator.tokenizer.phonemize(text, "en-gb"))
        samples, hz = narrator.create(phones, voice="bm_lewis", is_phonemes=True, speed=speed)
        active = np.flatnonzero(np.abs(samples) > .002)
        samples = samples[max(0, active[0]-int(.035*hz)):active[-1]+int(.09*hz)]
        voice = np.interp(np.arange(0, len(samples), hz/rate), np.arange(len(samples)), samples)
        end = start + len(voice)/rate
        print(f"{start:.2f} – {end:.2f}  {text}", flush=True)
        if end > (script[i+1][0] if i+1 < len(script) else seconds):
            raise ValueError("Overlapping cues")
        first = round(start*rate)
        audio[first:first+len(voice)] = voice * (.79 / np.max(np.abs(voice)))
    return audio


def soundtrack(folder):
    sf.write(folder / "voice.wav", narration(lesson, duration), rate)
    music = render(duration, 38.13, 38.14, sources / "vsco")
    # A stereo paper sweep beneath the swipe, and a felt tap on confirmation.
    rng = np.random.default_rng(1969)
    for start, length, volume in [(29.5, .98, .065), (37.72, .095, .22),
                                  (41.9, .38, .05), (44.6, .98, .065), (46.18, .095, .22)]:
        n = round(rate*length)
        t = np.linspace(0, 1, n)
        noise = np.convolve(rng.normal(size=n), np.hanning(52)/6, mode="same")
        sound = noise * np.sin(np.pi*t)**3 * volume
        music[round(start*rate):round(start*rate)+n] += sound[:, None] * np.stack([t, 1-t], axis=1)
    sf.write(folder / "score.wav", music, rate)


def frames():
    clock = HourglassShot(root / "Chronology/Assets.xcassets/AppIcon.appiconset/Chronology.png", (size, size))
    photo = cv2.imread(str(sources / "Eagle.jpg"))
    h, w = photo.shape[:2]
    ink = np.full((size, size, 3), (35, 25, 9), dtype=np.uint8)
    blank = ink.tobytes()
    for i in range(duration*fps):
        t = i/fps
        if t < 3.2:
            frame = cv2.cvtColor(np.asarray(clock.frame(t, 1.1, 0.72)), cv2.COLOR_RGBA2BGR)
        elif 24.85 < t < 28.55:
            # Keep Eagle in the center safe area in both orientations.
            u = (t-24.85)/3.70
            scale = size / w * (.79 + .14*u)
            transform = np.array([[scale, 0, size*.5-w*.5*scale],
                                  [0, scale, size*(.45-.04*u)-h*.5*scale]])
            eagle = cv2.warpAffine(photo, transform, (size, size), flags=cv2.INTER_CUBIC)
            # Feather the edges of the archival negative into the night sky.
            edge = np.minimum(np.arange(size), np.arange(size)[::-1])
            mask = np.clip((edge/size-.135)/.095, 0, 1).astype("float32")
            eagle = (eagle * mask[None, :, None] * mask[:, None, None]).astype("uint8")
            alpha = min(1, (t-24.85)/.60, (28.55-t)/.65)
            frame = cv2.addWeighted(ink, 1-alpha, eagle, alpha, 0)
        else:
            yield blank
            continue
        yield frame.tobytes()


with TemporaryDirectory() as tmp:
    folder = Path(tmp)
    music = render(8, 3.74, 3.84, sources / "vsco")
    voice = narration(opening, 8)
    sf.write(folder / "opening.wav", music*.62 + voice[:, None]*.89, rate)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(folder / "opening.wav"),
                    "-c:a", "aac", "-b:a", "192k", str(root / "Chronology/Opening.m4a")], check=True)
    soundtrack(folder)
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24",
        "-s", f"{size}x{size}", "-r", str(fps), "-i", "-", "-i", str(folder / "voice.wav"),
        "-i", str(folder / "score.wav"), "-filter_complex",
        "[1:a]highpass=f=105,equalizer=f=1500:t=q:w=1.4:g=2,lowpass=f=9000,asplit[voice][key];"
        "[2:a][key]sidechaincompress=threshold=0.023:ratio=5:attack=12:release=320[bed];"
        "[voice]pan=stereo|c0=c0|c1=c0[center];[center][bed]amix=inputs=2:normalize=0,"
        "alimiter=limit=0.94:level=0:latency=1[a]", "-map", "0:v", "-map", "[a]",
        "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac",
        "-b:a", "192k", "-movflags", "+faststart", str(folder / "plate.mp4"),
    ]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for frame in frames():
            encoder.stdin.write(frame)
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Could not encode film")
    output.write_bytes((folder / "plate.mp4").read_bytes())
