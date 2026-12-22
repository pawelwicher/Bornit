"""Lokacja hala_srodek: środek hali przy kolumnie 31, w świetle lampy.

Po lewej kolumna 31 z numerem i telefonem w żeliwnej skrzynce. Po prawej, w boku kolumny, wnęka
z migoczącym płomykiem: kapliczka. Na wprost szeroki chodnik ku kolumnie 44 ginie w ciemności.
Za kolumną 31 niskie przejście w lewo schodzi w dół (ku 19), a za prawą kolumną pochylnia idzie
w górę (ku 35).

Warianty: zwykła; po 60 turach niskie przejście zalała woda; po drugim wstrząsie (zawsze po wodzie)
w przedniej ścianie prawej kolumny ziejące pęknięcie, przez które da się przecisnąć.
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import Cam
from palette import P

W, H = 640, 240
VARIANTS = {
    "hala_srodek": {"pora": "lampa", "woda": False, "pekniecie": False},
    "hala_srodek_woda": {"pora": "lampa", "woda": True, "pekniecie": False},
    "hala_srodek_pekniecie": {"pora": "lampa", "woda": True, "pekniecie": True},
}
CAM = Cam(320, 112, 300, 1.6)
ROOF = 4.0
P31 = (-10.0, -3.2, 9.0, 16.0)
PR = (4.0, 11.0, 6.0, 13.0)
NICHE = (8.6, 9.8)                            # wnęka kapliczki w lewym boku prawej kolumny: Z, Z


def side_ways(d, water):
    c = CAM
    # w lewo, przed kolumną 31: przejście w dół
    c.poly(d, [(-3.2, 0, 1.5), (-3.2, 0, 9.0), (-30, -3.2, 9.0), (-30, -3.2, 1.5)], "g2")
    c.poly(d, [(-3.2, ROOF, 1.5), (-3.2, ROOF, 9.0), (-30, 1.0, 9.0), (-30, 1.0, 1.5)], "g2")
    if water:
        Y = -0.15
        xw = -3.2 + (Y / -3.2) * (-26.8)
        c.poly(d, [(xw, Y, 1.5), (xw, Y, 9.0), (-30, Y, 9.0), (-30, Y, 1.5)], "navy")
        rnd = random.Random(19)
        for _ in range(12):
            X, Z = rnd.uniform(-12, xw - 0.3), rnd.uniform(2.0, 8.5)
            a, b = c.pr(X, Y, Z), c.pr(X + 0.6, Y, Z)
            d.line([tuple(map(round, a)), tuple(map(round, b))], fill=P["blue2"], width=1)
    # w prawo, za prawą kolumną: pochylnia w górę
    c.poly(d, [(4.2, 0, 13.0), (4.2, 0, 19.0), (30, 3.0, 19.0), (30, 3.0, 13.0)], "g3")
    c.poly(d, [(4.2, ROOF, 13.0), (4.2, ROOF, 19.0), (30, ROOF + 3, 19.0), (30, ROOF + 3, 13.0)], "g2")


def phone(d):
    """Telefon w żeliwnej skrzynce na kolumnie 31, z tabliczką i kablem w górę."""
    c = CAM
    Z = P31[2]
    c.poly(d, [(-5.0, 1.0, Z), (-3.8, 1.0, Z), (-3.8, 2.0, Z), (-5.0, 2.0, Z)], "g1")
    c.poly(d, [(-4.85, 1.8, Z), (-3.95, 1.8, Z), (-3.95, 1.92, Z), (-4.85, 1.92, Z)], "white")
    x, y = c.pr(-4.4, 1.4, Z)
    d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=P["g2"], outline=P["ink"])
    c.line(d, (-4.0, 2.0, Z), (-4.0, ROOF, Z), "ink", 2)
    c.line(d, (-4.9, 1.0, Z), (-5.1, 0.6, Z), "ink", 3)                   # kabel słuchawki


def niche(d):
    """Wnęka w boku prawej kolumny: ciemne łukowe zagłębienie, w środku płomyk (sprite w post)."""
    c = CAM
    X = PR[0]
    z0, z1 = NICHE
    pts = [c.pr(X, 0.9, z0), c.pr(X, 0.9, z1)]
    top = [c.pr(X, 1.6 + 0.25 * (1 - (2 * t / 6 - 1) ** 2), z1 + (z0 - z1) * t / 6) for t in range(7)]
    mine.poly(d, pts + top, "g1")
    a, b = c.pr(X, 0.9, z0), c.pr(X, 0.9, z1)
    d.line([tuple(map(round, a)), tuple(map(round, b))], fill=P["g4"], width=2)


def crack(d):
    """Pęknięcie po drugim wstrząsie w przedniej ścianie prawej kolumny, z gruzem u dołu."""
    c = CAM
    Z = PR[2]
    rnd = random.Random(80)
    left, right = [], []
    for i in range(9):
        Y = 3.2 * i / 8
        w = 0.55 * (1 - abs(i / 8 - 0.35)) + 0.1
        X = 5.1 + rnd.uniform(-0.2, 0.2)
        left.append((X - w / 2, Y, Z))
        right.append((X + w / 2 + rnd.uniform(-0.05, 0.1), Y, Z))
    c.poly(d, left + right[::-1], "ink", "g5")
    x0, y = c.pr(4.2, 0, Z - 0.3)
    x1, _ = c.pr(6.2, 0, Z - 0.3)
    mine.rocks(d, x0, x1, y + 3, y - 14, seed=81, n=14, size=(4, 9), fill=False)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    c = CAM
    mine.hall_shell(d, c, ROOF)
    mine.roof_bolts(d, c, ROOF, (-2.0, 0.4, 2.8), [2.5, 3.6, 5.2, 7.5, 11.0, 16.0])
    side_ways(d, v["woda"])
    # szeroki chodnik na wprost, ku 44: kolumny w głębi
    for z in (20.0, 34.0):
        mine.block(d, c, -12.0, -4.0, z, z + 8, ROOF, seed=int(z))
        mine.block(d, c, 4.8, 12.0, z, z + 8, ROOF, seed=int(z) + 1)
    mine.block(d, c, *PR, ROOF, seed=36)
    niche(d)
    if v["pekniecie"]:
        crack(d)
    mine.block(d, c, *P31, ROOF, seed=31)
    px, py = c.pr(-4.4, 2.7, P31[2])
    mine.number(d, "31", px, py, cell=5)
    phone(d)
    rnd = random.Random(31)
    for _ in range(30):
        X, Z = rnd.uniform(-3.2, 4.0), rnd.uniform(2.0, 14)
        x, y = c.pr(X, 0, Z)
        r = rnd.uniform(0.06, 0.2) * c.f / Z
        d.ellipse([x - r, y - r * 0.5, x + r, y + r * 0.5], fill=P[rnd.choice(("g3", "g1", "g4"))])
    return img


def light(h, w, v):
    L = mine.lamp(h, w, 155, 62, 170, 90, power=0.36, halo=0.1)
    L = L * (0.5 + 0.6 * mine.nearness(h, w, 160, 56))
    x, y = CAM.pr(PR[0], 1.15, sum(NICHE) / 2)
    L += mine.glow(h, w, x / 2, y / 2, 5, 0.35)                              # płomyk w kapliczce
    if v["woda"]:
        L += mine.lamp(h, w, 40, 100, 50, 22, power=0.18, halo=0.0)          # odbicie lampy w wodzie
    if v["pekniecie"]:
        x, y = CAM.pr(5.1, 1.4, PR[2])
        L += mine.lamp(h, w, x / 2, y / 2, 40, 55, power=0.3, halo=0.0)     # lampa skierowana na pęknięcie
    L -= 0.15 * mine.glow(h, w, 160, 56, 18, 1.0)                           # chodnik ku 44 w ciemność
    return L


def post(a, v):
    """Płomyk świecy w głębi wnęki."""
    from sprites import OGAREK, OGAREK_PAL, stamp
    x, y = CAM.pr(PR[0], 0.9, sum(NICHE) / 2)
    stamp(a, OGAREK[:4], OGAREK_PAL, round(x / 2) - 1, round(y / 2) - 5)
