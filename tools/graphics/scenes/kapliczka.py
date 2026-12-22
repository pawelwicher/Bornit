"""Lokacja kapliczka: kapliczka świętej Barbary we wnęce w skale, przy kolumnie 31.

Kamera blisko ściany skały. Na środku łukowa wnęka, a w niej obrazek świętej Barbary w drewnianej
ramce, wiszący trochę krzywo, przed nim goździki w słoiku po ogórkach i ogarek świecy z płomykiem.
Obrazek, kwiaty i świeca to sprite'y; płomyk ogrzewa wnętrze wnęki.

Jedna grafika.
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import poly
from palette import P
from sprites import GOZDZIKI, GOZDZIKI_PAL, OBRAZEK_BARBARY, OBRAZEK_BARBARY_PAL, OGAREK, OGAREK_PAL, shade, stamp

W, H = 640, 240
VARIANTS = {"kapliczka": {"pora": "lampa"}}
NICHE = (262, 378, 40, 168)                   # wnęka: x, x, góra łuku, półka


def draw(v):
    img = Image.new("RGB", (W, H), P["g3"])
    d = ImageDraw.Draw(img)
    # ściana skały na cały kadr: warstwy biegną lekko ukosem
    fn = lambda s, vv: (-20 + 680 * s, -10 + 260 * vv + 18 * s)  # noqa: E731
    mine.strata(d, fn, mine.HALL_BANDS, seed=4, steps=12, wobble=0.01)
    mine.ore_flecks(d, fn, seed=4, n=160, v0=0.28, v1=0.45)
    mine.wet_streaks(d, fn, seed=5, n=16, mat="g2")
    # spąg u dołu kadru
    poly(d, [(0, 214), (640, 206), (640, 240), (0, 240)], "g2")
    x0, x1, top, shelf = NICHE
    # wnęka: łuk, głębia, półka skalna
    arch = [(x0, shelf)] + [(x0 + (x1 - x0) * t / 12, top + 26 * (2 * t / 12 - 1) ** 2) for t in range(13)] + [(x1, shelf)]
    poly(d, arch, "g1")
    inner = [(x0 + 10, shelf - 4)] + [(x0 + 10 + (x1 - x0 - 20) * t / 12, top + 14 + 22 * (2 * t / 12 - 1) ** 2)
                                      for t in range(13)] + [(x1 - 10, shelf - 4)]
    poly(d, inner, "g2", None)
    poly(d, [(x0 - 6, shelf), (x1 + 6, shelf), (x1 + 12, shelf + 10), (x0 - 12, shelf + 10)], "g4")   # półka
    # gwóźdź z drucikiem nad obrazkiem
    d.line([(320, top + 26), (312, top + 40)], fill=P["ink"], width=1)
    d.line([(320, top + 26), (330, top + 40)], fill=P["ink"], width=1)
    # kamienie i krople wosku na półce
    rnd = random.Random(8)
    for _ in range(7):
        x = rnd.uniform(x0, x1)
        d.ellipse([x - 3, shelf + 1, x + 3, shelf + 5], fill=P["g5"])
    return img


def light(h, w, v):
    """Ogarek grzeje wnękę, lampa górnicza oświetla resztę ściany."""
    L = mine.lamp(h, w, 160, 58, 170, 96, power=0.32, halo=0.1)
    L += mine.glow(h, w, 172, 72, 18, 0.3)
    L += mine.glow(h, w, 172, 74, 6, 0.25)
    return L


def post(a, v):
    """Obrazek (trochę krzywo: wiersze przesunięte o piksel), kwiaty w słoiku i ogarek."""
    pic = [(" " * (i // 9)) + row + (" " * (2 - i // 9)) for i, row in enumerate(OBRAZEK_BARBARY)]
    stamp(a, pic, shade(OBRAZEK_BARBARY_PAL, 0.12), 152, 32)
    stamp(a, GOZDZIKI, shade(GOZDZIKI_PAL, 0.1), 151, 71)
    stamp(a, OGAREK, OGAREK_PAL, 171, 76)
