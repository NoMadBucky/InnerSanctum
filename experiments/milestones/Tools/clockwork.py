"""Machined parts of the Milestones title. Coordinates are relative to the throat."""
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

tau = 2*np.pi
ink = (4, 10, 17)
brass = (213, 157, 80)
shine = (255, 239, 187)


def line(image, points, color, width=1):
    cv2.polylines(image, [np.rint(np.asarray(points)*16).astype("int32")], False,
                  color, width, cv2.LINE_AA, shift=4)


def glow(frame, point, radius, intensity):
    x, y = np.rint(point).astype(int)
    v, u = np.ogrid[-radius:radius+1, -radius:radius+1]
    distance = np.hypot(u, v)/radius
    power = intensity*(np.exp(-5*distance) + .52*np.exp(-10*distance-abs(u*v)/28))
    patch = frame[y-radius:y+radius+1, x-radius:x+radius+1]
    patch[:] = np.minimum(255, patch + power[..., None]*[255, 164, 58])


def pivot(frame, point, radius):
    p = np.rint(point).astype(int)
    for r, color in [(radius+2, ink), (radius, brass), (radius-2, (98, 57, 24))]:
        cv2.circle(frame, p, r, color, -1, cv2.LINE_AA)
    cv2.ellipse(frame, p, (radius-1, radius-1), 0, 180, 285, shine, 1, cv2.LINE_AA)
    d = np.array([.55, -.36])*radius
    line(frame, [p-d, p+d], ink, 2)


def markings(radius, labels, font_size, divisions):
    """Cut a scale in a flat strip, then roll it into a dial."""
    width = 2400
    strip = Image.new("L", (width, 66))
    draw = ImageDraw.Draw(strip)
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Georgia.ttf", font_size)
    for i, label in enumerate(labels):
        x = (i+.5)*width/len(labels)
        if label:
            draw.text((x, 28), label, font=font, fill=255, anchor="mm")
        else:
            draw.polygon([(x-16, 28), (x, 22), (x+16, 28), (x, 34)], fill=255)
        for j in range(divisions):
            p = round(x+j*width/(len(labels)*divisions)) % width
            length = 14 if j == 0 else 8 if j % 5 == 0 else 5
            draw.line((p, 57-length, p, 57), fill=255, width=5 if j == 0 else 2)
    y, x = np.mgrid[-348:348, -348:348].astype("float32")
    arc = (np.arctan2(y, x)/tau + .5/len(labels)) % 1
    return cv2.remap(np.asarray(strip), width*arc, radius+28-np.hypot(x, y), cv2.INTER_LINEAR)


class Dials:
    """A twelve-second chapter ring and a counter-rotating lower-bulb gauge."""
    def __init__(self):
        roman = "XII I II III IV V VI VII VIII IX X XI".split()
        self.clock = markings(302, roman, 39, 10)
        self.gauge = markings(243, ["0", "", "", "", "100", "75", "50", "25"], 24, 10)
        y, x = np.mgrid[-348:348, -348:348].astype("float32")
        r, a = np.hypot(x, y), np.arctan2(y, x)
        # Turned ridges reflect fixed studio lights as the engraving rotates.
        ridges = np.array([211, 216, 257, 261, 265, 322, 328, 335])
        d = np.abs(r[..., None]-ridges).min(axis=2)
        edge = np.exp(-.6*(d-1)**2)
        reflections = (.45+.18*np.sin(5*a+r*.016) + .16*np.cos(9*a-.7)
                       + .52*np.cos(3*a+.65)**16 + .07*np.sin(5*r))
        intensity = np.clip(reflections*(.38+.86*edge) + .25*np.exp(-d*d*3), .08, 1.3)
        turned = intensity[..., None]*[244, 174, 92] + edge[..., None]*[14, 28, 46]
        # Coin edge, brushed metal and a fine sunburst in the enamel.
        knurl = (r > 327) & (r < 334)
        turned *= (1+knurl*.34*np.cos(384*a))[..., None]
        enamel = (1+.35*np.sin(3*a)+.12*np.cos(.42*r)+.10*np.sin(424*a))[..., None]*[11, 23, 35]
        self.face = np.clip(np.where(((d < 2.6) | ((r > 323) & (r < 335)))[..., None],
                                     turned, enamel), 0, 255).astype("uint8")
        self.letters = np.clip((.75+.43*reflections[..., None])*[225, 174, 103], 0, 255)
        self.alpha = np.clip(np.minimum((r-206)/3, (340-r)/3), 0, 1)[..., None]

    def draw(self, frame, center, phase, level):
        # Engravings turn, but the surface highlights and the two indexes stay put.
        def turn(plate, angle):
            matrix = cv2.getRotationMatrix2D((348, 348), angle, 1)
            return cv2.warpAffine(plate, matrix, plate.shape[::-1])

        text = cv2.max(turn(self.clock, 360*phase), turn(self.gauge, 180-180*level))
        face = self.face.copy()
        face[np.roll(text, 2, axis=0) > 100] = ink
        alpha = text[..., None].astype("float32")/255
        face[:] = face*(1-alpha) + self.letters*alpha
        # Inset lamps form a power-reserve arc around the lower half.
        for i, angle in enumerate(np.linspace(0, np.pi, 21)):
            p = np.rint(348+261*np.array([np.cos(angle), np.sin(angle)])).astype(int)
            cv2.circle(face, p, 6, ink, -1, cv2.LINE_AA)
            lit = i < round(level*21)
            cv2.circle(face, p, 4, shine if lit else (103, 68, 35), -1, cv2.LINE_AA)
            if lit:
                glow(face, p, 17, .92)
        for side, radius in [(-1, 211), (1, 333)]:
            base = np.array([348+side*radius, 348])
            tip = base - [19, 0]
            for s, color in [(1, brass), (-1, shine)]:
                cv2.fillConvexPoly(face, np.array([base, base+[0, 12*s], tip], "int32"),
                                   color, cv2.LINE_AA)
            pivot(face, base, 7)
        y = center[1]
        crop = np.s_[348-y:348+y, :]
        patch = frame[:, center[0]-348:center[0]+348]
        patch[:] = patch*(1-self.alpha[crop]) + face[crop]*self.alpha[crop]


def sun(frame, point, depth):
    """Emissive core, hot limb and a little bloom on the adjacent metal."""
    x, y = np.rint(point).astype(int)
    v, u = np.mgrid[-24:25, -24:25]
    u, v = u+x-point[0], v+y-point[1]
    radius = 14+2*depth
    r = np.hypot(u, v)/radius
    light = np.clip(1-r*r-.28*(u+v)/radius, 0, 1)
    rgb = [246, 115, 19] + light[..., None]*[25, 169, 171]
    rgb += np.exp(-((r-.92)/.09)**2)[..., None]*[35, 138, 131]
    alpha = np.clip((1-r)*radius+1, 0, 1)[..., None]
    patch = frame[y-24:y+25, x-24:x+25]
    patch[:] = patch*(1-alpha) + np.minimum(rgb, 255)*alpha
    glow(frame, point, 86, 1.02+.22*depth)


def bracelet(frame, center, radius, slope, height, width, near):
    """Shade a turned brass tube along a projected ellipse."""
    x, y = center
    patch = frame[y-160:y+160, x-222:x+222]
    v, u = np.mgrid[-160:160, -222:222].astype("float32")
    a = u/radius
    b = (v-slope*a)/height
    # Convert radial error to screen distance along the ellipse normal.
    q = np.hypot(a, b)
    gradient = np.hypot((a-slope*b/height)/radius, b/height)
    d = (q-1)*q/np.maximum(gradient, 1e-5)
    mask = (abs(d) < width+3) & ((b >= 0) == near) & (q > .5)
    angle = np.arctan2(b[mask], a[mask])
    offset = d[mask]/width
    # Two reflected softboxes roll along the rails as their inclinations change.
    light = .63+.25*np.sin(4*angle+slope*.035)
    specular = np.exp(-((offset+.33+.22*np.cos(3*angle))/.26)**2)
    edge = np.exp(-((abs(offset)-.81)/.11)**2)
    turned = (.82-.33*offset)*light + .52*edge
    tick = (np.cos(48*angle) > .96) & (abs(offset) < .68)
    metal = turned[:, None]*[238, 146, 46] + (specular+.45*tick)[:, None]*[193, 183, 168]
    if not near:
        metal *= .66
    under = patch[mask]*np.minimum(1, .27+.45*np.maximum(0, abs(d[mask])-width))[:, None]
    alpha = np.clip(width+.5-abs(d[mask]), 0, 1)[:, None]
    patch[mask] = np.clip(under*(1-alpha)+metal*alpha, 0, 255)


def orbits(frame, center, phase, near):
    # The projected bracelets share two nodes on the meridian. The sun
    # changes track behind the hourglass at the end of each revolution.
    angle = 2*tau*phase - np.pi/2
    swing = np.sin(tau*phase)
    for i, side in enumerate([1, -1]):
        slope = side*78+43*swing
        radius = np.sqrt(210**2-slope**2)
        height = 48+side*16*swing
        bracelet(frame, center, radius, slope, height, 5 if i else 4, near)
        if near:
            for sign in (-1, 1):
                pivot(frame, center+sign*np.array([radius, slope]), 7)
        if i == int(phase*2):
            orb = center + [radius*np.cos(angle), slope*np.cos(angle)+height*np.sin(angle)]
    if (np.sin(angle) > -.35) == near:
        sun(frame, orb, np.sin(angle))


def hatch(frame, center, side, opening):
    """Pair of hinged brass leaves cut from the cap. side = +1 at the base."""
    y, x = center[1]+side*158, center[0]
    if opening > 0:
        # Expose a dark chute through the cut edge of the cap.
        gap = round(37*opening)
        aperture = frame[y-22:y+23, x-gap:x+gap+1]
        depth = np.linspace(-1, 1, 2*gap+1)**4
        aperture[:] = aperture*.14 + depth[None, :, None]*[106, 62, 24]
        for s in (-1, 1):
            edge = np.array([[x+s*gap, y-side*23], [x+s*gap, y+side*15]])
            line(frame, edge, (87, 52, 17), 5)
            line(frame, edge-[s, 0], shine, 1)
    for s in (-1, 1):
        hinge = np.array([x+s*39, y+side*13])
        a = opening*1.37
        axis = np.array([-s*np.cos(a), side*np.sin(a)])
        normal = np.array([s*np.sin(a), side*np.cos(a)])
        door = hinge + np.outer([0, 38], axis)
        for d, width, color in [(0, 11, ink), (0, 9, brass), (-2, 2, shine), (2, 2, (105, 54, 18))]:
            line(frame, door+d*normal, color, width)
        for along in (9, 12, 33, 36):
            line(frame, hinge+along*axis + np.outer([-4, 4], normal), (92, 44, 10))
        pivot(frame, hinge, 6)
