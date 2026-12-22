"""Lokacja park_jesionowy: Park Jesionowy w Lubinie, koniec listopada 1987.

Kamera stoi na prostej alejce, która ucieka w głąb między wysokimi, krzywymi jesionami. Liście
prawie opadły i leżą na alejce i trawie. Przy alejce stare latarnie, po prawej na poszerzeniu
alejki ławka z zielonych listew, ustawiona przodem do kamery.

Warianty:
- park_jesionowy: w dzień, w głębi matka z wózkiem;
- park_jesionowy_wieczor: po zmroku, świeci co trzecia latarnia (ta przy ławce i jedna w głębi);
- park_jesionowy_tajniak: jak wieczorem, a na ławce pod latarnią siedzi tajniak.
"""
import random

import numpy as np
from PIL import Image, ImageDraw

from flora import bare_tree, bush, leaves
from palette import P
from sprites import PEOPLE, PEOPLE_PALS, TAJNIAK_PAL, TAJNIAK_SIEDZI, WOZEK, WOZEK_PAL, shade, stamp

W, H = 640, 240
VX, VY, F, EYE = 320, 150, 330, 1.6
VARIANTS = {"park_jesionowy": {}, "park_jesionowy_wieczor": {"pora": "noc"},
            "park_jesionowy_tajniak": {"pora": "noc", "tajniak": True}}

ALLEY = (-1.6, 1.6)                       # alejka: od X do X
LAMPS = (8.0, 20.0, 32.0, 44.0, 56.0, 68.0)   # latarnie po prawej (z); świeci co trzecia
LIT = (8.0, 44.0)
LAMP_X = 2.0
BENCH = (2.3, 3.9, 9.6)                   # ławka przodem do kamery: od X do X, na głębokości z


def pr(X, Y, Z):
    return (VX + F * X / Z, VY + F * (EYE - Y) / Z)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def line3(d, a, b, color, width=1):
    d.line([tuple(round(v) for v in pr(*a)), tuple(round(v) for v in pr(*b))], fill=P[color], width=width)


def sky(d, night):
    d.rectangle([0, 0, W, VY], fill=P["sky"])
    if night:
        for cx, cy, rx in ((160, 30, 170), (500, 46, 150)):
            d.ellipse([cx - rx, cy - 6, cx + rx, cy + 7], fill=P["g1"])
        return
    d.rectangle([0, 0, W, VY], fill=P["g4"])
    for cx, cy, rx in ((120, 18, 150), (380, 30, 140), (600, 12, 110), (260, 90, 170)):
        d.ellipse([cx - rx, cy - 14, cx + rx, cy + 16], fill=P["g5"])


def lamp(d, Z, lit):
    """Stara parkowa latarnia z kloszem przy prawym brzegu alejki."""
    w = 2 if Z < 25 else 1
    line3(d, (LAMP_X, 0, Z), (LAMP_X, 3.6, Z), "g1", w + 1)
    x, y = pr(LAMP_X, 3.6, Z)
    s = max(1.5, 30 / Z)
    d.polygon([(x - s, y), (x + s, y), (x + s * 0.7, y - s * 2), (x - s * 0.7, y - s * 2)],
              fill=P["och3" if lit else "g3"], outline=P["ink"])
    d.polygon([(x - s * 1.2, y - s * 2), (x + s * 1.2, y - s * 2), (x, y - s * 3)], fill=P["g1"], outline=P["ink"])


def bench(d):
    """Ławka z zielonych listew przodem do kamery, farba się łuszczy."""
    x0, x1, z = BENCH
    zb = z + 0.45
    for xx in (x0 + 0.15, x1 - 0.15):                                        # żeliwne boki
        line3(d, (xx, 0, z), (xx, 0.45, z), "g1", 3)
        line3(d, (xx, 0.45, zb), (xx, 0.95, zb), "g1", 3)
        line3(d, (xx, 0, zb), (xx, 0.45, zb), "g1", 2)
    for k, Y in enumerate((0.62, 0.78, 0.92)):                               # oparcie
        poly(d, [pr(x0, Y, zb), pr(x1, Y, zb), pr(x1, Y + 0.1, zb), pr(x0, Y + 0.1, zb)], "gr2")
    for k, zz in enumerate((z, z + 0.15, z + 0.3)):                          # siedzisko
        poly(d, [pr(x0, 0.45, zz), pr(x1, 0.45, zz), pr(x1, 0.45, zz + 0.12), pr(x0, 0.45, zz + 0.12)], "gr3" if k % 2 else "gr2")
    poly(d, [pr(x0, 0.37, z), pr(x1, 0.37, z), pr(x1, 0.45, z), pr(x0, 0.45, z)], "gr2")
    for xx in (x0 + 0.5, x0 + 1.1):                                          # odpryski farby
        line3(d, (xx, 0.62, zb), (xx + 0.15, 0.62, zb), "cu3")


def draw(v):
    night = v.get("pora") == "noc"
    rnd = random.Random(1956)
    img = Image.new("RGB", (W, H), P["sky"])
    d = ImageDraw.Draw(img)
    sky(d, night)
    # Ziemia: trawa z liśćmi, alejka z asfaltu, poszerzenie przy ławce.
    poly(d, [(0, VY), (W, VY), (W, H), (0, H)], "gr1", None)
    a0, a1 = ALLEY
    poly(d, [pr(a0, 0, 2.0), pr(a1, 0, 2.0), pr(a1, 0, 200), pr(a0, 0, 200)], "g3", None)
    poly(d, [pr(a1, 0, 8.4), pr(4.3, 0, 8.6), pr(4.3, 0, 10.6), pr(a1, 0, 10.8)], "g3", None)
    line3(d, (a0, 0, 2.0), (a0, 0, 200), "g2", 2)
    line3(d, (a1, 0, 2.0), (a1, 0, 8.4), "g2", 2)
    line3(d, (a1, 0, 10.8), (a1, 0, 200), "g2", 2)
    for _ in range(50):                                                      # łaty trawy i liści
        x, y = rnd.uniform(0, W), rnd.uniform(VY + 2, H)
        s = (y - VY) / 22 + 1
        d.ellipse([x - s * 1.8, y - s * 0.3, x + s * 1.8, y + s * 0.3], fill=P[rnd.choice(("cu2", "gr2", "cu1", "och1"))])
    pts = []
    for _ in range(260):
        z = rnd.uniform(2.2, 40)
        x = rnd.uniform(-9, 9) if rnd.random() < 0.5 else rnd.uniform(a0, a1)
        pts.append(pr(x, 0, z))
    leaves(d, pts, rnd)
    # Jesiony: dwa nierówne szpalery wzdłuż alejki, od dalekich do bliskich.
    trees = []
    for k, z in enumerate(np.arange(5.0, 90.0, 4.2)):
        for side in (-1, 1):
            X = side * (3.6 + rnd.uniform(0, 3.5))
            trees.append((z + rnd.uniform(-1.2, 1.2), X))
        if rnd.random() < 0.6:
            trees.append((z + 2, rnd.choice((-1, 1)) * rnd.uniform(8, 14)))
    for z, X in sorted(trees, reverse=True):
        x, y = pr(X, 0, z)
        hgt = F * rnd.uniform(17, 23) / z
        bare_tree(d, x, y, hgt, rnd, trunk_w=max(2, F * 0.45 / z), lean=rnd.uniform(-0.06, 0.06) * hgt,
                  color="g2" if z > 30 else "g1", depth=3 if z > 30 else 4)
        if z < 30 and rnd.random() < 0.4:
            bush(d, x + rnd.uniform(-20, 20) * 8 / z, y, 140 / z, 120 / z, rnd)
    for Z in LAMPS:
        if Z > 9:
            lamp(d, Z, night and Z in LIT)
    bench(d)
    lamp(d, LAMPS[0], night)
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)

    def pool(X, Y, Z, r, k, flat=2.2):
        px, py = pr(X, Y, Z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

    if v.get("pora") == "noc":
        L = np.zeros((h, w), np.float32)
        for Z in LIT:
            L += pool(LAMP_X - 0.3, 0, Z, 300 / Z, 0.34)                    # plama na alejce i ławce
            L += pool(LAMP_X, 3.4, Z, 60 / Z, 0.35, 1.0)                     # poświata klosza
        L += pool(BENCH[0] + 0.8, 0.7, BENCH[2], 18, 0.12, 1.2)               # ławka w świetle
        return L
    L = np.zeros((h, w), np.float32)
    L -= 0.08 * ((x - 160) / 160) ** 2
    L += 0.1 * np.exp(-(np.hypot(x - VX / 2, (y - VY / 2) * 2) / 30) ** 2)   # jaśniej na końcu alejki
    return L


def put(a, rows, pal, X, Z):
    x, y = pr(X, 0, Z)
    stamp(a, rows, pal, int(x / 2) - len(rows[0]) // 2, int(y / 2) - len(rows) + 1)


def post(a, v):
    """W dzień matka z wózkiem w głębi alejki, wieczorem (w wariancie) tajniak na ławce."""
    if v.get("pora") != "noc":
        put(a, PEOPLE["plaszcz"], PEOPLE_PALS[4], -0.4, 24)
        put(a, WOZEK, WOZEK_PAL, -1.1, 23.6)
        put(a, PEOPLE["idzie"], PEOPLE_PALS[2], 0.6, 36)
    if v.get("tajniak"):
        x0, x1, z = BENCH
        put(a, TAJNIAK_SIEDZI, shade(TAJNIAK_PAL, 0.1), (x0 + x1) / 2, z + 0.1)
