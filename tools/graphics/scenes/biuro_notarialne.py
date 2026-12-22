"""Lokacja biuro_notarialne: Państwowe Biuro Notarialne w Lubinie, piątek 4 grudnia 1987 rano.

Ciasny pokój w starej kamienicy, widziany od drzwi. Ściany do połowy w ciemnozielonej lamperii,
wyżej szara, brudna biel. Po lewej szafy z segregatorami za szybkami, na tylnej ścianie okno
z firanką i kaloryferem, zegar i godło. Na środku biurko zawalone papierami: lampka, telefon,
poduszka do tuszu i pieczątki w rzędzie na drewnianym stojaku. Za biurkiem siedzi notariusz
(sprite NOTARIUSZ, od pasa w górę). Po prawej szafka na kartoteki i wieszak z płaszczem.
Na pierwszym planie oparcie krzesła dla interesanta.

Jedna grafika. Rysunek w perspektywie jednopunktowej, współrzędne w metrach jak w scenach
plenerowych (pr() rzutuje punkt pokoju na ekran 640x240).
"""
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P
from sprites import GODLO, GODLO_PAL, NOTARIUSZ, NOTARIUSZ_PAL, PIECZATKI, PIECZATKI_PAL, stamp

W, H = 640, 240
VX, VY, F, EYE = 320, 100, 340, 1.55
XL, XR, CEIL, BACK = -2.2, 2.2, 3.2, 4.6     # pokój: ściany boczne, sufit, tylna ściana
LAMPERIA = 1.5
DESK = (-1.25, 1.05, 2.05, 2.85, 0.77)        # biurko: od X do X, od Z do Z, wysokość blatu
NOTARY = (-0.12, 3.2)                         # notariusz: X środka, Z
WINDOW = (0.55, 1.7, 0.95, 2.75)              # okno na tylnej ścianie: X, X, Y, Y
LAMP = (-0.95, 2.55)                          # lampka na biurku: X, Z podstawy
STAMPS = (0.42, 2.62)                         # stojak z pieczątkami: X środka, Z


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


def flat(d, x0, x1, y, z0, z1, fill, outline="ink"):
    """Prostokąt poziomy (blat, podłoga) na wysokości y."""
    poly(d, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], fill, outline)


def box(d, x0, x1, y0, y1, z0, z1, top, face, side_col=None):
    """Prostopadłościan widziany z przodu i z góry (i z boku od strony środka pokoju)."""
    side_col = side_col or face
    if x1 < 0:
        side(d, x1, y0, y1, z0, z1, side_col)
    elif x0 > 0:
        side(d, x0, y0, y1, z0, z1, side_col)
    if y1 < EYE:
        flat(d, x0, x1, y1, z0, z1, top)
    front(d, x0, x1, y0, y1, z0, face)


def room(d, rnd):
    """Ściany, lamperia, sufit, podłoga z klepki."""
    # Sufit i podłoga sięgają kamery; ściany boczne od z = 0,5.
    poly(d, [(XL, CEIL, 0.5), (XR, CEIL, 0.5), (XR, CEIL, BACK), (XL, CEIL, BACK)], "g4")
    poly(d, [(XL, 0, 0.5), (XR, 0, 0.5), (XR, 0, BACK), (XL, 0, BACK)], "cu2")
    for X in np.arange(XL + 0.12, XR, 0.12):                                 # klepka
        line3(d, (X, 0, 1.5), (X, 0, BACK), "cu1")
    for Z in np.arange(3.4, BACK, 0.45):
        for X in np.arange(XL + rnd.choice((0.12, 0.24)), XR, 0.36):
            line3(d, (X, 0, Z), (X + 0.12, 0, Z), "cu1")
    for X, col in ((XL, "g5"), (XR, "g4")):
        side(d, X, LAMPERIA, CEIL, 0.5, BACK, col)
        side(d, X, 0, LAMPERIA, 0.5, BACK, "teal1")
        line3(d, (X, LAMPERIA, 0.5), (X, LAMPERIA, BACK), "red1", 2)          # pasek nad lamperią
    front(d, XL, XR, LAMPERIA, CEIL, BACK, "g5")
    front(d, XL, XR, 0, LAMPERIA, BACK, "teal1")
    line3(d, (XL, LAMPERIA, BACK), (XR, LAMPERIA, BACK), "red1", 2)
    line3(d, (XL, 0.08, BACK), (XR, 0.08, BACK), "cu1", 2)                   # listwa
    # Zacieki i odpryski farby.
    for X in (-1.6, -0.6, 1.9):
        line3(d, (X, CEIL, BACK), (X + 0.05, CEIL - rnd.uniform(0.4, 0.8), BACK), "g4", 2)
    for _ in range(6):
        X, Y = rnd.uniform(XL + 0.2, XR - 0.2), rnd.uniform(0.15, 0.6)
        front(d, X, X + 0.12, Y, Y + 0.07, BACK, "g3", None)
    poly(d, [(-0.3, CEIL, 2.6), (0.4, CEIL, 2.9), (0.9, CEIL, 3.5)], "g3", None)   # pęknięcie na suficie


def back_wall(d):
    """Okno z firanką, kaloryfer, zegar, ścienna lampa."""
    x0, x1, y0, y1 = WINDOW
    front(d, x0 - 0.08, x1 + 0.08, y0 - 0.08, y1 + 0.06, BACK, "g4")          # wnęka
    front(d, x0, x1, y0, y1, BACK, "g4")                                      # szyby: szare niebo
    front(d, x0, x1, y0 + 0.55, y0 + 1.25, BACK, "och1", None)               # kamienica naprzeciwko
    for X in np.arange(x0 + 0.12, x1 - 0.2, 0.42):
        front(d, X, X + 0.18, y0 + 0.75, y0 + 1.05, BACK, "g2", None)
    front(d, x0 + 0.03, x1 - 0.03, y0, y0 + 1.15, BACK, "white", None)        # firanka do połowy
    for X in np.arange(x0 + 0.12, x1, 0.14):
        line3(d, (X, y0 + 0.05, BACK), (X, y0 + 1.1, BACK), "g5")
    xm = (x0 + x1) / 2
    line3(d, (xm, y0, BACK), (xm, y1, BACK), "white", 3)                      # rama okna
    line3(d, (x0, y1 - 0.5, BACK), (x1, y1 - 0.5, BACK), "white", 3)
    flat(d, x0 - 0.12, x1 + 0.12, y0 - 0.06, BACK - 0.18, BACK, "white")      # parapet
    front(d, x0 - 0.12, x1 + 0.12, y0 - 0.12, y0 - 0.06, BACK - 0.18, "g5")
    front(d, x0 + 0.62, x0 + 0.82, y0 - 0.06, y0 + 0.14, BACK - 0.12, "cu3")  # doniczka
    for dx, dy in ((-0.06, 0.32), (0.05, 0.4), (0.14, 0.3), (0.22, 0.36)):
        poly(d, [(x0 + 0.72, y0 + 0.12, BACK - 0.12), (x0 + 0.72 + dx, y0 + dy, BACK - 0.12),
                 (x0 + 0.76 + dx, y0 + dy - 0.06, BACK - 0.12)], "gr2")
    # Kaloryfer z żeberek pod oknem.
    front(d, x0 + 0.05, x1 - 0.05, 0.15, 0.75, BACK - 0.1, "g5")
    for X in np.arange(x0 + 0.1, x1 - 0.05, 0.07):
        line3(d, (X, 0.17, BACK - 0.1), (X, 0.73, BACK - 0.1), "g4")
    # Zegar ścienny nad szafą po lewej.
    cx, cy = pr(-1.35, 2.55, BACK)
    r = F * 0.17 / BACK
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=P["white"], outline=P["ink"], width=2)
    d.line([(cx, cy), (cx, cy - r * 0.7)], fill=P["ink"], width=2)
    d.line([(cx, cy), (cx + r * 0.5, cy + r * 0.2)], fill=P["ink"], width=2)


def cabinets(d):
    """Szafy na lewej ścianie: u góry przeszklone, z segregatorami, na dole drewniane drzwiczki."""
    cols = ("navy", "g1", "g4", "cu2", "navy", "g2", "red1", "g4", "g1", "navy")
    for z0, z1 in ((2.0, 3.25), (3.25, 4.5)):
        X = XL + 0.45
        side(d, X, 0, 2.25, z0, z1, "cu2")                                   # front szafy
        side(d, X, 2.17, 2.25, z0, z1, "cu3")                                # listwa u góry
        for y0, y1 in ((1.0, 1.55), (1.6, 2.15)):                            # półki z segregatorami
            side(d, X, y0, y1, z0 + 0.06, z1 - 0.06, "g1")
            n = int((z1 - z0 - 0.12) / 0.09)
            for k in range(n):
                zz = z0 + 0.06 + k * 0.09
                side(d, X, y0 + 0.02, y1 - 0.04, zz, zz + 0.08, cols[(k + int(y0 * 10)) % len(cols)], None)
                if (k + int(z0 * 3)) % 2 == 0:
                    side(d, X, y0 + 0.08, y0 + 0.16, zz + 0.015, zz + 0.065, "white", None)   # etykieta
        line3(d, (X, 1.0, (z0 + z1) / 2), (X, 2.15, (z0 + z1) / 2), "cu1", 2)  # słupek między szybami
        side(d, X, 0.08, 0.92, z0 + 0.06, (z0 + z1) / 2 - 0.02, "cu3")       # drzwiczki
        side(d, X, 0.08, 0.92, (z0 + z1) / 2 + 0.02, z1 - 0.06, "cu3")
    # Segregatory i teczki na szafach.
    for z0, z1, h, col in ((2.1, 2.5, 0.12, "g4"), (2.55, 3.05, 0.2, "cu4"), (3.4, 3.9, 0.1, "white"),
                           (3.95, 4.4, 0.25, "navy")):
        side(d, XL + 0.4, 2.25, 2.25 + h, z0, z1, col)
        if col == "white":                                                  # brzegi kartek w stosie
            line3(d, (XL + 0.4, 2.29, z0), (XL + 0.4, 2.29, z1), "g4")


def right_wall(d):
    """Szafka na kartoteki pod prawą ścianą i wieszak z płaszczem i kapeluszem."""
    X = XR - 0.5
    box(d, X, XR, 0, 1.3, 3.5, 4.4, "g4", "g3")
    for y0 in (0.15, 0.55, 0.95):                                             # szuflady
        side(d, X, y0, y0 + 0.3, 3.56, 4.34, "g4")
        side(d, X, y0 + 0.17, y0 + 0.22, 3.9, 4.0, "g1", None)               # uchwyty
    side(d, X, 1.3, 1.36, 3.55, 4.35, "g2")
    # Wieszak przy drzwiach (najbliżej kamery): słupek, płaszcz, kapelusz.
    z = 2.5
    line3(d, (1.88, 0, z), (1.88, 1.95, z), "cu1", 3)
    for dx in (-0.12, 0.12):                                                # nóżki
        line3(d, (1.88, 0.15, z), (1.88 + dx, 0, z), "cu1", 2)
    poly(d, [(1.8, 1.86, z), (1.96, 1.86, z), (2.06, 1.7, z), (2.1, 0.85, z), (1.68, 0.85, z), (1.7, 1.7, z)], "cu2")
    poly(d, [(1.8, 1.86, z), (1.88, 1.78, z), (1.96, 1.86, z), (1.93, 1.55, z), (1.83, 1.55, z)], "cu1")   # kołnierz
    line3(d, (1.88, 1.55, z), (1.86, 0.87, z), "cu1")                       # poła
    poly(d, [(2.04, 1.68, z), (2.1, 1.66, z), (2.12, 1.1, z), (2.05, 1.1, z)], "cu1")     # rękaw
    poly(d, [(1.72, 1.92, z), (2.04, 1.92, z), (1.99, 2.06, z), (1.77, 2.06, z)], "g1")     # kapelusz
    front(d, 1.64, 2.12, 1.88, 1.93, z - 0.01, "g1")


def desk(d):
    """Biurko z dwoma kontenerami, a na blacie papiery, lampka, telefon i poduszka do tuszu."""
    x0, x1, z0, z1, top = DESK
    front(d, x0, x1, 0, top - 0.05, z0, "cu1")                                # front biurka
    for a, b in ((x0 + 0.05, x0 + 0.55), (x1 - 0.55, x1 - 0.05)):            # kontenery z szufladami
        front(d, a, b, 0.05, top - 0.1, z0 - 0.01, "cu2")
        for y in (0.25, 0.48):
            line3(d, (a, y, z0 - 0.01), (b, y, z0 - 0.01), "cu1")
        line3(d, ((a + b) / 2 - 0.06, 0.6, z0 - 0.01), ((a + b) / 2 + 0.06, 0.6, z0 - 0.01), "och2", 2)
    flat(d, x0 - 0.03, x1 + 0.03, top, z0 - 0.03, z1, "cu3")                  # blat
    front(d, x0 - 0.03, x1 + 0.03, top - 0.05, top, z0 - 0.03, "cu2")


def stack(d, x0, x1, z0, z1, h, col="white"):
    """Stos kartek albo teczek: wierzch, a na froncie brzegi kolejnych warstw co 3 cm."""
    top = DESK[4]
    box(d, x0, x1, top, top + h, z0, z1, col, "g5" if col == "white" else "och1")
    for y in np.arange(top + 0.03, top + h - 0.01, 0.03):
        line3(d, (x0, y, z0), (x1, y, z0), "g4" if col == "white" else "cu2")


def desk_items(d):
    """Rzeczy na blacie (przed notariuszem tylko płasko leżące papiery, bo sprite stoi na blacie)."""
    top = DESK[4]
    flat(d, -0.62, 0.38, top + 0.002, 2.18, 2.78, "teal1")                   # podkładka z sukna
    # Stosy papierów i teczek po lewej, krzywo ułożone.
    stack(d, -1.22, -0.8, 2.12, 2.42, 0.15)
    stack(d, -1.18, -0.78, 2.16, 2.4, 0.24, "och2")
    stack(d, -1.2, -0.84, 2.2, 2.38, 0.3)
    stack(d, -0.74, -0.42, 2.1, 2.3, 0.06)
    stack(d, 0.68, 1.0, 2.6, 2.84, 0.12, "och2")                             # teczki za telefonem
    for (xa, za), (xb, zb) in (((-0.7, 2.45), (-0.3, 2.5)), ((0.36, 2.42), (0.62, 2.38))):   # luźne kartki
        poly(d, [(xa, top + 0.004, za), (xb, top + 0.004, zb), (xb + 0.05, top + 0.004, zb + 0.25),
                 (xa + 0.05, top + 0.004, za + 0.28)], "white")
    # Dokument przed notariuszem, leży płasko i trochę krzywo.
    poly(d, [(-0.45, top + 0.005, 2.3), (0.05, top + 0.005, 2.26), (0.12, top + 0.005, 2.7), (-0.4, top + 0.005, 2.74)], "white")
    for t in (0.25, 0.4, 0.55, 0.7):
        line3(d, (-0.38, top + 0.006, 2.3 + 0.44 * t), (0.02, top + 0.006, 2.28 + 0.44 * t), "g4")
    line3(d, (0.18, top + 0.01, 2.32), (0.3, top + 0.01, 2.5), "red2", 2)    # pióro
    # Poduszka do tuszu: płaskie blaszane pudełko z fioletową poduszką.
    box(d, 0.15, 0.4, top, top + 0.03, 2.14, 2.28, "g4", "g3")
    flat(d, 0.18, 0.37, top + 0.031, 2.16, 2.26, "navy", None)
    # Telefon: czarny, bakelitowy, słuchawka na widełkach, tarcza z przodu.
    cx, by = pr(0.8, top, 2.24)
    poly2 = lambda pts, col: d.polygon([(round(x), round(y)) for x, y in pts], fill=P[col], outline=P["ink"])
    poly2([(cx - 17, by), (cx + 17, by), (cx + 12, by - 15), (cx - 12, by - 15)], "g2")
    d.ellipse([cx - 7, by - 12, cx + 7, by - 2], fill=P["g4"], outline=P["ink"])
    d.ellipse([cx - 3, by - 9, cx + 3, by - 5], fill=P["g1"], outline=P["ink"])
    d.ellipse([cx - 21, by - 22, cx - 9, by - 13], fill=P["g1"], outline=P["ink"])   # słuchawka
    d.ellipse([cx + 9, by - 22, cx + 21, by - 13], fill=P["g1"], outline=P["ink"])
    d.rectangle([cx - 13, by - 21, cx + 13, by - 16], fill=P["g1"], outline=P["ink"])
    # Lampka: ciężka podstawa, ramię, zielony klosz.
    lx, lz = LAMP
    box(d, lx - 0.1, lx + 0.1, top, top + 0.03, lz - 0.08, lz + 0.08, "g1", "g1")
    line3(d, (lx, top + 0.03, lz), (lx + 0.05, top + 0.38, lz), "g1", 2)
    poly(d, [(lx - 0.1, top + 0.32, lz), (lx + 0.2, top + 0.42, lz), (lx + 0.27, top + 0.3, lz), (lx + 0.05, top + 0.22, lz)], "gr1")
    line3(d, (lx + 0.05, top + 0.22, lz), (lx + 0.27, top + 0.3, lz), "och3", 2)      # rąbek żarówki


def chair(d):
    """Oparcie krzesła dla interesanta na pierwszym planie (widziane od tyłu)."""
    z = 1.65
    front(d, -0.95, -0.35, 0.82, 0.96, z, "cu2")
    for X in (-0.93, -0.43):
        front(d, X, X + 0.06, 0.45, 0.85, z, "cu1")
    front(d, -0.9, -0.4, 0.88, 0.92, z - 0.01, "cu3", None)


def chair_back(d):
    """Drewniane oparcie krzesła notariusza, wystaje zza ramion."""
    x, z = NOTARY
    z += 0.15
    front(d, x - 0.3, x + 0.3, DESK[4], 0.98, z, "cu1")
    front(d, x - 0.32, x + 0.32, 0.93, 1.0, z - 0.01, "cu2")


def draw(v):
    rnd = random.Random(1952)
    img = Image.new("RGB", (W, H), P["g5"])
    d = ImageDraw.Draw(img)
    room(d, rnd)
    back_wall(d)
    cabinets(d)
    right_wall(d)
    chair_back(d)
    desk(d)
    desk_items(d)
    chair(d)
    return img


def light(h, w, v):
    """Mleczne światło z okna (prawa strona), ciepła plama lampki na biurku, ciemne kąty."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)

    def pool(X, Y, Z, r, k, flat_=1.0):
        px, py = pr(X, Y, Z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat_) / r) ** 2)

    L = -0.12 * ((x - 175) / 160) ** 2 - 0.08 * (y / h) ** 2
    L += pool((WINDOW[0] + WINDOW[1]) / 2, 1.8, BACK, 45, 0.12)
    L += pool(LAMP[0] + 0.15, DESK[4], LAMP[1] + 0.1, 20, 0.22, 2.0)
    L -= 0.12 * (y < pr(0, CEIL, BACK)[1] / 2)                                 # sufit w cieniu
    return L


def post(a, v):
    """Notariusz za biurkiem, godło nad nim, pieczątki na stojaku."""
    x, y = pr(NOTARY[0], DESK[4], DESK[3])
    stamp(a, NOTARIUSZ, NOTARIUSZ_PAL, int(x / 2) - len(NOTARIUSZ[0]) // 2, int(y / 2) - len(NOTARIUSZ) + 1)
    x, y = pr(NOTARY[0], 2.65, BACK)
    stamp(a, GODLO, GODLO_PAL, int(x / 2) - len(GODLO[0]) // 2, int(y / 2))
    x, y = pr(STAMPS[0], DESK[4], STAMPS[1])
    stamp(a, PIECZATKI, PIECZATKI_PAL, int(x / 2) - len(PIECZATKI[0]) // 2, int(y / 2) - len(PIECZATKI) + 1)
