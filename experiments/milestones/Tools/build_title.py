"""Render the silent home-screen loop and its Reduce Motion poster (see README)."""
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import cv2
import numpy as np

from clockwork import Dials, glow, hatch, orbits, tau

tools = Path(__file__).resolve().parent
app = tools.parent / "Milestones"
assets = app / "Assets.xcassets"
fps, seconds = 30, 12


def rgb(path):
    return cv2.cvtColor(cv2.imread(str(path)), cv2.COLOR_BGR2RGB)


def ease(t):
    u = np.clip(t, 0, 1)
    return u*u*(3-2*u)


def blend(base, image, alpha):
    a = np.clip(alpha, 0, 1)[..., None]
    return np.clip(base*(1-a) + image*a, 0, 255).astype("uint8")


class Glass:
    def __init__(self):
        self.plate = cv2.resize(rgb(tools / "TitleArt/brass-glass.jpg"), (288, 384),
                                interpolation=cv2.INTER_AREA)
        # Trace the inner walls, leaving the reflections on the front of the
        # crystal. The space between the posts looks through to the nebula.
        self.y, self.x = np.mgrid[-192:192, -144:144].astype("float32")
        z, side = abs(self.y), abs(self.x)
        self.rim = np.interp(z, [0, 8, 17, 26, 40, 55, 70, 86, 102, 117, 134],
                            [3, 6, 13, 23, 34, 46, 56, 63, 68, 68, 63])
        bulb = (side < self.rim+6) & (z < 137)
        metal = np.clip((self.plate.max(axis=2).astype(float)-6)/16, 0, 1)
        self.alpha = np.where(bulb, .70+.30*metal, metal)
        self.inside = np.minimum(self.rim-side, 134-z-.002*side**2)
        self.upper = (self.inside > 0) & (self.y < 0)
        self.lower = (self.inside > 0) & (self.y >= 0)
        # Sample the same grain texture as the opening photograph.
        source = rgb(assets / "AppIcon.appiconset/Milestones.png")
        texture = cv2.resize(source[825:898, 407:617], (90, 32), interpolation=cv2.INTER_AREA)
        detail = texture.mean(axis=2).astype("float32")
        detail -= cv2.GaussianBlur(detail, (0, 0), 4)
        self.texture = cv2.copyMakeBorder(detail, 176, 176, 99, 99, cv2.BORDER_REFLECT)

    def pile(self, frame, mask, level, score):
        # Solve for the surface intercept that encloses the requested amount
        # in this particular bulb. Equal changes in height are NOT equal pours.
        count = round(level*7100)
        surface = np.partition(score[mask], count)[count]
        depth = surface-score + .023*self.texture
        edge = self.x/self.rim
        face = .89-.34*edge**2-.11*edge + self.texture/152
        lip = depth-9*(1-edge**2)
        face += .40*(lip < 0) - .17*np.exp(-(lip/1.5)**2)
        sand = face[..., None]*[240, 161, 56] + np.maximum(0, face-1)[..., None]*[0, 70, 133]
        # Keep some of the softbox reflection over the sand, particularly at the rim.
        sand += self.plate*(.20+.35*np.minimum(1, edge**2))[..., None]
        frame[:] = blend(frame, np.clip(sand, 0, 255),
                         np.minimum(self.inside, depth+.5)*mask)
        return -surface

    def draw(self, frame, center, upper, lower, gate):
        x, y = center
        region = frame[y-192:y+192, x-144:x+144]
        region[:] = blend(region, self.plate, self.alpha)
        side = abs(self.x)
        top = self.pile(region, self.upper, upper, -self.y-.14*side) if upper else 0
        # The lower mound collapses toward the outlet when the latch lifts.
        pit = gate*min(1, 9*lower)*29*np.exp(-(side/26)**2)
        bottom = self.pile(region, self.lower, lower, -self.y+.54*side+pit) if lower else 134
        return top, bottom


class Sand:
    """One inventory. Each grain passes the neck, lands, leaves and returns once."""
    def __init__(self):
        rng = np.random.default_rng(1903)
        n = 32000
        self.fall = (np.arange(n)+.5)*6/n
        self.land = self.fall + rng.uniform(.16, .25, n)
        self.full = self.land.max()
        # A pulse of sand, not a standing dust cloud. Stagger its flight time
        # so the front of the surge returns before the wisps and stray grains.
        self.leave = self.full + .19 + 1.48*rng.beta(1.55, 1.75, n)
        self.arrive = self.leave + rng.uniform(2.32, 3.36, n)
        self.side = rng.choice([-1, 1], n)
        self.drift = rng.normal(size=(n, 2))
        self.spread = rng.choice([1., 2., 3.8], n, p=[.56, .34, .10])
        self.light = rng.lognormal(4.35, .85, n)
        self.spark = rng.uniform(0, tau, n)

    def levels(self, t):
        upper = (t < self.fall) | (t >= self.arrive)
        lower = (t >= self.land) & (t < self.leave)
        return upper.mean(), lower.mean()

    def doors(self, t):
        base = ease((t-self.full)/.32)*ease((self.leave.max()+.54-t)/.28)
        lid = ease((t-self.arrive.min()+.69)/.33)*ease((self.arrive.max()+.35-t)/.34)
        return base, lid

    def current(self, t, top):
        flying = (self.leave <= t) & (t < self.arrive)
        u = (t-self.leave[flying])/(self.arrive[flying]-self.leave[flying])
        # Two curling arms of the same gust. Last leg is a vertical pour
        # through the upper hatch down to the moving surface of the sand.
        path = np.array([(0, 131), (0, 211), (6, 216), (97, 220),
                         (223, 220), (415, 142), (477, 68),
                         (557, -27), (497, -107), (387, -142),
                         (286, -174), (191, -216), (99, -218),
                         (27, -220), (0, -210), (0, -142)])
        segment = np.minimum(4.99999, 5*u/.935)
        j = 3*segment.astype(int)
        b = (segment % 1)[:, None]
        a = 1-b
        p = a**3*path[j] + 3*b*a*a*path[j+1] + 3*a*b*b*path[j+2] + b**3*path[j+3]
        side = self.side[flying]
        p[:, 0] *= side
        wind = np.sin(np.pi*segment/5)**2
        # Open the fan far from the glass; gather it into the two apertures.
        wave = tau*(u*2.5-t*.32)
        width = self.spread[flying]*wind
        dx, dy = self.drift[flying].T
        p[:, 0] += np.clip(dx*10, -23, 23) + width*(19*dx + 26*np.sin(wave))
        p[:, 1] += width*(12*dy + 14*np.cos(wave)) + 26*side*wind
        p[:, 1] += np.maximum(0, (u-.935)/.065)**2 * (142+top)
        # Turn strays back toward the plane of the galaxy near the frame edge.
        edge = np.clip(p[:, 1], -224, 224)
        p[:, 1] = edge + 45*np.tanh((p[:, 1]-edge)/45)
        glint = .78+.38*np.cos(t*13+self.spark[flying])
        return p, self.light[flying]*glint

    def draw(self, frame, center, t, top, bottom):
        # Deposit in four neighbouring pixels, keeping subpixel motion smooth.
        if 0 < t < self.full:
            falling = (self.fall <= t) & (t < self.land)
            u = (t-self.fall[falling])/(self.land[falling]-self.fall[falling])
            x = self.drift[falling, 0]*(1.2+3*u*u)
            p = np.stack([x, (bottom+.5*abs(x))*(.16*u+.84*u*u)], axis=1)
            light = self.light[falling]*.67
        elif self.leave.min() <= t < self.arrive.max():
            p, light = self.current(t, top)
        else:
            return
        h, w = frame.shape[:2]
        p += center
        x, y = p.astype(int).T
        dx, dy = (p % 1).T
        field = np.zeros((h, w), "float32")
        for i, weight in [(0, 1-dx), (1, dx)]:
            np.add.at(field, (y, x+i), light*weight*(1-dy))
            np.add.at(field, (y+1, x+i), light*weight*dy)
        fine = cv2.GaussianBlur(field, (3, 3), .54)
        halo = cv2.GaussianBlur(field, (0, 0), 4)
        power = np.minimum(420, fine*1.55+halo*.55)
        tint = np.clip(np.arange(421)[:, None]*[1.06, .70, .29], 0, 255).astype("uint8")
        cv2.add(frame, tint[power.astype(int)], dst=frame)
        if t > self.full:
            for point, strength in zip(p[::550], light[::550]):
                glow(frame, point, 15, min(.8, strength*.006))


class Title:
    def __init__(self):
        sky = rgb(tools / "TitleArt/nebula.jpg")
        h, w = sky.shape[:2]
        # Bring the clouds inside the portrait crop without losing the outer wings.
        y, x = np.mgrid[:h, :w].astype("float32")
        x += 122*np.sin(tau*(x/w-.5))
        self.sky = cv2.remap(sky, x, y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        self.center = np.array([w//2, h//2])
        self.dials = Dials()
        self.glass = Glass()
        self.sand = Sand()

    def frame(self, t):
        phase = t/seconds
        # A slow drift behind the stationary instrument.
        motion = np.array([[1, 0, 9*np.sin(tau*phase)], [0, 1, 5*np.cos(tau*phase)]])
        frame = cv2.warpAffine(self.sky, motion, self.sky.shape[1::-1], borderMode=cv2.BORDER_REFLECT)
        upper, lower = self.sand.levels(t)
        base, lid = self.sand.doors(t)
        self.dials.draw(frame, self.center, phase, lower)
        orbits(frame, self.center, phase, False)
        top, bottom = self.glass.draw(frame, self.center, upper, lower, base)
        hatch(frame, self.center, 1, base)
        hatch(frame, self.center, -1, lid)
        self.sand.draw(frame, self.center, t, top, bottom)
        orbits(frame, self.center, phase, True)
        return frame


def render(output):
    title = Title()
    h, w = title.sky.shape[:2]
    # Begin mid-pour, with sand visible in both bulbs, including on the poster.
    first = 66
    length = seconds*fps
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{w}x{h}", "-r", str(fps), "-i", "-", "-an", "-pix_fmt", "yuv420p",
           "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-g", str(length),
           "-movflags", "+faststart", str(output)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for i in range(length):
            frame = title.frame(((first+i) % length)/fps)
            if i == 0:
                poster = assets / "hourglass-still.imageset/hourglass-still.jpg"
                if not cv2.imwrite(str(poster), cv2.cvtColor(frame, cv2.COLOR_RGB2BGR)):
                    raise RuntimeError("Could not write the title poster")
            encoder.stdin.write(frame.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Could not encode the title loop")


if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        film = Path(folder) / "Hourglass.mp4"
        render(film)
        (app / film.name).write_bytes(film.read_bytes())
