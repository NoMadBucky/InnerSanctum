"""Morning Song: four synchronous, looping parts for the Family Nest story."""

import argparse
from fractions import Fraction
from functools import lru_cache
from pathlib import Path
import subprocess
from urllib.parse import quote
from urllib.request import urlopen

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("library", type=Path, help="VSCO 2 CE directory or external sample cache")
parser.add_argument("--fetch", action="store_true", help="Download missing CC0 recordings")
args = parser.parse_args()
assets = Path(__file__).resolve().parents[1] / "site/assets"
rate = 44100
beat = 60 / 96
length = round(rate * beat * 64)
rng = np.random.default_rng(26)

# Versilian Studios Chamber Orchestra, Community Edition, CC0. Actual
# sounding MIDI pitches: the sessions use different octave conventions.
source = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/440300901dfe9275fd84e0b7763af1f8443ae62e/"
instruments = {
    "piano": ("Keys/Upright Nr1/UR1_{}_pp_RR1", {
        "G2": 42.96, "C3": 47.96, "G3": 54.96, "C4": 59.98, "G4": 66.96, "C5": 71.99}),
    "bass": ("Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_{}_v1_rr1", {
        "A#0": 33.92, "C1": 35.83, "D1": 38.08, "E1": 39.86, "F#1": 41.95, "A1": 45.08, "C#2": 49.02}),
    "clarinet": ("Woodwinds/Clarinet/susLong/DCClar_susLong_{}_v1_rr1_sum", {
        "F2": 53.01, "A#2": 58.05, "D3": 62.05, "F3": 65, "A#3": 70.04}),
    "flute": ("Woodwinds/Flute/susNV/LDFlute_susNV_{}_v1_1", {
        "E3": 63.98, "A3": 69, "C4": 72, "E4": 76, "A4": 81}),
    "viola": ("Strings/Viola Section/pizz/ViolaEns_pizz_{}_v1_rr1", {
        "G2": 54.89, "B2": 58.79, "D3": 61.89, "F3": 65.03, "A3": 69, "C4": 72}),
    "marimba": ("Percussion/Marimba/Marimba_hit_Outrigger_{}_loud_01", {
        "B2": 59.02, "F3": 65, "C4": 72.04, "G4": 78.98}),
    "cello": ("Strings/Cello Section/susvib/susvib_{}_v1_1", {
        "G1": 43, "B1": 47, "D2": 50.02, "F2": 53.01, "A2": 56.98, "C3": 60.02}),
    "harp": ("Strings/Harp/KSHarp_{}_mf", {
        "G3": 54.91, "B3": 58.86, "D4": 61.87, "F4": 64.99, "A4": 68.89, "C5": 71.88, "E5": 75.88}),
    "violin": ("Strings/Solo Violin/Pizz/LLVln_Pizz_{}_p_RR1", {
        "A4": 68.97, "C5": 71.62, "E5": 76.03, "G5": 78.97, "A5": 80.83}),
    "piccolo": ("Woodwinds/Piccolo/Stac/piccolo_{}_staccato1", {"A#4": 82.01, "G5": 91.05}),
    "glock": ("Percussion/Glock/glock_medium_{}", {"G4": 79.08, "C5": 84.12, "G5": 91.12}),
    "drum": ("Percussion/{}_v1_rr1_Sum", {"BDrumNewhit": 0, "Snare2-HitSN": 1, "Snare2-taps": 2}),
    "shaker": ("VSCO 1 Percussion/varWood/Camo's Shaker/shake{}", {"1": 1, "2": 2, "3": 3, "4": 4}),
}


def filter_band(x, low, high):
    return sosfilt(butter(2, [low, high], btype="bandpass", fs=rate, output="sos"), x, axis=0)


@lru_cache(None)
def recording(name, take):
    relative = instruments[name][0].format(take) + ".wav"
    path = args.library / relative
    if args.fetch and not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(source + quote(relative), timeout=45) as response:
            path.write_bytes(response.read())
    hz, raw = wavfile.read(path)
    assert hz == rate, path
    stereo = raw[:rate*6].astype(float)
    if stereo.ndim == 1:
        stereo = np.column_stack((stereo, stereo))
    # Leave the hammer, breath and bow noise intact. Remove subsonic rumble
    # and soften the percussion so it sits behind the close microphones.
    low = {"bass": 32, "drum": 36, "piano": 60, "cello": 64, "shaker": 2600}.get(name, 117)
    high = {"drum": 3400, "piano": 6200, "bass": 3000, "marimba": 5300, "glock": 5300}.get(name, 10600)
    wave = filter_band(stereo, low, high)
    peak = np.abs(wave).max()
    start = max(0, np.argmax(np.abs(wave).max(axis=1) > .06*peak) - 600)
    wave = wave[start:]
    blocks = wave[:len(wave)//3528*3528].reshape(-1, 3528, 2)
    loud = np.sqrt((blocks**2).mean(axis=(1, 2))).max()
    return wave / max(loud, peak*.135)


def place(track, name, at, pitch, duration, level, pan):
    takes = instruments[name][1]
    take = min(takes, key=lambda k: abs(takes[k]-pitch))
    wave = recording(name, take)
    # Let each musician sit just ahead of or behind the beat.
    position = round((beat*at + rng.normal(0, .009))*rate) % length
    interval = pitch - takes[take] + rng.normal(0, .012)
    sustain = name in ("clarinet", "flute", "cello")
    release = .38 if name == "cello" else .17 if sustain else .32
    attack = .11 if name == "cello" else .052 if sustain else .002
    ratio = Fraction(2**(-interval/12)).limit_denominator(640)
    frames = round((duration*beat+release)*rate)
    wave = resample_poly(wave[:int(frames/ratio)+50], ratio.numerator, ratio.denominator)[:frames]
    t = np.arange(len(wave))/rate
    end = len(wave)/rate
    envelope = np.minimum(1, t/attack)*np.minimum(1, (end-t)/min(end*.45, release))
    if sustain:
        envelope *= .74 + .26*np.sin(np.pi*t/end)
    mid = wave.mean(axis=1, keepdims=True)
    wave = mid + .64*(wave-mid)
    wave *= (level*rng.uniform(.94, 1.06)*envelope[:, None])*np.sqrt([1-pan, 1+pan])
    # Fold the tail back across the first beat, including the last harp arpeggio.
    n = min(length-position, len(wave))
    track[position:position+n] += wave[:n]
    track[:len(wave)-n] += wave[n:]


# A warm Dm9 – G13 – Cmaj9 turn, opening into a second, longer cadence.
changes = [
    (38, (53, 57, 60, 64)), (43, (53, 57, 59, 64)),
    (36, (52, 55, 59, 62)), (45, (52, 55, 60, 64)),
    (41, (52, 57, 60, 67)), (40, (50, 55, 59, 62)),
    (38, (53, 57, 60, 64)), (43, (53, 57, 60, 62)),
    (36, (52, 55, 59, 64)), (35, (50, 55, 57, 62)),
    (33, (52, 55, 60, 64)), (36, (52, 55, 58, 62)),
    (41, (52, 57, 60, 67)), (40, (50, 55, 59, 62)),
    (43, (53, 57, 59, 64)), (36, (52, 55, 59, 64)),
]

# Two bars to a season. Blue's rising third and coral's descending answer
# trade places halfway through. Each phrase leaves space for the next bird.
blue = [
    [(.27,57,.59), (.91,60,.58), (1.55,64,1.5), (5.58,59,1.88)],
    [(.12,55,1.43), (1.69,59,.73), (2.58,62,1.28), (6.58,60,1.12)],
    [(1.55,57,.48), (2.11,60,.45), (2.62,64,1.64), (6.03,59,1.41)],
    [(.09,57,.93), (1.12,55,.42), (1.61,53,1.97), (5.6,55,1.86)],
    [(2.55,55,.49), (3.11,59,.41), (3.59,62,1.75), (6.58,59,1.17)],
    [(.57,57,1.23), (2,60,1.28), (5.58,58,.86), (6.56,55,1.14)],
    [(1.58,57,.47), (2.11,60,.4), (2.57,64,1.62), (6.05,62,1.55)],
    [(.14,59,.78), (1.05,62,.45), (1.58,64,1.76), (4.1,60,2.63)],
]
coral = [
    [(2.92,76,.83), (4.08,74,.98), (5.17,71,.65), (6.01,69,1.54)],
    [(2.73,71,.73), (3.59,72,1.55), (5.58,69,.75), (6.52,67,1.16)],
    [(.09,69,1.45), (3.69,76,.82), (4.61,74,1.32), (6.16,67,1.42)],
    [(2.55,69,.85), (3.57,72,1.4), (5.11,74,.92), (6.56,71,1.14)],
    [(.2,67,.74), (1.05,71,.44), (1.58,76,1.48), (4.5,74,1.7)],
    [(1.53,72,1.38), (3.1,69,.83), (4.18,67,1.2), (6.26,70,1.12)],
    [(.05,69,.75), (.97,72,.49), (1.55,76,1.47), (4.63,74,1.28), (6.13,71,1.56)],
    [(2.12,74,1.22), (3.57,71,.47), (4.12,72,2.42), (7.1,67,.61)],
]
cello = [50, 47, 48, 52, 53, 52, 50, 43, 48, 47, 45, 52, 53, 55, 47, 48]

parents, children, partners, chicks = [np.zeros((length, 2)) for _ in range(4)]
for season in range(8):
    for voice, part, level, seat in [("clarinet", blue, .114, -.32), ("flute", coral, .089, .32)]:
        for when, note, hold in part[season]:
            place(parents, voice, season*8+when, note, hold, level, seat)

for bar, (root, chord) in enumerate(changes):
    at = 4*bar
    last = bar % 4 == 3
    # Soft upright, walking fingers, a plucked bass and a swung, muted kit.
    for i, note in enumerate(chord):
        place(parents, "piano", at+.031*i, note, 2.95, .081-.006*i, -.28+.173*i)
    place(parents, "piano", at+1.61, chord[1]+12, 1.13, .043, .17)
    if not last:
        for i in (1, 3):
            place(parents, "piano", at+2.53+.031*i, chord[i], 1.48, .054, .12*i)
    place(parents, "bass", at+.02, root, 2.09, .174, -.04)
    if bar % 4 != 2:
        place(parents, "bass", at+2.64, root+7, .84, .087, -.04)
    for when, drum, weight in [(0,0,.074), (1.06,1,.029), (2.57,0,.049), (3.06,2,.026)]:
        place(parents, "drum", at+when, drum, .19, weight, .04)
    for i in range(8 if not last else 5):
        place(parents, "shaker", at+i*.5+.079*(i%2), 1+i%4, .17, .012 if i%2 else .007, .34)

    # Mint hops on pizzicato viola. Pink answers on wooden bars, turning
    # the same rising intervals upside down and stretching the last one.
    if bar % 2 == 0:
        for when, note in zip((.57, 1.12, 1.61), (chord[1], chord[2], chord[3])):
            place(children, "viola", at+when, note, .56, .118, -.58)
        place(children, "marimba", at+3.53, chord[1]+12, .94, .081, .53)
    else:
        for when, note in zip((.56, 1.03, 2.09), (chord[3]+12, chord[2]+12, chord[1]+12)):
            place(children, "marimba", at+when, note, .79, .087, .53)
        place(children, "viola", at+2.67, chord[0], .86, .108, -.58)

    # A long bowed countermelody and the new partner's answering harp.
    place(partners, "cello", at+.03, cello[bar], 3.15 if last else 3.72, .081, -.37)
    for i, note in enumerate((chord[1], chord[3], chord[2]+12)):
        place(partners, "harp", at+(1.57 if bar%2 else 2.57)+i*.33, note, 1.92, .073, .47)

    # Three small solos across the stereo field: a high plucked violin, a
    # chirping double pickup, then a single bell completing the family call.
    if bar % 2 == 0:
        place(chicks, "violin", at+.1, chord[1]+12, .64, .096, -.49)
        place(chicks, "violin", at+.64, chord[2]+12, .74, .081, -.49)
        place(chicks, "piccolo", at+2.08, chord[2]+24, .27, .041, .41)
        place(chicks, "piccolo", at+2.55, chord[3]+24, .31, .048, .41)
    else:
        place(chicks, "glock", at+.17, chord[1]+24, 2.34, .047, .02)
        place(chicks, "violin", at+3.1, chord[1]+12, .65, .085, -.49)


def room(track):
    # Diffuse stereo reflections. Use circular convolution so the room tone
    # continues over the loop boundary just like the instruments.
    echo = fftconvolve(track, impulse, axes=0)
    echo[:len(echo)-length] += echo[length:]
    wet = echo[:length]
    return track + wet*(.24*track.std()/wet.std())


t = np.arange(round(rate*1.84))/rate
impulse = filter_band(rng.normal(size=(len(t), 2)), 150, 6300)
impulse *= (np.exp(-t*3.86)*np.clip((t-.021)*42, 0, 1))[:, None]
parts = {"morning-song": room(parents), "fledglings": room(children),
         "partners": room(partners), "grandchildren": room(chicks)}
# Apply a single gentle master gain across all possible combinations, so
# bringing the family together never clips or changes the parents' timbre.
peak = np.max(sum(np.abs(track) for track in parts.values()))
for name, track in parts.items():
    pcm = (track * (.9/peak)).astype("<f4")
    print(f"{name}: {20*np.log10(pcm.std()):.1f} dB RMS")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(rate),
                    "-ac", "2", "-i", "-", "-metadata", "title=Morning Song · " + name, "-metadata",
                    "artist=Family Nest", "-c:a", "libmp3lame", "-q:a", "3", str(assets / (name+".mp3"))],
                   input=pcm.tobytes(), check=True)
