"""Lokacja hala_gorna: górna część hali między kolumnami 27 i 28, w świetle lampy.

Pochylnia wyprowadziła wyżej, strop jest tu nisko, trzeba iść pochylonym. Po bokach kadru kolumny
27 (lewa) i 28 (prawa) z numerami. Na wprost kolumna rozdziela chodnik na dwa: w lewo ku kolumnie
35, w prawo ku 40; numery tych kolumn widać w głębi, na granicy światła lampy.

Jedna grafika.
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import Cam
from palette import P

W, H = 640, 240
VARIANTS = {"hala_gorna": {"pora": "lampa"}}
CAM = Cam(320, 128, 300, 1.3)                 # kamera niżej: idzie się pochylonym
ROOF = 2.5


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    c = CAM
    mine.hall_shell(d, c, ROOF)
    mine.roof_bolts(d, c, ROOF, (-3.0, -0.5, 2.0, 4.5), [2.2, 3.0, 4.2, 6.0, 8.5, 12.0])
    # kolumny w głębi obu odnóg: 35 po lewej, 40 po prawej
    for x0, x1, z, num, seed in ((-16.0, -9.0, 22.0, "35", 35), (9.5, 16.5, 24.0, "40", 40)):
        mine.block(d, c, x0, x1, z, z + 7, ROOF, seed=seed)
        px, py = c.pr(x1 - 1.2 if x1 < 0 else x0 + 1.2, 1.6, z)
        mine.number(d, num, px, py, cell=2)
    # kolumna rozdzielająca chodnik na wprost
    mine.block(d, c, -2.6, 2.6, 13.0, 20.0, ROOF, seed=31)
    # najbliższe kolumny 27 i 28
    mine.block(d, c, -9.0, -2.4, 5.0, 12.0, ROOF, seed=27)
    px, py = c.pr(-3.5, 1.55, 5.0)
    mine.number(d, "27", px, py, cell=4)
    mine.block(d, c, 2.4, 9.0, 5.0, 12.0, ROOF, seed=28)
    px, py = c.pr(3.5, 1.55, 5.0)
    mine.number(d, "28", px, py, cell=4)
    # spąg: drobny gruz i błoto
    rnd = random.Random(27)
    for _ in range(40):
        X, Z = rnd.uniform(-3.2, 3.4), rnd.uniform(1.5, 12)
        x, y = c.pr(X, 0, Z)
        r = rnd.uniform(0.06, 0.2) * c.f / Z
        d.ellipse([x - r, y - r * 0.5, x + r, y + r * 0.5], fill=P[rnd.choice(("g3", "g1", "g4"))])
    return img


def light(h, w, v):
    """Lampa blisko stropu: jasno na kolumnach przy kamerze, odnogi giną w ciemności."""
    L = mine.lamp(h, w, 160, 64, 180, 92, power=0.42, halo=0.12)
    L = L * (0.6 + 0.5 * mine.nearness(h, w, 160, 64))
    return L
