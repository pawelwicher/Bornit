"""Lokacja nadszybie: nadszybie przed świtem, sobota 5 grudnia 1987, 4:30.

Kamera nisko, tuż nad betonem: gracz wyczołguje się z przedziału drabinowego. Na pierwszym planie
właz przedziału z podniesioną klapą, końcami drabiny i żółtą barierką, beton oszroniony.
Na środku zrąb szybu: klatka stoi na górze za stalową bramką, liny idą w górę między nogi wieży,
które znikają nad kadrem. Po prawej dyżurka z oświetlonym oknem: puste krzesło i telefon na
biurku. W głębi latarnie sodowe, ciemne hale z kilkoma oknami, druga wieża szybu z kołami
i czerwonym światłem, nad wszystkim nocne niebo z gwiazdami i pomarańczowa łuna nad miastem.

Jedna grafika, nocą (te same dla trzech zakończeń, bez postaci).
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P

W, H = 640, 240
VX, VY, F, EYE = 320, 120, 240, 1.1
VARIANTS = {"nadszybie": {"pora": "noc"}}

HATCH = (-1.9, -0.6, 2.35, 3.3)                # właz przedziału drabinowego: X, X, Z, Z
COLLAR = (-0.6, 3.6, 6.0, 9.5)                # zrąb szybu: X, X, Z, Z
CAGE = (0.2, 2.8, 6.6, 8.6)                   # klatka windy na górze: X, X, Z, Z
LEGS = (((-3.4, 5.4), (-1.6, 7.6)), ((6.6, 5.4), (4.8, 7.6)))   # nogi wieży: dół (X, Z), góra (X, Z) na 40 m
BOOTH = (6.6, 9.8, 9.6, 12.5)                 # dyżurka: X, X, Z, Z
WINDOW = (7.0, 8.9, 1.0, 2.0)                 # okno dyżurki na ścianie Z = BOOTH[2]: X, X, Y, Y
LAMPS = ((-11.0, 14.0), (12.5, 24.0), (-3.0, 48.0), (16.0, 70.0))   # latarnie sodowe: X, Z
TOWER2 = (-44.0, 200.0)                        # druga wieża szybu w głębi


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


def sky(d, rnd):
    """Niebo i gwiazdy (pojedyncze piksele gry, wyrównane do siatki 2x2)."""
    d.rectangle([0, 0, W, VY], fill=P["sky"])
    for _ in range(46):
        x, y = rnd.randrange(0, W, 2), rnd.randrange(0, VY - 40, 2)
        d.rectangle([x, y, x + 1, y + 1], fill=P["white" if rnd.random() < 0.7 else "tube"])


def far(d, rnd):
    """Daleki plan: druga wieża szybu, niskie hale z kilkoma oknami, kominy kotłowni."""
    X, Z = TOWER2
    hgt = 46.0
    for a, b in ((X - 4.5, X - 1.5), (X + 1.5, X + 4.5)):
        line3(d, (a, 0, Z), (X - 1.4, hgt, Z), "g1", 3)
        line3(d, (b, 0, Z), (X + 1.4, hgt, Z), "g1", 3)
    for t in np.arange(0.1, 1.0, 0.13):
        y, w = hgt * t, 4.5 - 3.1 * t
        line3(d, (X - w, y, Z), (X + w, y, Z), "g1", 2)
    line3(d, (X - 3.5, hgt * 0.9, Z), (X - 22, 0, Z), "g1", 3)             # zastrzał
    front(d, X - 4.2, X + 4.2, hgt, hgt + 1.4, Z, "g1")
    for cx in (X - 1.8, X + 1.8):                                           # koła linowe
        px, py = pr(cx, hgt + 4.0, Z)
        r = F * 2.8 / Z
        d.ellipse([px - r, py - r, px + r, py + r], outline=P["g2"], width=2)
    for lx, ly in ((X - 3.8, 12), (X + 3.8, 12), (X - 2.6, 28), (X + 2.6, 28)):
        px, py = pr(lx, ly, Z)
        d.rectangle([px - 1, py - 1, px, py], fill=P["och3"])
    px, py = pr(X, hgt + 7.5, Z)
    d.rectangle([px - 1, py - 1, px + 1, py + 1], fill=P["red3"])           # światło przeszkodowe
    for x0, x1, h, z in ((-90, -30, 14, 130), (-34, 4, 9, 110), (4, 30, 18, 150), (46, 110, 11, 140)):
        front(d, x0, x1, 0, h, z, "g1")
        front(d, x0, x1, h, h + 0.6, z, "g2", None)                        # szron na dachu
        for xx in np.arange(x0 + 2, x1 - 2, 3.4):
            if rnd.random() < 0.16:
                front(d, xx, xx + 1.4, h * 0.45, h * 0.45 + 1.6, z, "och3", None)
    for X, Z, h in ((-20, 150, 42), (-14, 150, 38)):                        # kominy kotłowni
        front(d, X - 1.2, X + 1.2, 0, h, Z, "g1")
        line3(d, (X - 1.2, h - 2, Z), (X + 1.2, h - 2, Z), "red2", 2)


def yard(d, rnd):
    """Plac: asfalt w głębi, betonowe nadszybie z przodu, szron i łaty śniegu."""
    ground(d, -200, 200, 0, 1.0, 600, "g1")
    ground(d, -9.0, 10.0, 0, 1.0, 14.0, "g2")
    for z in np.arange(2.0, 14.0, 1.5):                                     # dylatacje betonu
        line3(d, (-9.0, 0, z), (10.0, 0, z), "g1")
    for X in np.arange(-9.0, 10.5, 2.5):
        line3(d, (X, 0, 1.0), (X, 0, 14.0), "g1")
    for _ in range(110):                                                    # szron
        X, Z = rnd.uniform(-9, 10), rnd.uniform(2.0, 14.0)
        x, y = pr(X, 0, Z)
        d.rectangle([round(x / 2) * 2, round(y / 2) * 2, round(x / 2) * 2 + 1, round(y / 2) * 2 + 1],
                    fill=P["g4" if rnd.random() < 0.7 else "g5"])
    for X0, X1, Z0, Z1 in ((-9.0, -6.5, 2.0, 9.0), (8.4, 10.0, 2.0, 7.0), (-9.0, 10.0, 13.4, 14.0)):
        ground(d, X0, X1, 0, Z0, Z1, "g5")                                  # śnieg przy krawędziach


def hatch(d):
    """Właz przedziału drabinowego: otwór, końce drabiny, klapa podniesiona do pionu, barierka."""
    x0, x1, z0, z1 = HATCH
    ground(d, x0 - 0.12, x1 + 0.12, 0.0, z0 - 0.12, z1 + 0.12, "och2", "ink")   # żółta obwódka
    ground(d, x0, x1, 0.0, z0, z1, "ink", None)
    poly(d, [(x0, 0, z1), (x1, 0, z1), (x1, -0.6, z1), (x0, -0.6, z1)], "ink", None)  # ścianka szybiku w cieniu
    for X in (x0 + 0.35, x1 - 0.35):                                        # końce drabiny
        line3(d, (X, -0.6, z1 - 0.12), (X, 0.9, z1 - 0.12), "ink", 6)
        line3(d, (X, -0.6, z1 - 0.12), (X, 0.9, z1 - 0.12), "g4", 3)
    for Y in (-0.3, 0.0, 0.3, 0.6):
        line3(d, (x0 + 0.35, Y, z1 - 0.12), (x1 - 0.35, Y, z1 - 0.12), "g3", 2)
    # klapa odchylona na lewo, leży płasko na betonie
    lw = x1 - x0
    ground(d, x0 - 0.12 - lw, x0 - 0.16, 0.02, z0, z1, "g2", "ink")
    for i in range(1, 6):                                                   # ryflowanie blachy
        X = x0 - 0.12 - lw + lw * i / 6
        line3(d, (X, 0.02, z0 + 0.05), (X, 0.02, z1 - 0.05), "g1")
    line3(d, (x0 - 0.16, 0.03, z0), (x0 - 0.16, 0.03, z1), "g4", 2)
    for Z in (z0 - 0.12, z1 + 0.05):                                        # barierka z lewej
        line3(d, (x0 - 0.12, 0, Z), (x0 - 0.12, 1.0, Z), "och2", 3)
    line3(d, (x0 - 0.12, 1.0, z0 - 0.12), (x0 - 0.12, 1.0, z1 + 0.05), "och3", 3)
    line3(d, (x0 - 0.12, 0.5, z0 - 0.12), (x0 - 0.12, 0.5, z1 + 0.05), "och2", 2)


def collar(d):
    """Zrąb szybu z betonu, prowadnice, klatka na górze za bramką i liny w górę."""
    x0, x1, z0, z1 = COLLAR
    ground(d, x0, x1, 0.35, z0, z1, "g4", "ink")                            # góra zrębu
    front(d, x0, x1, 0, 0.35, z0, "g3")
    cx0, cx1, cz0, cz1 = CAGE
    for X in (cx0 - 0.15, cx1 + 0.15):                                      # prowadnice
        line3(d, (X, 0.35, cz0 + 0.8), (X, 30, cz0 + 0.8), "g2", 3)
    for X in (1.2, 1.8):                                                    # liny
        line3(d, (X, 2.8, cz0 + 1.0), (X, 30, cz0 + 1.0), "g3", 2)
    front(d, cx0, cx1, 0.35, 2.9, cz0, "g1")                                # klatka
    front(d, cx0 - 0.1, cx1 + 0.1, 2.9, 3.2, cz0, "g2")                     # zawieszenie
    front(d, cx0 + 0.25, cx1 - 0.25, 0.4, 2.6, cz0 - 0.02, "ink", None)     # ciemne wnętrze
    for X in np.arange(cx0 + 0.35, cx1 - 0.25, 0.22):                       # krata drzwi klatki
        line3(d, (X, 0.45, cz0 - 0.03), (X, 2.55, cz0 - 0.03), "g2")
    # stalowa bramka szybowa przed klatką
    gz = cz0 - 0.4
    for X in (cx0 - 0.3, cx1 + 0.3):
        line3(d, (X, 0.35, gz), (X, 1.5, gz), "g3", 3)
    for Y in (0.6, 1.1, 1.5):
        line3(d, (cx0 - 0.3, Y, gz), (cx1 + 0.3, Y, gz), "och2" if Y == 1.5 else "g3", 2)
    for X in np.arange(cx0 - 0.15, cx1 + 0.3, 0.3):
        line3(d, (X, 0.35, gz), (X, 1.5, gz), "g2")
    px, py = pr(cx1 + 0.4, 3.6, cz0)                                        # lampa nad podestem
    lamp_head(d, px, py, 6)


def legs(d):
    """Nogi wieży: kratownicowe słupy z kratowaniem, ukośnie do środka, w górę poza kadr."""
    for (bx, bz), (tx, tz) in LEGS:
        def at(t, dx=0.0):
            return (bx + (tx - bx) * t + dx, 40.0 * t, bz + (tz - bz) * t)
        a0, a1 = at(0, -0.35), at(1, -0.35)
        b0, b1 = at(0, 0.35), at(1, 0.35)
        poly(d, [a0, b0, b1, a1], "ink", None)
        line3(d, a0, a1, "g2", 3)
        line3(d, b0, b1, "g2", 3)
        for i in range(0, 60):                                              # kratowanie zygzakiem
            t0, t1 = i * 0.012, (i + 1) * 0.012
            line3(d, at(t0, -0.35 if i % 2 else 0.35), at(t1, 0.35 if i % 2 else -0.35), "g2", 2)
        front(d, bx - 0.7, bx + 0.7, 0, 0.5, bz, "g3")                      # stopa na fundamencie
    for Y in (3.2, 6.5):                                                    # rygiel między nogami
        (b0x, b0z), (t0x, t0z) = LEGS[0]
        (b1x, b1z), (t1x, t1z) = LEGS[1]
        t = Y / 40
        p0 = (b0x + (t0x - b0x) * t, Y, b0z + (t0z - b0z) * t)
        p1 = (b1x + (t1x - b1x) * t, Y, b1z + (t1z - b1z) * t)
        line3(d, p0, p1, "ink", 6)
        line3(d, p0, p1, "g2", 3)


def booth(d):
    """Dyżurka: tynkowany domek z płaskim dachem i oknem; w środku puste krzesło i telefon."""
    x0, x1, z0, z1 = BOOTH
    side(d, x0, 0, 2.7, z0, z1, "g2")
    front(d, x0, x1, 0, 2.7, z0, "g3")
    front(d, x0 - 0.15, x1 + 0.15, 2.7, 2.95, z0 - 0.15, "g2")              # okap dachu
    front(d, x0 - 0.15, x1 + 0.15, 2.95, 3.08, z0 - 0.15, "g5", None)       # szron na dachu
    wa, wb, yb, yt = WINDOW
    front(d, wa, wb, yb, yt, z0, "och3")                                    # okno ze światłem
    front(d, wa, wb, yb, yb + 0.22, z0, "cu2", None)                        # blat biurka
    front(d, wa + 0.25, wa + 0.7, yb + 0.15, yb + 0.85, z0, "cu1", None)    # oparcie krzesła
    front(d, wa + 0.3, wa + 0.65, yb + 0.22, yb + 0.8, z0, "g1", None)
    front(d, wb - 0.75, wb - 0.35, yb + 0.22, yb + 0.36, z0, "ink", None)   # telefon
    front(d, wb - 0.8, wb - 0.3, yb + 0.36, yb + 0.44, z0, "ink", None)     # słuchawka na widełkach
    line3(d, ((wa + wb) / 2, yb, z0), ((wa + wb) / 2, yt, z0), "g2", 2)     # słupek okna
    front(d, wa - 0.08, wb + 0.08, yb - 0.1, yb, z0, "g4")                  # parapet
    front(d, x1 - 0.9, x1 - 0.15, 0, 2.05, z0, "g2")                        # drzwi
    side(d, x0, 1.2, 1.9, z0 + 0.8, z0 + 1.6, "g1")                         # okienko z boku, ciemne


def sodium(d, X, Z):
    """Latarnia sodowa na betonowym słupie z wysięgnikiem."""
    line3(d, (X, 0, Z), (X, 6.5, Z), "g2", 3)
    line3(d, (X, 6.5, Z), (X + 1.2, 6.7, Z), "g2", 2)
    x, y = pr(X + 1.2, 6.7, Z)
    lamp_head(d, x, y, max(4, round(F * 0.6 / Z / 2) * 2))


def lamp_head(d, x, y, s):
    """Głowica lampy: ciemna obudowa i świecący klosz, wyrównane do siatki 2x2 (bez konturu,
    żeby po zmniejszeniu nie zostało samo obramowanie)."""
    x, y = round(x / 2) * 2, round(y / 2) * 2
    d.rectangle([x - s // 2 - 2, y - 2, x + s // 2 + 1, y - 1], fill=P["g1"])
    d.rectangle([x - s // 2, y, x + s // 2 - 1, y + max(4, s // 2) - 1], fill=P["och3"])


def draw(v):
    rnd = random.Random(530)
    img = Image.new("RGB", (W, H), P["sky"])
    d = ImageDraw.Draw(img)
    sky(d, rnd)
    far(d, rnd)
    yard(d, rnd)
    for X, Z in sorted(LAMPS, key=lambda p: -p[1]):
        sodium(d, X, Z)
    booth(d)
    collar(d)
    legs(d)
    hatch(d)
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)

    def pool(X, Y, Z, r, k, flat=2.2):
        px, py = pr(X, Y, Z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

    L = np.zeros((h, w), np.float32)
    for X, Z in LAMPS:
        L += pool(X + 1.2, 0, Z, 320 / Z, 0.3)                              # plama pod latarnią
        L += pool(X + 1.2, 6.7, Z, 40 / Z, 0.3, 1.0)
    wa, wb, yb, yt = WINDOW
    L += pool((wa + wb) / 2, (yb + yt) / 2, BOOTH[2], 14, 0.3, 1.2)          # okno dyżurki
    L += pool((wa + wb) / 2, 0, BOOTH[2] - 1.5, 30, 0.16)
    cx0, cx1, cz0, _ = CAGE
    L += pool(cx1 + 0.4, 3.6, cz0, 5, 0.3, 1.0)                              # lampa nad podestem
    L += pool(1.5, 0.8, cz0, 40, 0.16, 1.4)
    x0, x1, z0, z1 = HATCH
    L += pool((x0 + x1) / 2 - 0.4, 0.0, (z0 + z1) / 2, 62, 0.24, 1.3)       # lampa górnicza przy włazie
    L += pool(0, 4.0, 400, 300, 0.06, 9.0)                                  # łuna nad miastem
    return L
