"""Lokacja aleja_przed_117: aleja garaży na Katandze, przed garażem 117.

Perspektywa liczona z prostego modelu 3D: kamera na wysokości 1,6 m, garaże po obu
stronach drogi szerokiej na 8 m, moduł garażu 2,8 m. Wszystkie kolory pochodzą z
palety projektowej, więc scena da się potem wyrenderować w dowolnym stylu.
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P
from sprites import HENRYK, HENRYK_PAL, DIGITS, stamp, bike, shade
W, H = 640, 240
VX, VY, F, EYE = 330, 95, 330, 1.6
# Grafiki: w dzień i od 16:00. Wieczorem pan Henryk dłubie przy rowerze w świetle ze swojego garażu.
VARIANTS = {"aleja_przed_117": {}, "aleja_przed_117_wieczor": {"pora": "wieczor"}}
HENRYK_DOOR = 2          # drzwi garażu pana Henryka w prawym rzędzie (od najbliższych)
LAMPS = (16, 34)         # latarnie po prawej: odległość z


def pr(X, Y, z):
    return (VX + F * X / z, VY + F * (EYE - Y) / z)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def quad_side(d, X, y0, y1, z0, z1, fill, outline="ink"):
    poly(d, [pr(X, y1, z0), pr(X, y1, z1), pr(X, y0, z1), pr(X, y0, z0)], fill, outline)


def line3(d, a, b, color, width=1):
    d.line([tuple(round(v) for v in pr(*a)), tuple(round(v) for v in pr(*b))],
           fill=P[color], width=width)


def ground_poly(d, pts_xz, fill, outline=None):
    poly(d, [pr(x, 0, z) for x, z in pts_xz], fill, outline)


def wear(d, doors_l, doors_r):
    """Zużycie: rdza, zacieki, brud przy ziemi, pęknięcia, chwasty, kałuża, liście."""
    rnd = random.Random(3)
    for X, doors in ((-4, doors_l), (4, doors_r)):
        for k, col in enumerate(doors):
            z0 = 4 + k * 2.8
            z1 = z0 + 2.5
            if z0 > 40:
                break
            # rdza przy dolnej krawędzi drzwi, z nierównym górnym brzegiem
            zs = [z0 + (z1 - z0) * t for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
            top = [(X, rnd.uniform(0.12, 0.42), z) for z in zs]
            rust = "cu2"
            poly(d, [pr(X, 0.02, z0)] + [pr(*p) for p in top] + [pr(X, 0.02, z1)], rust, None)
            # zacieki rdzy spod zawiasów i zamka
            for _ in range(2):
                z = rnd.uniform(z0 + 0.2, z1 - 0.2)
                ytop = rnd.uniform(1.0, 1.9)
                poly(d, [pr(X, ytop, z), pr(X, ytop, z + 0.08), pr(X, 0.4, z + 0.06),
                         pr(X, 0.4, z - 0.02)], rust, None)
            # brud na dole filarów
            quad_side(d, X, 0, rnd.uniform(0.2, 0.45), z1, z1 + 0.3, "g4", None)
        # zacieki na górnej ścianie, spływające spod korony muru
        top_y = 5.2 if X < 0 else 5.0
        stain = "g4" if X < 0 else "g3"
        for _ in range(9):
            z = rnd.uniform(4.5, 30)
            wdt = rnd.uniform(0.3, 0.9)
            bottom = rnd.uniform(3.2, 4.4)
            poly(d, [pr(X, top_y, z), pr(X, top_y, z + wdt), pr(X, bottom + 0.3, z + wdt * 0.7),
                     pr(X, bottom, z + wdt * 0.4)], stain, None)
    # pęknięcia w betonie: krótkie łamane linie
    for _ in range(9):
        x, z = rnd.uniform(-3, 3), rnd.uniform(4.6, 16)
        pts = [pr(x, 0, z)]
        ang = rnd.uniform(0, math.pi)
        for _ in range(rnd.randint(3, 6)):
            ang += rnd.uniform(-0.8, 0.8)
            x += 0.45 * math.cos(ang)
            z += 0.45 * math.sin(ang) * 1.5
            if z < 4.3:
                break
            pts.append(pr(x, 0, z))
        d.line([(round(a), round(b)) for a, b in pts], fill=P["g3"], width=2)
    # kałuża z odbiciem nieba
    ell = [(-1.2 + 1.0 * math.cos(t), 7.6 + 0.55 * math.sin(t)) for t in
           [i * math.pi / 10 for i in range(20)]]
    ground_poly(d, ell, "sky", "g3")
    ground_poly(d, [(x * 0.7 - 0.36, (z - 7.6) * 0.6 + 7.75) for x, z in ell], "blue3")
    # chwasty przy ścianach i w szczelinach
    for _ in range(26):
        side = rnd.choice((-3.92, -3.6, 3.92))
        z = rnd.uniform(4.6, 32)
        x, y = pr(side, 0, z)
        s = max(2, 18 / z * 2.2)
        col = rnd.choice(("gr2", "gr3", "gr3"))
        d.polygon([(x - s, y), (x - s * 0.3, y - s * 1.6), (x, y - s * 0.4), (x + s * 0.4, y - s * 1.9),
                   (x + s * 0.7, y - s * 0.3), (x + s, y)], fill=P[col])
    # liście i śmieci na drodze
    for _ in range(14):
        x, y = pr(rnd.uniform(-3.5, 3.0), 0, rnd.uniform(4.5, 12))
        s = 3 if y > 180 else 2
        d.rectangle([x, y, x + s, y + s - 1], fill=P[rnd.choice(("och1", "cu3", "cu4"))])


def draw(v):
    evening = v.get("pora") == "wieczor"
    img = Image.new("RGB", (W, H), P["blue3"])
    d = ImageDraw.Draw(img)

    # Niebo i chmury (wieczorem ciemne pasma nad łuną).
    d.rectangle([0, 60, W, VY], fill=P["sky"])
    if evening:
        for cx, cy, rx in ((150, 30, 110), (420, 22, 130), (590, 40, 70)):
            d.ellipse([cx - rx, cy - 5, cx + rx, cy + 6], fill=P["g2"])
            d.line([(cx - rx + 20, cy + 6), (cx + rx - 30, cy + 6)], fill=P["g3"])
    else:
        for cx, cy, rx in ((140, 22, 70), (260, 14, 50), (430, 28, 80), (560, 12, 60)):
            d.ellipse([cx - rx, cy - 12, cx + rx, cy + 14], fill=P["g5"])
            d.ellipse([cx - rx // 2, cy - 22, cx + rx // 2, cy + 6], fill=P["white"])
            d.line([(cx - rx + 10, cy + 13), (cx + rx - 10, cy + 13)], fill=P["g4"])

    # Daleki plan: domek, krzaki i topole na końcu alei.
    poly(d, [(312, 86), (336, 86), (336, 96), (312, 96)], "g5")
    poly(d, [(310, 86), (324, 79), (338, 86)], "cu3")
    if evening:
        d.rectangle([316, 88, 321, 92], fill=P["och3"])                # okno w domku
    for x0, x1 in ((282, 318), (338, 372)):
        d.ellipse([x0, 88, x1, 100], fill=P["gr2"], outline=P["ink"])
    for x, top in ((300, 34), (316, 26), (350, 38), (362, 48)):
        d.ellipse([x - 6, top, x + 6, 98], fill=P["gr1"], outline=P["ink"])
        d.line([(x + 2, top + 10), (x + 2, 90)], fill=P["gr2"])

    # Droga.
    d.rectangle([0, VY, W, H], fill=P["g4"])
    for z in (5.5, 7.5, 10, 13.5, 18, 25, 36, 55):
        line3(d, (-4, 0, z), (4, 0, z), "g3")
    line3(d, (-3.3, 0, 4.2), (-3.3, 0, 120), "g3")
    poly(d, [pr(-1.5, 0, 6.2), pr(1.2, 0, 6.6), pr(1.8, 0, 9), pr(-0.6, 0, 8.4)], "g3", None)
    poly(d, [pr(0.5, 0, 14), pr(2.6, 0, 15), pr(2.2, 0, 19), pr(0.2, 0, 17)], "g3", None)

    # Trawa przy prawych garażach i kępy przy lewych.
    poly(d, [pr(2.6, 0, 5), pr(2.6, 0, 70), pr(4, 0, 70), pr(4, 0, 5)], "gr2")
    for z in (6, 7.5, 9.5, 12, 16, 22, 30):
        x, y = pr(2.8, 0, z)
        d.polygon([(x, y), (x + 3, y - 5), (x + 6, y)], fill=P["gr3"])
    for z in (7, 11, 17):
        x, y = pr(-3.7, 0, z)
        d.ellipse([x - 3, y - 6, x + 9, y + 1], fill=P["gr3"], outline=P["ink"])

    # Górne ściany nad garażami (pustaki), lewa jaśniejsza, prawa w cieniu.
    quad_side(d, -4, 2.6, 5.2, 4, 120, "g5")
    quad_side(d, 4, 2.6, 5.0, 4, 120, "g4")
    for Y in (3.4, 4.2):
        line3(d, (-4, Y, 4), (-4, Y, 120), "g4")
        if Y < 5.0:
            line3(d, (4, Y, 4), (4, Y, 120), "g3")
    quad_side(d, -4, 3.5, 4.9, 9, 11.5, "cu3")          # łata z cegły
    quad_side(d, 4, 3.4, 4.8, 14, 17, "g3")             # zaciek

    # Garaże: drzwi, filary, nadproża, obróbka blacharska.
    doors_l = ["red2", "g3", "red2", "g3", "red2", "red2", "cu2", "red2", "g3", "red2",
               "red2", "g3", "red2", "red2", "g3", "red2", "cu2", "red2", "red2", "g3"]
    doors_r = ["g1", "red2", "red2", "cu2", "red2", "g3", "red2", "red2", "g3", "red2",
               "cu2", "red2", "g3", "red2", "red2", "g3", "red2", "red2", "cu2", "red2"]
    for X, doors in ((-4, doors_l), (4, doors_r)):
        for k, col in enumerate(doors):
            z0 = 4 + k * 2.8
            z1 = z0 + 2.5
            quad_side(d, X, 2.2, 2.6, z0, z1 + 0.3, "g5")          # nadproże
            quad_side(d, X, 0, 2.2, z0, z1, col)                    # drzwi
            quad_side(d, X, 0, 2.2, z1, z1 + 0.3, "white")          # filar
            if z0 < 30:
                zm = (z0 + z1) / 2
                line3(d, (X, 0.05, zm), (X, 2.15, zm), "ink")
                shade = {"red2": "red1", "g3": "g2", "cu2": "cu1", "g1": "ink"}[col]
                for zz in (z0 + 0.4, z0 + 0.8, zm + 0.4, zm + 0.8):
                    line3(d, (X, 0.2, zz), (X, 2.0, zz), shade)
                hx, hy = pr(X, 1.0, zm + 0.15)
                d.point((round(hx), round(hy)), fill=P["g5"])
        line3(d, (X, 2.6, 4), (X, 2.6, 120), "white", 2)            # obróbka

    # Latarnie po prawej (wieczorem świecą).
    for z in LAMPS:
        line3(d, (3.5, 0, z), (3.5, 7.5, z), "g2", 2 if z < 20 else 1)
        line3(d, (3.5, 7.5, z), (2.2, 7.6, z), "g2", 2 if z < 20 else 1)
        x, y = pr(2.2, 7.6, z)
        d.rectangle([round(x) - 3, round(y), round(x) + 1, round(y) + 2], fill=P["g1"])
        if evening:
            d.rectangle([round(x) - 3, round(y) + 3, round(x) + 1, round(y) + 4], fill=P["och3"])

    wear(d, doors_l, doors_r)

    if evening:
        # Garaż pana Henryka otwarty: ciemne wnętrze, żarówka i jedno skrzydło drzwi odchylone na drogę.
        z0 = 4 + HENRYK_DOOR * 2.8
        z1 = z0 + 2.5
        quad_side(d, 4, 0, 2.2, z0, z1, "g1")
        quad_side(d, 4, 0, 0.5, z0, z1, "g2", None)                    # posadzka w środku
        x, y = pr(4.3, 2.0, 11.4)
        d.line([(round(x), round(y) - 8), (round(x), round(y))], fill=P["ink"])
        d.ellipse([round(x) - 2, round(y), round(x) + 2, round(y) + 4], fill=P["och3"])
        poly(d, [pr(4, 0, z1), pr(4, 2.2, z1), pr(2.95, 2.2, z1 - 0.2), pr(2.95, 0, z1 - 0.2)], "red2")
        line3(d, (3.45, 0.1, z1 - 0.1), (3.45, 2.1, z1 - 0.1), "red1")

    # Tabliczka z numerem na drzwiach garażu 117 (lekko krzywo powieszona).
    poly(d, [pr(-4, 2.10, 4.9), pr(-4, 2.00, 5.8), pr(-4, 1.70, 5.8), pr(-4, 1.80, 4.9)], "white")
    return img


def light(h, w, v):
    """Światło w rozdzielczości renderu: cień prawych garaży na drodze, mgiełka w oddali, winieta."""
    if v.get("pora") == "wieczor":
        return light_evening(h, w)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    vx, vy = VX / 2, VY / 2
    L = np.zeros((h, w), np.float32)
    dist = np.hypot(x - vx, (y - vy) * 2)
    L += np.clip(1 - dist / 95, 0, 1) ** 2 * 0.22
    L -= 0.10 * ((x - 160) / 160) ** 2
    below = y > vy + 0.5
    z = np.where(below, F * EYE / np.maximum(2 * y - VY, 0.1), 1e9)
    x_line = (VX + F * 2.0 / z) / 2
    shade = np.clip((x - x_line) / 4 + 0.5, 0, 1) * below
    L -= 0.20 * shade
    L -= 0.08 * (x > vx + 3)
    return L


def light_evening(h, w):
    """Wieczór: plamy światła pod latarniami i przed otwartym garażem pana Henryka."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    L = -0.06 * ((x - 160) / 160) ** 2

    def pool(X, Y, z, r, k, flat=2.2):
        px, py = pr(X, Y, z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

    for z in LAMPS:
        L += pool(2.2, 0, z, 150 / z, 0.32)                           # plama pod latarnią
        L += pool(2.2, 7.4, z, 50 / z, 0.35, 1.0)                     # poświata wokół lampy
    L += pool(3.2, 0, 10.6, 16, 0.38)                                  # światło z garażu na drodze
    L += pool(4.0, 1.1, 10.9, 9, 0.30, 1.0)                            # wnętrze garażu i pan Henryk
    return L


def post(a, v):
    """Po renderze: numer na tabliczce, rower i pan Henryk stawiani piksel po pikselu."""
    evening = v.get("pora") == "wieczor"
    for n, ch in enumerate("117"):
        stamp(a, DIGITS[ch], {"k": "#1c1a26"}, 35 + 4 * n, 37)
    x, y = pr(3.1, 0, 10.5)
    bike(a, int(x / 2) - 3, int(y / 2) - 5, 0.25 if evening else 0.0)
    x, y = pr(2.4, 0, 9.5)
    pal = shade(HENRYK_PAL, 0.2) if evening else HENRYK_PAL
    stamp(a, HENRYK, pal, int(x / 2) - 8, int(y / 2) - len(HENRYK) + 1)
