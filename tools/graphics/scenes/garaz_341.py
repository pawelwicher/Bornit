"""Lokacja garaz_341: wnętrze garażu K. po przeszukaniu.

Perspektywa jednopunktowa jak w garaz_117, ale punkt zbiegu przesunięty w prawo: wyważone drzwi są
na lewej ścianie i wpada nimi dzienne światło. Żarówka wybita, więc wnętrze oświetla tylko dzień.
Pod tylną ścianą przewrócony regał, na tablicy puste obrysy narzędzi, na podłodze śrubki, papiery
z odciskami butów i potłuczone lampy. W prawym rogu stoi nietknięte stare radio.
"""
import math
import random

import cv2
import numpy as np
from PIL import Image, ImageDraw

from palette import P

W, H = 640, 240
VX, VY = 380, 104                        # punkt zbiegu
BL, BR, BT, BB = 250, 510, 40, 168       # tylna ściana
DOOR = (34, 150)                         # drzwi na lewej ścianie: od x do x


def wall_y(x, frac):
    """Wysokość na bocznej ścianie w kolumnie x: frac=0 sufit, frac=1 podłoga."""
    k = (VX - x) / (VX - BL) if x < VX else (x - VX) / (BR - VX)
    top = VY + (BT - VY) * k
    bot = VY + (BB - VY) * k
    return top + frac * (bot - top)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def rect(d, x0, y0, x1, y1, fill, outline="ink"):
    d.rectangle([x0, y0, x1, y1], fill=P[fill], outline=P[outline] if outline else None)


def doorway(img):
    """Widok przez wyważone drzwi: niebo, drugi rząd garaży naprzeciwko i beton w słońcu."""
    xa, xb = DOOR
    out = Image.new("RGB", (W, H), P["g4"])
    o = ImageDraw.Draw(out)
    o.rectangle([0, 0, W, 64], fill=P["sky"])
    o.rectangle([0, 64, W, 96], fill=P["g5"])                         # górna ściana z pustaków
    for x in range(0, W, 30):
        o.rectangle([x + 4, 96, x + 26, 150], fill=P["red2" if (x // 30) % 3 else "g3"])
        o.line([(x + 15, 98), (x + 15, 150)], fill=P["ink"])
        o.rectangle([x, 96, x + 3, 150], fill=P["white"])
    o.rectangle([0, 150, W, H], fill=P["g4"])
    o.line([(0, 168), (W, 176)], fill=P["g3"])
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).polygon([(xa, wall_y(xa, 0.2)), (xb, wall_y(xb, 0.2)), (xb, wall_y(xb, 1.0)),
                                  (xa, wall_y(xa, 1.0))], fill=255)
    img.paste(out, (0, 0), mask)


def shelf_down(d):
    """Przewrócony metalowy regał pod tylną ścianą: dwa kątowniki, półki z desek, rozsypane kartony."""
    # Regał leży na boku: dalszy kątownik wyżej, bliższy niżej, półki między nimi w poprzek.
    far = ((264, 146), (430, 158))
    near = ((250, 176), (444, 192))

    def at(seg, t):
        (x0, y0), (x1, y1) = seg
        return x0 + (x1 - x0) * t, y0 + (y1 - y0) * t

    def rail(seg, thick):
        (x0, y0), (x1, y1) = seg
        poly(d, [(x0, y0 - thick), (x1, y1 - thick), (x1, y1 + thick), (x0, y0 + thick)], "g2")
        poly(d, [(x0, y0 - thick), (x1, y1 - thick), (x1, y1 - thick + 3), (x0, y0 - thick + 3)], "g5", None)
        for t in np.linspace(0.06, 0.94, 8):                          # otwory w kątowniku
            x, y = at(seg, t)
            d.rectangle([round(x), round(y + 1), round(x) + 2, round(y + 2)], fill=P["ink"])

    rail(far, 5)
    for t in (0.06, 0.34, 0.62, 0.9):                                  # półki z desek
        a, b = at(far, t), at(near, t)
        poly(d, [(a[0] - 9, a[1] + 4), (a[0] + 9, a[1] + 5), (b[0] + 11, b[1] - 5), (b[0] - 11, b[1] - 6)], "cu3")
        poly(d, [(a[0] + 5, a[1] + 5), (a[0] + 9, a[1] + 5), (b[0] + 11, b[1] - 5), (b[0] + 6, b[1] - 5)], "cu2", None)
    rail(near, 6)
    poly(d, [(300, 192), (332, 194), (334, 212), (300, 212)], "och1")     # karton wysypany
    poly(d, [(300, 192), (314, 184), (334, 188), (332, 194)], "cu4")
    poly(d, [(392, 200), (422, 202), (420, 216), (390, 214)], "och1")
    d.line([(394, 204), (418, 206)], fill=P["cu2"])


def stool(d):
    """Przewrócony taboret na środku: siedzisko na boku, trzy nogi w powietrzu."""
    poly(d, [(250, 196), (262, 182), (270, 186), (258, 200)], "cu3")
    for (x0, y0), (x1, y1) in (((262, 186), (296, 178)), ((266, 192), (300, 190)), ((258, 196), (290, 202))):
        d.line([(x0, y0), (x1, y1)], fill=P["cu2"], width=3)
    d.line([(278, 183), (280, 196)], fill=P["cu1"], width=2)


def radio(d):
    """Stare radio lampowe w drewnianej obudowie, w prawym rogu, na skrzynce. Nikt go nie ruszył."""
    rect(d, 452, 150, 500, 176, "cu1")                                  # skrzynka
    rect(d, 452, 150, 500, 154, "cu2", None)
    poly(d, [(456, 112), (496, 112), (500, 118), (500, 150), (452, 150), (452, 118)], "cu3")
    rect(d, 460, 120, 492, 136, "och1")                                 # tkanina na głośniku
    for y in range(122, 136, 3):
        d.line([(461, y), (491, y)], fill=P["cu2"])
    rect(d, 460, 139, 492, 143, "och2")                                 # skala stacji
    for x in range(463, 491, 4):
        d.point((x, 141), fill=P["cu1"])
    for x in (462, 486):
        d.ellipse([x, 144, x + 5, 149], fill=P["cu1"], outline=P["ink"])
    d.line([(458, 113), (494, 113)], fill=P["g4"])                     # kurz na wierzchu


def wear(d):
    """Bałagan: śrubki, kondensatory, potłuczone lampy, papiery z odciskami butów, pęknięcia."""
    rnd = random.Random(341)
    for _ in range(9):                                                 # papiery
        x, y = rnd.uniform(130, 560), rnd.uniform(176, 232)
        a = rnd.uniform(-0.4, 0.4)
        s = rnd.uniform(12, 20)
        pts = [(x + s * math.cos(a + t), y + s * 0.35 * math.sin(a + t)) for t in (0, 1.7, math.pi, 4.8)]
        poly(d, pts, "white", "g4")
        d.line([pts[0], pts[2]], fill=P["g4"])
        if rnd.random() < 0.5:                                         # odcisk podeszwy
            d.ellipse([x - 4, y - 2, x + 4, y + 2], fill=P["g3"])
    for _ in range(60):                                                # śrubki i nakrętki
        x, y = rnd.uniform(110, 600), rnd.uniform(172, 238)
        d.rectangle([x, y, x + 1, y + 1], fill=P[rnd.choice(("g4", "g5", "och2"))])
    for _ in range(10):                                                # kondensatory
        x, y = rnd.uniform(140, 580), rnd.uniform(176, 236)
        rect(d, x, y, x + 5, y + 3, rnd.choice(("teal1", "och2", "blue2")), None)
    for _ in range(7):                                                 # potłuczone lampy radiowe
        x, y = rnd.uniform(160, 560), rnd.uniform(178, 234)
        for _ in range(4):
            dx, dy = rnd.uniform(-8, 8), rnd.uniform(-3, 3)
            d.polygon([(x + dx, y + dy), (x + dx + 3, y + dy - 2), (x + dx + 4, y + dy + 1)], fill=P["g5"])
        rect(d, x - 2, y - 1, x + 2, y + 1, "g1", None)               # cokół lampy
    for _ in range(6):                                                 # pęknięcia w posadzce
        x, y = rnd.uniform(160, 600), rnd.uniform(182, 236)
        pts = [(x, y)]
        for _ in range(rnd.randint(3, 5)):
            x += rnd.uniform(-14, 14)
            y += rnd.uniform(-4, 6)
            pts.append((x, y))
        d.line(pts, fill=P["g1"], width=2)
    # wilgoć przy podłodze na tylnej ścianie
    pts = [(BL, BB)] + [(BL + i * 13, BB - rnd.randint(4, 12)) for i in range(21)] + [(BR, BB)]
    poly(d, pts, "g3", None)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)

    # Bryła: sufit, podłoga, ściany boczne, tylna ściana z pustaków.
    poly(d, [(0, 0), (W, 0), (BR, BT), (BL, BT)], "g1")
    poly(d, [(BL, BB), (BR, BB), (W, wall_y(W, 1.0)), (W, H), (0, H), (0, wall_y(0, 1.0))], "g2")
    poly(d, [(0, 0), (BL, BT), (BL, BB), (0, wall_y(0, 1.0))], "g3")
    poly(d, [(W, 0), (BR, BT), (BR, BB), (W, wall_y(W, 1.0))], "g2")
    rect(d, BL, BT, BR, BB, "g3")
    for y in range(BT + 13, BB, 13):
        d.line([(BL + 1, y), (BR - 1, y)], fill=P["g2"])
        off = 0 if (y // 13) % 2 else 20
        for x in range(BL + off, BR, 40):
            d.line([(x, y - 12), (x, y - 1)], fill=P["g2"])

    # Tablica na tylnej ścianie: narzędzia zabrane, zostały jasne obrysy.
    rect(d, 280, 52, 470, 92, "cu3")
    for x in range(286, 468, 8):
        for y in range(58, 90, 8):
            d.point((x, y), fill=P["cu2"])
    for x0, x1, y0, y1 in ((296, 302, 58, 84), (318, 336, 60, 70), (356, 362, 58, 86), (404, 440, 62, 68)):
        rect(d, x0, y0, x1, y1, "cu4", None)
    poly(d, [(380, 60), (390, 60), (388, 84), (382, 84)], "cu4", None)
    d.line([(452, 56), (460, 90)], fill=P["cu1"], width=2)             # tablica wisi krzywo na jednym gwoździu

    # Prawa ściana: stół z wyciągniętymi szufladami.
    poly(d, [(520, wall_y(520, 0.55)), (640, wall_y(640, 0.55) - 2), (640, wall_y(640, 0.6)), (520, wall_y(520, 0.6))], "cu3")
    for x0 in (540, 590):
        y0 = wall_y(x0, 0.6)
        poly(d, [(x0, y0), (x0 + 30, y0 + 4), (x0 + 26, y0 + 18), (x0 - 4, y0 + 14)], "cu2")
        poly(d, [(x0 + 2, y0 + 4), (x0 + 26, y0 + 7), (x0 + 24, y0 + 14), (x0, y0 + 11)], "cu1", None)
    shelf_down(d)
    radio(d)
    stool(d)

    # Lewa ściana: wyważone drzwi z widokiem na aleję i skrzydło przekrzywione do środka.
    doorway(img)
    xa, xb = DOOR
    d.line([(xa, wall_y(xa, 0.2)), (xa, wall_y(xa, 1.0))], fill=P["g5"], width=3)
    d.line([(xb, wall_y(xb, 0.2)), (xb, wall_y(xb, 1.0))], fill=P["g5"], width=3)
    d.line([(xa, wall_y(xa, 0.2)), (xb, wall_y(xb, 0.2))], fill=P["g4"], width=3)
    leaf = [(xb, wall_y(xb, 0.24)), (214, 50), (222, 214), (xb + 2, wall_y(xb, 1.0) - 2)]
    poly(d, leaf, "red2")
    for t in (0.35, 0.7):
        x0 = xb + (214 - xb) * t
        d.line([(x0, wall_y(xb, 0.3) + (50 - wall_y(xb, 0.3)) * t + 6),
                (x0 + 3, wall_y(xb, 0.95) + (210 - wall_y(xb, 0.95)) * t)], fill=P["red1"])
    poly(d, [(214, 118), (204, 124), (208, 136), (218, 132)], "red3")   # wygięta blacha przy zamku
    d.line([(214, 50), (222, 214)], fill=P["red3"], width=2)

    # Wybita żarówka na kablu.
    d.line([(VX, 0), (VX, 26)], fill=P["ink"])
    rect(d, VX - 4, 24, VX + 4, 28, "g3")
    d.polygon([(VX - 5, 29), (VX + 5, 29), (VX + 3, 34), (VX, 31), (VX - 3, 35)], fill=P["g4"])

    wear(d)
    return img


def light(h, w, v):
    """Dzień wpada drzwiami: klin światła na posadzce, poświata przy drzwiach, ciemne kąty."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    L = np.full((h, w), -0.10, np.float32)
    mask = Image.new("L", (w, h), 0)
    xa, xb = DOOR
    ImageDraw.Draw(mask).polygon([(xa / 2, wall_y(xa, 1.0) / 2), (xb / 2, wall_y(xb, 1.0) / 2),
                                  (250, 110), (150, 120), (60, 120)], fill=255)
    wedge = cv2.GaussianBlur(np.asarray(mask, np.float32) / 255, (0, 0), 6)
    L += 0.26 * wedge
    L += 0.16 * np.exp(-(np.hypot(x - 46, (y - 70) * 0.8) / 50) ** 2)   # poświata przy drzwiach
    L -= 0.10 * np.clip((x - 220) / 100, 0, 1) * (y < 60)               # prawy górny róg w cieniu
    L -= 0.08 * ((x - 160) / 160) ** 2
    return L
