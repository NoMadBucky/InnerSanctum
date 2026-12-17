"""Opening shot, composed in the polished hourglass photograph's coordinates."""
import cv2
import numpy as np
from PIL import Image


LID_MARGIN = 32


def crystal(rng, steps=60):
    """Turn one irregular grain in front of a softbox. Cache premultiplied RGBA."""
    # Clip parallel camera rays against a set of planes. The near intersections
    # give the facets and their normals; the far ones give the amber thickness.
    normals = rng.normal(size=(26, 3))
    normals /= np.linalg.norm(normals, axis=1, keepdims=True)
    normals = np.vstack([normals, np.eye(3), -np.eye(3)])
    planes = normals * rng.uniform(.9, 1.19, (len(normals), 1)) / [1, .83, .68]
    axis = rng.normal(size=3)
    axis /= np.linalg.norm(axis)
    y, x = np.mgrid[-1.4:1.4:72j, -1.4:1.4:72j].astype("float32")
    grain = []
    for angle in np.arange(steps)*(2*np.pi/steps):
        rotation, _ = cv2.Rodrigues(axis*angle)
        a, b, c = (planes @ rotation).astype("float32").T[:, :, None, None]
        z = (1-a*x-b*y) / np.where(abs(c) < 1e-5, 1e-5, c)
        front = z[c[:, 0, 0] > 0].min(axis=0)
        back = z[c[:, 0, 0] < 0].max(axis=0)
        thickness = np.maximum(0, front-back)
        alpha = np.clip(thickness*16, 0, 1)
        # Small fractures travel with the stone, not with the camera.
        u, v, w = (np.dstack([x, y, front]) @ rotation.T).transpose(2, 0, 1)
        relief = .007*np.sin(26*u+8*w)*np.cos(19*v+10*w) + .005*np.cos(43*w-14*v)
        dy, dx = np.gradient(cv2.GaussianBlur(front+relief, (5, 5), .8), x[0, 1]-x[0, 0])
        nz = 1/np.sqrt(1+dx*dx+dy*dy)
        nx, ny = -dx*nz, -dy*nz
        light = np.maximum(0, -.53*nx-.79*ny+.30*nz)
        glint = np.maximum(0, -.36*nx-.52*ny+.774*nz)**26
        rim = np.maximum(0, .82*nx+.14*ny+.55*nz)**14
        through = np.exp(-1.35*thickness)
        rgb = ([89, 38, 6] + light[..., None]*[184, 132, 44]
               + through[..., None]*[182, 153, 78] + (glint+rim)[..., None]*[392, 407, 370])
        grain.append(np.dstack([np.minimum(rgb, 255)*alpha[..., None], alpha]))
    return np.array(grain, dtype="float32")


def wide_plate(image):
    # The icon crops the top 22 pixels of the lid. Continue its brushed
    # metal around the elliptical rim and feather the backdrop out to teal
    # so the camera can pull all the way back without stretching the edges.
    plate = cv2.copyMakeBorder(image, LID_MARGIN, 0, 0, 0, cv2.BORDER_REPLICATE)
    y, x = np.ogrid[-LID_MARGIN:1024, :1024]
    rim = 50-72*np.sqrt(np.maximum(0, 1-((x-510)/322)**2))
    background = np.array([1, 16, 22])
    border = np.minimum(np.minimum(x, 1023-x), np.minimum(y, 1023-y))
    # The lettering-free teal background has virtually no red; protect
    # the warm reflections on the caps when softening the four edges.
    metal = np.clip((plate[:, :, 0].astype(float)-5)/11, 0, 1)
    edge = np.maximum(metal, np.clip(border/175, 0, 1))
    lid = y[:LID_MARGIN]-rim
    edge[:LID_MARGIN] *= np.clip(lid+1, 0, 1)
    plate = plate*edge[..., None] + background*(1-edge[..., None])
    plate[:LID_MARGIN] += np.exp(-((lid-1)/1.3)**2)[..., None]*[106, 85, 62]
    return np.clip(plate, 0, 255).astype("uint8")


class HourglassShot:
    def __init__(self, path, size):
        self.size = size
        with Image.open(path) as source:
            image = np.array(source.convert("RGB").resize((1024, 1024)))
        y, x = np.ogrid[:1024, :1024]
        red, green, blue = image.astype(int).transpose(2, 0, 1)
        # Remove photographed grains only in the air between throat and pile.
        # Preserve glass reflections, the pinch, and the original mound.
        air = ((y > 520) & (y < 758 + .46*abs(x-512)) &
               (abs(x-512) < 9 + .48*(y-520)))
        grain = air & (red > green*1.13) & (green > blue*1.35) & (red > 67)
        column = (y > 526) & (y < 753) & (abs(x-511) < 10)
        mask = cv2.dilate((grain | column).astype("uint8"), np.ones((3, 3), "uint8"))
        self.plate = cv2.inpaint(image, mask, 6, cv2.INPAINT_NS)
        self.wide = wide_plate(self.plate)
        rng = np.random.default_rng(1903)
        shapes = [crystal(rng) for _ in range(8)]
        self.grains = []
        for i in range(540):
            radius = rng.uniform(1.05, 3.5) if i < 360 else rng.uniform(.38, 1.15)
            drift = rng.normal(0, 11 if rng.random() < .85 else 33)
            self.grains.append((rng.uniform(-1, 1), rng.random(), rng.uniform(.84, 1.1),
                                drift, rng.normal(0, 1.5), radius,
                                rng.uniform(-1.3, 1.3), shapes[rng.integers(len(shapes))]))
        self.grains.sort(key=lambda grain: grain[0])
        h, w = size[1], size[0]
        v, u = np.mgrid[:h, :w]
        edge = ((u-w/2)/(w*.66))**2 + ((v-h*.49)/(h*.62))**2
        self.vignette = np.clip(1-.40*edge, .42, 1).astype("float32")[:, :, None]

    def pour(self, shot, t, scale, transform):
        # Composite back to front *after* the camera move so a macro grain
        # gets dozens of samples across its face, rather than enlarged pixels.
        for z, phase, speed, drift, offset, radius, spin, shape in self.grains:
            u = (phase+t*speed) % 1
            x = 511 + offset + drift*u
            depth = .34*u + .66*u*u
            y = 518 + (240 + .46*abs(x-512))*depth
            cx, cy = transform @ [x, y, 1]
            span = radius*scale*2.8*(1 + .22*z)
            side = int(np.ceil(span)) + 6
            left, top = round(cx-side/2), round(cy-side/2)
            x0, y0 = max(0, left), max(0, top)
            x1, y1 = min(self.size[0], left+side), min(self.size[1], top+side)
            if x1 <= x0 or y1 <= y0:
                continue
            facet = shape[round((phase+spin*t)*len(shape)) % len(shape)]
            k = span/len(facet)
            pose = np.array([[k, 0, cx-left-span/2], [0, k, cy-top-span/2]])
            gem = cv2.warpAffine(facet, pose, (side, side))
            # Narrow focal plane and a short shutter streak in the direction of fall.
            blur = .48 + scale*.50*(z-.22)**2
            gem = cv2.GaussianBlur(gem, (0, 0), blur, sigmaY=blur+.16*u*scale,
                                   borderType=cv2.BORDER_CONSTANT)
            gem = gem[y0-top:y1-top, x0-left:x1-left]
            patch = shot[y0:y1, x0:x1]
            patch[:] = patch*(1-gem[:, :, 3:]) + gem[:, :, :3]*(.88+.12*z)

    def frame(self, t, music, announce, *, opening=False):
        # A slow macro push during the credit. Pull focus and dolly back on
        # the title cue; the hourglass stays continuous behind the typography.
        u = np.clip((t-announce)/(4.9 if opening else 1.12), 0, 1)
        ease = u*u*(3-2*u)
        push = 1.53 + .07*min(t/announce, 1)
        # Ease in log magnification so the full glass settles gently into
        # view. Once the lens stops at 11s, the grains keep falling.
        scale = push**(1-ease)*.36**ease if opening else push*(1-ease)+.91*ease
        # Open on just the falling column, reaching the throat on the first horn.
        close = 1 - np.clip(t/music, 0, 1)
        close = close*close*(3-2*close)
        scale += 2.15*close
        scale *= self.size[0]/(880 if opening else 960)
        throat = .40 + .024*ease if opening else .5
        transform = np.array([[scale, 0, self.size[0]/2-512*scale],
                              [0, scale, self.size[1]*throat-(517+115*close)*scale]])
        camera = transform.copy()
        if opening:
            camera[1, 2] -= LID_MARGIN*scale
        shot = cv2.warpAffine(self.wide if opening else self.plate, camera, self.size, flags=cv2.INTER_CUBIC,
                              borderMode=cv2.BORDER_REPLICATE)
        if close > .01:
            shot = cv2.GaussianBlur(shot, (0, 0), 3*close)
        # Ramp out of slow motion as the lens pulls away from the grains.
        elapsed = min(t, music)
        self.pour(shot, t-.74*elapsed*(1-.5*elapsed/music), scale, transform)
        # The opening title sits below the stream. Only the lesson needs
        # the defocused, dark backdrop behind its central lettering.
        if not opening and ease > .01:
            shot = cv2.GaussianBlur(shot, (0, 0), .1+4*ease)
        shot = shot*self.vignette*(1 if opening else .96-.63*ease)
        return Image.fromarray(shot.astype("uint8")).convert("RGBA")
