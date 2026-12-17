"""Render the film plates and sound mixes. The app composites live type and gameplay.

python3 Tools/build_newsreel.py DIRECTORY_WITH_ORIGINALS [--opening-only] (see README)
"""
import argparse
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import cv2
from kokoro_onnx import Kokoro
import numpy as np
import soundfile as sf

from hourglass import HourglassShot
from overture import render

root = Path(__file__).resolve().parents[1]
app = root / "Milestones"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("sources", type=Path)
parser.add_argument("--opening-only", action="store_true")
args = parser.parse_args()
sources = args.sources.resolve()
opening_duration, duration, fps, rate = 30, 61, 30, 48000
fanfare, title = 3.0, 6.6
train_in, street_in, moon_in = 14.0, 17.6, 20.4
draw, landing = 21.1, 25.9
size = 1440
# Keep in sync with OpeningSequence. Read the name and tagline in one take,
# then give the falling sand and the horn the rest of the title shot.
opening = [
    (3.40, "Blonien Productions presents.", .99),
    (title, "Milestones — a snap history game.", .86),
    (train_in+.85, "A world of history…", .94),
    (street_in, "shuffled into a deck of cards.", .93),
    (22.20, "Find where each moment fits,", .96),
    (25.70, "and watch your timeline grow.", .93),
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


def paper_sounds(music, cues):
    # Stereo paper sweeps and felt taps.
    rng = np.random.default_rng(1969)
    for start, length, volume in cues:
        n = round(rate*length)
        t = np.linspace(0, 1, n)
        noise = np.convolve(rng.normal(size=n), np.hanning(52)/6, mode="same")
        sound = noise * np.sin(np.pi*t)**3 * volume
        music[round(start*rate):round(start*rate)+n] += sound[:, None] * np.stack([t, 1-t], axis=1)
    return music


def meditation_bell():
    # One strike, 0.34s into the sand. Slow the small bell's 2149 Hz partial
    # to D5 (an octave above the horn) and retain the recording's natural decay.
    audio = subprocess.check_output([
        "ffmpeg", "-loglevel", "error", "-i", str(sources / "MeditationBell.mp3"),
        "-af", f"atrim=start=0.44,asetpts=PTS-STARTPTS,highpass=f=450,asetrate=12050,aresample={rate},adelay=200",
        "-t", str(opening_duration), "-ac", "1", "-f", "f32le", "-",
    ])
    strike = np.frombuffer(audio, "float32")
    room = np.repeat(strike[:, None], 2, axis=1)
    # Stagger the reflections across the room without striking the bell again.
    for channel, spacing in enumerate((.167, .203)):
        for echo in range(1, 10):
            lag = round(echo*spacing*rate)
            room[lag:, channel] += strike[:-lag] * .18 * .71**(echo-1)
    t = np.arange(len(room))/rate
    fade = np.clip((opening_duration-t)/.55, 0, 1)
    return room * ((.26 + .26*np.exp(-t/2)) * fade)[:, None]


def opening_score():
    # The first horn enters as the camera reaches the throat of the glass.
    music = render(opening_duration-fanfare, title-fanfare, None, sources / "vsco",
                   interlude=(10-fanfare, train_in-fanfare))
    music = np.pad(music, ((round(fanfare*rate), 0), (0, 0)))
    music += meditation_bell()
    return paper_sounds(music, [(draw, 1.35, .055), (landing-1.15, 1.15, .075)])


def lesson_score():
    music = render(duration, 38.13, 38.14, sources / "vsco")
    return paper_sounds(music, [(29.5, .98, .065), (37.72, .095, .22),
                                (41.9, .38, .05), (44.6, .98, .065), (46.18, .095, .22)])


def archive(filename, start, length, crop, levels):
    """Keep the action inside the central portrait crop of the square film."""
    pixels = subprocess.check_output([
        "ffmpeg", "-loglevel", "error", "-ss", str(start), "-i", str(sources / filename),
        "-an", "-vf", f"fps={fps},crop={crop},scale=480:480", "-frames:v", str(round(length*fps)),
        "-pix_fmt", "gray", "-f", "rawvideo", "-",
    ])
    # Match the two archival prints to the warm highlights in the sand.
    gray = np.interp(np.arange(256), levels, [0, 1])[:, None]
    palette = (gray * [199, 224, 244] + [19, 16, 11]).astype("uint8")
    for frame in np.frombuffer(pixels, "uint8").reshape(-1, 480, 480):
        yield cv2.resize(palette[frame], (size, size), interpolation=cv2.INTER_CUBIC)


def dissolve(a, b, fraction):
    return cv2.addWeighted(a, 1-fraction, b, fraction, 0)


def opening_frames():
    clock = HourglassShot(app / "Assets.xcassets/AppIcon.appiconset/Milestones.png", (size, size))
    train = archive("train.webm", 7.65, street_in-train_in, "320:320:158:18", [16, 201])
    street = archive("quake.ogv", 26.65, moon_in+.6-street_in, "356:356:58:6", [42, 172])
    photo = cv2.imread(str(sources / "Eagle.jpg"))
    blank = bytes(size*size*3)
    for i in range(opening_duration*fps):
        t = i/fps
        if t < train_in+.8:
            shot = clock.frame(t, fanfare, title-.5, opening=True)
            frame = cv2.cvtColor(np.asarray(shot), cv2.COLOR_RGBA2BGR)
        if train_in <= t < street_in:
            arrival = next(train)
            frame = dissolve(frame, arrival, (t-train_in)/.8) if t < train_in+.8 else arrival
        elif street_in <= t < moon_in+.6:
            frame = next(street)
        if moon_in <= t < landing+.2:
            # The film itself becomes the illustration on the moving card.
            eagle = lunar_module(photo, .72 + .02*(t-moon_in), .5)
            frame = dissolve(frame, eagle, (t-moon_in)/.6) if t < moon_in+.6 else eagle
        elif t >= landing+.2:
            yield blank
            continue
        yield frame.tobytes()


def lunar_module(photo, width, center):
    h, w = photo.shape[:2]
    scale = size / w * width
    transform = np.array([[scale, 0, size*.5-w*.5*scale],
                          [0, scale, size*center-h*.5*scale]])
    eagle = cv2.warpAffine(photo, transform, (size, size), flags=cv2.INTER_CUBIC)
    # Feather the edges of the archival negative into the night sky.
    edge = np.minimum(np.arange(size), np.arange(size)[::-1])
    mask = np.clip((edge/size-.135)/.095, 0, 1).astype("float32")
    return (eagle * mask[None, :, None] * mask[:, None, None]).astype("uint8")


def lesson_frames():
    clock = HourglassShot(app / "Assets.xcassets/AppIcon.appiconset/Milestones.png", (size, size))
    photo = cv2.imread(str(sources / "Eagle.jpg"))
    ink = np.full((size, size, 3), (35, 25, 9), dtype=np.uint8)
    blank = ink.tobytes()
    for i in range(duration*fps):
        t = i/fps
        if t < 3.2:
            frame = cv2.cvtColor(np.asarray(clock.frame(t, 1.1, 0.72)), cv2.COLOR_RGBA2BGR)
        elif 24.85 < t < 28.55:
            # Keep Eagle in the center safe area in both orientations.
            u = (t-24.85)/3.70
            eagle = lunar_module(photo, .79 + .14*u, .45-.04*u)
            alpha = min(1, (t-24.85)/.60, (28.55-t)/.65)
            frame = dissolve(ink, eagle, alpha)
        else:
            yield blank
            continue
        yield frame.tobytes()


def encode(folder, output, script, seconds, music, frames, crf=18):
    sf.write(folder / "voice.wav", narration(script, seconds), rate)
    sf.write(folder / "score.wav", music, rate)
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24",
        "-s", f"{size}x{size}", "-r", str(fps), "-i", "-", "-i", str(folder / "voice.wav"),
        "-i", str(folder / "score.wav"), "-filter_complex",
        # Feed equal sample counts to both compressor inputs. The default
        # mono/stereo WAV packet sizes can otherwise cut the bell's tail short.
        "[1:a]asetnsamples=n=2048:p=0,highpass=f=105,equalizer=f=1500:t=q:w=1.4:g=2,"
        "lowpass=f=9000,asplit[voice][key];[2:a]asetnsamples=n=2048:p=0[score];"
        "[score][key]sidechaincompress=threshold=0.023:ratio=5:attack=12:release=320[bed];"
        "[voice]pan=stereo|c0=c0|c1=c0[center];[center][bed]amix=inputs=2:normalize=0,"
        "alimiter=limit=0.94:level=0:latency=1[a]", "-map", "0:v", "-map", "[a]",
        "-c:v", "libx264", "-crf", str(crf), "-pix_fmt", "yuv420p", "-c:a", "aac",
        "-b:a", "192k", "-movflags", "+faststart", str(folder / "plate.mp4"),
    ]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for frame in frames():
            encoder.stdin.write(frame)
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Could not encode film")
    output.write_bytes((folder / "plate.mp4").read_bytes())


with TemporaryDirectory() as tmp:
    encode(Path(tmp), app / "Opening.mp4", opening, opening_duration, opening_score(), opening_frames, crf=22)
    if not args.opening_only:
        encode(Path(tmp), app / "HowToPlay.mp4", lesson, duration, lesson_score(), lesson_frames)
