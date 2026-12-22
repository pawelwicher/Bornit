"""Lokacja park_pod_murami: park pod starymi murami miejskimi w Lubinie, koniec listopada 1987.

Kamera stoi na alejce. Po lewej mur z kamienia polnego i cegły ucieka w głąb do przysadzistej
ceglanej baszty na końcu alejki. Spomiędzy gołych gałęzi widać ceglaną wieżę kościoła z zegarem.
Po prawej ławka, na której gracz czeka do szóstej, i stara latarnia.

Warianty: park_pod_murami (w dzień, np. w piątek rano) i park_pod_murami_wieczor (od 16:00,
w praktyce o 18:00: noc, świeci latarnia i tarcza zegara). Szczeliny pod basztą nie rysujemy:
gracz znajduje ją dopiero w świetle latarki.
"""
import random

import numpy as np
from PIL import Image, ImageDraw

from flora import bare_tree, bush, leaves
from palette import P

W, H = 640, 240
VX, VY, F, EYE = 320, 165, 330, 1.6
VARIANTS = {"park_pod_murami": {}, "park_pod_murami_wieczor": {"pora": "noc"}}

WALL_X, WALL_Z0, WALL_Z1, WALL_H = -5.5, 2.0, 28.0, 2.3     # mur po lewej: płaszczyzna X, od z do z
BASZTA = (-8.5, -2.4, 28.0, 33.0, 9.0)         # baszta: x0, x1, z0, z1, wysokość
CHURCH_X, CHURCH_Z = 6.0, 95.0                 # wieża kościoła
CLOCK_Y = 29.0
LAMP = (1.5, 13.0)                             # latarnia przy alejce
BENCH = (1.9, 6.8, 8.6)                        # ławka: X, od z, do z


def pr(X, Y, Z):
    return (VX + F * X / Z, VY + F * (EYE - Y) / Z)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def line3(d, a, b, color, width=1):
    d.line([tuple(round(v) for v in pr(*a)), tuple(round(v) for v in pr(*b))], fill=P[color], width=width)


def front(d, x0, x1, y0, y1, z, fill, outline="ink"):
    poly(d, [pr(x0, y0, z), pr(x1, y0, z), pr(x1, y1, z), pr(x0, y1, z)], fill, outline)


def side(d, X, y0, y1, z0, z1, fill, outline="ink"):
    poly(d, [pr(X, y0, z0), pr(X, y1, z0), pr(X, y1, z1), pr(X, y0, z1)], fill, outline)


def sky(d, night):
    d.rectangle([0, 0, W, VY], fill=P["sky"])
    if night:
        for cx, cy, rx in ((180, 40, 160), (520, 24, 140)):
            d.ellipse([cx - rx, cy - 6, cx + rx, cy + 7], fill=P["g1"])
        return
    d.rectangle([0, 0, W, VY], fill=P["g4"])                                 # listopadowe chmury
    for cx, cy, rx in ((90, 20, 140), (340, 10, 120), (580, 30, 130), (220, 80, 160), (500, 100, 170)):
        d.ellipse([cx - rx, cy - 14, cx + rx, cy + 16], fill=P["g5"])
        d.line([(cx - rx + 25, cy + 16), (cx + rx - 25, cy + 16)], fill=P["g3"], width=2)


def church(d, night):
    """Ceglana wieża kościoła ze spiczastym hełmem i tarczą zegara, za nią dach nawy."""
    x0, x1, z = CHURCH_X - 3.5, CHURCH_X + 3.5, CHURCH_Z
    poly(d, [pr(x1, 14, z + 6), pr(x1 + 26, 14, z + 6), pr(x1 + 26, 22, z + 14), pr(x1, 22, z + 14)], "red1")
    front(d, x1, x1 + 26, 0, 14, z + 6, "red1")
    front(d, x0, x1, 0, 36, z, "red2")
    for yy in (12, 20, 27.5, 34):                                            # gzymsy i fryzy
        line3(d, (x0, yy, z), (x1, yy, z), "red1", 2)
    for yy in (14, 22):                                                      # ostrołukowe okna
        front(d, CHURCH_X - 0.8, CHURCH_X + 0.8, yy, yy + 4.0, z, "g1")
    cx, cy = pr(CHURCH_X, CLOCK_Y, z)
    r = 330 * 1.6 / z
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=P["och3" if night else "white"], outline=P["ink"])
    d.line([(cx, cy), (cx, cy - r + 1)], fill=P["ink"])
    d.line([(cx, cy), (cx + r - 2, cy)], fill=P["ink"])
    poly(d, [pr(x0 - 0.3, 36, z), pr(x1 + 0.3, 36, z), pr(CHURCH_X, 52, z)], "red1")   # hełm
    xs, ys = pr(CHURCH_X, 52, z)
    d.line([(xs, ys), (xs, ys - 6)], fill=P["ink"])


def town(d, night):
    """Dachy kamienic w głębi, po lewej nad murem."""
    for x0, x1, z, h, col in ((-40, -22, 70, 13, "g4"), (-22, -10, 74, 15, "och1"), (-55, -40, 66, 12, "g3")):
        front(d, x0, x1, 0, h, z, col)
        poly(d, [pr(x0, h, z), pr(x1, h, z), pr(x1 - 2, h + 4, z + 3), pr(x0 + 2, h + 4, z + 3)], "red1")
        for xx in np.arange(x0 + 1.5, x1 - 1.5, 2.5):
            for yy in (h - 4.5, h - 8.5):
                lit = night and int(xx + yy) % 3 == 0
                front(d, xx, xx + 1.0, yy, yy + 1.6, z, "och3" if lit else "g1", None)


def wall(d, rnd):
    """Mur miejski: dół z kamienia polnego, góra z cegły, nierówna korona."""
    h = WALL_H
    side(d, WALL_X, 0, h, WALL_Z0, WALL_Z1, "red1")
    side(d, WALL_X, 0, 1.1, WALL_Z0, WALL_Z1, "g3")                          # kamień polny u dołu
    for z in np.arange(WALL_Z0 + 0.1, 15, 0.42):                             # kamienie (tylko blisko)
        for Y in (0.2, 0.55, 0.9):
            zz = z + rnd.uniform(-0.1, 0.1)
            dy = rnd.uniform(0.09, 0.14)
            pts = [pr(WALL_X, Y - dy, zz), pr(WALL_X, Y + dy, zz + 0.05), pr(WALL_X, Y + dy, zz + 0.3),
                   pr(WALL_X, Y - dy, zz + 0.34)]
            poly(d, pts, rnd.choice(("g4", "g2", "g3", "g4", "cu2")), "g1")
    for Y in np.arange(1.3, h - 0.1, 0.25):                                  # spoiny cegieł
        line3(d, (WALL_X, Y, WALL_Z0), (WALL_X, Y, WALL_Z1), "cu1")
    line3(d, (WALL_X, h, WALL_Z0), (WALL_X, h, WALL_Z1), "g3", 2)           # zwieńczenie z kamienia
    for z in np.arange(WALL_Z0 + 0.5, 15, 2.3):                              # mech u podstawy cegieł
        poly(d, [pr(WALL_X, 1.1, z), pr(WALL_X, 1.35, z + 0.3), pr(WALL_X, 1.1, z + 0.8)], "gr1", None)


def baszta(d, night):
    """Przysadzista ceglana baszta na końcu alejki, bez dachu, ze strzelnicami."""
    x0, x1, z0, z1, h = BASZTA
    side(d, x1, 0, h, z0, z1, "red1")                                        # bok od strony kamery
    front(d, x0, x1, 0, h, z0, "red2")
    front(d, x0, x1, 0, 1.4, z0, "g3", None)                                 # cokół z kamienia
    for Y in np.arange(1.8, h, 0.9):
        line3(d, (x0, Y, z0), (x1, Y, z0), "red1")
    for xx, yy in ((-6.6, 3.2), (-4.2, 3.2), (-5.4, 6.4)):                   # strzelnice
        front(d, xx, xx + 0.35, yy, yy + 1.4, z0, "ink" if night else "g1", None)
    for k in range(6):                                                       # wykruszony wierzch
        xa = x0 + k * (x1 - x0) / 6
        poly(d, [pr(xa, h, z0), pr(xa + 0.5, h + 0.6, z0), pr(xa + 0.9, h + 0.6, z0), pr(xa + 0.98, h, z0)], "red2")


def path(d, rnd):
    """Alejka wysypana żwirem, przy brzegach liście."""
    left = [(-2.2, 2.5), (-2.7, 8), (-3.1, 16), (-3.0, 24), (-2.6, 28)]
    right = [(1.4, 2.5), (1.0, 8), (0.6, 16), (0.1, 24), (-0.6, 28)]
    poly(d, [pr(x, 0, z) for x, z in left] + [pr(x, 0, z) for x, z in right[::-1]], "g4", None)
    for (xa, za), (xb, zb) in zip(left, left[1:]):
        line3(d, (xa, 0, za), (xb, 0, zb), "g3", 2)
    for (xa, za), (xb, zb) in zip(right, right[1:]):
        line3(d, (xa, 0, za), (xb, 0, zb), "g3", 2)
    pts = []
    for _ in range(90):
        z = rnd.uniform(2.6, 22)
        x = rnd.choice((rnd.uniform(-3.0, -1.8), rnd.uniform(0.4, 1.4), rnd.uniform(-5.4, 5)))
        pts.append(pr(x, 0, z))
    leaves(d, pts, rnd)


def bench(d):
    """Ławka z zielonych listew, bokiem do alejki, z żeliwnymi nogami."""
    X, z0, z1 = BENCH
    for z in (z0 + 0.15, z1 - 0.15):
        line3(d, (X, 0, z), (X, 0.45, z), "g1", 3)
        line3(d, (X + 0.45, 0, z), (X + 0.45, 0.9, z), "g1", 3)
    for k, dx in enumerate((0.0, 0.15, 0.3)):                                # siedzisko
        poly(d, [pr(X + dx, 0.45, z0), pr(X + dx + 0.12, 0.45, z0), pr(X + dx + 0.12, 0.45, z1),
                 pr(X + dx, 0.45, z1)], "gr2" if k % 2 else "gr3")
    for Y in (0.62, 0.78):                                                   # oparcie
        poly(d, [pr(X + 0.45, Y, z0), pr(X + 0.45, Y + 0.1, z0), pr(X + 0.45, Y + 0.1, z1),
                 pr(X + 0.45, Y, z1)], "gr2")


def lamp(d, night):
    """Stara parkowa latarnia z kloszem."""
    X, Z = LAMP
    line3(d, (X, 0, Z), (X, 3.6, Z), "g1", 2)
    x, y = pr(X, 3.6, Z)
    d.polygon([(x - 4, y), (x + 4, y), (x + 3, y - 8), (x - 3, y - 8)], fill=P["och3" if night else "g4"],
              outline=P["ink"])
    d.polygon([(x - 5, y - 8), (x + 5, y - 8), (x, y - 12)], fill=P["g1"], outline=P["ink"])


def draw(v):
    night = v.get("pora") == "noc"
    rnd = random.Random(1982)
    img = Image.new("RGB", (W, H), P["sky"])
    d = ImageDraw.Draw(img)
    sky(d, night)
    town(d, night)
    church(d, night)
    # Ziemia: trawa (listopadowa, przybrudzona), alejka.
    poly(d, [(0, VY), (W, VY), (W, H), (0, H)], "gr1", None)
    for _ in range(40):
        x, y = rnd.uniform(0, W), rnd.uniform(VY + 4, H)
        d.line([(x, y), (x + rnd.uniform(4, 14), y)], fill=P["gr2"], width=2)
    for _ in range(70):                                                      # plamy opadłych liści na trawie
        x, y = rnd.uniform(0, W), rnd.uniform(VY + 3, H)
        s = (y - VY) / 12 + 1
        d.ellipse([x - s * 1.6, y - s * 0.3, x + s * 1.6, y + s * 0.3], fill=P[rnd.choice(("cu2", "cu1", "och1"))])
    # Drzewa w głębi (za murem i po prawej), przed wieżą kościoła.
    for X, Z, hgt in ((-12, 40, 14), (-9, 52, 16), (0.5, 44, 15), (13, 42, 15), (19, 34, 13), (24, 50, 16)):
        x, y = pr(X, 0, Z)
        bare_tree(d, x, y, F * hgt / Z, rnd, depth=4)
    baszta(d, night)
    for X, Z, hgt in ((-8.5, 14, 13), (-10, 22, 15)):                       # drzewa za murem
        x, y = pr(X, 0, Z)
        bare_tree(d, x, y, F * hgt / Z, rnd)
    wall(d, rnd)
    path(d, rnd)
    for X, Z in ((-4.6, 9.0), (-4.4, 19.0), (3.0, 20.0)):                    # gołe krzaki
        x, y = pr(X, 0, Z)
        bush(d, x, y, 22 / Z * 8, 24 / Z * 8, rnd)
    lamp(d, night)
    bench(d)
    # Duże drzewa z przodu po prawej: pień wchodzi w kadr z dołu, korona nad górną krawędzią.
    for X, Z, hgt, tw in ((4.6, 7.5, 15, 34), (7.5, 13, 16, 20)):
        x, y = pr(X, 0, Z)
        bare_tree(d, x, y, F * hgt / Z, rnd, trunk_w=tw, lean=-6, color="cu1", depth=4)
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)

    def pool(X, Y, Z, r, k, flat=2.2):
        px, py = pr(X, Y, Z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

    if v.get("pora") == "noc":
        X, Z = LAMP
        L = pool(X, 0, Z, 22, 0.34)                                          # plama światła na alejce
        L += pool(X, 3.4, Z, 3.5, 0.35, 1.0)                                 # poświata klosza
        L += pool(CHURCH_X, CLOCK_Y, CHURCH_Z, 5, 0.2, 1.0)                  # tarcza zegara
        return L
    L = np.zeros((h, w), np.float32)
    L -= 0.1 * ((x - 160) / 160) ** 2
    L += 0.06 * (y < VY / 2)                                                 # mgiełka w głębi
    return L
