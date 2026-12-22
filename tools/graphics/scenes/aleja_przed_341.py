"""Lokacja aleja_przed_341: drugi rząd garaży na Katandze, przed garażem K.

Inne ujęcie niż przed garażem 117: kamera stoi na drodze i patrzy na skos w lewo, więc rząd
garaży ucieka do punktu zbiegu po prawej, a drzwi 341 stoją duże w środku kadru. Model 3D
jak w aleja_przed_117 (kamera na wysokości 1,6 m, moduł garażu 2,8 m), tylko obrócony.
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P
from sprites import DIGITS, KLODKA, KLODKA_PAL, shade, stamp

W, H = 640, 240
VX, VY, F, EYE = 320, 100, 330, 1.6
CAM_X, CAM_Z = 1.2, 0.0
YAW = math.radians(-35)                  # obrót kamery w lewo
SIN, COS = math.sin(YAW), math.cos(YAW)
MOD, DOOR = 2.8, 2.5                     # moduł garażu i szerokość drzwi
Z_START = -1.6                           # pierwsze drzwi lewego rzędu
DOOR_341 = 2                             # drzwi garażu K. w lewym rzędzie (od najbliższych)
LAMPS = (22, 44)                         # latarnie przy krawężniku po lewej: odległość z
VARIANTS = {"aleja_przed_341": {}, "aleja_przed_341_wieczor": {"pora": "wieczor"}}


def pr(X, Y, Z):
    """Punkt świata -> ekran 640x240 przy kamerze obróconej o YAW."""
    dx, dz = X - CAM_X, Z - CAM_Z
    x = dx * COS - dz * SIN
    z = max(dx * SIN + dz * COS, 0.05)
    return (VX + F * x / z, VY + F * (EYE - Y) / z)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def wall(d, X, y0, y1, z0, z1, fill, outline="ink"):
    """Prostokąt na ścianie X = const, od z0 do z1 i od wysokości y0 do y1."""
    poly(d, [pr(X, y1, z0), pr(X, y1, z1), pr(X, y0, z1), pr(X, y0, z0)], fill, outline)


def line3(d, a, b, color, width=1):
    d.line([tuple(round(v) for v in pr(*a)), tuple(round(v) for v in pr(*b))], fill=P[color], width=width)


def ground(d, pts_xz, fill, outline=None):
    poly(d, [pr(x, 0, z) for x, z in pts_xz], fill, outline)


def door_span(k):
    z0 = Z_START + k * MOD
    return z0, z0 + DOOR


def sky(d, evening):
    d.rectangle([0, 70, W, VY], fill=P["sky"])
    if evening:
        for cx, cy, rx in ((120, 40, 140), (420, 26, 120), (600, 52, 60)):
            d.ellipse([cx - rx, cy - 5, cx + rx, cy + 6], fill=P["g2"])
            d.line([(cx - rx + 20, cy + 6), (cx + rx - 30, cy + 6)], fill=P["g3"])
        return
    for cx, cy, rx in ((200, 24, 80), (380, 16, 60), (520, 34, 70), (630, 18, 50)):
        d.ellipse([cx - rx, cy - 12, cx + rx, cy + 14], fill=P["g5"])
        d.ellipse([cx - rx // 2, cy - 22, cx + rx // 2, cy + 6], fill=P["white"])
        d.line([(cx - rx + 10, cy + 13), (cx + rx - 10, cy + 13)], fill=P["g4"])


def far_end(d, evening):
    """Koniec alei przy punkcie zbiegu: domek, krzaki i topole."""
    x0, y0 = pr(0.5, 0, 140)
    x0, y0 = round(x0), round(y0)
    poly(d, [(x0 - 10, y0 - 9), (x0 + 8, y0 - 9), (x0 + 8, y0), (x0 - 10, y0)], "g5")
    poly(d, [(x0 - 12, y0 - 9), (x0 - 1, y0 - 15), (x0 + 10, y0 - 9)], "cu3")
    if evening:
        d.rectangle([x0 - 6, y0 - 7, x0 - 2, y0 - 4], fill=P["och3"])
    for dx, top in ((-26, 40), (-14, 30), (16, 44), (28, 54)):
        d.ellipse([x0 + dx - 6, top, x0 + dx + 6, y0 - 1], fill=P["gr1"], outline=P["ink"])
        d.line([(x0 + dx + 2, top + 10), (x0 + dx + 2, y0 - 8)], fill=P["gr2"])
    d.ellipse([x0 - 40, y0 - 8, x0 - 12, y0 + 2], fill=P["gr2"], outline=P["ink"])


def row(d, X, doors, z_from, facing_left):
    """Rząd garaży na ścianie X: górna ściana z pustaków, nadproża, drzwi, filary, obróbka."""
    top = 5.2 if facing_left else 5.0
    wall(d, X, 2.6, top, z_from, 160, "g4")
    for Y in (3.4, 4.2):
        line3(d, (X, Y, z_from), (X, Y, 160), "g3")
    for k, col in enumerate(doors):
        z0 = z_from + k * MOD
        z1 = z0 + DOOR
        if z0 > 150:
            break
        wall(d, X, 2.2, 2.6, z0, z1 + 0.3, "g4")                     # nadproże
        wall(d, X, 0, 2.2, z0, z1, col)                               # drzwi
        wall(d, X, 0, 2.2, z1, z1 + 0.3, "g5")                        # filar
        if z0 < 40:
            zm = (z0 + z1) / 2
            line3(d, (X, 0.05, zm), (X, 2.15, zm), "ink")
            sh = {"red2": "red1", "g3": "g2", "cu2": "cu1", "g1": "ink", "teal1": "navy"}[col]
            for zz in (z0 + 0.4, z0 + 0.8, zm + 0.4, zm + 0.8):
                line3(d, (X, 0.2, zz), (X, 2.0, zz), sh)
    line3(d, (X, 2.6, z_from), (X, 2.6, 160), "g5", 2)               # obróbka blacharska


def door_341(d):
    """Drzwi K.: dalsze skrzydło uchylone na drogę, za nim ciemność, blacha przy zamku wygięta."""
    z0, z1 = door_span(DOOR_341)
    zm = (z0 + z1) / 2
    wall(d, -4, 0, 2.2, zm, z1, "ink", None)                          # ciemne wnętrze w szparze
    wall(d, -4, 0.02, 0.35, zm, z1, "g1", None)                       # posadzka garażu
    poly(d, [pr(-4, 0.02, zm + 0.3), pr(-4, 0.5, zm + 0.5), pr(-4, 0.5, zm + 0.9),
             pr(-4, 0.02, zm + 1.0)], "g2", None)                     # przewrócona półka w środku
    # Skrzydło obraca się na zawiasie przy dalszym filarze (z1) i wystaje na drogę.
    a = math.radians(65)
    hx, hz = -4.0, z1
    ex, ez = hx + 1.25 * math.sin(a), hz - 1.25 * math.cos(a)
    poly(d, [pr(hx, 2.2, hz), pr(ex, 2.2, ez), pr(ex, 0.02, ez), pr(hx, 0.02, hz)], "red2")
    for t in (0.3, 0.6):
        line3(d, (hx + (ex - hx) * t, 0.2, hz + (ez - hz) * t), (hx + (ex - hx) * t, 2.0, hz + (ez - hz) * t), "red1")
    line3(d, (ex, 0.02, ez), (ex, 2.2, ez), "red3")                    # jasna krawędź skrzydła
    # Wygięta blacha przy zamku na zamkniętym, bliższym skrzydle: jasne zagięcie i goła blacha.
    poly(d, [pr(-4, 1.25, zm - 0.02), pr(-4, 1.05, zm - 0.35), pr(-4, 0.78, zm - 0.28),
             pr(-4, 0.62, zm - 0.02)], "red3")
    poly(d, [pr(-4, 1.12, zm - 0.02), pr(-4, 0.98, zm - 0.18), pr(-4, 0.8, zm - 0.14),
             pr(-4, 0.72, zm - 0.02)], "g4", None)
    line3(d, (-4, 1.02, zm - 0.08), (-4, 0.9, zm - 0.08), "ink")      # pusty otwór po skoblu


def wear(d, doors):
    """Zużycie: rdza, zacieki, brud, pęknięcia płyt, chwasty pod ścianą i w szczelinach, liście."""
    rnd = random.Random(341)
    for k, col in enumerate(doors):
        z0, z1 = Z_START + k * MOD, Z_START + k * MOD + DOOR
        if z0 > 40:
            break
        zs = [z0 + (z1 - z0) * t for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
        if k != DOOR_341:
            poly(d, [pr(-4, 0.02, z0)] + [pr(-4, rnd.uniform(0.06, 0.28), z) for z in zs] + [pr(-4, 0.02, z1)], "cu2", None)
        for _ in range(2):
            z = rnd.uniform(z0 + 0.2, z1 - 0.2)
            yt = rnd.uniform(1.0, 1.9)
            poly(d, [pr(-4, yt, z), pr(-4, yt, z + 0.06), pr(-4, 0.4, z + 0.05), pr(-4, 0.4, z - 0.02)], "cu2", None)
        wall(d, -4, 0, rnd.uniform(0.2, 0.45), z1, z1 + 0.3, "g4", None)
    for _ in range(14):                                                # zacieki spod korony muru
        z = rnd.uniform(-1, 40)
        wdt = rnd.uniform(0.3, 0.9)
        bottom = rnd.uniform(3.2, 4.4)
        poly(d, [pr(-4, 5.2, z), pr(-4, 5.2, z + wdt), pr(-4, bottom + 0.3, z + wdt * 0.7),
                 pr(-4, bottom, z + wdt * 0.4)], "g4", None)
    wall(d, -4, 3.55, 4.35, 10.2, 11.4, "cu3", None)                   # łata z cegły
    for Y in (3.75, 3.95, 4.15):
        line3(d, (-4, Y, 10.2), (-4, Y, 11.4), "cu2")
    # Płyty fartucha przed garażami i pęknięcia.
    for z in np.arange(Z_START, 60, MOD):
        line3(d, (-4, 0, z), (-2.4, 0, z), "g3")
    for _ in range(10):
        x, z = rnd.uniform(-3.9, 2.5), rnd.uniform(1.0, 14)
        pts = [pr(x, 0, z)]
        ang = rnd.uniform(0, math.pi)
        for _ in range(rnd.randint(3, 6)):
            ang += rnd.uniform(-0.8, 0.8)
            x += 0.4 * math.cos(ang)
            z += 0.4 * math.sin(ang) * 1.5
            pts.append(pr(x, 0, z))
        d.line([(round(a), round(b)) for a, b in pts], fill=P["g3"], width=2)
    # Chwasty pod ścianą, przy krawężniku i w szczelinach, kępa trawy przed drzwiami 341.
    z0, z1 = door_span(DOOR_341)
    ground(d, [(-3.95, z0 + 0.1), (-3.0, z0 - 0.2), (-2.7, z0 + 1.4), (-3.3, z1 - 0.2), (-3.95, z1 - 0.6)], "gr2")
    for _ in range(40):
        side = rnd.choice((-3.95, -3.9, -2.45, -2.35, rnd.uniform(-3.9, -2.6)))
        z = rnd.uniform(0.5, 40)
        x, y = pr(side, 0, z)
        s = max(2, 30 / max(z, 2))
        col = rnd.choice(("gr2", "gr3", "gr3"))
        d.polygon([(x - s, y), (x - s * 0.3, y - s * 1.6), (x, y - s * 0.4), (x + s * 0.4, y - s * 1.9),
                   (x + s * 0.7, y - s * 0.3), (x + s, y)], fill=P[col])
    for _ in range(16):
        x, y = pr(rnd.uniform(-2.3, 2.5), 0, rnd.uniform(1.5, 10))
        s = 3 if y > 180 else 2
        d.rectangle([x, y, x + s, y + s - 1], fill=P[rnd.choice(("och1", "cu3", "cu4"))])


def draw(v):
    evening = v.get("pora") == "wieczor"
    img = Image.new("RGB", (W, H), P["blue3"])
    d = ImageDraw.Draw(img)
    sky(d, evening)
    far_end(d, evening)

    # Droga, fartuch z płyt przed lewym rzędem, krawężnik, trawa pod prawym rzędem.
    d.rectangle([0, VY, W, H], fill=P["g4"])
    ground(d, [(-4, Z_START), (-2.4, Z_START), (-2.4, 160), (-4, 160)], "g4")
    line3(d, (-2.4, 0, Z_START), (-2.4, 0, 160), "g3", 2)
    for z in (6, 9, 13, 18, 25, 36, 55):
        line3(d, (-2.4, 0, z), (4, 0, z), "g3")
    poly(d, [pr(-1.4, 0, 3.2), pr(0.8, 0, 3.6), pr(1.2, 0, 5.2), pr(-0.9, 0, 4.8)], "g3", None)   # łata asfaltu
    ground(d, [(2.6, 14), (4, 14), (4, 160), (2.6, 160)], "gr2")

    doors_l = ["g3", "red2", "red2", "g3", "cu2", "red2", "red2", "g3", "red2", "teal1",
               "red2", "red2", "g3", "red2", "cu2", "red2", "red2", "g3", "red2", "red2",
               "g3", "red2", "red2", "cu2", "red2", "red2", "g3", "red2", "red2", "g3",
               "red2", "red2", "g3", "red2", "red2", "g3", "red2", "red2", "g3", "red2",
               "red2", "g3", "red2", "red2", "g3", "red2", "red2", "g3", "red2", "red2",
               "g3", "red2", "red2", "g3", "red2", "red2", "g3", "red2"]
    doors_r = ["red2", "g3", "red2", "red2", "cu2", "red2", "g3", "red2", "red2", "g3"] * 6
    row(d, 4, doors_r, 12.2, False)
    row(d, -4, doors_l, Z_START, True)
    door_341(d)
    wear(d, doors_l)

    # Latarnie przy krawężniku po lewej (wieczorem świecą).
    for z in LAMPS:
        w = 2 if z < 30 else 1
        line3(d, (-2.3, 0, z), (-2.3, 7.5, z), "g2", w)
        line3(d, (-2.3, 7.5, z), (-1.1, 7.6, z), "g2", w)
        x, y = pr(-1.1, 7.6, z)
        d.rectangle([round(x) - 3, round(y), round(x) + 1, round(y) + 2], fill=P["g1"])
        if evening:
            d.rectangle([round(x) - 3, round(y) + 3, round(x) + 1, round(y) + 4], fill=P["och3"])
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)

    def pool(X, Y, Z, r, k, flat=2.2):
        px, py = pr(X, Y, Z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

    if v.get("pora") == "wieczor":
        L = -0.06 * ((x - 160) / 160) ** 2
        for z in LAMPS:
            L += pool(-1.1, 0, z, 150 / z, 0.32)                     # plama pod latarnią
            L += pool(-1.1, 7.4, z, 50 / z, 0.35, 1.0)               # poświata wokół lampy
        L += pool(-3.6, 0.5, 5.2, 22, 0.2, 1.7)                      # latarnia za plecami: drzwi 341 i trawa
        return L
    vx = (VX + F * math.tan(-YAW)) / 2
    L = np.zeros((h, w), np.float32)
    L += np.clip(1 - np.hypot(x - vx, (y - VY / 2) * 2) / 80, 0, 1) ** 2 * 0.2   # mgiełka w oddali
    L -= 0.10 * ((x - 160) / 160) ** 2
    L -= 0.06 * (y < VY / 2) * (x < vx - 10)                          # lewy rząd w lekkim cieniu
    return L


def post(a, v):
    """Po renderze: numer 341 malowany pędzlem na drzwiach i kłódka w trawie."""
    evening = v.get("pora") == "wieczor"
    z0, z1 = door_span(DOOR_341)
    x, y = pr(-4, 1.95, z0 + 0.3)
    paint = shade({"k": "#dcd6d4"}, 0.45) if evening else {"k": "#dcd6d4"}
    for n, ch in enumerate("341"):
        stamp(a, DIGITS[ch], paint, int(x / 2) + 4 * n, int(y / 2) + n // 2)
    x, y = pr(-3.2, 0, z0 + 0.9)
    pal = shade(KLODKA_PAL, 0.4) if evening else KLODKA_PAL
    stamp(a, KLODKA, pal, int(x / 2) - 3, int(y / 2) - 6)
