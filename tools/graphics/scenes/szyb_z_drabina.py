"""Lokacja szyb_z_drabina: przedział drabinowy na poziomie 850, w świetle lampy.

Stoimy na pomoście z kraty i patrzymy na tylną ścianę przedziału: betonowa obudowa szybu
z pierścieniami spoin, zacieki, rura i kable. Pod ścianą stalowa drabina idzie w górę do włazu
w następnym pomoście (nad głową, widać jego spód) i dalej w ciemność. W naszym pomoście drugi
właz z żółtą barierką i drabina w dół, też w ciemność. Po lewej siatka oddziela przedział od
szybu windy: za nią prowadnice i liny. Po prawej otwór na stację, w nim krata zwisa wygięta
na jednym zawiasie.
"""
import math
import random

from PIL import Image, ImageDraw

import mine
from mine import Cam
from palette import P

W, H = 640, 240
VARIANTS = {"szyb_z_drabina": {"pora": "lampa"}}
CAM = Cam(320, 116, 150, 1.6)
Z0, BACK = 0.4, 3.0                           # najbliższa głębokość płaszczyzn, tylna ściana
XL, XR = -2.2, 2.6                            # siatka do szybu windy, ściana od stacji
UP = 2.7                                      # wysokość następnego pomostu
HATCH_UP = (-1.15, 0.05, 2.05, 2.95)         # właz nad głową: X, X, Z, Z
HATCH_DOWN = (0.55, 1.75, 2.05, 2.95)         # właz w naszym pomoście
LADDER_UP = (-0.8, -0.3, 2.82)                # drabina w górę: X szyn, Z
LADDER_DOWN = (0.9, 1.4, 2.85)                # drabina w dół
DOOR = (1.75, 2.75, 2.1)                      # otwór na stację: Z, Z, wysokość


def quad(d, X0, X1, Y0, Y1, Z0_, Z1_, fill, outline="ink"):
    """Prostokąt w jednej płaszczyźnie: pionowej na stałym Z, poziomej na stałym Y
    albo bocznej na stałym X (podaj X0 == X1)."""
    c = CAM
    if X0 == X1:
        c.poly(d, [(X0, Y0, Z0_), (X0, Y0, Z1_), (X0, Y1, Z1_), (X0, Y1, Z0_)], fill, outline)
    elif Y0 == Y1:
        c.poly(d, [(X0, Y0, Z0_), (X1, Y0, Z0_), (X1, Y0, Z1_), (X0, Y0, Z1_)], fill, outline)
    else:
        c.poly(d, [(X0, Y0, Z0_), (X1, Y0, Z0_), (X1, Y1, Z0_), (X0, Y1, Z0_)], fill, outline)


def lift_shaft(d):
    """Szyb windy za siatką: tylna ściana, prowadnice, dźwigary i dwie liny. Klatki nie ma."""
    c = CAM
    quad(d, -7.0, XL, -4.0, 8.0, 4.6, 4.6, "g1", None)
    quad(d, -7.0, -7.0, -4.0, 8.0, Z0, 4.6, "ink", None)
    for Y in (-0.2, UP):                                                    # dźwigary w poprzek szybu
        quad(d, -7.0, XL, Y - 0.22, Y, 4.3, 4.3, "g2")
    for X in (-2.8, -5.6):                                                  # prowadnice klatki
        quad(d, X - 0.09, X + 0.09, -4.0, 8.0, 4.25, 4.25, "g2")
    for X in (-3.7, -4.5):                                                  # liny
        c.line(d, (X, -4.0, 3.5), (X, 8.0, 3.5), "g3", 2)


def back_wall(d):
    """Tylna ściana przedziału: betonowa obudowa, spoiny co pierścień, kotwy, zacieki,
    rura i kable. Poniżej naszego pomostu ściana w cieniu."""
    c = CAM
    quad(d, XL, XR, 0.0, 8.0, BACK, BACK, "g2", None)
    quad(d, XL, XR, -4.0, 0.0, BACK, BACK, "g1", None)
    for i in range(-5, 11):                                                 # pierścienie obudowy
        Y = i * 0.75
        c.line(d, (XL, Y, BACK), (XR, Y, BACK), "g1" if Y >= 0 else "ink", 2)
    rnd = random.Random(850)
    for i in range(-5, 11):                                                 # spoiny pionowe, mijankowo
        Y = i * 0.75
        for X in (-1.4 + 0.8 * (i % 2), 0.2 + 0.8 * (i % 2), 1.8 + 0.4 * (i % 2)):
            c.line(d, (X, Y, BACK), (X, Y + 0.75, BACK), "g1" if Y >= 0 else "ink")
    for i in range(0, 10):                                                  # kotwy
        Y = i * 0.75 + 0.37
        for X in (-1.6, 0.3):
            x, y = c.pr(X + rnd.uniform(-0.05, 0.05), Y, BACK)
            mine.rect(d, x - 2, y - 1, x + 2, y + 1, "g4", "g1")
    fn = lambda s, v: c.pr(XL + (XR - XL) * s, UP + 0.6 - (UP + 0.6) * v, BACK)  # noqa: E731
    mine.wet_streaks(d, fn, 851, n=9, mat="g1")
    # rura i dwa kable w górę, przez oba pomosty
    quad(d, 2.0, 2.24, -4.0, 8.0, BACK - 0.14, BACK - 0.14, "g3")
    c.line(d, (2.07, -4.0, BACK - 0.14), (2.07, 8.0, BACK - 0.14), "g4")
    for Y in (0.5, 2.0):                                                    # obejmy rury
        quad(d, 1.97, 2.27, Y, Y + 0.08, BACK - 0.15, BACK - 0.15, "g1", None)
    for X, wdt in ((0.75, 3), (0.9, 2)):
        c.line(d, (X, -4.0, BACK - 0.05), (X, 8.0, BACK - 0.05), "ink", wdt)
    for i in range(0, 4):                                                   # rdza spod kotew
        Y = i * 0.75 + 0.37
        c.line(d, (-1.6, Y, BACK), (-1.6, Y - 0.35, BACK), "cu1", 2)
    x, y = c.pr(1.45, 1.75, BACK)                                           # numer poziomu farbą
    mine.number(d, "850", x, y, cell=4, mat="g5")


def right_wall(d):
    """Ściana od strony stacji z otworem, a w nim krata na jednym (dolnym) zawiasie."""
    c = CAM
    quad(d, XR, XR, -4.0, 8.0, Z0, BACK, "g3", None)
    for i in range(-5, 11):
        Y = i * 0.75
        c.line(d, (XR, Y, Z0), (XR, Y, BACK), "g2", 2)
    z0, z1, hgt = DOOR
    quad(d, XR, XR, 0.0, hgt, z0, z1, "ink")                                # otwór, za nim ciemna stacja
    for Zs in (z0, z1):                                                     # futryna z kątownika
        quad(d, XR, XR, 0.0, hgt + 0.1, Zs - 0.05, Zs + 0.05, "g3")
    quad(d, XR, XR, hgt, hgt + 0.1, z0, z1, "g3")
    # krata obrócona wokół dolnego zawiasu przy z1, odchylona do przedziału
    a = math.radians(24)

    def kp(s, t):                                                           # s wzdłuż szerokości, t w górę
        Zr, Yr = (z1 - z0) * s, hgt * 0.95 * t
        Zp = z1 - (Zr * math.cos(a) + Yr * math.sin(a))
        Yp = 0.05 - Zr * math.sin(a) * 0.15 + Yr * math.cos(a)
        return (XR - 0.12 - 0.35 * s, Yp, Zp)

    for i in range(6):                                                      # pręty pionowe
        s = i / 5
        c.line(d, kp(s, 0), kp(s, 1), "ink", 5 if i in (0, 5) else 4)
        c.line(d, kp(s, 0), kp(s, 1), "g4", 3 if i in (0, 5) else 2)
    for j in range(5):                                                      # pręty poziome
        t = j / 4
        c.line(d, kp(0, t), kp(1, t), "g4", 3 if j in (0, 4) else 2)
    x, y = c.pr(*kp(0, 0.02))                                               # zawias
    mine.rect(d, x - 3, y - 3, x + 3, y + 2, "g2")


def ladder(d, x0, x1, Z, Y0, Y1, rail="g4", rung="g4", step=0.28, edge="ink"):
    """Stalowa drabina: dwie szyny i szczeble co step, z ciemnym obrysem (odcina się od ściany)."""
    c = CAM
    Y = Y0 + step / 2
    while Y < Y1:
        if edge:
            c.line(d, (x0, Y, Z), (x1, Y, Z), edge, 4)
        c.line(d, (x0, Y, Z), (x1, Y, Z), rung, 2)
        Y += step
    for X in (x0, x1):
        if edge:
            c.line(d, (X, Y0, Z), (X, Y1, Z), edge, 6)
        c.line(d, (X, Y0, Z), (X, Y1, Z), rail, 3)
        c.line(d, (X - 0.03, Y0, Z), (X - 0.03, Y1, Z), "g5", 1)


def grating(d, Y, hole, base, bar, gap):
    """Pomost z kraty na wysokości Y z prostokątnym włazem: cztery kawałki wokół otworu,
    pręty wzdłuż głębokości, poprzeczki i żółta obwódka włazu."""
    c = CAM
    hx0, hx1, hz0, hz1 = hole
    pieces = [(XL, hx0, Z0, BACK), (hx1, XR, Z0, BACK), (hx0, hx1, Z0, hz0), (hx0, hx1, hz1, BACK)]
    for X0, X1, Za, Zb in pieces:
        quad(d, X0, X1, Y, Y, Za, Zb, base, None)
        X = X0 + 0.1
        while X < X1:
            c.line(d, (X, Y, Za), (X, Y, Zb), bar)
            X += 0.14
        Zc = Za + 0.25
        while Zc < Zb:
            c.line(d, (X0, Y, Zc), (X1, Y, Zc), gap)
            Zc += 0.25
    rim = [(hx0, Y, hz0), (hx1, Y, hz0), (hx1, Y, hz1), (hx0, Y, hz1), (hx0, Y, hz0)]
    d.line([tuple(map(round, c.pr(*p))) for p in rim], fill=P["och2"], width=3)


def upper_platform(d):
    """Spód następnego pomostu nad głową: krata i dwa dźwigary z żółtą krawędzią."""
    c = CAM
    grating(d, UP, HATCH_UP, "g1", "g2", "ink")
    for Z in (1.7, BACK - 0.06):
        quad(d, XL, XR, UP - 0.2, UP, Z, Z, "g2")
        c.line(d, (XL, UP - 0.2, Z), (XR, UP - 0.2, Z), "och2", 2)


def lower_platform(d):
    """Nasz pomost: krata, właz z drabiną w dół i żółta barierka po bokach włazu."""
    c = CAM
    x0, x1, Z = LADDER_DOWN
    ladder(d, x0, x1, Z, -4.0, 1.0, rail="g2", rung="g2", edge=None)        # w dół, w cień
    grating(d, 0.0, HATCH_DOWN, "g2", "g3", "g1")
    ladder(d, x0, x1, Z, 0.0, 1.0)                                          # szyny ponad pomostem
    c.line(d, (x0, 1.0, Z), (x1, 1.0, Z), "g4", 3)
    hx0, hx1, hz0, hz1 = HATCH_DOWN
    for X in (hx0, hx1):                                                    # barierka po bokach
        for Zp in (hz0, hz1):
            c.line(d, (X, 0.0, Zp), (X, 1.0, Zp), "och2", 3)
        c.line(d, (X, 1.0, hz0), (X, 1.0, hz1), "och3", 3)
        c.line(d, (X, 0.5, hz0), (X, 0.5, hz1), "och2", 2)


def mesh(d):
    """Siatka między przedziałem a szybem windy: słupki z kątownika i oczka w perspektywie."""
    c = CAM
    Zc = 1.0
    while Zc < BACK:                                                        # druty pionowe
        c.line(d, (XL, -4.0, Zc), (XL, 8.0, Zc), "g3")
        Zc += 0.17
    for i in range(-24, 48):                                                # druty poziome
        Y = i * 0.17
        c.line(d, (XL, Y, Z0 + 0.3), (XL, Y, BACK), "g3")
    for Zp in (1.15, 2.1, BACK - 0.02):                                     # słupki
        c.line(d, (XL, -4.0, Zp), (XL, 8.0, Zp), "ink", 6)
        c.line(d, (XL, -4.0, Zp), (XL, 8.0, Zp), "g4", 3)
    for Y in (0.0, UP):                                                     # rygle na wysokości pomostów
        c.line(d, (XL, Y, Z0 + 0.3), (XL, Y, BACK), "g4", 3)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    lift_shaft(d)
    back_wall(d)
    right_wall(d)
    x0, x1, Z = LADDER_UP
    ladder(d, x0, x1, Z, 0.0, 8.0)
    upper_platform(d)
    lower_platform(d)
    mesh(d)
    return img


def light(h, w, v):
    L = mine.lamp(h, w, 162, 66, 160, 78, power=0.34, halo=0.12)            # lampa górnicza
    L = L * (0.6 + 0.5 * mine.nearness(h, w, 160, 58))
    x0, x1, z0, z1 = HATCH_UP                                               # słabe światło z góry, we włazie
    x, y = CAM.pr((x0 + x1) / 2, UP, (z0 + z1) / 2)
    return L + mine.glow(h, w, x / 2, y / 2 - 6, 12, 0.16)
