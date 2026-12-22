"""Lokacja budka_na_rynku: wnętrze pomarańczowej budki telefonicznej na rynku.

Widok z drzwi budki na tylną ścianę: szary automat na żetony z tarczą, słuchawka na
metalowym kablu, pod spodem pusta półka na książkę telefoniczną, obok wydrapane serce
z inicjałami (sprite). Boczne ściany to pomarańczowe ramy z zamazanymi szybami, przez które
widać tylko rozmyte światła rynku. Pod sufitem mała lampka.

Jedna grafika, o zmierzchu: do budki gracz trafia po 16:00, kiedy dzwoni telefon.
Rysunek w jednopunktowej perspektywie, współrzędne w pikselach ekranu 640x240.
"""
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P
from sprites import SERCE, SERCE_PAL, shade, stamp

W, H = 640, 240
VARIANTS = {"budka_na_rynku": {"pora": "wieczor"}}
BACK = (196, 14, 444, 208)               # tylna ściana: lewo, góra, prawo, dół
VP = (320, 112)                          # punkt zbiegu
PHONE = (272, 40, 368, 168)              # obudowa automatu
DIAL = (320, 104, 26)                    # tarcza: środek i promień
LAMP = (320, 6)
# Światła rynku za szybami (strona, u, v): latarnie i okna rozmyte przez brudne szkło.
OUTSIDE = ((-1, 0.3, 0.3), (-1, 0.62, 0.22), (-1, 0.45, 0.68), (1, 0.35, 0.35), (1, 0.7, 0.25), (1, 0.55, 0.7))


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def toward(pt, x):
    """Punkt na prostej z punktu zbiegu przez pt, przedłużonej do kolumny x."""
    vx, vy = VP
    px, py = pt
    return (x, vy + (py - vy) * (x - vx) / (px - vx))


def wall_pt(side, u, v):
    """Punkt na bocznej ścianie: u = 0 przy krawędzi kadru, 1 w rogu tylnej ściany; v = 0 sufit, 1 podłoga."""
    l, t, r, b = BACK
    cx = l if side < 0 else r
    edge = 0 if side < 0 else W
    top0, bot0 = toward((cx, t), edge)[1], toward((cx, b), edge)[1]
    x = edge + (cx - edge) * u
    yt = top0 + (t - top0) * u
    yb = bot0 + (b - bot0) * u
    return (x, yt + (yb - yt) * v)


def side_wall(d, side, rnd):
    """Boczna ściana: rama, dwie zamazane szyby, blacha przy podłodze."""
    q = lambda u0, u1, v0, v1: [wall_pt(side, u0, v0), wall_pt(side, u1, v0), wall_pt(side, u1, v1), wall_pt(side, u0, v1)]
    poly(d, q(0, 1, 0, 1), "red3")
    for v0, v1 in ((0.1, 0.52), (0.57, 0.8)):
        poly(d, q(0.1, 0.9, v0, v1), "g3")
        # Smugi brudu i rozmyte światła rynku za szybą.
        for sd, u, v in OUTSIDE:
            if sd == side and v0 < v < v1:
                x, y = wall_pt(side, u, v)
                d.ellipse([x - 9, y - 6, x + 9, y + 6], fill=P["g4"])
                d.ellipse([x - 3, y - 2, x + 3, y + 2], fill=P["och3"])
        for _ in range(3):
            u = rnd.uniform(0.15, 0.75)
            a, b = wall_pt(side, u, v0 + 0.02), wall_pt(side, u + 0.12, v1 - 0.02)
            d.line([a, b], fill=P["g4"], width=3)
    poly(d, q(0, 1, 0.84, 1), "red2")                                       # blacha przy podłodze
    for u in (0.1, 0.9):
        a, b = wall_pt(side, u, 0), wall_pt(side, u, 1)
        d.line([a, b], fill=P["red1"], width=2)                             # słupki ramy


def phone(d):
    """Szary automat na żetony: obudowa, szczelina na żeton, tarcza, zwrot żetonu, słuchawka."""
    x0, y0, x1, y1 = PHONE
    poly(d, [(x0 + 6, y1), (x1 + 8, y1), (x1 + 8, y0 + 10), (x1, y0 + 4)], "g2", None)   # cień na ścianie
    d.rounded_rectangle([x0, y0, x1, y1], 8, fill=P["g4"], outline=P["ink"], width=2)
    d.rectangle([x0 + 6, y0 + 6, x1 - 6, y0 + 30], fill=P["g3"], outline=P["ink"])        # górny panel
    d.rectangle([x0 + 50, y0 + 14, x0 + 76, y0 + 18], fill=P["ink"])                      # szczelina na żeton
    d.rectangle([x0 + 12, y0 + 12, x0 + 38, y0 + 24], fill=P["g5"], outline=P["ink"])     # tabliczka z instrukcją
    for yy in (y0 + 16, y0 + 20):
        d.line([(x0 + 15, yy), (x0 + 35, yy)], fill=P["g3"])
    cx, cy, r = DIAL
    d.ellipse([cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4], fill=P["g3"], outline=P["ink"], width=2)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=P["g5"], outline=P["ink"])
    for k in range(10):                                                     # otwory na palce
        a = np.radians(60 + k * 27)
        hx_, hy = cx + (r - 8) * np.cos(a), cy - (r - 8) * np.sin(a)
        d.ellipse([hx_ - 4, hy - 4, hx_ + 4, hy + 4], fill=P["g1"], outline=P["ink"])
    d.ellipse([cx - 8, cy - 8, cx + 8, cy + 8], fill=P["white"], outline=P["ink"])        # środek tarczy
    d.line([(cx + r - 2, cy + 12), (cx + r + 6, cy + 20)], fill=P["g1"], width=3)        # zderzak tarczy
    d.rounded_rectangle([cx - 16, y1 - 26, cx + 16, y1 - 8], 4, fill=P["g1"], outline=P["ink"])   # zwrot żetonu
    # Słuchawka na widełkach z lewej strony i kabel w metalowym pancerzu.
    d.rectangle([x0 - 10, y0 + 30, x0 + 2, y0 + 40], fill=P["g3"], outline=P["ink"])      # widełki
    d.rounded_rectangle([x0 - 30, y0 + 6, x0 - 8, y0 + 30], 6, fill=P["g1"], outline=P["ink"])  # słuchawka: ucho
    d.rectangle([x0 - 26, y0 + 28, x0 - 13, y0 + 104], fill=P["g1"], outline=P["ink"])         # rączka
    d.rounded_rectangle([x0 - 32, y0 + 98, x0 - 8, y0 + 124], 6, fill=P["g1"], outline=P["ink"])  # mikrofon
    pts = [(x0 - 20, y0 + 124), (x0 - 22, y0 + 140), (x0 - 14, y0 + 156), (x0 + 4, y0 + 160), (x0 + 16, y1 - 4)]
    d.line(pts, fill=P["ink"], width=7)
    d.line(pts, fill=P["g3"], width=3)
    for t in np.linspace(0.05, 0.95, 9):                                    # karby pancerza
        i = min(int(t * (len(pts) - 1)), len(pts) - 2)
        f = t * (len(pts) - 1) - i
        x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f
        y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f
        d.rectangle([x - 1, y - 1, x + 1, y + 1], fill=P["g5"])


def draw(v):
    rnd = random.Random(46)
    img = Image.new("RGB", (W, H), P["g2"])
    d = ImageDraw.Draw(img)
    l, t, r, b = BACK
    # Sufit i podłoga.
    poly(d, [toward((l, t), 0), toward((r, t), W), (r, t), (l, t)], "red2")
    poly(d, [toward((l, b), 0), toward((r, b), W), (r, b), (l, b)], "g2")
    side_wall(d, -1, rnd)
    side_wall(d, 1, rnd)
    # Tylna ściana: pomarańczowa rama, w środku blacha pod automatem.
    d.rectangle([l, t, r, b], fill=P["red3"], outline=P["ink"])
    d.rectangle([l + 16, t + 12, r - 16, b - 12], fill=P["g3"], outline=P["ink"])
    for _ in range(14):                                                      # rysy i zadrapania
        x, y = rnd.uniform(l + 20, r - 20), rnd.uniform(t + 16, b - 16)
        d.line([(x, y), (x + rnd.uniform(-14, 14), y + rnd.uniform(-6, 6))], fill=P["g4"])
    d.rectangle([248, 186, 392, 194], fill=P["g2"], outline=P["ink"])        # pusta półka na książkę
    phone(d)
    # Podłoga: pety, papierek, błoto.
    for _ in range(9):
        x = rnd.uniform(120, 520)
        y = rnd.uniform(214, 236)
        d.rectangle([x, y, x + 5, y + 2], fill=P[rnd.choice(("white", "g5", "och2"))])
    d.polygon([(300, 222), (330, 218), (338, 226), (306, 230)], fill=P["g5"])
    # Lampka pod sufitem.
    lx, ly = LAMP
    d.rectangle([lx - 16, ly - 6, lx + 16, ly + 4], fill=P["g1"], outline=P["ink"])
    d.rectangle([lx - 12, ly + 4, lx + 12, ly + 8], fill=P["och3"])
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    lx, ly = LAMP[0] / 2, LAMP[1] / 2
    L = 0.42 * np.exp(-(np.hypot(x - lx, (y - ly) * 1.1) / 70) ** 2)        # lampka oświetla automat
    L -= 0.08 * (np.abs(x - 160) / 160) ** 2
    for sd, u, vv in OUTSIDE:                                                # poświata świateł za szybą
        px, py = wall_pt(sd, u, vv)
        L += 0.22 * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * 1.3) / 9) ** 2)
    return L


def post(a, v):
    """Wydrapane serce z inicjałami na blasze, na prawo od automatu."""
    x1 = PHONE[2]
    stamp(a, SERCE, shade(SERCE_PAL, 0.25), x1 // 2 + 12, 30)
