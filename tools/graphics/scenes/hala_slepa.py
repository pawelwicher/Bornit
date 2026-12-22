"""Lokacja hala_slepa: zawalony koniec hali przy kolumnie 40, w świetle lampy.

Po lewej kolumna z numerem 40. Dalej strop osiadł niemal do samej ziemi: płyta stropu schodzi
ukosem w dół, pęknięta, a między kolumnami leżą płyty skały jedna na drugiej. Dalej nie ma przejścia.

Jedna grafika.
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import Cam
from palette import P

W, H = 640, 240
VARIANTS = {"hala_slepa": {"pora": "lampa"}}
CAM = Cam(320, 118, 300, 1.4)
ROOF = 3.2


def sagging_roof(d):
    """Strop osiada: od normalnej wysokości przy kamerze do pół metra nad spągiem w głębi."""
    c = CAM
    pts_l = [(-8, ROOF, 2.0), (8, ROOF, 2.0), (8, 0.5, 12.0), (-8, 0.5, 12.0)]
    c.poly(d, pts_l, "g2")
    # pęknięcia i odspojone płaty na osiadłym stropie
    rnd = random.Random(40)
    for _ in range(9):
        X = rnd.uniform(-5, 5)
        z0 = rnd.uniform(3, 7)
        y0 = ROOF - (ROOF - 0.5) * (z0 - 2) / 10
        z1 = z0 + rnd.uniform(1, 3)
        y1 = ROOF - (ROOF - 0.5) * (z1 - 2) / 10
        c.line(d, (X, y0, z0), (X + rnd.uniform(-1.5, 1.5), y1, z1), "g1", 2)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    c = CAM
    mine.hall_shell(d, c, ROOF)
    sagging_roof(d)
    # płyty skały na spągu: dwie sterty pod osiadłym stropem
    for X0, X1, Z, seed in ((-4.5, 0.5, 8.5, 1), (-0.5, 4.5, 6.5, 2)):
        x0, y = c.pr(X0, 0, Z)
        x1, _ = c.pr(X1, 0, Z)
        mine.slabs(d, x0, x1, y, seed, n=5)
    x0, y = c.pr(-5.5, 0, 4.8)
    x1, _ = c.pr(5.5, 0, 4.8)
    mine.rocks(d, x0, x1, y + 4, y - 22, seed=3, n=40, size=(6, 16), fill=False)
    # kolumna 40 po lewej, druga po prawej, obie wbite w osiadły strop
    mine.block(d, c, -9.0, -3.0, 5.5, 12.0, ROOF, seed=40)
    px, py = c.pr(-4.3, 1.9, 5.5)
    mine.number(d, "40", px, py, cell=5)
    mine.block(d, c, 3.6, 10.0, 6.0, 12.0, ROOF, seed=41)
    return img


def light(h, w, v):
    L = mine.lamp(h, w, 150, 64, 165, 90, power=0.38, halo=0.1)
    return L * (0.5 + 0.6 * mine.nearness(h, w, 160, 60))
