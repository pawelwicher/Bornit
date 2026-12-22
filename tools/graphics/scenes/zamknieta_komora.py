"""Lokacja zamknieta_komora: ciasna komora z betonu, w świetle jednej żarówki w kratce.

Widok od drzwi w głąb. Pod tylną ścianą prycza z desek, na niej wojskowy koc. Na brzegu pryczy
siedzi K. (sprite): chudy, zarośnięty, z zapadniętymi oczami. Na podłodze blaszana miska, kubek,
pusta butelka po wodzie i zgniecione opakowania po sucharach. Pod stropem żarówka w drucianej
kratce, kabel w rurce po ścianie. Beton ze śladami deskowania i zaciekami.
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import Cam
from palette import P

W, H = 640, 240
VARIANTS = {"zamknieta_komora": {"pora": "lampa"}}
CAM = Cam(320, 92, 220, 1.6)
CELL = (-1.7, 1.7, 2.3, 3.9)                  # X, X, wysokość, Z tylnej ściany
BUNK = (-1.2, 1.3, 3.15, 0.45)                # prycza: X, X, Z frontu, wysokość
BULB = (0.0, 2.2, 2.6)                        # żarówka: X, Y, Z
K_AT = (-0.1, 3.25)                           # K.: X, Z


def shell(d):
    c = CAM
    x0, x1, hgt, zb = CELL
    c.poly(d, [(x0, hgt, 0.5), (x1, hgt, 0.5), (x1, hgt, zb), (x0, hgt, zb)], "g2")      # strop
    c.poly(d, [(x0, 0, 0.5), (x1, 0, 0.5), (x1, 0, zb), (x0, 0, zb)], "g2")              # podłoga
    for X in (x0, x1):
        c.poly(d, [(X, 0, 0.5), (X, hgt, 0.5), (X, hgt, zb), (X, 0, zb)], "g3")
    c.poly(d, [(x0, 0, zb), (x1, 0, zb), (x1, hgt, zb), (x0, hgt, zb)], "g3")
    for Y in (0.6, 1.2, 1.8):                                               # spoiny deskowania
        c.line(d, (x0, Y, 0.9), (x0, Y, zb), "g2")
        c.line(d, (x0, Y, zb), (x1, Y, zb), "g2")
        c.line(d, (x1, Y, zb), (x1, Y, 0.9), "g2")
    fn = lambda s, v: c.pr(x0 + (x1 - x0) * s, hgt * (1 - v), zb)  # noqa: E731
    mine.wet_streaks(d, fn, 3, n=6, mat="g2")
    for X, seed in ((x0, 4), (x1, 5)):
        fs = lambda s, v, X=X: c.pr(X, hgt * (1 - v), 1.0 + 3.0 * s)  # noqa: E731
        mine.wet_streaks(d, fs, seed, n=5, mat="g2")
    # kabel w rurce po prawej ścianie do żarówki
    bx, by, bz = BULB
    c.line(d, (x1, 0.9, 1.6), (x1, hgt - 0.08, 1.6), "g1", 3)
    c.line(d, (x1, hgt - 0.08, 1.6), (bx + 0.1, hgt - 0.02, bz), "g1", 2)


def bunk(d):
    """Prycza z desek na kozłach, na niej koc; front z dwóch desek."""
    c = CAM
    x0, x1, zf, top = BUNK
    zb = CELL[3]
    c.poly(d, [(x0, top, zf), (x1, top, zf), (x1, top, zb), (x0, top, zb)], "cu3")
    for i in range(1, 5):                                                   # deski
        Z = zf + (zb - zf) * i / 5
        c.line(d, (x0, top, Z), (x1, top, Z), "cu2", 1)
    # szary wojskowy koc zmięty na prawej połowie, z ciemnymi fałdami
    rnd = random.Random(8)
    pts = [(0.2, top, zf + 0.05), (0.5, top + 0.08, zf + 0.02), (0.9, top + 0.05, zf + 0.06), (x1 - 0.05, top, zf + 0.1),
           (x1 - 0.05, top + 0.1, zb), (0.4, top + 0.12, zb), (0.15, top + 0.04, zf + 0.4)]
    c.poly(d, pts, "g2")
    for a, b in (((0.35, top + 0.06, zf + 0.15), (0.6, top + 0.1, zb)), ((0.75, top + 0.07, zf + 0.1), (1.0, top + 0.1, zb))):
        c.line(d, a, b, "g1", 2)
    c.poly(d, [(0.5, top + 0.08, zf + 0.02), (0.9, top + 0.05, zf + 0.06), (0.9, top - 0.1, zf + 0.0),
               (0.55, top - 0.12, zf - 0.02)], "g2")                      # róg koca zwisa
    c.line(d, (0.6, top - 0.04, zf), (0.85, top - 0.03, zf + 0.02), "g1", 2)
    c.poly(d, [(x0, top, zf), (x1, top, zf), (x1, top - 0.14, zf), (x0, top - 0.14, zf)], "cu2")
    c.line(d, (x0, top - 0.07, zf), (x1, top - 0.07, zf), "cu1", 1)
    for X in (x0 + 0.08, x1 - 0.08):                                        # nogi
        c.poly(d, [(X - 0.05, 0, zf + 0.02), (X + 0.05, 0, zf + 0.02), (X + 0.05, top - 0.14, zf + 0.02),
                   (X - 0.05, top - 0.14, zf + 0.02)], "cu1")
    c.poly(d, [(x0, 0, zf + 0.3), (x1, 0, zf + 0.3), (x1, top - 0.14, zf + 0.3), (x0, top - 0.14, zf + 0.3)],
           "g1", None)                                                      # cień pod pryczą


def things(d):
    """Miska, kubek, pusta butelka i zgniecione opakowania po sucharach na podłodze."""
    c = CAM
    x, y = c.pr(0.7, 0, 2.9)                                                # miska
    d.ellipse([x - 12, y - 4, x + 12, y + 4], fill=P["g4"], outline=P["ink"])
    d.ellipse([x - 8, y - 3, x + 8, y + 1], fill=P["g2"])
    x, y = c.pr(0.95, 0, 2.75)                                              # kubek
    mine.rect(d, x - 4, y - 10, x + 4, y, "g5")
    d.ellipse([x - 4, y - 12, x + 4, y - 8], fill=P["g2"], outline=P["ink"])
    d.line([(round(x + 4), round(y - 7)), (round(x + 7), round(y - 5)), (round(x + 4), round(y - 2))], fill=P["g5"], width=1)
    x, y = c.pr(-0.75, 0, 2.7)                                              # butelka na boku
    mine.poly(d, [(x - 16, y - 7), (x + 6, y - 7), (x + 12, y - 4), (x + 18, y - 4), (x + 18, y - 1),
                  (x + 12, y - 1), (x + 6, y + 1), (x - 16, y + 1)], "blue2")
    d.line([(round(x - 12), round(y - 5)), (round(x + 4), round(y - 5))], fill=P["g5"], width=1)
    rnd = random.Random(6)
    for X, Z in ((0.3, 2.85), (0.45, 3.05), (-0.45, 2.95)):                 # opakowania po sucharach
        x, y = c.pr(X, 0, Z)
        j = rnd.uniform(-1.5, 1.5)
        mine.poly(d, [(x - 7, y), (x - 3 + j, y - 5), (x + 4, y - 4 - j), (x + 7, y), (x + 2 - j, y + 2)], "white")
        d.line([(round(x - 4), round(y - 1)), (round(x + 3), round(y - 2))], fill=P["red2"], width=1)


def bulb(d):
    c = CAM
    X, Y, Z = BULB
    x, y = c.pr(X, CELL[2], Z)
    x2, y2 = c.pr(X, Y, Z)
    d.line([(round(x), round(y)), (round(x2), round(y2) - 6)], fill=P["g1"], width=2)
    mine.rect(d, x2 - 4, y2 - 9, x2 + 4, y2 - 4, "g2")
    d.ellipse([x2 - 7, y2 - 5, x2 + 7, y2 + 9], fill=P["och3"])
    d.ellipse([x2 - 8, y2 - 6, x2 + 8, y2 + 10], outline=P["g1"], width=2)   # kratka
    d.line([(round(x2 - 8), round(y2 + 2)), (round(x2 + 8), round(y2 + 2))], fill=P["g1"], width=2)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    shell(d)
    bunk(d)
    things(d)
    bulb(d)
    return img


def light(h, w, v):
    x, y = CAM.pr(BULB[0], BULB[1], BULB[2])
    L = mine.lamp(h, w, 160, 66, 165, 80, power=0.34, halo=0.12)            # żarówka oświetla komorę
    L += mine.glow(h, w, x / 2, y / 2, 5, 0.35)
    L += mine.lamp(h, w, 160, 86, 150, 40, power=0.08, halo=0.04)           # lampa górnicza od drzwi
    return L


def post(a, v):
    """K. na brzegu pryczy."""
    from sprites import K_SIEDZI, K_SIEDZI_PAL, shade, stamp
    X, Z = K_AT
    x, _ = CAM.pr(X, 0, Z)
    _, y = CAM.pr(X, BUNK[3], Z)
    rows = K_SIEDZI
    stamp(a, rows, shade(K_SIEDZI_PAL, 0.1), round(x / 2) - len(rows[0]) // 2, round(y / 2) - 29)
