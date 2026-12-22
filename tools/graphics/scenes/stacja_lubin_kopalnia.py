"""Lokacja stacja_lubin_kopalnia: stacja Lubin Kopalnia nocą, piątek 4 grudnia 1987, 22:00.

Kamera stoi na niskim peronie i patrzy wzdłuż torów. Przy peronie tor główny, dalej ścieżka
z ubitej ziemi, a za nią bocznica z długim rzędem wagonów pełnych rudy (pod latarnią ruda
połyskuje miedzią). Nad drzewami w głębi stalowa wieża szybu z dwoma kołami na szczycie,
z lampkami na konstrukcji. Po lewej, przy końcu peronu, ceglana nastawnia z oświetlonym oknem,
a na peronie zegar na słupie, który pokazuje dziesiątą. Budynku stacji nie widać.

Jedna grafika, nocą.
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P

W, H = 640, 240
VX, VY, F, EYE = 250, 128, 330, 1.6
VARIANTS = {"stacja_lubin_kopalnia": {"pora": "noc"}}

RAIL_Y = -0.55                               # główka szyny pod poziomem peronu
PLATFORM = (-7.0, 0.6, 1.0, 46.0)            # peron: od X do X, od Z do Z
MAIN = 1.7                                   # tor główny: lewa szyna (rozstaw 1,435 m)
PATH = (3.9, 5.0)                            # ścieżka między torami
SIDING = 6.3                                 # bocznica: lewa szyna
WAGONS = [(z, z + 12.0) for z in np.arange(-4.6, 170.0, 13.2)]   # wagony: od Z do Z (pierwszy za kadrem)
WAGON_X = (5.55, 8.5)
LAMPS = ((-1.2, 10.0), (-1.2, 26.0), (-1.2, 42.0))   # latarnie na peronie
PATH_LAMP = (4.45, 15.0)                     # latarnia przy ścieżce, świeci na wagony
NEAR_LAMP = (4.45, 3.5)                      # latarnia za plecami (nad kadrem), świeci na bliskie wagony
TOWER = (9.0, 170.0)                         # wieża szybu: X, Z (nad końcem ścieżki)
CLOCK = (-2.3, 6.0, 2.9)                     # zegar: X, Z, Y tarczy
BOX = (-10.5, -5.5, 30.0, 35.0)              # nastawnia: X, X, Z, Z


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


def sky(d):
    d.rectangle([0, 0, W, VY], fill=P["sky"])
    for cx, cy, rx in ((120, 22, 160), (430, 40, 190), (330, 52, 90), (600, 16, 90)):
        d.ellipse([cx - rx, cy - 7, cx + rx, cy + 8], fill=P["g1"])
        d.ellipse([cx - rx // 2, cy - 11, cx + rx // 2, cy + 3], fill=P["g2"])


def treeline(d, rnd):
    """Las na horyzoncie: nierówna ściana drzew, gdzieniegdzie czubki sosen."""
    pts = [(0, VY + 4)]
    x = 0
    while x < W:
        x += rnd.uniform(4, 12)
        top = VY - rnd.uniform(9, 22)
        if rnd.random() < 0.3:                                               # sosna
            pts += [(x, top + 6), (x + 3, top - 4), (x + 6, top + 6)]
            x += 6
        else:
            pts.append((x, top))
    pts += [(W, VY + 4)]
    d.polygon([(round(a), round(b)) for a, b in pts], fill=P["g1"], outline=P["ink"])


def tower(d):
    """Stalowa wieża szybu: dwie pary nóg, zastrzał, pomost, dwa koła linowe na szczycie.
    Pod nią budynek nadszybia z oknami."""
    X, Z = TOWER
    hgt = 50.0
    # Budynek nadszybia (wystaje nad las) z rzędem okien.
    front(d, X - 22, X + 12, 0, 18, Z + 10, "g1")
    for xx in np.arange(X - 20, X + 10, 3.0):
        front(d, xx, xx + 1.4, 12, 14.5, Z + 10, "och3", None)
    # Nogi i rygle.
    legs = ((X - 5, X - 2), (X + 2, X + 5))
    for a, b in legs:
        line3(d, (a, 0, Z), (X - 1.5, hgt, Z), "g1", 3)
        line3(d, (b, 0, Z), (X + 1.5, hgt, Z), "g1", 3)
    for t in np.arange(0.1, 1.0, 0.12):                                      # kratownica
        y = hgt * t
        w = 5 - 3.5 * t
        line3(d, (X - w, y, Z), (X + w, y, Z), "g1", 2)
        line3(d, (X - w, y, Z), (X + w - 0.6, y + hgt * 0.12, Z), "g1")
    line3(d, (X + 4, hgt * 0.92, Z), (X + 24, 0, Z), "g1", 3)               # zastrzał
    for t in (0.3, 0.6):
        line3(d, (X + 4 + 20 * t, hgt * 0.92 * (1 - t), Z), (X + 3.5 - 2 * t, hgt * 0.92 * (1 - t), Z), "g1", 2)
    front(d, X - 4.5, X + 4.5, hgt, hgt + 1.5, Z, "g1")                     # pomost
    for cx in (X - 1.8, X + 1.8):                                            # koła linowe
        px, py = pr(cx * 1.15 - X * 0.15, hgt + 4.4, Z)
        r = F * 3.0 / Z
        d.ellipse([px - r, py - r, px + r, py + r], outline=P["g3"], width=2)
        for a in (0, math.pi / 3, 2 * math.pi / 3):
            d.line([(px - r * math.cos(a), py - r * math.sin(a)), (px + r * math.cos(a), py + r * math.sin(a))],
                   fill=P["g2"], width=1)
    # Światła na konstrukcji.
    for lx, ly in ((X - 4.2, 10), (X + 4.2, 10), (X - 3, 26), (X + 3, 26), (X - 2, 40), (X + 2.5, 40), (X, hgt + 1)):
        px, py = pr(lx, ly, Z)
        d.rectangle([px - 1, py - 1, px + 1, py + 1], fill=P["och3"])
    px, py = pr(X, hgt + 8.0, Z)
    d.rectangle([px - 1, py - 1, px + 1, py + 1], fill=P["red3"])           # światło przeszkodowe


def signal_box(d):
    """Nastawnia: ceglany piętrowy domek, na piętrze rząd okien, jedno świeci."""
    x0, x1, z0, z1 = BOX
    y0, top = RAIL_Y, 6.5
    side(d, x1, y0, top, z0, z1, "red1")
    front(d, x0, x1, y0, top, z0, "red1")
    poly(d, [(x0 - 0.4, top, z0 - 0.4), (x1 + 0.4, top, z0 - 0.4), (x1 + 0.4, top + 0.5, z0 - 0.4), (x0 - 0.4, top + 0.5, z0 - 0.4)], "g1")
    poly(d, [(x1 + 0.4, top, z0 - 0.4), (x1 + 0.4, top, z1 + 0.4), (x1 + 0.4, top + 0.5, z1 + 0.4), (x1 + 0.4, top + 0.5, z0 - 0.4)], "g1")
    for k, (a, b) in enumerate(((x0 + 0.4, x0 + 1.9), (x0 + 2.1, x0 + 3.4), (x0 + 3.6, x1 - 0.3))):
        front(d, a, b, 3.6, 5.6, z0, "och3" if k == 1 else "g2")
    for a, b in ((z0 + 0.4, z0 + 2.2), (z0 + 2.5, z1 - 0.4)):
        side(d, x1, 3.6, 5.6, a, b, "och3" if a > z0 + 1 else "g2")
    front(d, x0 + 1.2, x0 + 2.2, y0, y0 + 2.1, z0, "g1")                    # drzwi
    front(d, x0 + 3.0, x0 + 4.2, 1.0, 2.2, z0, "g2")


def platform(d, rnd):
    x0, x1, z0, z1 = PLATFORM
    ground(d, -40, 60, RAIL_Y - 0.15, 1, 400, "g1")                          # ziemia i podsypka
    ground(d, x0, x1, 0, z0, z1, "g3")                                       # nawierzchnia peronu
    for Z in np.arange(z0 + 1, z1, 1.5):                                     # płyty
        line3(d, (x0, 0, Z), (x1, 0, Z), "g2")
    for _ in range(8):                                                       # kałuże i łaty
        X, Z = rnd.uniform(x0 + 0.5, x1 - 1), rnd.uniform(2, 20)
        ground(d, X, X + rnd.uniform(0.4, 1.2), 0, Z, Z + rnd.uniform(0.3, 1.0), "g2")
    ground(d, x1 - 0.3, x1, 0.01, z0, z1, "g4")                              # jasny brzeg peronu
    side(d, x1, RAIL_Y - 0.15, 0, z0, z1, "g2")                              # ściana peronu od toru
    poly(d, [(x0, 0, z1), (x1, 0, z1), (x1, RAIL_Y - 0.15, z1 + 3), (x0, RAIL_Y - 0.15, z1 + 3)], "g2")   # pochylnia


def track(d, X, z0, z1, rnd):
    """Tor: podsypka, podkłady, dwie szyny (połyskują w świetle)."""
    ground(d, X - 0.7, X + 2.1, RAIL_Y - 0.1, z0, z1, "g2")
    zz = z0
    while zz < min(z1, 60):
        poly(d, [(X - 0.35, RAIL_Y - 0.05, zz), (X + 1.8, RAIL_Y - 0.05, zz), (X + 1.8, RAIL_Y - 0.05, zz + 0.22),
                 (X - 0.35, RAIL_Y - 0.05, zz + 0.22)], "cu1", None)
        zz += 0.65 if zz < 20 else 1.3
    for xr in (X, X + 1.435):
        line3(d, (xr, RAIL_Y, z0), (xr, RAIL_Y, z1), "g4", 2 if z0 < 10 else 1)


def path(d, rnd):
    """Ścieżka między torami: ubita ziemia, kępy suchej trawy, kałuże."""
    a, b = PATH
    ground(d, a, b, RAIL_Y - 0.1, 1, 400, "cu2")
    for _ in range(30):
        X, Z = rnd.uniform(a - 0.2, b), rnd.uniform(2, 40)
        ground(d, X, X + 0.25, RAIL_Y - 0.09, Z, Z + rnd.uniform(0.3, 1.0), rnd.choice(("och1", "cu1", "g2")))


def wagon(d, z0, z1, near):
    """Wagon na rudę: skrzynia z żebrami na dwóch wózkach, nad burtą kopiec rudy."""
    x0, x1 = WAGON_X
    yb, yt = RAIL_Y + 0.95, RAIL_Y + 2.6                                     # dół i górna krawędź skrzyni
    end_visible = z0 > 0.8
    z0 = max(z0, 0.8)
    for zz in (z0 + 1.2, z1 - 3.0):                                          # wózki z kołami
        if zz < 1.0:
            continue
        side(d, x0 + 0.2, RAIL_Y, yb, zz, zz + 1.8, "g1")
        for zw in (zz + 0.45, zz + 1.35):
            px, py = pr(x0 + 0.2, RAIL_Y + 0.42, zw)
            r = F * 0.42 / zw
            d.ellipse([px - r * 0.45, py - r, px + r * 0.45, py + r], fill=P["g2"], outline=P["ink"])
    side(d, x0, yb, yt, z0, z1, "cu3")                                       # burta
    n = int((z1 - z0) / 1.5)
    for k in range(1, n):                                                    # żebra burty
        zz = z0 + k * (z1 - z0) / n
        line3(d, (x0, yb, zz), (x0, yt, zz), "cu2", 3 if zz < 8 else (2 if near else 1))
    line3(d, (x0, yt, z0), (x0, yt, z1), "cu4", 2 if near else 1)            # górna krawędź
    line3(d, (x0, yb + 0.25, z0), (x0, yb + 0.25, z1), "cu2", 2 if near else 1)
    # Kopiec rudy wystaje nad burtę: kilka garbów między czołami.
    pts = [(x0 + 0.1, yt, z0 + 0.3)]
    for k, zz in enumerate(np.linspace(z0 + 0.8, z1 - 0.8, 7)):
        pts.append((x0 + 0.6, yt + (0.55 if k % 2 else 0.4), zz))
    pts.append((x0 + 0.1, yt, z1 - 0.3))
    poly(d, pts, "g1")
    if not end_visible:
        return
    front(d, x0, x1, yb, yt, z0, "cu2")                                      # czoło wagonu
    poly(d, [(x0 + 0.1, yt, z0), (x0 + 0.9, yt + 0.5, z0), (x1 - 0.9, yt + 0.55, z0), (x1 - 0.1, yt, z0)], "g1")
    if near:
        for y in np.arange(yb + 0.3, yt, 0.3):                               # drabinka na czole
            line3(d, (x0 + 0.4, y, z0 - 0.02), (x0 + 0.8, y, z0 - 0.02), "g3")
        for xb in (x0 + 0.5, x1 - 0.5):                                      # zderzaki
            front(d, xb - 0.2, xb + 0.2, yb - 0.3, yb + 0.05, z0 - 0.5, "g2")


def lamp(d, X, Z):
    """Latarnia na stalowym słupie z kloszem pod daszkiem."""
    w = 3 if Z < 14 else 2
    line3(d, (X, RAIL_Y if X > 1 else 0, Z), (X, 5.5, Z), "g2", w)
    x, y = pr(X, 5.5, Z)
    s = max(2.0, 40 / Z)
    d.polygon([(x - s * 1.6, y), (x + s * 1.6, y), (x + s, y - s), (x - s, y - s)], fill=P["g1"], outline=P["ink"])
    d.rectangle([x - s, y, x + s, y + s * 0.7], fill=P["och3"])


def clock(d):
    """Zegar peronowy na słupie: biała tarcza, wskazówki na dziesiątą."""
    X, Z, Y = CLOCK
    line3(d, (X, 0, Z), (X, Y - 0.2, Z), "g2", 3)
    cx, cy = pr(X, Y, Z)
    r = F * 0.25 / Z
    d.ellipse([cx - r - 2, cy - r - 2, cx + r + 2, cy + r + 2], fill=P["g1"], outline=P["ink"])
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=P["white"], outline=P["ink"])
    d.line([(cx, cy), (cx, cy - r * 0.85)], fill=P["ink"], width=2)                       # minutowa na 12
    a = math.radians(90 + 60)                                                              # godzinowa na 10
    d.line([(cx, cy), (cx + r * 0.55 * math.cos(a), cy - r * 0.55 * math.sin(a))], fill=P["ink"], width=3)


def draw(v):
    rnd = random.Random(1987)
    img = Image.new("RGB", (W, H), P["sky"])
    d = ImageDraw.Draw(img)
    sky(d)
    tower(d)
    treeline(d, rnd)
    platform(d, rnd)
    path(d, rnd)
    track(d, MAIN, 1, 400, rnd)
    track(d, SIDING, 1, 400, rnd)
    signal_box(d)
    for z0, z1 in reversed(WAGONS):
        wagon(d, z0, z1, z0 < 20)
    for X, Z in sorted(LAMPS + (PATH_LAMP,), key=lambda p: -p[1]):
        lamp(d, X, Z)
    clock(d)
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)

    def pool(X, Y, Z, r, k, flat=2.2):
        px, py = pr(X, Y, Z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

    L = np.zeros((h, w), np.float32)
    for X, Z in LAMPS:
        L += pool(X + 0.5, 0, Z, 260 / Z, 0.3)                                # plama na peronie
        L += pool(X, 5.3, Z, 45 / Z, 0.3, 1.0)
    X, Z = PATH_LAMP
    L += pool(X, RAIL_Y, Z, 320 / Z, 0.32)                                    # ścieżka
    L += pool(WAGON_X[0], 2.4, Z, 300 / Z, 0.3, 1.3)                          # burty i ruda wagonów
    L += pool(X, 5.3, Z, 45 / Z, 0.3, 1.0)
    X, Z = NEAR_LAMP
    L += pool(X, RAIL_Y, Z + 2, 150, 0.16, 1.6)                               # bliskie wagony i ścieżka
    L += pool(BOX[1], 4.6, BOX[2], 10, 0.15, 1.0)                             # okno nastawni
    L += pool(TOWER[0] - 5, 16, TOWER[1], 30, 0.12, 2.0)                      # łuna nad nadszybiem
    L += pool(CLOCK[0], CLOCK[2], CLOCK[1], 8, 0.15, 1.0)                     # tarcza zegara
    return L


def post(a, v):
    """Miedź w rudzie połyskuje pod latarnią: pojedyncze piksele na kopcu najbliższych wagonów."""
    rnd = random.Random(29)
    x0 = WAGON_X[0]
    for z0, z1 in WAGONS[:3]:
        for _ in range(40):
            Z = rnd.uniform(z0 + 0.6, z1 - 3)
            X = rnd.uniform(x0 + 0.2, x0 + 0.6)
            Y = RAIL_Y + 2.6 + 0.45 * rnd.uniform(0.1, 0.9)
            px, py = pr(X, Y, Z)
            px, py = int(px / 2), int(py / 2)
            if 0 <= px < a.shape[1] and 0 <= py < a.shape[0] and (abs(Z - PATH_LAMP[1]) < 9 or Z < 9):
                a[py, px] = (232, 188, 110) if rnd.random() < 0.4 else (207, 154, 76)
