"""Lokacja gielda: sobotnia giełda na placu pod blokami, listopad 1987.

Kamera na wysokości 1,6 m patrzy prosto na plac. W tle bloki z wielkiej płyty i gołe drzewa,
pośrodku tłum między łóżkami polowymi i kocami, z przodu stoisko Zenka z kamieniami (po lewej)
i stragan starszej pani na kocu (po prawej). Tajniak stoi obok Zenka tylko w wariancie
gielda_tajniak. Od 16:00 (gielda_wieczor) giełda się zwija: zmierzch, w blokach palą się okna,
na placu zostają papiery, a Zenek i starsza pani pakują resztę towaru. Bornit i baterie są już
wtedy zwykle kupione, więc ich nie ma. Postacie i drobny towar to sprite'y (sprites.py), stawiane
w post().
"""
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P
from sprites import (BABCIA, BABCIA_PAL, BATERIE, BATERIE_PAL, GAZETA, GAZETA_PAL, KAMIENIE,
                     KAMIENIE_PAL, KARTON, KARTON_PAL, KASETY, KASETY_PAL, PEOPLE, PEOPLE_FAR,
                     PEOPLE_PALS, TAJNIAK, TAJNIAK_PAL, TEKTURA, TEKTURA_PAL, ZAROWKI, ZAROWKI_PAL,
                     ZENEK, ZENEK_PAL, ZETONY, ZETONY_PAL, ZYLETKI, ZYLETKI_PAL, shade, stamp)

W, H = 640, 240
VX, VY, F, EYE = 320, 135, 330, 1.6
VARIANTS = {"gielda_tajniak": {"tajniak": True}, "gielda": {}, "gielda_wieczor": {"pora": "wieczor"}}
LAMPS = ((-9.0, 38.0), (11.0, 38.0))   # latarnie na skraju placu

# Stoisko Zenka: łóżko polowe X0..X1 na głębokości Z0..Z1, blat na wysokości BED_Y.
BED_X0, BED_X1, BED_Z0, BED_Z1, BED_Y = -3.0, -1.1, 10.2, 10.9, 0.5
ZENEK_AT = (-2.0, 11.3)
TAJNIAK_AT = (-0.35, 10.6)
# Koc starszej pani i jej stołek.
KOC = (0.9, 3.0, 7.2, 10.4)
BABCIA_AT = (2.5, 11.0)


def pr(X, Y, Z):
    return (VX + F * X / Z, VY + F * (EYE - Y) / Z)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def ground(d, pts_xz, fill, outline=None):
    poly(d, [pr(x, 0, z) for x, z in pts_xz], fill, outline)


def line3(d, a, b, color, width=1):
    d.line([tuple(round(v) for v in pr(*a)), tuple(round(v) for v in pr(*b))], fill=P[color], width=width)


def box(d, x0, x1, y0, y1, z0, z1, front, top=None, side=None, outline="ink"):
    """Prostopadłościan: widać przód, wierzch (gdy niżej niż oko) i bok od strony środka kadru."""
    if top and y1 < EYE:
        poly(d, [pr(x0, y1, z0), pr(x1, y1, z0), pr(x1, y1, z1), pr(x0, y1, z1)], top, outline)
    if side and x0 > 0:
        poly(d, [pr(x0, y0, z0), pr(x0, y1, z0), pr(x0, y1, z1), pr(x0, y0, z1)], side, outline)
    if side and x1 < 0:
        poly(d, [pr(x1, y0, z0), pr(x1, y1, z0), pr(x1, y1, z1), pr(x1, y0, z1)], side, outline)
    poly(d, [pr(x0, y0, z0), pr(x1, y0, z0), pr(x1, y1, z0), pr(x0, y1, z0)], front, outline)


def sky(d, evening):
    """Listopad: niebo prawie całe zaciągnięte, gdzieniegdzie prześwit. Wieczorem zmierzch."""
    if evening:
        d.rectangle([0, 0, W, VY], fill=P["sky"])
        for cx, cy, rx in ((150, 26, 170), (480, 14, 150), (330, 62, 120)):
            d.ellipse([cx - rx, cy - 7, cx + rx, cy + 8], fill=P["g2"])
        return
    d.rectangle([0, 0, W, VY], fill=P["g4"])
    for cx, cy, rx in ((90, 8, 130), (330, 20, 110), (560, 6, 120), (210, 52, 150), (500, 58, 160)):
        d.ellipse([cx - rx, cy - 14, cx + rx, cy + 16], fill=P["g5"])
        d.line([(cx - rx + 25, cy + 16), (cx + rx - 25, cy + 16)], fill=P["g3"], width=2)
    for cx, cy, rx in ((260, 36, 40), (420, 30, 26)):
        d.ellipse([cx - rx, cy - 5, cx + rx, cy + 5], fill=P["sky"])


def block(d, x0, x1, z, floors, top_col="g4", side_depth=0.0, lit=0.0):
    """Blok z wielkiej płyty: elewacja od frontu, rzędy okien i balkonów, opcjonalnie szczyt."""
    hgt = floors * 2.8 + 1.2
    if side_depth and x0 > 0:
        poly(d, [pr(x0, 0, z), pr(x0, hgt, z), pr(x0, hgt, z + side_depth), pr(x0, 0, z + side_depth)], "g3")
    poly(d, [pr(x0, 0, z), pr(x1, 0, z), pr(x1, hgt, z), pr(x0, hgt, z)], top_col)
    seg = 3.6
    rnd = random.Random(int(x0 * 7 + z))
    for f in range(floors):
        y = 1.6 + f * 2.8
        line3(d, (x0, y - 0.35, z), (x1, y - 0.35, z), "g3")                     # styk płyt
        x = x0 + 0.8
        k = 0
        while x + 1.6 < x1:
            if k % 4 == 1:                                                     # balkon z balustradą
                poly(d, [pr(x - 0.3, y - 0.3, z), pr(x + 2.0, y - 0.3, z), pr(x + 2.0, y + 0.7, z),
                         pr(x - 0.3, y + 0.7, z)], "g5", None)
                poly(d, [pr(x + 0.1, y + 0.75, z), pr(x + 1.6, y + 0.75, z), pr(x + 1.6, y + 1.9, z),
                         pr(x + 0.1, y + 1.9, z)], "g1", None)
            else:
                col = "g2" if (f * 7 + k * 3) % 5 else "g1"
                poly(d, [pr(x, y, z), pr(x + 1.5, y, z), pr(x + 1.5, y + 1.4, z), pr(x, y + 1.4, z)],
                     "och3" if rnd.random() < lit else col, None)
            x += seg
            k += 1
    line3(d, (x0, hgt, z), (x1, hgt, z), "g2", 2)                               # attyka
    d.line([tuple(round(v) for v in pr(x0, 0, z)), tuple(round(v) for v in pr(x0, hgt, z)),
            tuple(round(v) for v in pr(x1, hgt, z)), tuple(round(v) for v in pr(x1, 0, z))],
           fill=P["ink"], width=1)


def tree(d, X, Z, hgt, wdt, rnd):
    """Goły listopadowy wierzchołek: korona z kilku owali gałązek, pień, resztki zeschłych liści."""
    xb, yb = pr(X, 0, Z)
    _, yt = pr(X, hgt, Z)
    r = F * wdt / Z / 2
    hh = yb - yt
    d.line([(round(xb), round(yb)), (round(xb), round(yt + hh * 0.4))], fill=P["g1"], width=3)
    for _ in range(3):
        cx = xb + rnd.uniform(-0.45, 0.45) * r
        cy = yt + hh * rnd.uniform(0.15, 0.35)
        rx, ry = r * rnd.uniform(0.45, 0.7), hh * rnd.uniform(0.2, 0.3)
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=P[rnd.choice(("cu1", "g2", "cu1"))],
                  outline=P["ink"])
    for _ in range(6):
        a = rnd.uniform(-1.0, 1.0)
        d.line([(round(xb), round(yt + hh * 0.6)),
                (round(xb + a * r * 0.7), round(yt + hh * rnd.uniform(0.05, 0.3)))], fill=P["g1"], width=2)
    for _ in range(5):
        x = xb + rnd.uniform(-0.6, 0.6) * r
        y = yt + hh * rnd.uniform(0.05, 0.5)
        d.rectangle([x, y, x + 1, y + 1], fill=P[rnd.choice(("och1", "cu2"))])


def car_rear(d, X, Z, body, wdt=1.4, hgt=1.35, van=False):
    """Samochód od tyłu (maluch, polonez albo nysa): nadwozie, szyba, światła, cień pod spodem."""
    x0, x1 = X - wdt / 2, X + wdt / 2
    ground(d, [(x0 - 0.1, Z), (x1 + 0.1, Z), (x1 + 0.1, Z + 0.5), (x0 - 0.1, Z + 0.5)], "g1")
    if van:
        poly(d, [pr(x0, 0.25, Z), pr(x1, 0.25, Z), pr(x1, hgt, Z), pr(x0, hgt, Z)], body)
        poly(d, [pr(x0 + 0.15, hgt * 0.62, Z), pr(x1 - 0.15, hgt * 0.62, Z), pr(x1 - 0.15, hgt * 0.9, Z),
                 pr(x0 + 0.15, hgt * 0.9, Z)], "g1", None)
    else:
        poly(d, [pr(x0, 0.25, Z), pr(x1, 0.25, Z), pr(x1, hgt * 0.6, Z), pr(x1 - 0.2, hgt, Z),
                 pr(x0 + 0.2, hgt, Z), pr(x0, hgt * 0.6, Z)], body)
        poly(d, [pr(x0 + 0.25, hgt * 0.64, Z), pr(x1 - 0.25, hgt * 0.64, Z), pr(x1 - 0.35, hgt * 0.92, Z),
                 pr(x0 + 0.35, hgt * 0.92, Z)], "g1", None)
    for xx in (x0 + 0.08, x1 - 0.28):
        poly(d, [pr(xx, 0.45, Z), pr(xx + 0.2, 0.45, Z), pr(xx + 0.2, 0.6, Z), pr(xx, 0.6, Z)], "red3", None)
    line3(d, (x0, 0.3, Z), (x1, 0.3, Z), "g2", 2)                               # zderzak
    for xx in (x0 + 0.1, x1 - 0.3):                                             # koła
        poly(d, [pr(xx, 0, Z), pr(xx + 0.2, 0, Z), pr(xx + 0.2, 0.28, Z), pr(xx, 0.28, Z)], "ink", None)


def stall(d, x0, x1, z, kind, rnd):
    """Stoisko w głębi: łóżko polowe albo koc na ziemi z kolorowym towarem."""
    if kind == "lozko":
        for xx in (x0 + 0.1, x1 - 0.1):
            line3(d, (xx - 0.15, 0, z + 0.1), (xx + 0.15, 0.45, z + 0.1), "g1")
            line3(d, (xx + 0.15, 0, z + 0.1), (xx - 0.15, 0.45, z + 0.1), "g1")
        box(d, x0, x1, 0.3, 0.45, z, z + 0.7, rnd.choice(("gr2", "teal1", "navy", "red2")), "g3")
        y0 = 0.45
    else:
        ground(d, [(x0, z), (x1, z), (x1, z + 1.4), (x0, z + 1.4)], rnd.choice(("red2", "navy", "och1", "teal1")), "ink")
        y0 = 0.0
    for _ in range(7):
        xx = rnd.uniform(x0 + 0.1, x1 - 0.3)
        zz = z + rnd.uniform(0.1, 0.5 if kind == "lozko" else 1.2)
        hh = rnd.uniform(0.08, 0.25)
        col = rnd.choice(("g5", "white", "cu3", "och2", "blue2", "red3", "g2", "teal2"))
        poly(d, [pr(xx, y0, zz), pr(xx + 0.25, y0, zz), pr(xx + 0.25, y0 + hh, zz), pr(xx, y0 + hh, zz)], col, None)


def zenek_stall(d):
    """Łóżko polowe Zenka z zielonym suknem do ziemi z przodu."""
    x0, x1, z0, z1, y = BED_X0, BED_X1, BED_Z0, BED_Z1, BED_Y
    for xx in (x0 + 0.15, x1 - 0.15):                                            # nogi na krzyż z tyłu
        line3(d, (xx - 0.2, 0, z1), (xx + 0.2, y, z1), "g1", 2)
        line3(d, (xx + 0.2, 0, z1), (xx - 0.2, y, z1), "g1", 2)
    ground(d, [(x0 - 0.1, z0), (x1 + 0.2, z0), (x1 + 0.3, z1 + 0.2), (x0, z1 + 0.2)], "g2")   # cień
    poly(d, [pr(x0, y, z1), pr(x1, y, z1), pr(x1, y, z0), pr(x0, y, z0)], "gr2")
    poly(d, [pr(x0, y, z0), pr(x1, y, z0), pr(x1, 0.12, z0), pr(x1 - 0.5, 0.08, z0),
             pr(x0 + 0.6, 0.1, z0), pr(x0, 0.14, z0)], "gr2")                     # sukno opada z przodu
    for t in (0.2, 0.45, 0.7):                                                    # fałdy sukna
        xx = x0 + (x1 - x0) * t
        line3(d, (xx, y - 0.05, z0), (xx + 0.05, 0.14, z0), "gr1")
    line3(d, (x0, y, z0), (x1, y, z0), "gr3")


def koc(d):
    """Koc starszej pani: czerwona krata na asfalcie."""
    x0, x1, z0, z1 = KOC
    ground(d, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], "red2", "ink")
    for t in (0.25, 0.5, 0.75):
        line3(d, (x0 + (x1 - x0) * t, 0, z0), (x0 + (x1 - x0) * t, 0, z1), "red1", 2)
        zz = z0 + (z1 - z0) * t
        line3(d, (x0, 0, zz), (x1, 0, zz), "red1", 2)
    line3(d, (x0, 0, z0), (x1, 0, z0), "red3")


def jeans_blanket(d, rnd):
    """Koc z dżinsami i kasetami w lewym dolnym rogu, przy wejściu na plac."""
    ground(d, [(-4.4, 6.0), (-2.2, 6.0), (-2.2, 8.2), (-4.4, 8.2)], "navy", "ink")
    for t in (0.33, 0.66):
        line3(d, (-4.4 + 2.2 * t, 0, 6.0), (-4.4 + 2.2 * t, 0, 8.2), "blue2")
    for k, (x, z) in enumerate(((-4.1, 7.2), (-3.55, 7.3), (-4.0, 6.3))):
        for n in range(3):                                                        # stosy złożonych dżinsów
            yy = 0.03 + n * 0.06
            box(d, x, x + 0.42, yy, yy + 0.06, z, z + 0.35, "blue2" if (n + k) % 2 else "navy", "blue2")


def litter(d, rnd):
    """Papiery, pety, karton i pęknięcia na asfalcie, starte białe linie parkingu."""
    for X in (-1.2, 1.4):
        for z in np.arange(3.2, 30, 1.6):
            if rnd.random() < 0.75:
                line3(d, (X, 0, z), (X, 0, z + 1.0), "g5", 2 if z < 10 else 1)
    for _ in range(12):
        x, z = rnd.uniform(-4, 4), rnd.uniform(2.5, 12)
        pts = [pr(x, 0, z)]
        for _ in range(4):
            x += rnd.uniform(-0.4, 0.4)
            z += rnd.uniform(0.1, 0.5)
            pts.append(pr(x, 0, z))
        d.line([(round(a), round(b)) for a, b in pts], fill=P["g3"], width=2)
    for _ in range(26):
        x, z = rnd.uniform(-5, 5), rnd.uniform(2.3, 12)
        sx, sy = pr(x, 0, z)
        s = max(2, round(14 / z))
        col = rnd.choice(("white", "g5", "white", "och2", "cu4"))
        d.polygon([(sx, sy), (sx + s * 2, sy - 1), (sx + s * 2 + 1, sy + s), (sx + 1, sy + s)], fill=P[col])
    ground(d, [(-0.9, 4.6), (-0.3, 4.5), (-0.2, 4.9), (-0.8, 5.0)], "cu3", "ink")   # kawałek kartonu
    ground(d, [(0.0, 5.9), (0.7, 5.75), (1.1, 6.2), (0.6, 6.8), (0.1, 6.6)], "g3")     # kałuża
    ground(d, [(0.12, 6.0), (0.6, 5.9), (0.9, 6.2), (0.55, 6.6), (0.2, 6.5)], "g5")
    box(d, 3.8, 4.3, 0.0, 0.26, 6.6, 7.0, "cu3", "cu4", "cu2")                       # skrzynki po owocach
    box(d, 3.85, 4.35, 0.26, 0.52, 6.7, 7.1, "cu3", "cu4", "cu2")
    for yy in (0.09, 0.18, 0.35, 0.44):
        line3(d, (3.82, yy, 6.6), (4.3, yy, 6.6), "cu1")


def lamp(d, X, Z, evening):
    """Betonowa latarnia z wysięgnikiem na skraju placu."""
    line3(d, (X, 0, Z), (X, 7.0, Z), "g2", 2)
    line3(d, (X, 7.0, Z), (X + 1.2, 7.2, Z), "g2")
    x, y = pr(X + 1.2, 7.2, Z)
    d.rectangle([round(x) - 3, round(y), round(x) + 2, round(y) + 2], fill=P["g1"])
    if evening:
        d.rectangle([round(x) - 3, round(y) + 3, round(x) + 2, round(y) + 4], fill=P["och3"])


def draw(v):
    evening = v.get("pora") == "wieczor"
    lit = 0.3 if evening else 0.0
    rnd = random.Random(1987)
    img = Image.new("RGB", (W, H), P["g4"])
    d = ImageDraw.Draw(img)
    sky(d, evening)

    # Bloki w tle: długi czteropiętrowiec, szczyt bloku po lewej, wysoki blok po prawej.
    block(d, 44, 100, 118, 4, "g4", lit=lit)
    block(d, -110, -52, 108, 4, "g4", lit=lit)
    block(d, 20, 42, 104, 11, "g4", 12, lit=lit)
    block(d, -58, 17, 80, 5, "g4", lit=lit)
    block(d, -44, -31, 63, 5, "g4", lit=lit)
    d.rectangle([0, round(pr(0, 0, 60)[1]) - 2, W, round(pr(0, 0, 40)[1])], fill=P["g3"])   # pas zieleni pod blokami
    for X, Z, hgt, wdt in ((-36, 52, 11, 6), (-27, 47, 8, 4.5), (-19, 55, 12, 6), (-7, 49, 9, 5),
                           (6, 54, 12, 6.5), (15, 46, 8, 4), (24, 50, 10, 5.5), (37, 47, 9, 5)):
        tree(d, X, Z, hgt, wdt, rnd)

    # Plac: asfalt aż pod bloki, niski płotek z rurek na skraju.
    poly(d, [pr(-60, 0, 42), pr(60, 0, 42), (W, H), (0, H)], "g3", None)
    poly(d, [pr(-60, 0, 14), pr(60, 0, 14), (W, H), (0, H)], "g4", None)
    for X in np.arange(-30, 31, 2.5):
        line3(d, (X, 0, 40), (X, 0.8, 40), "g2")
    line3(d, (-30, 0.8, 40), (30, 0.8, 40), "g2")
    for X, Z in LAMPS:
        lamp(d, X, Z, evening)

    # W głębi: samochody, stoiska i (w post) tłum. Wieczorem zostały dwa stoiska i jedno auto.
    if evening:
        car_rear(d, 9.5, 18, "red2", 1.6, 1.4)                                      # fiat 125p
        for x0, z, kind in ((-12, 27, "lozko"), (-6.2, 15, "koc")):
            stall(d, x0, x0 + 2.0, z, kind, rnd)
    else:
        car_rear(d, -17.0, 30, "cu4")                                              # maluch
        car_rear(d, -21.0, 33, "blue2", 1.9, 2.2, van=True)                        # nysa
        car_rear(d, 16.0, 29, "teal1", 1.6, 1.4)                                   # polonez
        for x0, z, kind in ((-12, 27, "lozko"), (-6.5, 24, "koc"), (-1.5, 28, "lozko"), (3.0, 25, "koc"),
                            (8.5, 26, "lozko"), (-9.5, 16, "lozko"), (-6.2, 15, "koc"), (4.4, 16.5, "lozko")):
            stall(d, x0, x0 + 2.0, z, kind, rnd)
        car_rear(d, 9.5, 18, "red2", 1.6, 1.4)                                      # fiat 125p

    zenek_stall(d)
    koc(d)
    if not evening:
        jeans_blanket(d, rnd)
    litter(d, rnd)
    if evening:
        litter(d, random.Random(16))                                               # po giełdzie więcej śmieci
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    if v.get("pora") == "wieczor":
        def pool(X, Y, Z, r, k, flat=2.2):
            px, py = pr(X, Y, Z)
            return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

        L = -0.05 * ((x - 160) / 160) ** 2
        for X, Z in LAMPS:
            L += pool(X + 1.2, 0, Z, 26, 0.3)                                   # plama pod latarnią
            L += pool(X + 1.2, 7.0, Z, 6, 0.35, 1.0)                            # poświata lampy
        return L
    L = np.zeros((h, w), np.float32)
    L += 0.07 * (y < VY / 2 + 2)                                                  # mgiełka nad blokami
    L -= 0.08 * ((x - 160) / 160) ** 2
    L -= 0.05 * np.clip((y - 100) / 20, 0, 1)                                     # bliski asfalt ciemniejszy
    return L


def put(a, rows, pal, X, Z, crop=0, dx=0):
    """Sprite stojący na ziemi w (X, Z): dół sprite'a na linii ziemi; crop ucina dolne wiersze."""
    x, y = pr(X, 0, Z)
    rows = rows[:len(rows) - crop] if crop else rows
    stamp(a, rows, pal, int(x / 2) - len(rows[0]) // 2 + dx, int(y / 2) - len(rows) - crop + 1)


def post(a, v):
    """Tłum, Zenek, tajniak, starsza pani i drobny towar."""
    evening = v.get("pora") == "wieczor"
    k = 0.4 if evening else 0.0
    rnd = random.Random(7)
    if evening:
        haze = [shade(p, 0.55) for p in PEOPLE_PALS]
        for X, Z in ((-6.0, 35), (3.0, 37), (13.5, 34)):
            put(a, PEOPLE_FAR["plaszcz"], rnd.choice(haze), X, Z)
        for n, (X, Z, kind) in enumerate(((-11.0, 22, "idzie"), (-3.5, 23, "chustka"), (6.5, 21.5, "idzie"),
                                          (8.6, 23.5, "plaszcz"))):
            put(a, PEOPLE[kind], shade(PEOPLE_PALS[(n * 5) % len(PEOPLE_PALS)], k), X, Z)
    else:
        haze = [shade(p, 0.3, "#9c98a6") for p in PEOPLE_PALS]
        for n, X in enumerate(np.arange(-17, 18, 1.45)):
            if rnd.random() < 0.8:
                Z = rnd.uniform(32, 39)
                put(a, PEOPLE_FAR["stoi" if n % 3 else "plaszcz"], rnd.choice(haze), X + rnd.uniform(-0.4, 0.4), Z)
        kinds = list(PEOPLE)
        for n, (X, Z) in enumerate(((-13.5, 23), (-12.2, 24), (-8.6, 22), (-6.0, 22.5), (-4.6, 24), (-3.2, 21.5),
                                    (-0.4, 23), (0.9, 24), (2.0, 22), (3.6, 23.5), (9.0, 22.5), (10.2, 24),
                                    (11.8, 21.5), (-11.0, 21), (14.0, 23))):
            put(a, PEOPLE[kinds[n % len(kinds)]], PEOPLE_PALS[(n * 5) % len(PEOPLE_PALS)], X, Z)

    # Zenek za łóżkiem: łóżko zasłania mu nogi.
    zx, zz = ZENEK_AT
    x, y = pr(zx, 0, zz)
    top_edge = int(pr(0, BED_Y, BED_Z1)[1] / 2)
    rows = ZENEK[:top_edge - (int(y / 2) - len(ZENEK) + 1)]
    stamp(a, rows, shade(ZENEK_PAL, k), int(x / 2) - 8, int(y / 2) - len(ZENEK) + 1)
    x0, y0 = pr(BED_X0, BED_Y, BED_Z0)
    stones = [r[:12] for r in KAMIENIE] if evening else KAMIENIE                # wieczorem część już spakowana
    stamp(a, stones, shade(KAMIENIE_PAL, k), int(x0 / 2) + 1, int(y0 / 2) - 2)
    if not evening:
        x1, _ = pr(BED_X1, BED_Y, BED_Z0)
        stamp(a, GAZETA, GAZETA_PAL, int(x1 / 2) - 6, int(y0 / 2) - 3)          # bornit na brzegu
    put(a, KARTON, shade(KARTON_PAL, k), BED_X0 - 0.45, BED_Z0 - 0.2)          # karton z częściami
    if v.get("tajniak"):
        put(a, TAJNIAK, TAJNIAK_PAL, *TAJNIAK_AT)

    # Starsza pani na stołku i jej towar (wieczorem już tylko tektura, żarówki i żyletki).
    put(a, BABCIA, shade(BABCIA_PAL, k), *BABCIA_AT)
    goods = [(TEKTURA, TEKTURA_PAL, 1.2, 10.2), (ZETONY, ZETONY_PAL, 2.75, 9.4),
             (ZAROWKI, ZAROWKI_PAL, 1.55, 8.8), (BATERIE, BATERIE_PAL, 2.45, 8.4),
             (ZYLETKI, ZYLETKI_PAL, 1.45, 7.7)]
    if evening:
        goods = [g for g in goods if g[0] not in (BATERIE, ZETONY)]
    for rows, pal, X, Z in goods:
        put(a, rows, shade(pal, k), X, Z)
    if not evening:
        put(a, KASETY, KASETY_PAL, -3.4, 6.6)
