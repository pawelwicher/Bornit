"""Lokacja droga_nad_rzeka: polna droga za miastem i mały mostek nad rzeką, listopad 1987.

Kamera stoi na polnej drodze z koleinami pełnymi wody. Kilkanaście metrów dalej droga
przechodzi drewnianym mostkiem z grubych desek na betonowych przyczółkach przez rzeczkę,
która płynie w poprzek kadru. Przed mostkiem po prawej blaszany znak „6 t” (sprite).
Za rzeką tylko pola i mgła, wzdłuż brzegów gołe wierzby i krzaki, suche trawy.

Warianty: droga_nad_rzeka (w dzień, szaro) i droga_nad_rzeka_wieczor (od 16:00: zmierzch,
mgła nad polami jaśnieje od łuny, kałuże odbijają niebo). Puszki pod mostkiem nie rysujemy:
gracz znajduje ją, kiedy zajrzy pod mostek.
"""
import random

import numpy as np
from PIL import Image, ImageDraw

from flora import bare_tree, bush
from palette import P
from sprites import ZNAK_6T, ZNAK_6T_PAL, shade, stamp

W, H = 640, 240
VX, VY, F, EYE = 320, 110, 330, 1.6
VARIANTS = {"droga_nad_rzeka": {}, "droga_nad_rzeka_wieczor": {"pora": "wieczor"}}

NEAR_BANK, FAR_BANK = 7.0, 10.6           # brzegi rzeki (z)
WATER_Y = -0.25                           # lustro wody tuż pod poziomem drogi
DECK = (-1.6, 1.6, 6.6, 11.0, 0.15)       # mostek: x0, x1, z0, z1, wysokość pomostu
SIGN = (2.6, 5.6)                         # słupek znaku: X, z


def pr(X, Y, Z):
    return (VX + F * X / Z, VY + F * (EYE - Y) / Z)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def line3(d, a, b, color, width=1):
    d.line([tuple(round(v) for v in pr(*a)), tuple(round(v) for v in pr(*b))], fill=P[color], width=width)


def ground(d, pts_xz, fill, Y=0.0, outline=None):
    poly(d, [pr(x, Y, z) for x, z in pts_xz], fill, outline)


def sky(d, evening):
    d.rectangle([0, 0, W, VY], fill=P["sky"])
    if evening:
        for cx, cy, rx in ((140, 22, 180), (470, 40, 160), (330, 70, 120)):
            d.ellipse([cx - rx, cy - 6, cx + rx, cy + 7], fill=P["g2"])
        return
    d.rectangle([0, 0, W, VY], fill=P["g4"])
    for cx, cy, rx in ((100, 16, 150), (360, 8, 140), (590, 26, 120), (230, 64, 170), (520, 80, 150)):
        d.ellipse([cx - rx, cy - 14, cx + rx, cy + 16], fill=P["g5"])
        d.line([(cx - rx + 25, cy + 16), (cx + rx - 25, cy + 16)], fill=P["g3"], width=2)


def fields(d, rnd):
    """Za rzeką: płaskie pola po horyzont, miedze, drzewa i krzaki we mgle."""
    poly(d, [(0, VY), (W, VY), (W, H), (0, H)], "g3", None)
    ground(d, [(-80, FAR_BANK), (80, FAR_BANK), (80, 26), (-80, 26)], "gr1")            # łąka za rzeką
    ground(d, [(-80, 26), (80, 26), (80, 48), (-80, 48)], "cu2")                        # zaorane pole
    ground(d, [(-80, 48), (80, 48), (80, 400), (-80, 400)], "g3")                       # dalej tylko mgła
    for _ in range(140):                                                                # suche trawy na łące
        X, Z = rnd.uniform(-30, 30), rnd.uniform(FAR_BANK + 0.3, 25)
        x, y = pr(X, 0, Z)
        d.line([(x, y), (x, y - rnd.uniform(14, 26) / Z)], fill=P[rnd.choice(("och1", "cu3", "gr1"))], width=2)
    for X, Z in ((-40, 90), (-26, 120), (-12, 70), (14, 100), (30, 80), (52, 130), (-60, 150)):
        x, y = pr(X, 0, Z)
        bare_tree(d, x, y, F * rnd.uniform(9, 14) / Z, rnd, color="g3", twig="g3", depth=3)
    for X, Z in ((-20, 45), (-7, 55), (18, 50), (36, 60)):
        x, y = pr(X, 0, Z)
        bush(d, x, y, 300 / Z, 200 / Z, rnd, color="g2", twig="g3")
    ground(d, [(-0.9, FAR_BANK), (0.9, FAR_BANK), (0.6, 400), (-0.6, 400)], "cu2")   # droga dalej, w mgłę


def river(d, rnd):
    """Rzeczka w poprzek kadru: woda tuż pod brzegami, trzciny przy brzegu."""
    poly(d, [pr(-80, 0, FAR_BANK), pr(80, 0, FAR_BANK), pr(80, WATER_Y, FAR_BANK - 0.3), pr(-80, WATER_Y, FAR_BANK - 0.3)],
         "cu1", None)                                                        # skarpa dalszego brzegu
    poly(d, [pr(-80, WATER_Y, FAR_BANK - 0.3), pr(80, WATER_Y, FAR_BANK - 0.3), pr(80, WATER_Y, NEAR_BANK),
             pr(-80, WATER_Y, NEAR_BANK)], "sky", None)                       # woda odbija niebo
    for Z in (8.0, 9.0):                                                      # zmarszczki na wodzie
        for X in np.arange(-14, 14, 2.6):
            xx = X + rnd.uniform(-0.8, 0.8)
            line3(d, (xx, WATER_Y, Z), (xx + 0.7, WATER_Y, Z), "g3")
    for _ in range(60):                                                       # trzciny przy dalszym brzegu
        X = rnd.uniform(-14, 14)
        if abs(X) < 2.2:
            continue
        x, y = pr(X, WATER_Y, FAR_BANK - 0.35)
        d.line([(x, y), (x + rnd.uniform(-2, 2), y - rnd.uniform(6, 14))], fill=P[rnd.choice(("och1", "cu3", "cu2"))], width=2)


def road(d, rnd):
    """Polna droga do mostka: ubita ziemia, koleiny z wodą, trawa na środku i po bokach."""
    ground(d, [(-80, 1.5), (80, 1.5), (80, NEAR_BANK), (-80, NEAR_BANK)], "gr1")
    ground(d, [(-2.1, 1.5), (2.1, 1.5), (1.8, NEAR_BANK), (-1.8, NEAR_BANK)], "cu2")
    for xc in (-0.8, 0.8):                                                    # koleiny
        ground(d, [(xc - 0.2, 1.5), (xc + 0.2, 1.5), (xc + 0.17, NEAR_BANK - 0.4), (xc - 0.17, NEAR_BANK - 0.4)], "cu1")
        for z0, z1 in ((2.4, 3.0), (3.6, 4.3), (5.0, 5.4)):                 # kałuże w koleinach
            ground(d, [(xc - 0.15, z0), (xc + 0.15, z0), (xc + 0.13, z1), (xc - 0.13, z1)], "sky")
    ground(d, [(-0.3, 1.5), (0.3, 1.5), (0.2, NEAR_BANK - 0.6), (-0.2, NEAR_BANK - 0.6)], "gr2")   # trawa między koleinami
    for _ in range(260):                                                      # suche trawy przy drodze
        X = rnd.choice((-1, 1)) * rnd.uniform(2.0, 9)
        Z = rnd.uniform(1.8, NEAR_BANK)
        x, y = pr(X, 0, Z)
        hh = rnd.uniform(18, 40) / Z
        d.line([(x, y), (x + rnd.uniform(-0.4, 0.4) * hh, y - hh)], fill=P[rnd.choice(("och1", "cu3", "gr2", "och1", "cu2"))],
               width=2)


def bridge(d):
    """Mostek z grubych desek na betonowych przyczółkach, z drewnianymi poręczami."""
    x0, x1, z0, z1, h = DECK
    for zz in (NEAR_BANK + 0.1, FAR_BANK - 0.3):                              # betonowe przyczółki po bokach
        for xa, xb in ((x0 - 0.5, x0), (x1, x1 + 0.5)):
            poly(d, [pr(xa, WATER_Y - 0.1, zz), pr(xb, WATER_Y - 0.1, zz), pr(xb, h + 0.05, zz), pr(xa, h + 0.05, zz)], "g4")
    poly(d, [pr(x0, h, z0), pr(x1, h, z0), pr(x1, h, z1), pr(x0, h, z1)], "g3")   # pomost ze spłowiałych desek
    for k, zz in enumerate(np.arange(z0, z1, 0.3)):                           # deski
        line3(d, (x0, h, zz), (x1, h, zz), "g2")
        if k % 5 == 2:
            poly(d, [pr(x0, h, zz), pr(x1, h, zz), pr(x1, h, zz + 0.3), pr(x0, h, zz + 0.3)], "cu2", None)   # nowsza deska
    poly(d, [pr(x0, 0, z0), pr(x1, 0, z0), pr(x1, h, z0), pr(x0, h, z0)], "g2")   # czoło pomostu
    for X in (x0, x1):                                                        # poręcze: słupki i dwie żerdzie
        for zz in np.arange(z0, z1 + 0.01, 1.1):
            line3(d, (X, h, zz), (X, h + 1.0, zz), "g3", 3 if zz < 8 else 2)
        line3(d, (X, h + 1.0, z0), (X, h + 1.0, z1), "g4", 3)
        line3(d, (X, h + 0.55, z0), (X, h + 0.55, z1), "g4", 2)


def banks(d, rnd):
    """Gołe wierzby i krzaki wzdłuż rzeki, po obu stronach mostka."""
    for X, Z, hgt in ((-5.5, 6.6, 6), (-10, 7.4, 7), (-17, 11.5, 8), (6.0, 6.8, 5), (11, 11.5, 7), (19, 12, 9)):
        x, y = pr(X, 0, Z)
        bare_tree(d, x, y, F * hgt / Z, rnd, trunk_w=F * 0.5 / Z, color="g1", depth=4)
    for X, Z in ((-3.3, 6.6), (-7.5, 6.9), (4.0, 6.5), (8.5, 6.9), (-4.0, 11.4), (5.0, 11.6)):
        x, y = pr(X, 0, Z)
        bush(d, x, y, 190 / Z, 170 / Z, rnd)


def draw(v):
    evening = v.get("pora") == "wieczor"
    rnd = random.Random(1987)
    img = Image.new("RGB", (W, H), P["sky"])
    d = ImageDraw.Draw(img)
    sky(d, evening)
    fields(d, rnd)
    river(d, rnd)
    road(d, rnd)
    banks(d, rnd)
    bridge(d)
    X, Z = SIGN
    line3(d, (X, 0, Z), (X, 2.35, Z), "g2", 3)                                # słupek znaku
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    mist = np.exp(-((y - VY / 2 - 3) / 7) ** 2)                               # pas mgły nad polami
    if v.get("pora") == "wieczor":
        return 0.12 * mist - 0.04 * ((x - 160) / 160) ** 2
    L = 0.1 * mist
    L -= 0.08 * ((x - 160) / 160) ** 2
    return L


def post(a, v):
    """Znak „6 t” na słupku przed mostkiem."""
    X, Z = SIGN
    x, y = pr(X, 2.35, Z)
    pal = shade(ZNAK_6T_PAL, 0.45) if v.get("pora") == "wieczor" else ZNAK_6T_PAL
    stamp(a, ZNAK_6T, pal, int(x / 2) - 6, int(y / 2) - 12)
