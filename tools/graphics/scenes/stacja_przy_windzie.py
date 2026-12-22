"""Lokacja stacja_przy_windzie: komora przy szybie na poziomie 850, piątek 4 grudnia 1987.

Wysoka komora wykuta w skale, ściany i strop pomalowane na biało. Na lewej ścianie oszklona
szafka z aparatami ucieczkowymi, telefon w żeliwnej skrzynce i wyblakła mapa poziomu (nieczytelna:
to tylko plamy i linie). Na tylnej ścianie mosiężna tablica pamiątkowa (też nieczytelna: data
z tablicy jest szyfrem i pojawia się tylko w tekście) i wylot korytarza z rurami. Na prawej
ścianie szyb windy za kratą z liną, w rogu krata przedziału drabinowego z kłódką.

Warianty: w świetle jarzeniówek (przed tąpnięciem); po tąpnięciu jarzeniówki zgasły, świeci tylko
lampa górnicza, a krata przedziału drabinowego wisi wygięta na jednym zawiasie.
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import Box, poly, rect
from palette import P

W, H = 640, 240
VARIANTS = {
    "stacja_przy_windzie": {"pora": "jarzeniowki", "ciemno": False},
    "stacja_przy_windzie_ciemno": {"pora": "lampa", "ciemno": True},
}
BOX = Box(320, 104, 200, 30, 440, 170)
TUNNEL = (282, 372, 92)                       # wylot korytarza na tylnej ścianie: x, x, góra łuku
KRATA = (398, 438, 76)                        # krata przedziału drabinowego: x, x, góra


def cabinet(d, b):
    """Oszklona szafka z aparatami ucieczkowymi na lewej ścianie."""
    poly(d, b.quad(0, 0.3, 0, 0.78, 1.62, 2.4), "g1")
    for i in range(6):                                                      # aparaty na haczykach
        ka = 1.67 + i * 0.12
        for row, (va, vb) in enumerate(((0.36, 0.52), (0.58, 0.74))):
            poly(d, b.quad(0, va, 0, vb, ka, ka + 0.08), "g4" if (i + row) % 5 else "red2")
            x, y = b.pt(0, va + 0.05, ka + 0.04)
            d.point((round(x), round(y)), fill=P["och2"])
    # szyba: jaśniejsze ukośne odbłyski
    for ka in (1.72, 2.05):
        a, c = b.pt(0, 0.32, ka), b.pt(0, 0.62, ka + 0.18)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g5"], width=2)
    d.polygon([tuple(map(round, p)) for p in b.quad(0, 0.3, 0, 0.78, 1.62, 2.4)], outline=P["ink"])


def phone(d, b):
    """Telefon kopalniany w żeliwnej skrzynce, z grubym kablem słuchawki."""
    poly(d, b.quad(0, 0.36, 0, 0.58, 1.44, 1.53), "g1")
    poly(d, b.quad(0, 0.39, 0, 0.44, 1.46, 1.51), "white")                 # tabliczka z napisem
    x, y = b.pt(0, 0.51, 1.485)
    d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=P["g2"], outline=P["ink"])
    a, c = b.pt(0, 0.58, 1.47), b.pt(0, 0.72, 1.5)
    d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["ink"], width=2)


def wall_map(d, b, rnd):
    """Wyblakła mapa poziomu: nieczytelne żyły korytarzy, dalej zamalowana szarą farbą."""
    poly(d, b.quad(0, 0.16, 0, 0.56, 1.06, 1.36), "g5")
    fn = lambda s, v: b.pt(0, 0.16 + 0.4 * v, 1.06 + 0.3 * s)  # noqa: E731
    for _ in range(7):
        s0, v0 = rnd.random() * 0.5, rnd.random()
        pts = [fn(s0 + 0.08 * i, v0 + rnd.uniform(-0.15, 0.15)) for i in range(5)]
        d.line([tuple(map(round, p)) for p in pts], fill=P["g3"], width=1)
    poly(d, [fn(0.58, 0), fn(1, 0), fn(1, 1), fn(0.62, 1)], "g3", None)    # zamalowany rejon
    d.polygon([tuple(map(round, p)) for p in b.quad(0, 0.16, 0, 0.56, 1.06, 1.36)], outline=P["ink"])


def plaque(d):
    """Mosiężna tablica pamiątkowa: nieczytelne rzędy liter i skrzyżowane młotki pod spodem."""
    x0, y0, x1, y1 = 222, 62, 268, 96
    rect(d, x0, y0, x1, y1, "och2")
    rect(d, x0 + 2, y0 + 2, x1 - 2, y1 - 2, "och1", None)
    for y in range(y0 + 6, y0 + 22, 4):
        d.line([(x0 + 6, y), (x1 - 6, y)], fill=P["cu2"], width=1)
    cx, cy = (x0 + x1) // 2, y1 - 8
    d.line([(cx - 6, cy - 5), (cx + 6, cy + 5)], fill=P["cu1"], width=2)
    d.line([(cx + 6, cy - 5), (cx - 6, cy + 5)], fill=P["cu1"], width=2)
    rect(d, cx - 8, cy - 7, cx - 4, cy - 4, "cu1", None)
    rect(d, cx + 4, cy - 7, cx + 8, cy - 4, "cu1", None)


def tunnel(d, b):
    """Wylot korytarza z rurami: ciemny łuk w tylnej ścianie, rury wchodzą w głąb."""
    xa, xb, top = TUNNEL
    pts = [(xa, b.b)] + [(xa + (xb - xa) * t / 10, top + 22 * (2 * t / 10 - 1) ** 2) for t in range(11)] + [(xb, b.b)]
    poly(d, pts, "ink")
    for i, (y, mat) in enumerate(((top + 8, "g3"), (top + 15, "cu2"))):
        d.line([(b.r, y - 30 + i * 6), (xb - 4, y)], fill=P[mat], width=4 - i)
        d.line([(xb - 4, y), (xb - 20, y + 2)], fill=P[mat], width=3 - i)


def lift(d, b, rnd):
    """Szyb windy za kratą na prawej ścianie: ciemność, liny, prowadnice."""
    poly(d, b.quad(1, 0.12, 1, 1, 1.2, 2.0), "ink")
    for k in (1.4, 1.7):                                                    # liny
        a, c = b.pt(1, 0.12, k), b.pt(1, 1, k)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g3"], width=2)
    k = 1.2
    while k < 2.0:                                                          # pręty kraty
        a, c = b.pt(1, 0.3, k), b.pt(1, 1, k)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g4"], width=2)
        k *= 1.05
    for v in (0.3, 0.62, 0.98):
        a, c = b.pt(1, v, 1.2), b.pt(1, v, 2.0)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g4"], width=2)
    # tabliczka nad szybem i lampki sygnałowe
    poly(d, b.quad(1, 0.04, 1, 0.1, 1.4, 1.8), "och2")
    for k, mat in ((1.25, "red3"), (1.32, "gr3")):
        x, y = b.pt(1, 0.07, k)
        d.rectangle([x - 2, y - 2, x + 2, y + 2], fill=P[mat], outline=P["ink"])


def krata(d, b, broken):
    """Krata przedziału drabinowego w rogu tylnej ściany; za nią drabina w ciemność."""
    xa, xb, top = KRATA
    rect(d, xa, top, xb, b.b, "ink")
    for y in range(top + 6, b.b, 9):                                        # szczeble drabiny
        d.line([(xa + 10, y), (xb - 10, y)], fill=P["g2"], width=2)
    d.line([(xa + 10, top), (xa + 10, b.b)], fill=P["g2"], width=2)
    d.line([(xb - 10, top), (xb - 10, b.b)], fill=P["g2"], width=2)
    if not broken:
        rect(d, xa, top, xb, b.b, "ink", "g4")
        for x in range(xa + 5, xb - 2, 7):
            d.line([(x, top), (x, b.b)], fill=P["g4"], width=2)
        for y in (top + 4, (top + b.b) // 2, b.b - 4):
            d.line([(xa, y), (xb, y)], fill=P["g4"], width=2)
        rect(d, xa + 2, (top + b.b) // 2 + 2, xa + 7, (top + b.b) // 2 + 8, "och2")   # kłódka
    else:
        # krata wisi na górnym zawiasie: cała odchylona o kąt, dolny róg wygięty
        import math
        ang = math.radians(-24)
        hx, hy = xa, top + 2

        def rot(x, y):
            dx, dy = x - hx, y - hy
            return hx + dx * math.cos(ang) - dy * math.sin(ang), hy + dx * math.sin(ang) + dy * math.cos(ang)

        w, hgt = xb - xa, b.b - top - 6
        for x in range(5, w - 2, 7):
            d.line([tuple(map(round, rot(xa + x, top + 2))), tuple(map(round, rot(xa + x + (6 if x > w / 2 else 0), top + hgt)))],
                   fill=P["g4"], width=2)
        for y in (2, hgt // 2, hgt):
            d.line([tuple(map(round, rot(xa, top + y))), tuple(map(round, rot(xb, top + y)))], fill=P["g4"], width=2)
        d.line([tuple(map(round, rot(xa, top + 2))), tuple(map(round, rot(xa, top + hgt)))], fill=P["g4"], width=3)
        d.line([tuple(map(round, rot(xb, top + 2))), tuple(map(round, rot(xb + 6, top + hgt)))], fill=P["g4"], width=3)


def tubes(d, b, lit):
    """Dwie linie jarzeniówek pod stropem."""
    for u in (0.3, 0.7):
        for k0 in (1.25, 1.9, 2.9):
            a, c = b.pt(u, 0.015, k0), b.pt(u, 0.015, k0 * 1.25)
            d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g2"], width=max(3, round(k0 * 3)))
            d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["tube" if lit else "g4"],
                   width=max(1, round(k0 * 1.6)))


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    b = BOX
    rnd = random.Random(1963)
    mine.shell(d, b, roof="g4", wall_l="g4", wall_r="g4", floor="g3", end="g4", kmax=6)
    # cokół pomalowany na szaro, zacieki
    poly(d, b.quad(0, 0.8, 0, 1, 1, 6), "g3")
    poly(d, b.quad(1, 0.8, 1, 1, 1, 6), "g3")
    rect(d, b.l, b.t + (b.b - b.t) * 0.8, b.r, b.b, "g3", None)
    for u in (0, 1):
        mine.wet_streaks(d, lambda s, vv, u=u: b.pt(u, vv, 1 + 5 * s ** 2), 30 + u, n=9, mat="g3")
    mine.wet_streaks(d, lambda s, vv: (b.l + (b.r - b.l) * s, b.t + (b.b - b.t) * vv), 33, n=10, mat="g3")
    tunnel(d, b)
    plaque(d)
    cabinet(d, b)
    phone(d, b)
    wall_map(d, b, rnd)
    lift(d, b, rnd)
    krata(d, b, v["ciemno"])
    tubes(d, b, not v["ciemno"])
    # kable pod stropem wzdłuż prawej ściany i rura od korytarza
    mine.cable(d, b, 1.0, 0.08, 1, 6, hooks=6, sag=0.02)
    # posadzka: plamy, ślady, kratka odpływu
    for _ in range(6):
        x, y = rnd.uniform(150, 500), rnd.uniform(180, 230)
        w = rnd.uniform(14, 40)
        d.ellipse([x - w, y - w * 0.12, x + w, y + w * 0.12], fill=P["g2"])
    x, y = b.pt(0.5, 1, 2.0)
    rect(d, x - 18, y - 3, x + 18, y + 3, "g1")
    for xx in range(round(x - 16), round(x + 16), 4):
        d.line([(xx, round(y - 2)), (xx, round(y + 2))], fill=P["g3"])
    return img


def light(h, w, v):
    if not v["ciemno"]:
        # Jarzeniówki: jasno i równo, ciemniej w kątach i w wylotach korytarza i szybu.
        L = -0.12 * (1 - mine.lamp(h, w, 160, 55, 190, 110, power=1.0, halo=0.0))
        L -= 0.3 * mine.glow(h, w, (TUNNEL[0] + TUNNEL[1]) / 4, 65, 14, 1.0)
        return L
    L = mine.lamp(h, w, 150, 66, 165, 95, power=0.36, halo=0.1)
    return L * (0.6 + 0.5 * mine.nearness(h, w, 160, 50))
