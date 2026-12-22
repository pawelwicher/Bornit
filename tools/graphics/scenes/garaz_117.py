"""Lokacja garaz_117: wnętrze garażu 117 (start gry).

Płaskie kształty w kolorach-materiałach z palette.P; render_px.py nadaje im styl.

Rozdzielczość logiczna 640x240, perspektywa jednopunktowa (punkt zbiegu w środku tylnej ściany).
"""
from PIL import Image, ImageDraw

import numpy as np

from palette import P

W, H = 640, 240
# Grafiki: z kartką na podłodze (start gry) i bez niej, gdy gracz ją podniesie.
VARIANTS = {"garaz_117_kartka": {"kartka": True}, "garaz_117": {}}
VX, VY = 320, 100            # punkt zbiegu
BL, BR, BT, BB = 150, 490, 30, 170   # tylna ściana


def wall_y(x, frac):
    """Wysokość na bocznej ścianie w kolumnie x: frac=0 sufit, frac=1 podłoga."""
    k = abs(x - VX) / (BR - VX)
    top = VY + (BT - VY) * k
    bot = VY + (BB - VY) * k
    return top + frac * (bot - top)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def rect(d, x0, y0, x1, y1, fill, outline="ink"):
    d.rectangle([x0, y0, x1, y1], fill=P[fill], outline=P[outline] if outline else None)


def wear(d, xa, xb):
    """Zużycie wnętrza: rdza na drzwiach, wilgoć, łuszcząca się farba, pęknięcia, drobiazgi."""
    import math
    import random
    rnd = random.Random(5)
    # rdza na dole drzwi
    xs = [xa + (xb - xa) * t / 6 for t in range(7)]
    top = [(x, wall_y(x, rnd.uniform(0.84, 0.93))) for x in xs]
    poly(d, [(xa, wall_y(xa, 1.0) - 3)] + top + [(xb, wall_y(xb, 1.0) - 3)], "cu2", None)
    for _ in range(4):
        x = rnd.uniform(xa + 6, xb - 6)
        y0 = wall_y(x, rnd.uniform(0.35, 0.6))
        d.line([(x, y0), (x + 1, wall_y(x, 0.88))], fill=P["cu2"], width=2)
    # wilgoć przy podłodze na tylnej ścianie
    pts = [(BL, BB)] + [(BL + i * 17, BB - rnd.randint(5, 14)) for i in range(21)] + [(BR, BB)]
    poly(d, pts, "g3", None)
    # łuszcząca się farba na lewej ścianie
    for _ in range(7):
        x = rnd.uniform(10, 135)
        y = wall_y(x, rnd.uniform(0.15, 0.8))
        s = rnd.uniform(4, 9)
        d.polygon([(x, y), (x + s, y - s * 0.4), (x + s * 1.4, y + s * 0.5), (x + s * 0.3, y + s)],
                  fill=P["g4"])
    # pajęczyna w rogu
    cx, cy = BL + 1, BT + 1
    for ang in (0.15, 0.55, 0.95, 1.35):
        d.line([(cx, cy), (cx + 26 * math.cos(ang), cy + 26 * math.sin(ang))], fill=P["g5"], width=2)
    for r in (9, 17):
        d.arc([cx - r, cy - r, cx + r, cy + r], 8, 80, fill=P["g5"], width=2)
    # pęknięcia w posadzce
    for _ in range(6):
        x, y = rnd.uniform(150, 560), rnd.uniform(180, 232)
        pts = [(x, y)]
        for _ in range(rnd.randint(3, 5)):
            x += rnd.uniform(-14, 14)
            y += rnd.uniform(-4, 6)
            pts.append((x, y))
        d.line(pts, fill=P["g1"], width=2)
    # gniazdko i kabel od magnetofonu
    rect(d, 410, 140, 420, 150, "g5")
    d.line([(396, 122), (404, 132), (412, 140)], fill=P["ink"], width=2)
    # szklanka herbaty w koszyczku i śrubki na blacie
    rect(d, 160, 112, 172, 128, "g3", "ink")
    rect(d, 163, 113, 169, 127, "cu4", None)
    d.line([(172, 115), (176, 118), (172, 122)], fill=P["g3"], width=2)
    for x in (300, 306, 318, 402):
        rect(d, x, 126, x + 1, 127, "g3", None)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)

    # Bryła: sufit, podłoga, ściany boczne, tylna ściana.
    poly(d, [(0, -32), (W, -32), (BR, BT), (BL, BT)], "g1")
    poly(d, [(BL, BB), (BR, BB), (W, 232), (W, H), (0, H), (0, 232)], "g2")
    poly(d, [(0, -32), (BL, BT), (BL, BB), (0, 232)], "g3")
    poly(d, [(W, -32), (BR, BT), (BR, BB), (W, 232)], "g2")
    rect(d, BL, BT, BR, BB, "g4")
    # Pustaki na tylnej ścianie.
    for y in range(BT + 14, BB, 14):
        d.line([(BL + 1, y), (BR - 1, y)], fill=P["g3"])
        off = 0 if (y // 14) % 2 else 22
        for x in range(BL + off, BR, 44):
            d.line([(x, y - 13), (x, y - 1)], fill=P["g3"])
    # Plama światła żarówki na ścianie.
    d.ellipse([255, 36, 385, 96], fill=P["g5"])
    for y in range(BT + 14, 97, 14):
        d.line([(258, y), (382, y)], fill=P["g4"])

    # Tablica z narzędziami nad stołem.
    rect(d, 182, 44, 458, 84, "cu3")
    for x in range(188, 456, 8):
        for y in range(50, 82, 8):
            d.point((x, y), fill=P["cu2"])
    rect(d, 196, 50, 200, 76, "g2")                       # śrubokręt
    rect(d, 194, 50, 202, 58, "red3")
    poly(d, [(214, 52), (226, 52), (222, 76), (218, 76)], "g1")  # kombinerki
    d.ellipse([240, 54, 262, 76], outline=P["cu4"], width=3)    # zwój miedzianego drutu
    rect(d, 278, 56, 330, 62, "g3")                       # piłka do metalu
    d.line([(280, 66), (328, 66)], fill=P["g1"])
    rect(d, 410, 50, 446, 78, "white")                    # kalendarz
    rect(d, 410, 50, 446, 57, "red3")
    for y in range(61, 77, 4):
        d.line([(414, y), (442, y)], fill=P["g4"])

    # Stół warsztatowy.
    poly(d, [(170, 120), (470, 120), (484, 132), (156, 132)], "cu3")   # blat
    rect(d, 156, 132, 484, 140, "cu2")                                   # front blatu
    for x in (162, 472):
        rect(d, x, 140, x + 8, 186, "cu1")                               # nogi
    rect(d, 230, 152, 410, 160, "cu1")                                   # półka pod blatem
    rect(d, 246, 141, 286, 152, "och1")                                  # karton pod stołem
    rect(d, 330, 143, 380, 152, "g1")                                    # skrzynka

    # Telewizor z tekstem na ekranie.
    rect(d, 186, 78, 252, 122, "cu2")
    rect(d, 192, 84, 238, 114, "navy")
    for i, y in enumerate(range(88, 110, 4)):
        d.line([(196, y), (196 + (34 if i % 2 else 22), y)], fill=P["teal2"])
    rect(d, 196, 108, 199, 110, "white")                                  # kursor
    rect(d, 242, 88, 248, 94, "g3")
    rect(d, 242, 100, 248, 106, "g3")
    # Mały czarny komputer z gumową klawiaturą.
    poly(d, [(262, 116), (330, 116), (334, 126), (258, 126)], "ink", "g1")
    for x in range(266, 328, 6):
        for y in (119, 122):
            d.point((x, y), fill=P["g4"])
    # Magnetofon kasetowy.
    rect(d, 344, 104, 396, 124, "g1")
    rect(d, 352, 108, 380, 116, "g3")
    d.ellipse([356, 109, 362, 115], fill=P["g1"])
    d.ellipse([370, 109, 376, 115], fill=P["g1"])
    for x in range(352, 392, 8):
        rect(d, x, 119, x + 5, 122, "g4", None)
    # Lutownica na stojaku i miernik.
    d.line([(410, 124), (440, 108)], fill=P["g4"], width=2)
    rect(d, 436, 104, 446, 110, "red2")
    d.line([(404, 126), (420, 126)], fill=P["g1"], width=2)
    rect(d, 450, 106, 466, 126, "och2")
    rect(d, 453, 109, 463, 115, "teal1")
    d.ellipse([455, 117, 461, 123], fill=P["g1"])

    # Półka na lewej ścianie z kartonami i lampami radiowymi.
    for frac in (0.42, 0.62):
        pts = [(18, wall_y(18, frac)), (140, wall_y(140, frac)),
               (140, wall_y(140, frac) + 4), (18, wall_y(18, frac) + 6)]
        poly(d, pts, "cu2")
    for x0, w, col in ((30, 30, "och1"), (66, 24, "cu4"), (98, 30, "och1")):
        y_base = wall_y(x0, 0.42)
        h = 24 - x0 // 12
        rect(d, x0, round(y_base - h), x0 + w, round(y_base), col)
    for x0 in (34, 52, 70, 88, 106):
        y_base = wall_y(x0, 0.62)
        rect(d, x0, round(y_base - 14), x0 + 8, round(y_base), "g5")
        rect(d, x0 + 2, round(y_base - 18), x0 + 6, round(y_base - 14), "g4")

    # Drzwi garażu na prawej ścianie, smuga światła pod nimi i kartka na podłodze.
    xa, xb = 520, 610
    door = [(xa, wall_y(xa, 0.18)), (xb, wall_y(xb, 0.18)),
            (xb, wall_y(xb, 1.0) - 2), (xa, wall_y(xa, 1.0) - 2)]
    poly(d, door, "red2")
    xm = (xa + xb) // 2
    d.line([(xm, wall_y(xm, 0.18)), (xm, wall_y(xm, 1.0) - 2)], fill=P["red1"], width=2)
    for x in range(xa + 6, xb - 4, 14):
        d.line([(x, wall_y(x, 0.3)), (x, wall_y(x, 0.92))], fill=P["red1"])
    d.line([(xa, wall_y(xa, 1.0) - 1), (xb, wall_y(xb, 1.0) - 1)], fill=P["och3"], width=2)
    if v.get("kartka"):
        poly(d, [(470, 214), (500, 210), (508, 220), (476, 225)], "white")
        d.line([(478, 216), (498, 213)], fill=P["g4"])
        d.line([(480, 219), (500, 216)], fill=P["g4"])

    wear(d, xa, xb)

    # Plamy oleju na podłodze i skrzynki na pierwszym planie.
    d.ellipse([280, 196, 352, 210], fill=P["g1"])
    d.ellipse([380, 182, 412, 190], fill=P["g1"])
    rect(d, 6, 188, 82, 240, "cu2")
    rect(d, 6, 188, 82, 196, "cu3")
    rect(d, 60, 206, 120, 240, "cu1")
    rect(d, 60, 206, 120, 213, "cu2")

    # Żarówka na kablu.
    d.line([(320, 0), (320, 24)], fill=P["ink"])
    rect(d, 316, 22, 324, 26, "g3")
    d.ellipse([313, 25, 327, 39], fill=P["och3"], outline=P["cu5"])

    return img




def light(h, w, v):
    """Światło w rozdzielczości renderu (h x w): żarówka u góry, cień pod stołem, ciemne kąty."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.hypot(x - 160, (y - 16) * 1.4)
    L = 0.24 * np.exp(-(d / 75) ** 2) - 0.12
    L -= 0.14 * ((y > 70) & (y < 95) & (x > 80) & (x < 240))
    L -= 0.10 * ((x - 160) / 160) ** 2
    return L
