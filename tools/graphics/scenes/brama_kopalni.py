"""Lokacja brama_kopalni: brama kopalni nocą, piątek 4 grudnia 1987, po 22:10.

Kamera stoi na drodze przed bramą. Na środku biało-czerwony szlaban, po lewej drewniana budka
strażnika z piecykiem (dym z blaszanego komina) i strażnikiem w oknie. Po prawej ściana cechowni
z oświetlonym okienkiem lampiarni, w którym rzędami stoją lampy górnicze. Jedna latarnia przy
szlabanie. Za placem wieża szybu z lampkami i budynek nadszybia.

Jedna grafika, nocą.
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P
from sprites import STRAZNIK, STRAZNIK_PAL, shade, stamp

W, H = 640, 240
VX, VY, F, EYE = 300, 118, 330, 1.6
VARIANTS = {"brama_kopalni": {"pora": "noc"}}

BARRIER_Z = 11.0
BOOTH = (-7.2, -4.3, 8.4, 11.6)              # budka: X, X, Z, Z
WINDOW = (-6.5, -4.9, 1.15, 2.05)             # okno budki od kamery: X, X, Y dół, Y góra (na Z = BOOTH[2])
HALL = (5.6, 40.0, 3.0, 70.0)                 # cechownia wzdłuż drogi: ściana X, X, Z, Z
HATCH = (11.5, 13.9, 1.0, 2.2)                # okienko lampiarni: Z, Z, Y, Y (na ścianie X = HALL[0])
LAMP = (4.4, 16.0)                            # latarnia: X, Z
TOWER = (-6.0, 150.0)


def pr(X, Y, Z):
    return (VX + F * X / Z, VY + F * (EYE - Y) / Z)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in (pr(*p) for p in pts)], fill=P[fill],
              outline=P[outline] if outline else None)


def line3(d, a, b, color, width=1):
    d.line([tuple(round(v) for v in pr(*a)), tuple(round(v) for v in pr(*b))], fill=P[color], width=width)


def front(d, x0, x1, y0, y1, z, fill, outline="ink"):
    poly(d, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], fill, outline)


def side(d, X, y0, y1, z0, z1, fill, outline="ink"):
    poly(d, [(X, y0, z0), (X, y1, z0), (X, y1, z1), (X, y0, z1)], fill, outline)


def ground(d, X0, X1, Y, Z0, Z1, fill, outline=None):
    poly(d, [(X0, Y, Z0), (X1, Y, Z0), (X1, Y, Z1), (X0, Y, Z1)], fill, outline)


def sky(d):
    d.rectangle([0, 0, W, VY], fill=P["sky"])


def tower(d):
    """Wieża szybu w głębi: kratownica, zastrzał, pomost, dwa koła linowe i lampki."""
    X, Z = TOWER
    hgt = 52.0
    front(d, X - 26, X + 16, 0, 20, Z + 8, "g1")                            # nadszybie
    for xx in np.arange(X - 24, X + 14, 3.2):
        front(d, xx, xx + 1.5, 13, 15.5, Z + 8, "och3", None)
    for a, b in ((X - 5, X - 2), (X + 2, X + 5)):
        line3(d, (a, 0, Z), (X - 1.5, hgt, Z), "g1", 3)
        line3(d, (b, 0, Z), (X + 1.5, hgt, Z), "g1", 3)
    for t in np.arange(0.1, 1.0, 0.12):
        y = hgt * t
        w = 5 - 3.5 * t
        line3(d, (X - w, y, Z), (X + w, y, Z), "g1", 2)
        line3(d, (X - w, y, Z), (X + w - 0.6, y + hgt * 0.12, Z), "g1")
    line3(d, (X - 4, hgt * 0.92, Z), (X - 24, 0, Z), "g1", 3)              # zastrzał w lewo
    front(d, X - 4.5, X + 4.5, hgt, hgt + 1.5, Z, "g1")
    for cx in (X - 1.8, X + 1.8):
        px, py = pr(cx, hgt + 4.4, Z)
        r = F * 3.0 / Z
        d.ellipse([px - r, py - r, px + r, py + r], outline=P["g3"], width=2)
    for lx, ly in ((X - 4.2, 10), (X + 4.2, 10), (X - 3, 26), (X + 3, 26), (X - 2, 40), (X + 2.5, 40), (X, hgt + 1)):
        px, py = pr(lx, ly, Z)
        d.rectangle([px - 1, py - 1, px + 1, py + 1], fill=P["och3"])
    px, py = pr(X, hgt + 8.0, Z)
    d.rectangle([px - 1, py - 1, px + 1, py + 1], fill=P["red3"])


def fence(d, x, z0, z1):
    """Płot z betonowych przęseł wzdłuż placu."""
    for z in np.arange(z0, z1, 2.4):
        side(d, x, 0, 2.0, z, z + 2.4, "g3")
        line3(d, (x, 0.65, z), (x, 0.65, z + 2.4), "g2")
        line3(d, (x, 1.3, z), (x, 1.3, z + 2.4), "g2")
        line3(d, (x, 0, z), (x, 2.2, z), "g1", 2)


def booth(d):
    """Drewniana budka strażnika z oknem na drogę, daszkiem i blaszanym kominem z dymem."""
    x0, x1, z0, z1 = BOOTH
    front(d, x0, x1, 0, 2.5, z0, "cu2")                                     # ściana od kamery
    side(d, x1, 0, 2.5, z0, z1, "cu3")                                      # ściana od drogi
    for y in np.arange(0.3, 2.5, 0.3):                                      # deski
        line3(d, (x1, y, z0), (x1, y, z1), "cu2")
        line3(d, (x0, y, z0), (x1, y, z0), "cu1")
    poly(d, [(x0 - 0.3, 2.5, z0 - 0.3), (x1 + 0.3, 2.5, z0 - 0.3), (x1 + 0.3, 2.9, z1), (x0 - 0.3, 2.9, z1)], "g2")
    wa, wb, yb, yt = WINDOW
    front(d, wa, wb, yb, yt, z0, "och2")                                    # okno ze światłem
    front(d, wa - 0.08, wb + 0.08, yb - 0.1, yb, z0, "cu4")                 # parapet
    side(d, x1, 1.3, 2.0, z0 + 1.0, z0 + 2.0, "och1")                       # boczne okienko
    # komin i dym
    cx, cz = x0 + 0.6, z1 - 0.8
    line3(d, (cx, 2.7, cz), (cx, 3.6, cz), "g2", 3)
    rnd = random.Random(3)
    px, py = pr(cx, 3.7, cz)
    for i in range(5):
        r = 2 + i * 1.3
        px += rnd.uniform(1, 4)
        py -= rnd.uniform(3, 5)
        d.ellipse([px - r, py - r * 0.7, px + r, py + r * 0.7], fill=P["g4" if i < 3 else "g3"])


def barrier(d):
    """Szlaban: słupek z przeciwwagą przy budce, ramię w biało-czerwone pasy w poprzek drogi."""
    z = BARRIER_Z
    xp = -3.9
    front(d, xp - 0.25, xp + 0.25, 0, 1.1, z, "g3")
    front(d, xp - 0.7, xp - 0.25, 0.8, 1.15, z, "g1")                       # przeciwwaga
    n = 9
    for i in range(n):
        xa = xp + 0.25 + i * 0.95
        front(d, xa, xa + 0.95, 0.95, 1.12, z, "red2" if i % 2 else "white")
    front(d, xp + 0.25 + n * 0.95 - 0.2, xp + 0.25 + n * 0.95, 0, 1.0, z, "g3")   # podpórka na końcu


def hall(d):
    """Cechownia po prawej: tynk, rząd okien u góry, okienko lampiarni z lampami w rzędach."""
    x0, x1, z0, z1 = HALL
    side(d, x0, 0, 9.0, z0, z1, "g3")
    side(d, x0, 0, 0.6, z0, z1, "g2", None)                                 # cokół
    for i, z in enumerate(np.arange(z0 + 1.5, z1 - 2, 4.0)):                # okna piętra
        side(d, x0, 5.0, 7.0, z, z + 2.2, "och3" if i in (3, 7) else "g1")
    for z in np.arange(z0 + 6, z1, 5.0):                                    # zacieki
        line3(d, (x0, 0.2, z), (x0, 4.5, z + 0.1), "g2", 1)
    za, zb, yb, yt = HATCH
    side(d, x0, yb - 0.3, yt + 0.3, za - 0.3, zb + 0.3, "g2")               # obramienie
    side(d, x0, yb, yt, za, zb, "och2")                                     # wnętrze lampiarni
    for i, y in enumerate(np.arange(yb + 0.18, yt - 0.1, 0.32)):            # lampy w rzędach
        for z in np.arange(za + 0.15, zb - 0.1, 0.32):
            px, py = pr(x0, y, z)
            d.rectangle([px - 1, py - 2, px + 1, py + 1], fill=P["g1"])
            d.point((round(px), round(py - 3)), fill=P["och3" if (i + int(z * 3)) % 3 else "red3"])
    side(d, x0, yb - 0.12, yb, za - 0.2, zb + 0.2, "g4")                    # parapet
    # nad okienkiem tabliczka
    side(d, x0, yt + 0.45, yt + 0.85, za + 0.4, zb - 0.4, "white")


def street_lamp(d):
    X, Z = LAMP
    line3(d, (X, 0, Z), (X, 5.8, Z), "g2", 3)
    line3(d, (X, 5.8, Z), (X - 1.0, 6.0, Z), "g2", 3)
    x, y = pr(X - 1.0, 6.0, Z)
    d.polygon([(x - 7, y), (x + 7, y), (x + 4, y - 4), (x - 4, y - 4)], fill=P["g1"], outline=P["ink"])
    d.rectangle([x - 5, y, x + 5, y + 3], fill=P["och3"])


def road(d, rnd):
    ground(d, -60, 60, 0, 1.0, 400, "g2")                                   # plac i pobocza
    ground(d, -3.8, 4.2, 0, 1.0, 400, "g1")                                 # asfalt drogi i placu
    for _ in range(10):                                                     # kałuże
        X, Z = rnd.uniform(-3, 3.5), rnd.uniform(3, 18)
        x, y = pr(X, 0, Z)
        r = 180 / Z
        d.ellipse([x - r, y - r * 0.12, x + r, y + r * 0.12], fill=P["blue3"])
    for z in np.arange(3, 40, 4.0):                                         # łaty asfaltu
        X = rnd.uniform(-3, 3)
        ground(d, X, X + rnd.uniform(0.5, 1.5), 0, z, z + rnd.uniform(0.6, 1.4), "g2")


def draw(v):
    rnd = random.Random(1204)
    img = Image.new("RGB", (W, H), P["sky"])
    d = ImageDraw.Draw(img)
    sky(d)
    tower(d)
    # plac za bramą: niskie zabudowania na horyzoncie
    for x0, x1, h, z in ((-60, -18, 6, 90), (16, 50, 9, 110), (-14, 10, 4, 70)):
        front(d, x0, x1, 0, h, z, "g1")
    road(d, rnd)
    fence(d, -4.6, 13.0, 60.0)
    hall(d)
    booth(d)
    barrier(d)
    street_lamp(d)
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)

    def pool(X, Y, Z, r, k, flat=2.2):
        px, py = pr(X, Y, Z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

    X, Z = LAMP
    L = pool(X - 1, 0, Z, 34, 0.3)                                          # plama pod latarnią
    L += pool(X - 1.0, 5.9, Z, 6, 0.3, 1.0)
    L += pool(0.5, 1.0, BARRIER_Z, 40, 0.18, 1.6)                           # szlaban
    za, zb, yb, yt = HATCH
    L += pool(HALL[0], (yb + yt) / 2, (za + zb) / 2, 14, 0.3, 1.2)           # okienko lampiarni
    L += pool(HALL[0] - 1.0, 0, (za + zb) / 2, 22, 0.18)
    L += pool((WINDOW[0] + WINDOW[1]) / 2, 1.6, BOOTH[2], 12, 0.26, 1.0)    # okno budki
    L += pool(TOWER[0], 16, TOWER[1], 30, 0.1, 2.0)
    return L


def post(a, v):
    """Strażnik w oknie budki, w świetle lampki nad gazetą."""
    wa, wb, yb, yt = WINDOW
    px, py = pr((wa + wb) / 2, yt, BOOTH[2])
    stamp(a, STRAZNIK, shade(STRAZNIK_PAL, 0.1), round(px / 2) - 7, round(py / 2) + 1)
