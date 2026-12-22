"""Lokacja warsztat: warsztat wykuty w skale przy kolumnie 12, w świetle lampy.

Komora z płaskim stropem. Na środku ogromna ładowarka przodem do kamery, z łyżką opuszczoną na
spąg. Pod lewą ścianą stół warsztatowy z imadłem, nad nim narzędzia na ścianie. Pod prawą ścianą
beczki z olejem i blaszana szafka operatora z paskiem taśmy z nazwiskiem (nieczytelnym).
Ze stropu zwisa łańcuch wciągnika.

Warianty: z ładowarką; pusty, kiedy ładowarka pojechała odgarnąć rumowisko (zostały plamy oleju
i ślady opon).
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import Box, poly, rect
from palette import P

W, H = 640, 240
VARIANTS = {
    "warsztat": {"pora": "lampa", "ladowarka": True},
    "warsztat_pusty": {"pora": "lampa", "ladowarka": False},
}
BOX = Box(320, 100, 150, 40, 490, 168)


def bench(d, b):
    """Stół pod lewą ścianą: blat, front, nogi, imadło; narzędzia na ścianie nad nim."""
    k0, k1, depth = 1.25, 2.1, 0.13
    poly(d, [b.pt(0, 0.62, k0), b.pt(0, 0.62, k1), b.pt(depth, 0.62, k1), b.pt(depth, 0.62, k0)], "cu3")
    poly(d, [b.pt(depth, 0.62, k0), b.pt(depth, 0.62, k1), b.pt(depth, 0.67, k1), b.pt(depth, 0.67, k0)], "cu2")
    for k in (k0 + 0.05, (k0 + k1) / 2, k1 - 0.05):
        a, c = b.pt(depth, 0.67, k), b.pt(depth, 1.0, k)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["cu1"], width=max(2, round(k * 2)))
    x, y = b.pt(depth * 0.6, 0.62, 1.75)                                    # imadło
    rect(d, x - 9, y - 12, x + 7, y - 1, "g3")
    rect(d, x - 12, y - 16, x - 6, y - 8, "g4")
    d.line([(round(x - 14), round(y - 10)), (round(x + 10), round(y - 10))], fill=P["g4"], width=2)
    # tablica z narzędziami na ścianie
    poly(d, b.quad(0, 0.3, 0, 0.55, 1.3, 2.0), "cu2")
    rnd = random.Random(5)
    for i in range(7):
        k = 1.36 + i * 0.09
        a, c = b.pt(0, 0.34, k), b.pt(0, 0.34 + rnd.uniform(0.1, 0.18), k)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P[rnd.choice(("g4", "g5", "red2"))],
               width=max(2, round(k * 1.5)))


def barrels(d, b):
    """Beczki z olejem pod prawą ścianą."""
    for u, k, mat in ((0.9, 1.55, "red2"), (0.78, 1.45, "red1"), (0.9, 1.3, "navy")):
        x, y = b.pt(u, 1, k)
        r = 13 * k
        hgt = 34 * k
        rect(d, x - r, y - hgt, x + r, y, mat)
        for t in (0.3, 0.7):
            d.line([(round(x - r), round(y - hgt * t)), (round(x + r), round(y - hgt * t))], fill=P["ink"], width=1)
        d.ellipse([x - r, y - hgt - r * 0.35, x + r, y - hgt + r * 0.35], fill=P["g3"], outline=P["ink"])


def locker(d, b):
    """Blaszana szafka operatora w prawym rogu tylnej ściany: szczeliny, pasek taśmy, uchwyt."""
    x0, x1, y0, y1 = 432, 474, 70, b.b
    rect(d, x0, y0, x1, y1, "g3")
    d.line([((x0 + x1) // 2, y0 + 2), ((x0 + x1) // 2, y1 - 2)], fill=P["g2"], width=1)
    for y in range(y0 + 8, y0 + 22, 4):
        d.line([(x0 + 5, y), (x0 + 16, y)], fill=P["g1"], width=2)
        d.line([(x1 - 16, y), (x1 - 5, y)], fill=P["g1"], width=2)
    rect(d, x0 + 4, y0 + 28, x1 - 4, y0 + 33, "white", None)               # pasek taśmy z nazwiskiem
    rect(d, (x0 + x1) // 2 + 3, y0 + 46, (x0 + x1) // 2 + 6, y0 + 56, "g1", None)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    b = BOX
    mine.shell(d, b, roof="g2", wall_l="g3", wall_r="g3", floor="g2", end="g3", kmin=1, kmax=6)
    mine.strata(d, lambda s, vv: (b.l + (b.r - b.l) * s, b.t + (b.b - b.t) * vv), mine.HALL_BANDS, seed=9)
    for u, seed in ((0, 11), (1, 12)):
        mine.wall_strata(d, b, u, mine.HALL_BANDS, seed)
    mine.bolts(d, b, (0.2, 0.5, 0.8), [1.3, 1.7, 2.3, 3.2, 4.5])
    rnd = random.Random(7)
    # plamy oleju i ślady opon
    for _ in range(5):
        x, y = rnd.uniform(220, 420), rnd.uniform(178, 225)
        w = rnd.uniform(20, 50)
        d.ellipse([x - w, y - w * 0.12, x + w, y + w * 0.12], fill=P["g1"])
    for u in (0.3, 0.7):
        a, c = b.pt(u, 1, 1.0), b.pt(u, 1, 5)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g1"], width=10)
    bench(d, b)
    locker(d, b)
    barrels(d, b)
    # łańcuch wciągnika ze stropu
    x, y = b.pt(0.62, 0, 1.6)
    for yy in range(round(y), round(y) + 70, 5):
        d.ellipse([x - 2, yy, x + 2, yy + 5], outline=P["g4"])
    d.line([(round(x), round(y) + 70), (round(x) - 4, round(y) + 80), (round(x) + 3, round(y) + 84)], fill=P["g4"], width=2)
    if v["ladowarka"]:
        x, y = b.pt(0.47, 1, 1.32)
        mine.loader(d, x, y, s=1.25)
        cx, cy = x - 1.25 * 78, y - 1.25 * 72                               # tabliczka na kabinie
        rect(d, cx - 6, cy - 4, cx + 6, cy + 4, "white")
    return img


def light(h, w, v):
    L = mine.lamp(h, w, 160, 66, 170, 92, power=0.38, halo=0.1)
    return L * (0.55 + 0.55 * mine.nearness(h, w, 160, 52))
