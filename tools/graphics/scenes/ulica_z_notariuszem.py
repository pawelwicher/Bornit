"""Lokacja ulica_z_notariuszem: spokojna ulica za rynkiem, grudzień 1987.

Kamera stoi przy krawężniku i patrzy ukosem: ulica ucieka w głąb po lewej, a po prawej ciągnie
się pierzeja starych kamienic z odpadającym tynkiem, firankami i doniczkami w oknach. Najbliższa
kamienica ma drewniane drzwi biura notarialnego, a obok nich emaliowaną tablicę i kartkę
z godzinami za szybką (sprite TABLICA_BIURA). Między jezdnią a chodnikiem z płyt rosną lipy
przycięte na krótko, przy nich latarnie z wygiętym ramieniem.

Kamera jest obrócona w prawo o kąt YAW (perspektywa dwupunktowa): pr() najpierw obraca punkt,
a wielokąty przycina płaszczyzną tuż przed kamerą, bo część ulicy leży za jej plecami.

Warianty: ulica_z_notariuszem (dzień) i ulica_z_notariuszem_wieczor (od 16:00: zmierzch,
świecą latarnie i część okien).
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw

from flora import leaves, pollard
from palette import P
from sprites import PEOPLE, PEOPLE_FAR, PEOPLE_PALS, TABLICA_BIURA, TABLICA_BIURA_PAL, shade, stamp

W, H = 640, 240
VX, VY, F, EYE = 360, 120, 330, 1.6
YAW = math.radians(28)                     # obrót kamery w prawo
CY, SY = math.cos(YAW), math.sin(YAW)
NEAR = 0.4                                 # płaszczyzna przycięcia przed kamerą (m)
VARIANTS = {"ulica_z_notariuszem": {}, "ulica_z_notariuszem_wieczor": {"pora": "wieczor"}}

FACADE_X = 6.4                             # prawa pierzeja
WALK = (2.4, FACADE_X)                     # chodnik z płyt
STRIP = (1.0, 2.4)                         # pas ziemi z lipami
ROAD = (-6.0, 1.0)                         # jezdnia
LEFT_X = -8.6                              # lewa pierzeja (za chodnikiem -8.6..-6)
TREE_X, TREES = 1.7, (9.0, 25.0, 41.0, 57.0)
LEFT_TREES = (30.0, 39.0, 48.0, 57.0, 66.0)
LAMP_X, LAMPS = 1.3, (17.0, 33.0, 49.0)
DOOR = (4.4, 5.8)                          # drzwi biura: od Z do Z
PLATE = (3.55, 2.05)                       # tablica: lewy brzeg (Z) i górna krawędź (Y)
# Kamienice prawej pierzei: od Z, do Z, liczba pięter (z parterem), kolor tynku.
HOUSES = ((-3.0, 11.6, 4, "g5"), (11.6, 20.0, 4, "och1"), (20.0, 27.0, 3, "cu4"), (27.0, 36.0, 4, "g4"),
          (36.0, 44.0, 3, "och2"), (44.0, 53.0, 4, "g5"), (53.0, 62.0, 3, "cu4"), (62.0, 72.0, 4, "g4"))
FLOOR = 3.4                                # wysokość piętra


def cam(X, Y, Z):
    """Punkt świata -> układ kamery (obrót wokół osi pionowej o YAW)."""
    return (X * CY - Z * SY, Y, X * SY + Z * CY)


def proj(c):
    x, Y, z = c
    return (VX + F * x / z, VY + F * (EYE - Y) / z)


def pr(X, Y, Z):
    return proj(cam(X, Y, Z))


def clip(cs):
    """Wielokąt w układzie kamery przycięty do z >= NEAR (algorytm Sutherlanda-Hodgmana)."""
    out = []
    for i, a in enumerate(cs):
        b = cs[(i + 1) % len(cs)]
        if a[2] >= NEAR:
            out.append(a)
        if (a[2] >= NEAR) != (b[2] >= NEAR):
            t = (NEAR - a[2]) / (b[2] - a[2])
            out.append(tuple(a[k] + (b[k] - a[k]) * t for k in range(3)))
    return out


def poly(d, pts, fill, outline="ink"):
    """Wielokąt z punktów świata (X, Y, Z)."""
    cs = clip([cam(*p) for p in pts])
    if len(cs) >= 3:
        d.polygon([(round(x), round(y)) for x, y in map(proj, cs)], fill=P[fill],
                  outline=P[outline] if outline else None)


def line3(d, a, b, color, width=1):
    ca, cb = cam(*a), cam(*b)
    if ca[2] < NEAR and cb[2] < NEAR:
        return
    if ca[2] < NEAR or cb[2] < NEAR:
        if ca[2] < NEAR:
            ca, cb = cb, ca
        t = (NEAR - ca[2]) / (cb[2] - ca[2])
        cb = tuple(ca[k] + (cb[k] - ca[k]) * t for k in range(3))
    d.line([tuple(round(v) for v in proj(ca)), tuple(round(v) for v in proj(cb))], fill=P[color], width=width)


def front(d, x0, x1, y0, y1, z, fill, outline="ink"):
    """Prostokąt w płaszczyźnie Z = const."""
    poly(d, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], fill, outline)


def side(d, X, y0, y1, z0, z1, fill, outline="ink"):
    """Prostokąt w płaszczyźnie X = const (ściana wzdłuż ulicy)."""
    poly(d, [(X, y0, z0), (X, y1, z0), (X, y1, z1), (X, y0, z1)], fill, outline)


def ground(d, X0, X1, Z0, Z1, fill, outline=None):
    poly(d, [(X0, 0, Z0), (X1, 0, Z0), (X1, 0, Z1), (X0, 0, Z1)], fill, outline)


def sky(d, evening):
    d.rectangle([0, 0, W, VY], fill=P["sky"])
    if evening:
        for cx, cy, rx in ((90, 24, 140), (260, 52, 120)):
            d.ellipse([cx - rx, cy - 6, cx + rx, cy + 7], fill=P["g2"])
        return
    d.rectangle([0, 0, W, VY], fill=P["g4"])
    for cx, cy, rx in ((60, 16, 120), (230, 34, 110), (120, 70, 140)):
        d.ellipse([cx - rx, cy - 12, cx + rx, cy + 14], fill=P["g5"])


def street(d, rnd):
    """Jezdnia z łatami asfaltu, krawężniki, pas ziemi pod lipami, chodniki z płyt."""
    d.rectangle([0, VY, W, H], fill=P["g2"])
    for _ in range(14):                                                      # łaty i spękania asfaltu
        X, Z = rnd.uniform(ROAD[0] + 0.5, ROAD[1] - 0.5), rnd.uniform(3, 40)
        w, l = rnd.uniform(0.6, 1.6), rnd.uniform(0.8, 2.5)
        ground(d, X, X + w, Z, Z + l, rnd.choice(("g1", "g3")))
    s0, s1 = STRIP
    ground(d, s0, s1, -3, 120, "cu1")                                        # ziemia pod lipami
    for _ in range(40):                                                      # zeschła trawa
        X, Z = rnd.uniform(s0, s1 - 0.3), rnd.uniform(1, 30)
        ground(d, X, X + 0.3, Z, Z + rnd.uniform(0.3, 1.2), rnd.choice(("och1", "gr1", "cu2")))
    w0, w1 = WALK
    ground(d, w0, w1, -3, 120, "g4")                                         # chodnik
    for X in np.arange(w0 + 0.5, w1, 0.5):                                   # spoiny płyt
        line3(d, (X, 0, -3), (X, 0, 120), "g3")
    for Z in np.arange(-3, 30, 0.5):
        line3(d, (w0, 0, Z), (w1, 0, Z), "g3")
    for _ in range(10):                                                      # płyty pęknięte i zapadnięte
        X, Z = w0 + 0.5 * rnd.randint(0, 7), -2 + 0.5 * rnd.randint(0, 40)
        ground(d, X, X + 0.5, Z, Z + 0.5, rnd.choice(("g3", "g2")), "g2")
    line3(d, (s0, 0.12, -3), (s0, 0.12, 120), "g5", 2)                       # krawężnik
    line3(d, (s0, 0, -3), (s0, 0, 120), "g1")
    ground(d, LEFT_X, ROAD[0], 8, 120, "g4")                                 # chodnik po drugiej stronie
    line3(d, (ROAD[0], 0.12, 8), (ROAD[0], 0.12, 120), "g5", 2)
    ground(d, -14, 12, 80, 130, "g3")                                        # skrzyżowanie w głębi
    leaves(d, [pr(rnd.uniform(s0, w1), 0, rnd.uniform(2, 18)) for _ in range(40)], rnd,
           colors=("cu2", "och1", "cu1"), size=1)


def window(d, X, z0, z1, y0, y1, lit, rnd, near):
    """Okno z ramą: szyba, firanka w dolnej części, czasem doniczka na parapecie."""
    side(d, X, y0, y1, z0, z1, "och3" if lit else "g1")
    if near:
        side(d, X, y0, y0 + (y1 - y0) * 0.72, z0 + 0.06, z1 - 0.06, "white" if not lit else "och2", None)  # firanka
        for t in (0.25, 0.5, 0.75):                                          # fałdy firanki
            line3(d, (X, y0 + 0.1, z0 + (z1 - z0) * t), (X, y0 + (y1 - y0) * 0.62, z0 + (z1 - z0) * t), "g5")
        line3(d, ((X), (y0 + y1) / 2 + 0.25, (z0 + z1) / 2), (X, y1, (z0 + z1) / 2), "g2")              # podział okna
        line3(d, (X, y0 + (y1 - y0) * 0.66, z0), (X, y0 + (y1 - y0) * 0.66, z1), "g2")
    line3(d, (X - 0.02, y0 - 0.05, z0 - 0.1), (X - 0.02, y0 - 0.05, z1 + 0.1), "g5", 2 if near else 1)  # parapet
    if near and rnd.random() < 0.45:                                         # doniczka z kwiatkiem
        zc = rnd.uniform(z0 + 0.15, z1 - 0.35)
        side(d, X - 0.05, y0, y0 + 0.2, zc, zc + 0.2, "cu3", None)
        side(d, X - 0.05, y0 + 0.2, y0 + 0.38, zc - 0.05, zc + 0.25, rnd.choice(("gr2", "gr1", "red2")), None)


def brick(d, X, y0, y1, z0, z1, rnd, mortar=True):
    """Płat odpadniętego tynku o postrzępionym brzegu, pod nim cegła (spoiny co 0,25 m)."""
    cy, cz, ry, rz = (y0 + y1) / 2, (z0 + z1) / 2, (y1 - y0) / 2, (z1 - z0) / 2
    pts = [(X, cy + ry * rnd.uniform(0.75, 1.15) * math.sin(a), cz + rz * rnd.uniform(0.75, 1.15) * math.cos(a))
           for a in np.linspace(0, 2 * math.pi, 13, endpoint=False)]
    poly(d, pts, "cu3")
    if not mortar:
        return
    for n, yy in enumerate(np.arange(cy - ry * 0.55, cy + ry * 0.6, 0.25)):
        line3(d, (X, yy, cz - rz * 0.6), (X, yy, cz + rz * 0.6), "ink")
        for zz in np.arange(cz - rz * 0.5 + (0.13 if n % 2 else 0.0), cz + rz * 0.55, 0.26):
            line3(d, (X, yy, zz), (X, min(cy + ry * 0.6, yy + 0.25), zz), "ink")


def notary_wear(d, rnd):
    """Zużycie kamienicy z biurem: wilgoć nad cokołem, płaty odpadniętego tynku, zacieki."""
    X = FACADE_X
    pts = [(X, 0.7, -3.0)] + [(X, 0.7 + rnd.uniform(0.3, 0.75), z) for z in np.arange(-3.0, 11.6, 0.6)] + [(X, 0.7, 11.6)]
    poly(d, pts, "g4", None)
    for y0, y1, z0, z1 in ((0.9, 1.6, 2.2, 3.1), (3.9, 4.6, 5.9, 7.2), (2.6, 3.1, 0.2, 1.0), (5.3, 5.8, 3.0, 3.7)):
        brick(d, X, y0, y1, z0, z1, rnd)
    for zz in (2.6, 6.6, 9.0):                                               # zacieki spod parapetów
        line3(d, (X, FLOOR + 0.9, zz), (X, FLOOR - 0.4, zz + 0.1), "g4", 2)


def house(d, z0, z1, floors, wall, evening, rnd, notary=False):
    """Kamienica: ściana od z0 do z1, gzymsy, okna, odpadnięty tynk, rynna."""
    X = FACADE_X
    top = floors * FLOOR + 0.6
    side(d, X, 0, top, z0, z1, wall)
    poly(d, [(X, top, z0), (X, top, z1), (X + 3.2, top + 2.6, z1), (X + 3.2, top + 2.6, z0)], "red1")   # dach
    line3(d, (X, top - 0.2, z0), (X, top - 0.2, z1), "g5", 2)                # gzyms pod dachem
    side(d, X, 0, 0.7, z0, z1, "g3", None)                                   # brudny cokół
    side(d, X, FLOOR, FLOOR + 0.3, z0, z1, "g4" if wall in ("g5", "white") else "g5")    # gzyms nad parterem
    if notary:
        notary_wear(d, rnd)
    near = z0 < 30
    for _ in range(int((z1 - z0) / 2.5)):                                    # odpadnięty tynk, widać cegłę
        zc, yc = rnd.uniform(z0 + 0.4, z1 - 1.4), rnd.uniform(0.9, top - 1.5)
        pw, ph = rnd.uniform(0.5, 1.3), rnd.uniform(0.3, 0.8)
        brick(d, X, yc, yc + ph, zc, zc + pw, rnd, mortar=False)
    for f in range(floors):
        y0 = f * FLOOR + (1.0 if f == 0 else 0.9)
        z = z0 + 0.8
        while z + 1.2 < z1 - 0.4:
            busy = notary and f == 0 and (DOOR[0] - 1.6 < z + 1.2 and z < DOOR[1] + 0.3)
            if not busy:
                lit = evening and rnd.random() < 0.35
                window(d, X, z, z + 1.2, y0, y0 + 1.9, lit, rnd, near)
                if notary and f == 0:                                        # kraty w oknach parteru
                    for t in (0.3, 0.6, 0.9):
                        line3(d, (X, y0, z + 1.2 * t), (X, y0 + 1.9, z + 1.2 * t), "g1")
            z += 2.4
    line3(d, (X - 0.05, 0, z1 - 0.2), (X - 0.05, top, z1 - 0.2), "g3", 2)    # rynna
    if not notary and z1 - z0 > 8:                                           # brama na podwórko
        zg = (z0 + z1) / 2 - 1.2
        side(d, X, 0, 3.0, zg, zg + 2.4, "cu1")
        line3(d, (X, 0, zg + 1.2), (X, 3.0, zg + 1.2), "ink")


def door(d, evening):
    """Drzwi biura: dwuskrzydłowe, drewniane, z nadświetlem i kamiennym obramieniem."""
    X = FACADE_X
    z0, z1 = DOOR
    side(d, X, 0, 3.15, z0 - 0.2, z1 + 0.2, "g4")                            # obramienie
    side(d, X, 0, 0.18, z0 - 0.35, z1 + 0.35, "g3")                          # stopień
    side(d, X, 2.45, 2.95, z0, z1, "och3" if evening else "g1")              # nadświetle
    line3(d, (X, 2.45, (z0 + z1) / 2), (X, 2.95, (z0 + z1) / 2), "g2")
    side(d, X, 0.18, 2.4, z0, z1, "cu2")                                     # skrzydła
    line3(d, (X, 0.18, (z0 + z1) / 2), (X, 2.4, (z0 + z1) / 2), "ink")
    for a, b in ((z0 + 0.12, (z0 + z1) / 2 - 0.12), ((z0 + z1) / 2 + 0.12, z1 - 0.12)):
        side(d, X, 1.35, 2.2, a, b, "cu1")                                   # płyciny
        side(d, X, 0.4, 1.15, a, b, "cu1")
    line3(d, (X, 1.25, (z0 + z1) / 2 + 0.1), (X, 1.25, (z0 + z1) / 2 + 0.25), "och2", 2)   # klamka


def far_end(d, evening, rnd):
    """Kamienice w głębi, za skrzyżowaniem, i wieża ratusza nad dachami."""
    x = -16.0
    for wdt, fl, wall in ((7, 3, "g4"), (8, 4, "och1"), (9, 3, "g5"), (7, 4, "cu4"), (8, 3, "g4")):
        top = fl * FLOOR + 0.6
        front(d, x, x + wdt, 0, top, 84, wall)
        poly(d, [(x, top, 84), (x + wdt, top, 84), (x + wdt - 1, top + 2.5, 86), (x + 1, top + 2.5, 86)], "red1")
        for f in range(fl):
            for xx in np.arange(x + 1, x + wdt - 1, 2.0):
                front(d, xx, xx + 0.9, f * FLOOR + 1, f * FLOOR + 2.6, 84,
                      "och3" if evening and rnd.random() < 0.3 else "g2", None)
        x += wdt
    front(d, -8.6, -6.9, 14, 21, 120, "g5")                                  # wieża ratusza w oddali
    poly(d, [(-8.8, 21, 120), (-6.7, 21, 120), (-7.75, 25, 120)], "g1")


def left_side(d, evening, rnd):
    """Lewa pierzeja: widać ją dopiero daleko, przy końcu ulicy."""
    z = 24.0
    for wdt, fl, wall in ((9, 3, "g4"), (8, 4, "cu4"), (10, 3, "g5"), (8, 3, "och1"), (9, 4, "g4"), (9, 3, "g5")):
        top = fl * FLOOR + 0.6
        side(d, LEFT_X, 0, top, z, z + wdt, wall)
        poly(d, [(LEFT_X, top, z), (LEFT_X, top, z + wdt), (LEFT_X - 3, top + 2.5, z + wdt), (LEFT_X - 3, top + 2.5, z)], "red1")
        for f in range(fl):
            for zz in np.arange(z + 0.8, z + wdt - 1.2, 2.4):
                side(d, LEFT_X, f * FLOOR + 1, f * FLOOR + 2.8, zz, zz + 1.2,
                     "och3" if evening and rnd.random() < 0.3 else "g2", None)
        z += wdt


def lamp(d, Z, evening):
    """Latarnia na betonowym słupie z ramieniem wygiętym nad jezdnię."""
    w = 3 if Z < 20 else 2
    line3(d, (LAMP_X, 0, Z), (LAMP_X, 5.2, Z), "g3", w)
    pts = [(LAMP_X - 1.6 * (1 - math.cos(t)), 5.2 + 0.9 * math.sin(t), Z) for t in np.linspace(0, math.pi / 2, 6)]
    for a, b in zip(pts, pts[1:]):
        line3(d, a, b, "g3", max(1, w - 1))
    hx_, hy, hz = pts[-1]
    poly(d, [(hx_ - 0.1, hy + 0.1, hz), (hx_ - 0.7, hy - 0.05, hz), (hx_ - 0.6, hy - 0.25, hz), (hx_ - 0.05, hy - 0.2, hz)],
         "g2")
    line3(d, (hx_ - 0.6, hy - 0.22, hz), (hx_ - 0.08, hy - 0.22, hz), "och3" if evening else "g4", 2 if Z < 20 else 1)


def draw(v):
    evening = v.get("pora") == "wieczor"
    rnd = random.Random(1970)
    img = Image.new("RGB", (W, H), P["sky"])
    d = ImageDraw.Draw(img)
    sky(d, evening)
    street(d, rnd)
    far_end(d, evening, rnd)
    left_side(d, evening, rnd)
    for Z in sorted(LEFT_TREES, reverse=True):                               # lipy po drugiej stronie
        x, y = pr(-7.2, 0, Z)
        z = cam(-7.2, 0, Z)[2]
        pollard(d, x, y, F * 5.6 / z, rnd, trunk_w=max(2, F * 0.4 / z), color="g2" if z > 30 else "g1")
    for z0, z1, fl, wall in reversed(HOUSES):
        house(d, z0, z1, fl, wall, evening, rnd, notary=z0 < 0)
    door(d, evening)
    for Z in sorted(TREES + LAMPS, reverse=True):                            # lipy i latarnie od dalekich
        if Z in LAMPS:
            lamp(d, Z, evening)
            continue
        x, y = pr(TREE_X, 0, Z)
        z = cam(TREE_X, 0, Z)[2]
        pollard(d, x, y, F * 5.6 / z, rnd, trunk_w=max(2, F * 0.42 / z), color="g2" if z > 35 else "g1")
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)

    def pool(X, Y, Z, r, k, flat=2.2):
        px, py = pr(X, Y, Z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

    if v.get("pora") == "wieczor":
        L = -0.04 * ((x - 160) / 160) ** 2
        for Z in LAMPS:
            z = cam(LAMP_X - 1.9, 0, Z)[2]
            L += pool(LAMP_X - 1.9, 0, Z, 170 / z, 0.3)                       # plama na jezdni
            L += pool(LAMP_X - 1.9, 5.8, Z, 45 / z, 0.35, 1.0)                # poświata lampy
        L += pool(FACADE_X, 2.7, sum(DOOR) / 2, 7, 0.15, 1.0)                 # światło z nadświetla
        return L
    L = np.zeros((h, w), np.float32)
    L -= 0.08 * ((x - 160) / 160) ** 2
    L += 0.08 * np.exp(-(np.hypot(x - pr(0, 0, 200)[0] / 2, (y - VY / 2) * 2) / 40) ** 2)   # jaśniej w głębi ulicy
    return L


def put(a, rows, pal, X, Z):
    x, y = pr(X, 0, Z)
    stamp(a, rows, pal, int(x / 2) - len(rows[0]) // 2, int(y / 2) - len(rows) + 1)


def post(a, v):
    """Tablica biura z kartką pod nią i przechodnie na chodnikach."""
    evening = v.get("pora") == "wieczor"
    x, y = pr(FACADE_X, PLATE[1], PLATE[0] + 0.55)
    stamp(a, TABLICA_BIURA, shade(TABLICA_BIURA_PAL, 0.4) if evening else TABLICA_BIURA_PAL, int(x / 2), int(y / 2))
    k = 0.45 if evening else 0.0
    pals = [shade(p, k) for p in PEOPLE_PALS]
    far = [shade(p, 0.25 + k, "#9c98a6" if not evening else "#141c3a") for p in PEOPLE_PALS]
    if evening:
        put(a, PEOPLE["idzie"], pals[3], 3.6, 21)
        put(a, PEOPLE_FAR["plaszcz"], far[1], -7.4, 52)
    else:
        put(a, PEOPLE["chustka"], pals[1], 5.0, 19)
        put(a, PEOPLE_FAR["stoi"], far[2], 3.4, 40)
        put(a, PEOPLE_FAR["plaszcz"], far[4], -7.3, 46)
