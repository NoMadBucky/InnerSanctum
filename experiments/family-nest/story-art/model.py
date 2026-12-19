"""Build the little clay theatre. Blender is only needed to regenerate the art."""

import argparse
import json
import math
import random
import tempfile
from functools import lru_cache
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
from scipy.interpolate import CubicSpline

parser = argparse.ArgumentParser()
parser.add_argument("parts", nargs="*", help="Only rebuild these pieces")
parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "site/assets")
parser.add_argument("--draft", action="store_true")
args = parser.parse_args()
args.out.mkdir(parents=True, exist_ok=True)
manifest = args.out / "stage.json"
pieces = json.loads(manifest.read_text()) if manifest.exists() else {}
work = tempfile.TemporaryDirectory()

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 4 if args.draft else 18
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 2
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = -0.28
scene.world = bpy.data.worlds.new("Daylight")
scene.world.color = (0.46, 0.51, 0.62)
camera = bpy.data.cameras.new("Ortho")
camera.type = "ORTHO"
scene.camera = bpy.data.objects.new("Camera", camera)
scene.collection.objects.link(scene.camera)
angle = math.radians(11)
scene.camera.rotation_euler.x = pi / 2 - angle


def light(position, power, size, color):
    data = bpy.data.lights.new("Softbox", "AREA")
    data.energy = power
    data.shape = "DISK"
    data.size = size
    data.color = color
    obj = bpy.data.objects.new("Softbox", data)
    obj.location = position
    obj.rotation_euler = (Vector((0, 0, 0.8)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(obj)


light((-5, -5, 8), 850, 5, (1, 0.87, 0.72))
light((4, 1, 6), 1000, 4.5, (1, 0.79, 0.53))
light((3, -6, 3), 190, 6, (0.81, 0.90, 1))


@lru_cache(None)
def rgb(hexcode):
    return tuple((int(hexcode[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


@lru_cache(None)
def finish(color, kind="clay"):
    mat = bpy.data.materials.new(color)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    inputs = bsdf.inputs
    if color == "paint":
        paint = nodes.new("ShaderNodeVertexColor")
        paint.layer_name = "paint"
        links.new(paint.outputs["Color"], inputs["Base Color"])
    else:
        inputs["Base Color"].default_value = (*rgb(color), 1)
    inputs["Roughness"].default_value = 0.22 if kind == "glass" else 0.73
    inputs["Specular IOR Level"].default_value = 0.32 if kind == "glass" else 0.18
    if kind == "clay":
        grain = nodes.new("ShaderNodeTexNoise")
        links.new(nodes.new("ShaderNodeTexCoord").outputs["Object"], grain.inputs["Vector"])
        grain.inputs["Scale"].default_value = 57
        grain.inputs["Detail"].default_value = 3
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = 0.018
        bump.inputs["Strength"].default_value = 0.32
        links.new(grain.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], inputs["Normal"])
        inputs["Sheen Weight"].default_value = 0.08
    return mat


def mesh(rings, color, kind="clay", paint=None):
    n = len(rings[0])
    faces = [(i + j, i + (j + 1) % n, i + n + (j + 1) % n, i + n + j)
             for i in range(0, (len(rings) - 1) * n, n) for j in range(n)]
    faces.extend([tuple(range(n - 1, -1, -1)), tuple(range(len(rings) * n - n, len(rings) * n))])
    geo = bpy.data.meshes.new("Sculpt")
    geo.from_pydata([point for ring in rings for point in ring], [], faces)
    geo.polygons.foreach_set("use_smooth", [True] * len(geo.polygons))
    if paint is not None:
        attr = geo.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
        attr.data.foreach_set("color", np.array(paint, dtype=np.float32).ravel())
    geo.materials.append(finish(color, kind))
    obj = bpy.data.objects.new("Sculpt", geo)
    scene.collection.objects.link(obj)
    return obj


def ball(center, radii, color, rotation=0, kind="clay", n=28):
    rings = []
    for a in np.linspace(-pi / 2 + 0.001, pi / 2 - 0.001, n // 2 + 2):
        rings.append([(radii[0] * cos(a) * cos(tau * k / n), radii[1] * cos(a) * sin(tau * k / n),
                       radii[2] * sin(a)) for k in range(n)])
    obj = mesh(rings, color, kind)
    obj.location = center
    obj.rotation_euler.y = rotation
    return obj


def stroke(points, radii, color, depth=1, normal=(0, -1, 0), count=20, sides=16):
    """Sweep a varying elliptical section along a bent stem, plume or twig."""
    path = CubicSpline(np.linspace(0, 1, len(points)), points)
    width = CubicSpline(np.linspace(0, 1, len(radii)), radii, bc_type="natural")
    steps = np.linspace(0, 1, count)
    rings = []
    for pos, tangent, r in zip(path(steps), path(steps, 1), width(steps)):
        tangent = Vector(tangent).normalized()
        across = Vector(normal).cross(tangent).normalized()
        front = tangent.cross(across)
        r = max(r, 0.001)
        rings.append([Vector(pos) + across * (r * cos(tau * j / sides)) +
                      front * (r * depth * sin(tau * j / sides)) for j in range(sides)])
    return mesh(rings, color)


def render(name, bounds, draw, density=235):
    if args.parts and name not in args.parts:
        return
    random.seed(name.split("-")[0] if name.startswith("nest") else name)
    for obj in list(scene.objects):
        if obj.type == "MESH":
            bpy.data.meshes.remove(obj.data, do_unlink=True)
    draw()
    x, z, w, h = bounds
    if args.draft:
        density = round(density * 0.51)
    width, height = round(w * density), round(h * density)
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    camera.ortho_scale = max(width, height) / density
    scene.camera.location = (x, -30 * cos(angle), 30 * sin(angle) + z / cos(angle))
    scene.render.filepath = str(Path(work.name) / f"{name}.png")
    bpy.ops.render.render(write_still=True)
    with Image.open(scene.render.filepath) as frame:
        box = frame.getchannel("A").getbbox()
        left, top, right, bottom = box
        if not left or not top or right == width or bottom == height:
            print(f"Edge: {name} {box} / {width}x{height}", flush=True)
        frame.crop(box).save(args.out / f"{name}.webp", quality=91, method=5)
        pieces[name] = [round(v, 5) for v in (
            x + (left - width / 2) / density, -z + (top - height / 2) / density,
            (right - left) / density, (bottom - top) / density)]
        manifest.write_text(json.dumps(dict(sorted(pieces.items())), indent=2) + "\n")
        print("Built", name, pieces[name], flush=True)


colors = {
    "blue": ("70bbd8", "4b99ca", "3678a6", "ffefc7"),
    "rose": ("fa917c", "e06a5a", "c55949", "ffebc4"),
    "mint": ("8ac292", "56a586", "388573", "fff0c9"),
    "honey": ("ffbf4b", "f29638", "d9722a", "fff1c6"),
    "lilac": ("b7a0de", "8c79c5", "7863a4", "fff0d5"),
    "peach": ("ff9434", "f66b23", "d54c1f", "ffeecc"),
    "pink": ("ff8db8", "ed5893", "c23b7b", "fff0dd"),
}


def bird(palette, sleepy=False, elder=False, chick=False, flying=False):
    body, wing, tip, bib = colors[palette]
    # Hand-shaped continuous silhouette from the belly to the crown.
    profile = CubicSpline(
        np.arccos(1 - 2 * np.array([0, .065, .18, .38, .55, .67, .80, .92, 1])) / pi,
        [[-.06, .001], [-.07, .60], [-.07, .88], [0, 1], [.09, .916],
         [.15, .874], [.22, .78], [.24, .56], [.23, .001]],
        bc_type=((1, [0, 3.8]), (1, [0, -3.1])))
    surface, paint = [], []
    blue = np.asarray(rgb(body))
    ivory = np.asarray(rgb(bib))
    rose = np.asarray(rgb("ff815e"))
    for i in range(133):
        t = i / 132
        v = .5 - .5 * cos(pi * t)
        z = 2.65 * v
        dx, radius = profile(t)
        ring = []
        for j in range(150):
            a = j * tau / 150
            x, y = dx + radius * cos(a), .91 * radius * sin(a)
            ring.append((x, y, z))
            b = ((x - .54) / .69) ** 2 + ((z - .78) / .81) ** 2
            b = min(1, max(0, (1 - b) * 9)) if y < 0 else 0
            blush = .64 * math.exp(-(((x - .16) / .195) ** 2 + ((z - 1.71) / .116) ** 2)) if y < 0 else 0
            shade = blue * (1 - .14 * (1 - v))
            if elder:
                shade = shade * .88 + ivory * .12
            c = (shade * (1 - b) + ivory * b) * (1 - blush) + rose * blush
            paint.append((*c, 1))
        surface.append(ring)
    mesh(surface, "paint", paint=paint)
    # Small folded tail, then a layered wing.
    if not chick:
        for i in range(3):
            stroke([(-.43, .14, .71), (-1.04, .13, .52 + i * .12), (-1.52 - i * .08, .08, .49 + i * .22)],
                   [.06, .18, .172, .105, .008], [tip, wing, body][i], .73)
    if flying:
        for i in range(4):
            stroke([(-.47, -.63, 1.21), (-1.12, -.8, 1.30 + .17 * i), (-1.95 + i * .19, -.7, 1.40 + i * .39)],
                   [.13, .29, .22, .17, .02], [tip, wing, wing, body][i], .69)
        ball((-.75, -.78, 1.32), (.58, .25, .44), body, .49)
    else:
        for i in range(3):
            stroke([(-.32, -.72, 1.18), (-.71, -.705, .79 + i * .114),
                    (-1.10 - .085 * i, -.57, .51 + i * .143)],
                   [.06, .23, .216, .124, .012], [tip, wing, wing][i], .78)
        stroke([(-.22, -.73, 1.55), (-.44, -.88, 1.28), (-.77, -.83, .99), (-1.13, -.69, .84)],
               [.035, .299, .376, .346, .28, .20, .008], wing, .65, count=32, sides=32)
        for i in range(3):
            ball((-.44 - i * .13, -1.106 + .017 * i, 1.17 + .098 * (i % 2)), (.034, .021, .061),
                 body, .83, n=14)
    # A soft split crest, silvered with age.
    for i in range(2):
        stroke([(.33, 0, 2.53), (.088 - i * .07, -.013, 2.64 + i * .075),
                (-.20 + .14 * i, -.016, 2.81 + .105 * i)],
               [.035, .12, .108, .075, .01], "fff4de" if elder else body, .82)
    if elder:
        for i in range(3):
            stroke([(-.13, -.70, 1.97 - i * .065), (-.24, -.65, 1.98 - i * .058),
                    (-.38 - i * .025, -.55, 2.07 - i * .085)],
                   [.003, .038, .032, .004], "fff2d2", .55)
    if sleepy:
        stroke([(.184, -.76, 1.964), (.34, -.775, 1.89), (.502, -.723, 1.962)],
               [.013, .034, .035, .013], "482824", 1.02)
    else:
        r = .171 if chick else .149
        ball((.347, -.741, 1.986), (r, r * .77, r * 1.07), "321e1b", kind="glass", n=44)
        ball((.309, -.833, 2.054), (.042, .038, .042), "fffcf0", kind="glass")
        ball((.406, -.848, 1.99), (.016, .013, .016), "ffe3c0", kind="glass", n=14)
    for i in range(3):
        ball((.05 + i * .077, -.802 - i * .0008, 1.710 + (i % 2) * .032), (.021, .018, .021), "ffe0bb", n=12)
    # The top and bottom bills meet at a slight smile.
    gap = .085 if chick else 0
    stroke([(.674, -.51, 1.72), (.889, -.595, 1.69 - gap), (1.095, -.59, 1.74 - 2 * gap)],
           [.02, .098, .10, .054, .013], "ce6626", 1.48)
    stroke([(.673, -.495, 1.79), (.877, -.60, 1.86 + gap), (1.133, -.592, 1.764 + 2 * gap)],
           [.025, .136, .141, .089, .012], "ffad32", 1.36)
    ball((.865, -.797, 1.899 + gap), (.034, .008, .016), "bb5a25", .12, n=14)


def egg(green, hatched):
    base = "96dbaa" if green else "ffcd62"
    rings = []
    for j in range(54):
        ring = []
        for i in range(120):
            a = tau * i / 120
            top = .23 + .156 * math.asin(sin(9 * a)) if hatched else pi / 2 - .001
            t = -.4999 * pi + (top + .4999 * pi) * j / 53
            r = .522 * cos(t) * (1 - .144 * sin(t))
            ring.append((r * cos(a), r * sin(a), .719 * (1 + sin(t))))
        rings.append(ring)
    mesh(rings, base)


for palette in colors:
    parent = palette in ("blue", "rose")
    poses = ("awake", "asleep", "elder", "rest", "fly", "soar") if parent else ("awake", "chick", "fly")
    for pose in poses:
        render(f"{palette}-{pose}", (-.45, 1.36, 3.62, 3.35),
               lambda: bird(palette, pose in ("asleep", "rest"), pose in ("elder", "rest", "soar"),
                            pose == "chick", pose in ("fly", "soar")), 248 if parent else 155)
for name in ("green", "gold"):
    for state in ("egg", "shell"):
        render(f"{name}-{state}", (0, .70, 1.25, 1.65), lambda: egg(name == "green", state == "shell"), 280)


def nest(front):
    # Split the weave through the side seams so the eggs can move inside it.
    if not front:
        ball((0, 0, .15), (2.89, 2.03, .51), "703914", n=112)
        ball((0, 0, -.37), (2.38, 1.68, .61), "934a1c", n=100)
    straw = ["b86427", "c67c38", "d99546", "e2a95c", "ba682e", "d18739"]
    for row, (rx, z) in enumerate([(1.66, -.74), (2.18, -.48), (2.57, -.19), (2.84, .14),
                                   (2.98, .50), (3.05, .828)]):
        for j in range(2):
            points, widths = [], []
            for i in range(120):
                a = (pi if front else 0) + (i / 119 * (pi + .05) - .025)
                phase = a * (5 + row % 3) + row * 2 + j * pi
                radius = rx + .128 * cos(phase) + .055 * cos(3 * a + row * .63)
                altitude = z + .15 * sin(phase) + .06 * cos(a * 4 + 1.3) + .042 * sin(3 * a + row)
                if sin(a) < 0:
                    altitude -= .148 * sin(a) ** 6
                points.append((radius * cos(a), radius * .71 * sin(a), altitude))
                widths.append(.151 + .012 * cos(5 * a + row) + .013 * sin(8 * a + j))
            stroke(points, widths, straw[(row * 2 + j + row // 2) % len(straw)], .95, (0, 0, 1), 235)
    # Thin irregular ends tucked into the coils.
    for j in range(22):
        a = random.uniform(.13, pi - .13) + (pi if front else 0)
        b = a + random.choice([-1, 1]) * random.uniform(.35, .73)
        z = random.uniform(.02, .75)
        r = 3.07 + .32 * z
        end = random.uniform(-.55, .55)
        path = [((r + .09 * sin(t * pi) - .31 * (1 - t)) * cos(a + t * (b - a)),
                 (r * .71 - .32 * (1 - t) + .085 * sin(t * pi)) * sin(a + t * (b - a)),
                 z + t * end + .094 * sin(t * pi)) for t in np.linspace(0, 1, 7)]
        stroke(path, [.016, .052, .058, .039, .005], random.choice(straw), normal=(0, 0, 1))


render("nest-back", (0, 0, 7.48, 3.7), lambda: nest(False), 205)
render("nest-rim", (0, 0, 7.48, 3.7), lambda: nest(True), 235)


def branch():
    # The coordinates on the two ledges are also landing marks for the fledglings.
    trunk = [(-12, .2, -3.28), (-7.6, 0, -2.16), (-5.1, .11, -1.34),
             (-3.0, 0, -1.13), (-.6, 0, -1.56), (1.94, 0, -1.35),
             (4.3, .1, -.84), (6, .3, -.56), (8.8, 0, .51), (12, .5, 1.87)]
    radii = [.78, .72, .64, .58, .478, .42, .34, .30, .211, .09]
    stroke(trunk, radii, "95512b", count=155, sides=44)
    data = CubicSpline(np.arange(len(trunk)), np.array([(*p, r) for p, r in zip(trunk, radii)]))
    for i in range(78):
        a = random.uniform(.3, 7.93)
        p = random.uniform(-1, 1.1)
        distance = random.uniform(.11, .78)
        marks = []
        for j in range(9):
            x, y, z, r = data(a + distance * j / 8)
            f = p + .053 * sin(j * .84 + i) + .008 * j
            marks.append((x, y - r * cos(f), z + r * sin(f)))
        stroke(marks, [.002, .019, random.uniform(.019, .052), .002],
               random.choice(["85411f", "ab6331", "b4703e", "6f371c"]), .64, count=14, sides=8)
    for points, radii in [
        ([(-5.4, .15, -1.44), (-4.98, .2, -.65), (-4.52, .25, -.28), (-3.55, .5, .22)],
         [.36, .299, .2, .14, .06]),
        ([(-4.87, .2, -.6), (-5.71, .23, -.23), (-6.62, .21, .33), (-7.46, .31, .43)],
         [.207, .17, .1, .027]),
        ([(3.36, .13, -1), (4.22, .3, -.21), (4.98, .38, .045), (5.78, .52, .70)],
         [.245, .19, .115, .03]),
        ([(5.01, .01, -.73), (6, -.07, -.99), (6.87, -.04, -.92), (8.73, 0, -.11)],
         [.22, .14, .07, .024]),
    ]:
        stroke(points, radii, "8a4923", count=42)


def leaf(origin, angle, length, color, bend=0, width=.23):
    tip = Vector((sin(angle), 0, cos(angle)))
    cross = Vector((cos(angle), 0, -sin(angle)))
    pts = [Vector(origin) + tip * (length * t) + cross * (bend * t * t * length)
           + Vector((0, -.07 * length * sin(pi * t), 0)) for t in np.linspace(0, 1, 7)]
    stroke(pts, [v * width * length for v in (.07, .84, 1, .85, .5, .026)], color, .35, count=30)
    vein = [p + Vector((0, d * length, 0)) for p, d in zip(pts, [-.014, -.064, -.082, -.083, -.07])]
    stroke(vein, [.008, .014 * length, .002], "c7d77d", count=10, sides=8)


def flora(small):
    # A spray points right so it can be turned around a branch joint.
    pts = [(0, 0, 0), (.43, 0, .26), (.84, 0, .54), (1.35, 0, .72), (1.83, 0, .78)]
    stroke(pts, [.082, .07, .055, .04, .009], "875729")
    if small:
        leaf(pts[1], -.29, .81, "81a542", -.15)
        leaf(pts[1], 1.91, 1.08, "96b848", -.10)
        leaf(pts[2], .3, .80, "678f42", .09, .259)
        leaf(pts[3], 2.16, .78, "5b8d46", -.18)
        leaf(pts[3], 1.15, .94, "b4c959", .225)
    else:
        leaf((.07, .13, .06), -.46, 1.18, "658536", .16)
        leaf(pts[1], .076, 1.32, "98b439", -.29, .265)
        leaf(pts[1], 2.08, 1.43, "518049", -.29)
        leaf(pts[2], .29, 1.16, "719e39", .11, .272)
        leaf(pts[3], 2.24, 1.31, "82a439", -.23)
        leaf(pts[3], 1.07, 1.47, "aac74c", .23)


def blossom(pink):
    for i in range(5):
        a = i * tau / 5 + .21
        ball((.315 * sin(a), .05 * cos(a), .315 * cos(a)), (.216, .144, .30),
             "ffa499" if pink else "fff4dd", a)
    ball((0, -.147, 0), (.216, .17, .216), "f59c18")
    for i in range(9):
        ball((.13 * sin(i * 2.4), -.28, .13 * cos(i * 2.4)), (.038, .028, .038), "ffca44", n=12)


def cloud():
    for x, z, radius in [(-2, .25, .49), (-1.44, .39, .72), (-.90, .37, .55),
                         (-.38, .66, 1.13), (.63, .43, .72), (1.36, .32, .54), (1.88, .18, .34)]:
        ball((x, .21 * sin(x * 4), z), (radius * 1.36, radius, radius), "fffaf0", n=52)
    ball((-.12, -.12, .036), (2.49, .87, .52), "fffaf0", n=52)


def heart():
    outline = []
    for i in range(72):
        a = -i * tau / 72
        outline.append(Vector((sin(a) ** 3, 0,
                               (13 * cos(a) - 5 * cos(2*a) - 2 * cos(3*a) - cos(4*a) + 2) / 16)))
    mesh([[p * cos(a) + Vector((0, .566 * sin(a), 0)) for p in outline]
          for a in np.linspace(-pi * .499, pi * .499, 38)], "f25945")


def sapling():
    # The fork holds a second nest at the same local origin as the first.
    stroke([(2.6, .4, -16), (2.15, .1, -10), (1.06, .2, -6.7), (1.23, .1, -4),
            (.63, 0, -2), (-1.39, .1, -1.16), (-3.38, 0, -.49), (-4.36, 0, .44)],
           [1.32, 1.24, 1.02, .67, .55, .43, .21, .035], "995338", count=100)
    for path, size in [
        ([(1.13, -4), (1.57, -2.1), (2.51, -1.11), (4.02, -.55), (5.14, .61)], .53),
        ([(3.2, -.82), (3.69, -.11), (3.71, 1.08)], .16),
        ([(-2.3, -.94), (-3, -.28), (-3.67, 1.53)], .21),
        ([(1.11, -6.69), (-.18, -5.76), (-1.41, -4.1), (-3.5, -3.14)], .61),
        ([(-1.42, -4.13), (-1.77, -3.5), (-1.75, -2.72)], .15),
        ([(1.55, -8.45), (3.33, -6.19), (4, -4.32), (5.36, -2.9)], .7),
    ]:
        stroke([(x, .06, z) for x, z in path], [size, size * .62, size * .32, .025], "995338", count=48)
    for x, z, length in [(1.12, -4, 1.6), (.84, -4.8, .55), (1.17, -7.6, 1.37), (2.3, -6.76, .63)]:
        stroke([(x, -.56, z), (x-.09, -.66, z-length*.55), (x+.05, -.73, z-length)],
               [.012, .086, .012], "bb7852", .64)


def keepsake():
    # Centre is the grip point. The blossom is attached separately in the theatre.
    stroke([(-1.04, 0, -.11), (-.65, 0, -.09), (0, 0, 0), (.52, 0, .18), (1.01, 0, .22)],
           [.04, .083, .078, .061, .025], "a55924")
    stroke([(-.65, 0, -.11), (-.82, 0, .01), (-.91, 0, .14)], [.061, .043, .014], "914727")
    stroke([(.43, 0, .14), (.6, 0, .32), (.68, 0, .52)], [.06, .049, .014], "914727")
    leaf((.68, .03, .17), 1.36, .65, "75a33d", width=.29)
    leaf((.65, .02, .38), -.51, .51, "9aba48", width=.3)


def winter():
    stroke([(0, 0, 0), (.52, 0, .32), (1.5, 0, .78), (1.96, 0, 1.15)],
           [.107, .068, .045, .014], "88432a")
    stroke([(.61, .02, .36), (.92, .02, .9), (.94, .01, 1.49)], [.071, .054, .019], "82482f")
    stroke([(1.19, 0, .65), (1.54, 0, .66), (2.22, 0, .41)], [.057, .044, .013], "82482f")
    for x, z in [(.98, 1.25), (1.22, 1.21), (1.14, 1.45), (1.86, .62), (2.12, .46)]:
        ball((x, -.12, z), (.138, .138, .147), "d84336")
    for x, z, r in [(.67, .56, .45), (1.12, .817, .46), (1.58, .918, .32), (1.1, 1.56, .21)]:
        ball((x, -.065, z), (r, .24, .137), "f0f6ff", -.46)


def butterfly_wing():
    for x, z, a, b, angle in [(.41, .54, .386, .72, .79), (.442, -.02, .36, .428, 1.28)]:
        ball((x, 0, z), (a, .091, b), "aa4426", angle)
        ball((x, -.061, z), (a*.83, .07, b*.86), "ff9d18", angle)
    for x, z in [(.63, .94), (.82, .77), (.86, .54), (.68, -.14), (.51, -.235)]:
        ball((x, -.118, z), (.071, .038, .07), "fff5c1")


render("sapling", (.5, -7.46, 12, 19.4), sapling, 74)
render("keepsake", (.14, .36, 2.7, 1.56), keepsake, 212)
render("winter", (1.18, .84, 2.9, 2.38), winter, 172)
render("butterfly", (.46, .39, 1.58, 1.9), butterfly_wing, 137)
render("bough", (0, -.6, 24.6, 7.55), branch, 133)
render("leaves", (1.29, .66, 3.88, 2.85), lambda: flora(False), 178)
render("sprig", (1.12, .49, 3.05, 2.11), lambda: flora(True), 195)
render("daisy", (0, 0, 1.46, 1.46), lambda: blossom(False), 145)
render("bloom", (0, 0, 1.46, 1.46), lambda: blossom(True), 148)
render("cloud", (-.17, .56, 5.46, 2.92), cloud, 123)
render("heart", (0, 0, 2.38, 2.36), heart, 94)
