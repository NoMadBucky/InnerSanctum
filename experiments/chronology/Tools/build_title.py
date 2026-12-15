"""Render the silent, seamless Milestones title from the Classic Mix engraving.

Run with Python, numpy, opencv-python-headless and ffmpeg on PATH.
"""
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import cv2
import numpy as np

app = Path(__file__).resolve().parents[1] / "Chronology"
art = cv2.cvtColor(cv2.imread(str(app / "Assets.xcassets/classic.imageset/classic.jpg")), cv2.COLOR_BGR2RGB)
h, w = art.shape[:2]
center = np.array([w/2, h/2])
tau = 2*np.pi
fps, seconds = 30, 12
rng = np.random.default_rng(1848)
gold, light, ink = (169, 142, 96), (255, 226, 160), (13, 29, 44)


def blend(base, layer, alpha):
    a = np.clip(alpha, 0, 1)[..., None]
    return np.clip(base*(1-a) + layer*a, 0, 255).astype("uint8")


# Keep the outlying clouds and constellations. The engraved clockwork in
# the middle is replaced with separate wheels, glass and armillary bands.
y, x = np.ogrid[:h, :w]
radius = np.hypot(x-w/2, y-h/2)
sky = blend(art, rng.normal(0, 2, (h, w, 1)) + ink, (335-radius)/35)
for p in rng.integers([420, 0], [1020, h], (280, 2)):
    cv2.circle(sky, p, 1, np.multiply(rng.uniform(.2, .85), gold).tolist(), -1, cv2.LINE_AA)


def line(frame, points, color, width=1):
    cv2.polylines(frame, [np.round((points+center)*16).astype("int32")],
                  False, color, width, cv2.LINE_AA, shift=4)


def glint(frame, p, power):
    x, y = np.round(center+p).astype(int)
    if not (24 <= x <= w-24 and 24 <= y <= h-24):
        return
    v, u = np.mgrid[y-24:y+24, x-24:x+24] - (center+p)[::-1, None, None]
    r = (u*u+v*v)**.5
    glow = np.exp(-r/7) + np.exp(-r/4-abs(u*v)/3)
    patch = frame[y-24:y+24, x-24:x+24]
    patch[:] = np.minimum(255, patch + (power*glow)[..., None]*[255, 178, 82])


def dial(frame, phase):
    for r in (165, 188, 196, 246, 253, 289, 296):
        cv2.circle(frame, (720, 240), r, gold, 1, cv2.LINE_AA)
    # Integer numbers of repeated sectors per loop, in opposing directions.
    for i in range(120):
        a = tau*i/120 + phase/4
        axis = np.array([np.cos(a), np.sin(a)])
        line(frame, np.outer([165, 181 if i % 5 else 196], axis), gold)
        if i % 10 == 0:
            line(frame, np.outer([146, 165], axis), gold, 2)
            if i % 30 == 0:
                glint(frame, 165*axis, .6+.36*np.sin(3*phase+4*a))
    for i in range(144):
        a = tau*i/144 - phase/6
        axis = np.array([np.cos(a), np.sin(a)])
        line(frame, np.outer([211, 213], axis), gold)
        if i % 6 == 0:
            line(frame, np.outer([222 if i % 12 else 196, 296], axis), gold)
        if i % 24 == 0:
            normal = axis[::-1]*[-1, 1]
            line(frame, 250*axis + np.outer([10, 0, -10, 0, 10], axis)
                 + np.outer([0, 5, 0, -5, 0], normal), light)


def orbits(frame, phase, front):
    # Draw the far arcs before the glass and the near arcs after it.
    for i, direction in enumerate((1, -1)):
        tilt = (-.50 if i else .23)*np.cos(phase) + .08*np.sin(phase)
        axes = np.array([[np.cos(tilt), np.sin(tilt)], [-np.sin(tilt), np.cos(tilt)]])
        angle = np.linspace(0, np.pi, 201) * (1 if front else -1)
        radii = (144, 37+8*np.sin(phase)) if i else (117, 61-12*np.sin(phase))
        arc = (np.stack([np.cos(angle), np.sin(angle)], 1)*radii) @ axes
        line(frame, arc, light if front else gold, 9 if i else 1)
        if i:
            line(frame, arc, (30, 47, 55) if front else ink, 6)
            for dot in arc[::4]:
                line(frame, [dot, dot+axes[1]], gold)
        a = direction*phase + (2.8 if not i else .35)
        if (np.sin(a) >= 0) == front:
            p = np.array([np.cos(a), np.sin(a)])*radii @ axes
            xy = np.round((center+p)*16).astype(int)
            for r, color in [(7, light), (5, ink), (2, gold)]:
                cv2.circle(frame, xy, r*16, color, -1, cv2.LINE_AA, shift=4)
            glint(frame, p, .7 if front else .38)


# Use the unobstructed upper half for both bulbs so the old diagonal
# strap doesn't remain visible through the moving bands.
glass = art[100:240, 640:800]
glass = np.vstack([glass, glass[::-1]])
v, u = np.mgrid[-139.5:140, -79.5:80]
z, side = abs(v), abs(u)
rim = np.interp(z, [0, 6, 13, 21, 30, 40, 51, 61, 71, 82, 93],
                [10, 11, 16, 24, 33, 40, 45, 48, 48, 46, 40])
cap = (side < 72) & (z < 129-10*(side/72)**2) & (z > 104-13*(side < 48))
post = abs(side-59.5) < np.interp(z, [0, 6, 12, 23, 56, 87, 100], [6, 4, 6, 7, 4, 3.5, 7])
silhouette = cv2.GaussianBlur((cap | (post & (z < 108)) | ((side < rim) & (z < 96)))
                             .astype("float32"), (3, 3), .55)
inside = np.minimum(rim-side-4.5, 94-z)
texture = rng.normal(0, 1, v.shape)
reflection = np.exp(-((side-.69*rim)/3.5)**2) * np.where(u < 0, .53, .15)


def hourglass(frame, phase, upper, lower):
    # The outside stream refills the upper bulb faster than it drains for
    # half a turn. Gravity never reverses in the narrow falling column.
    air = np.array([25, 51, 67]) + (texture*2+z*.12)[..., None]
    lip = upper + 2*np.sin(u*.12+phase) - .002*u*u
    pile = lower + .46*side + .7*np.cos(u*.28-phase*2)
    surface = np.where(v < 0, lip, pile)
    depth = v-surface
    grain = .92 + .07*texture - .18*u/42 - .22*(side/rim)**4
    # Bright upper face and a curved, shaded lip at the front of the sand.
    edge = depth - 11*(1-(side/rim)**2)
    grain += .23*(edge < 0) - .23*np.exp(-(edge/1.6)**2)
    grain += .18*np.exp(-(u/23)**2)
    sand = grain[..., None]*[220, 168, 93]
    shape = np.minimum(depth+.5, 2.5-side+.07*v*v)
    fill = blend(air, sand, np.where(v < 0, shape, depth+.5))
    # Stagger individual glints, accelerating from the throat to the pile.
    fall = np.sqrt(np.maximum(0, v+4)/80)
    stream = 2.3-side + .53*np.sin(phase*23+v*.48)
    shine = .82+.36*np.cos(phase*48-tau*fall*4) + .12*texture
    fill = blend(fill, shine[..., None]*[255, 204, 108], np.minimum(stream, -depth)*(v >= 0))
    for k in range(24):
        t = (phase*3/tau + k*.19) % 1
        p = (80+int((k % 7-3)*4*t), 140+round(lower-6*t*(3-4*t)))
        cv2.circle(fill, p, 1, light, -1, cv2.LINE_AA)
    lit = blend(fill, [255, 251, 224], reflection)
    bulb = blend(glass, lit, inside)
    region = frame[100:380, 640:800]
    region[:] = blend(region, bulb, silhouette)


# Each grain keeps its own position within the twisting current. The four
# Bezier sections run from the lower mound around the dial, behind the
# glass and back to the surface of the upper bulb.
n = 9000
start = rng.random(n)
drift = rng.normal(size=(n, 2)) * rng.choice([3, 8, 18], (n, 1), p=[.48, .38, .14])
brightness = rng.lognormal(4.0, .85, n)
strand = rng.choice([-1, 0, 1], n, p=[.19, .62, .19])
wing = rng.random(2400)
wing_side = rng.choice([-1, 1], len(wing))
spread = rng.normal(0, 8, len(wing))
colors = np.clip(np.arange(256)[:, None]*[1.32, .99, .52], 0, 255).astype("uint8")


def galaxy(frame, phase, upper, lower):
    path = np.array([(0, lower+2), (-80, lower+16), (-223, 92), (-329, 28),
                     (-458, -62), (-203, -62), (0, 0),
                     (203, 62), (458, 62), (329, -28),
                     (223, -92), (39, -115), (0, upper+2)])
    t = (start + phase/tau) % 1
    s = 4*t
    j = s.astype(int)*3
    b = (s % 1)[:, None]
    a = 1-b
    pos = a**3*path[j] + 3*b*a*a*path[j+1] + 3*a*b*b*path[j+2] + b**3*path[j+3]
    width = np.sqrt(np.sin(np.pi*t))
    pos += drift * width[:, None]
    pos[:, 1] += width*(strand*19*np.sin(t*tau*3-phase) + 6*np.cos(t*tau*4+phase))
    pos += center
    lightness = brightness * (.73+.27*np.sin(start*800+phase*5))
    lightness *= 1+.40*np.cos(phase-(t-.5)*2) + .25*np.cos(tau*t*5-phase*6)

    # Catch the two painted tails where the current turns back on itself.
    d = 255 + 464*((wing-wing_side*phase/tau) % 1)
    rise = np.interp(d, [255, 320, 380, 450, 520, 580, 650, 720], [49, 36, 60, 83, 89, 82, 55, 12])
    tails = np.stack([d*wing_side, spread-rise*wing_side], 1)
    pos = np.vstack([pos, tails+center])
    lightness = np.append(lightness, np.clip((d-255)/85, 0, 1)*(36+27*np.sin(wing*400+phase*3)))

    # Bilinear deposition keeps subpixel grains travelling smoothly.
    x, y = pos.astype(int).T
    dx, dy = (pos % 1).T
    field = np.zeros((h, w), "float32")
    for offset, weight in [(0, 1-dx), (1, dx)]:
        np.add.at(field, (y, x+offset), lightness*weight*(1-dy))
        np.add.at(field, (y+1, x+offset), lightness*weight*dy)
    spark = cv2.GaussianBlur(field, (3, 3), .55)
    bloom = cv2.GaussianBlur(field, (0, 0), 4.5)
    dust = colors[np.minimum(255, spark*1.65+bloom*.88).astype("uint8")]
    cv2.add(frame, dust, dst=frame)
    for p, strength in zip(pos[::600], lightness[::600]):
        glint(frame, p-center, min(.85, strength*.007))
    return dust


def frame_at(turn):
    phase = tau*turn
    level = .5 + .5*np.sin(phase)
    upper, lower = -40-38*level, 42+34*level
    frame = sky.copy()
    dial(frame, phase)
    dust = galaxy(frame, phase, upper, lower)
    orbits(frame, phase, False)
    hourglass(frame, phase, upper, lower)
    # Bring the ends of the current forward where they meet the sand.
    close = (u*np.sign(v) <= 0) & (abs(v) > 34)
    region = frame[100:380, 640:800]
    region[:] = cv2.add(region, (dust[100:380, 640:800] * (silhouette*close)[..., None]).astype("uint8"))
    glint(frame, (0, lower), .78+.15*np.cos(phase*12))
    glint(frame, (0, upper), .57+.28*np.cos(phase))
    orbits(frame, phase, True)
    return frame


def render(output):
    # One keyframe per loop keeps the texture of the night sky stable.
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{w}x{h}", "-r", str(fps), "-i", "-", "-an", "-pix_fmt", "yuv420p",
           "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-g", str(seconds*fps),
           "-movflags", "+faststart", str(output)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for i in range(seconds*fps):
            encoder.stdin.write(frame_at(i/(seconds*fps)).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Could not encode the title loop")


if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        film = Path(folder) / "Hourglass.mp4"
        render(film)
        (app / film.name).write_bytes(film.read_bytes())
