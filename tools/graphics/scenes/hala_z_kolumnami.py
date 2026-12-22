"""Lokacja hala_z_kolumnami: wejście do hali przy kolumnie 12, w świetle lampy.

Kamera stoi u wylotu korytarza z rurami, na skrzyżowaniu w kształcie litery T. Na wprost kolumna
z numerem 12 namalowanym białą farbą, a w niej blaszane drzwi warsztatu. W lewo chodnik schodzi
w dół i obniża się (niskie przejście ku kolumnie 19), w prawo pochylnia wznosi się ku kolumnie 27.
Po bokach kadru narożniki kolumn, między którymi wychodzi się z korytarza.

Warianty: sucho; po 60 turach niskie przejście po lewej zalała czarna woda.
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import Cam
from palette import P

W, H = 640, 240
VARIANTS = {
    "hala_z_kolumnami": {"pora": "lampa", "woda": False},
    "hala_z_kolumnami_woda": {"pora": "lampa", "woda": True},
}
CAM = Cam(320, 112, 300, 1.6)
ROOF = 4.2
P12 = (-4.5, 4.5, 10.0, 18.0)                 # kolumna 12: X, X, Z, Z
DOWN = -3.6                                   # o tyle opada spąg przejścia w lewo (na X = -30)
UP = 3.0                                      # o tyle wznosi się pochylnia w prawo (na X = 30)
WATER_Y = -0.18                               # poziom wody w przejściu


def side_ways(d, water):
    """Chodnik w poprzek: w lewo w dół i nisko, w prawo pochylnią w górę."""
    c = CAM
    # w lewo: spąg opada, strop się obniża
    c.poly(d, [(-4.5, ROOF, 2.0), (-4.5, ROOF, 10), (-30, 1.0, 10), (-30, 1.0, 2.0)], "g2")
    c.poly(d, [(-4.5, 0, 2.0), (-4.5, 0, 10), (-30, DOWN, 10), (-30, DOWN, 2.0)], "g2")
    mine.block(d, c, -22.0, -12.5, 10.0, 18.0, 2.2, seed=19, base=-1.4)       # kolumna 19, nisko
    px, py = c.pr(-13.6, 0.9, 10.0)
    mine.number(d, "19", px, py, cell=2)
    if water:
        xw = -4.5 + (WATER_Y / DOWN) * (-30 + 4.5)
        c.poly(d, [(xw, WATER_Y, 2.0), (xw, WATER_Y, 10), (-30, WATER_Y, 10), (-30, WATER_Y, 2.0)], "navy")
        rnd = random.Random(19)
        for _ in range(9):
            X, Z = rnd.uniform(-20, xw - 0.5), rnd.uniform(3.0, 9.5)
            a, b = c.pr(X, WATER_Y, Z), c.pr(X + 1.2, WATER_Y, Z)
            d.line([tuple(map(round, a)), tuple(map(round, b))], fill=P["blue2"], width=1)
    # w prawo: pochylnia w górę
    c.poly(d, [(4.5, ROOF, 2.0), (4.5, ROOF, 10), (30, ROOF + UP, 10), (30, ROOF + UP, 2.0)], "g2")
    c.poly(d, [(4.5, 0, 2.0), (4.5, 0, 10), (30, UP, 10), (30, UP, 2.0)], "g3")
    for i in range(1, 7):                                                   # ślady opon na pochylni
        X = 4.0 + i * 3.4
        Y = UP * (X - 4.5) / 25.5
        c.line(d, (X, Y, 2.4), (X, Y, 9.6), "g2", 2)
    mine.block(d, c, 12.5, 22.0, 10.0, 18.0, ROOF + 1.6, seed=27, base=1.6)


def door(d):
    """Blaszane drzwi warsztatu w kolumnie 12, z klamką i tabliczką nad nimi."""
    c = CAM
    Z = P12[2]
    c.poly(d, [(0.9, 0, Z), (3.0, 0, Z), (3.0, 2.2, Z), (0.9, 2.2, Z)], "g4")
    for X in (1.4, 1.95, 2.5):                                              # przetłoczenia blachy
        c.line(d, (X, 0.15, Z), (X, 2.05, Z), "g3", 2)
    c.poly(d, [(1.05, 1.0, Z), (1.3, 1.0, Z), (1.3, 1.12, Z), (1.05, 1.12, Z)], "g1")       # klamka
    c.poly(d, [(1.2, 2.35, Z), (2.7, 2.35, Z), (2.7, 2.7, Z), (1.2, 2.7, Z)], "white")      # tabliczka
    c.poly(d, [(3.4, 0, Z - 0.6), (4.1, 0, Z - 0.6), (4.1, 0.9, Z - 0.6), (3.4, 0.9, Z - 0.6)], "cu2")   # beczka
    c.line(d, (3.4, 0.3, Z - 0.6), (4.1, 0.3, Z - 0.6), "cu1", 1)
    c.line(d, (3.4, 0.6, Z - 0.6), (4.1, 0.6, Z - 0.6), "cu1", 1)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    c = CAM
    mine.hall_shell(d, c, ROOF)
    mine.roof_bolts(d, c, ROOF, (-2.5, 0.0, 2.5), [2.0, 3.0, 5.0, 7.5])
    side_ways(d, v["woda"])
    mine.block(d, c, *P12, ROOF, seed=12)
    px, py = c.pr(-2.0, 2.7, P12[2])
    mine.number(d, "12", px, py, cell=6)
    door(d)
    # spąg: błoto, kałuże, kamienie
    rnd = random.Random(12)
    for _ in range(30):
        X, Z = rnd.uniform(-3.5, 3.5), rnd.uniform(1.2, 9.5)
        x, y = c.pr(X, 0, Z)
        r = rnd.uniform(0.08, 0.25) * c.f / Z
        d.ellipse([x - r, y - r * 0.5, x + r, y + r * 0.5], fill=P[rnd.choice(("g3", "g1", "g4"))])
    for _ in range(3):
        X, Z = rnd.uniform(-2.5, 2), rnd.uniform(2, 7)
        x, y = c.pr(X, 0, Z)
        r = rnd.uniform(0.6, 1.1) * c.f / Z
        d.ellipse([x - r, y - r * 0.1, x + r, y + r * 0.1], fill=P["navy"])
    return img


def light(h, w, v):
    """Lampa na czole: plama na kolumnie 12, boki chodnika giną w ciemności."""
    L = mine.lamp(h, w, 160, 62, 175, 90, power=0.36, halo=0.1)
    L = L * (0.5 + 0.6 * mine.nearness(h, w, 160, 56))
    L += mine.lamp(h, w, 40, 80, 60, 40, power=0.22, halo=0.0)             # przejście w dół
    L += mine.lamp(h, w, 280, 56, 60, 44, power=0.22, halo=0.0)            # pochylnia
    if v["woda"]:
        L += mine.glow(h, w, 30, 86, 7, 0.3)                                # odbicie lampy w wodzie
    return L
