"""Lokacja archiwum_pracowni: ciasny pokój za laboratorium, w świetle żarówki i lampy górniczej.

Na wprost, trochę w lewo, wysoka metalowa szafa: u góry dwoje drzwiczek z kluczykiem w zamku,
na dole trzy szuflady. Nad nią na ścianie żarówka w drucianym koszyku, kabel idzie do stropu.
Ściany z ciemnozieloną lamperią, na prawej ścianie kratka wentylacji i korytko z kablami.

Warianty: szafa zamknięta; otwarta z grubym plikiem wydruków na półce (składany papier
z perforacją, spięty spinaczem; bez zdjęć, ludzi i twarzy); otwarta i pusta (wydruki zabrane).
"""
import math

from PIL import Image, ImageDraw

import mine
from mine import Cam
from palette import P

W, H = 640, 240
VARIANTS = {
    "archiwum_pracowni": {"pora": "lampa", "otwarta": False, "wydruki": True},
    "archiwum_pracowni_otwarta": {"pora": "lampa", "otwarta": True, "wydruki": True},
    "archiwum_pracowni_pusta": {"pora": "lampa", "otwarta": True, "wydruki": False},
}
CAM = Cam(320, 84, 300, 1.6)
ROOM = (-1.5, 1.5, 2.6, 4.0)                  # X, X, wysokość, Z tylnej ściany
CAB = (-0.95, 0.05, 1.95, 3.55, 3.95)         # szafa: X, X, wysokość, Z frontu, Z tyłu
DRAWERS = (0.05, 0.8)                         # szuflady: Y od, do
BULB = (-0.45, 2.25)                          # żarówka nad szafą: X, Y (na tylnej ścianie)


def room(d):
    c = CAM
    x0, x1, hgt, zb = ROOM
    c.poly(d, [(x0, hgt, 0.8), (x1, hgt, 0.8), (x1, hgt, zb), (x0, hgt, zb)], "g3")       # strop
    c.poly(d, [(x0, 0, 0.8), (x1, 0, 0.8), (x1, 0, zb), (x0, 0, zb)], "g2")               # spąg
    for X, face in ((x0, "g4"), (x1, "g4")):
        c.poly(d, [(X, 0, 0.8), (X, hgt, 0.8), (X, hgt, zb), (X, 0, zb)], face)
        c.poly(d, [(X, 0, 0.8), (X, 1.3, 0.8), (X, 1.3, zb), (X, 0, zb)], "teal1")      # lamperia
    c.poly(d, [(x0, 0, zb), (x1, 0, zb), (x1, hgt, zb), (x0, hgt, zb)], "g4")
    c.poly(d, [(x0, 0, zb), (x1, 0, zb), (x1, 1.3, zb), (x0, 1.3, zb)], "teal1")
    for a, b in (((x0, 1.3, 0.8), (x0, 1.3, zb)), ((x0, 1.3, zb), (x1, 1.3, zb)), ((x1, 1.3, zb), (x1, 1.3, 0.8))):
        c.line(d, a, b, "ink", 2)
    # prawa ściana: kratka wentylacji i korytko z kablami pod stropem
    c.poly(d, [(x1, 1.75, 2.6), (x1, 2.15, 2.6), (x1, 2.15, 3.2), (x1, 1.75, 3.2)], "g2")
    for i in range(5):
        Y = 1.8 + i * 0.075
        c.line(d, (x1, Y, 2.65), (x1, Y, 3.15), "g4", 1)
    c.poly(d, [(x1, 2.4, 0.8), (x1, 2.5, 0.8), (x1, 2.5, zb), (x1, 2.4, zb)], "g2")
    c.line(d, (x1, 2.38, 0.8), (x1, 2.38, zb), "ink", 3)


def bulb(d):
    """Żarówka w drucianym koszyku na tylnej ścianie, kabel do stropu."""
    c = CAM
    X, Y = BULB
    zb = ROOM[3]
    c.line(d, (X, ROOM[2], zb), (X, Y + 0.1, zb), "ink", 2)
    x, y = c.pr(X, Y, zb)
    mine.rect(d, x - 3, y - 8, x + 3, y - 4, "g2")                          # oprawka
    d.ellipse([x - 6, y - 4, x + 6, y + 8], fill=P["och3"])
    for dx in (-4, 0, 4):                                                   # koszyk z drutu
        d.line([(round(x + dx), round(y - 4)), (round(x + dx * 1.2), round(y + 8))], fill=P["g1"], width=1)
    d.line([(round(x - 7), round(y + 2)), (round(x + 7), round(y + 2))], fill=P["g1"], width=1)
    d.ellipse([x - 7, y - 4, x + 7, y + 9], outline=P["g1"])


def printouts(d, X0, X1, Y, Z):
    """Plik wydruków na składanym papierze: biały blok z liniami zgięć, perforacja po bokach,
    czarny spinacz u góry, a z półki zwisa w zygzak kilka niezłożonych kartek."""
    c = CAM
    top = 0.26
    c.poly(d, [(X0, Y, Z), (X1, Y, Z), (X1, Y + top, Z), (X0, Y + top, Z)], "white")
    for i in range(1, 6):                                                   # zgięcia
        yy = Y + top * i / 6
        c.line(d, (X0, yy, Z), (X1, yy, Z), "g4", 1)
    for X in (X0 + 0.035, X1 - 0.035):                                      # perforacja
        x, _ = c.pr(X, Y, Z)
        _, ya = c.pr(X, Y + top, Z)
        _, yb = c.pr(X, Y, Z)
        for yy in range(round(ya) // 2 * 2 + 2, round(yb) - 1, 4):
            d.rectangle([round(x) // 2 * 2, yy, round(x) // 2 * 2 + 1, yy + 1], fill=P["g3"])
    xm, ym = c.pr((X0 + X1) / 2, Y + top, Z)
    mine.rect(d, xm - 6, ym - 2, xm + 6, ym + 4, "g1")                      # spinacz
    d.line([(round(xm - 4), round(ym - 7)), (round(xm - 4), round(ym - 2))], fill=P["g5"], width=2)
    d.line([(round(xm + 4), round(ym - 7)), (round(xm + 4), round(ym - 2))], fill=P["g5"], width=2)
    # niezłożone kartki zwisają z krawędzi półki w zygzak
    xa, ya = c.pr(X1 - 0.12, Y, Z - 0.02)
    xb, _ = c.pr(X1 - 0.02, Y, Z - 0.02)
    pts = [(xa, ya)]
    for i in range(1, 5):
        pts.append((xa + (6 if i % 2 else 0), ya + i * 7))
    for i in range(len(pts) - 1):
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        mine.poly(d, [(x0, y0), (x0 + (xb - xa), y0), (x1 + (xb - xa), y1), (x1, y1)], "white" if i % 2 else "g5")


def cabinet(d, opened, with_printouts):
    c = CAM
    x0, x1, hgt, zf, zb = CAB
    c.poly(d, [(x1, 0, zf), (x1, hgt, zf), (x1, hgt, zb), (x1, 0, zb)], "g2")   # prawy bok
    c.poly(d, [(x0, 0, zf), (x1, 0, zf), (x1, hgt, zf), (x0, hgt, zf)], "g3")
    yd0, yd1 = DRAWERS
    for i in range(3):                                                      # szuflady
        ya = yd0 + (yd1 - yd0) * i / 3
        yb = ya + (yd1 - yd0) / 3 - 0.03
        pull = 0.18 if opened and i == 2 else 0.0
        z = zf - pull
        if pull:                                                            # wysunięta, pusta
            c.poly(d, [(x0 + 0.04, yb, z), (x1 - 0.04, yb, z), (x1 - 0.04, yb, zf), (x0 + 0.04, yb, zf)], "g1")
            c.poly(d, [(x1 - 0.04, ya, z), (x1 - 0.04, yb, z), (x1 - 0.04, yb, zf), (x1 - 0.04, ya, zf)], "g2")
        c.poly(d, [(x0 + 0.04, ya, z), (x1 - 0.04, ya, z), (x1 - 0.04, yb, z), (x0 + 0.04, yb, z)], "g4")
        c.poly(d, [(x0 + 0.42, yb - 0.07, z), (x0 + 0.58, yb - 0.07, z), (x0 + 0.58, yb - 0.12, z),
                   (x0 + 0.42, yb - 0.12, z)], "white")                     # okienko na etykietę
        c.line(d, (x0 + 0.4, ya + 0.08, z), (x0 + 0.6, ya + 0.08, z), "g5", 2)
    ya, yb = DRAWERS[1] + 0.05, hgt - 0.05
    xm = (x0 + x1) / 2
    if not opened:
        for xa, xb in ((x0 + 0.04, xm - 0.01), (xm + 0.01, x1 - 0.04)):    # drzwiczki
            c.poly(d, [(xa, ya, zf), (xb, ya, zf), (xb, yb, zf), (xa, yb, zf)], "g4")
            c.poly(d, [(xa + 0.08, ya + 0.12, zf), (xb - 0.08, ya + 0.12, zf), (xb - 0.08, yb - 0.12, zf),
                       (xa + 0.08, yb - 0.12, zf)], "g4", "g3")
        x, y = c.pr(xm + 0.06, 1.35, zf)                                    # zamek z kluczykiem
        mine.rect(d, x - 2, y - 3, x + 2, y + 3, "g1")
        d.line([(round(x), round(y)), (round(x + 5), round(y + 1))], fill=P["och2"], width=2)
        d.ellipse([x + 4, y - 2, x + 10, y + 4], outline=P["och2"], width=2)
        return
    # otwarta: wnętrze z półkami, drzwiczki odchylone na boki
    c.poly(d, [(x0 + 0.04, ya, zf), (x1 - 0.04, ya, zf), (x1 - 0.04, yb, zf), (x0 + 0.04, yb, zf)], "g1")
    for Y in (1.12, 1.52):
        c.poly(d, [(x0 + 0.04, Y, zf), (x1 - 0.04, Y, zf), (x1 - 0.04, Y - 0.04, zf), (x0 + 0.04, Y - 0.04, zf)], "g3")
    if with_printouts:
        printouts(d, x0 + 0.2, x1 - 0.22, 1.12, zf + 0.05)
    w = (x1 - x0) / 2 - 0.04
    for hinge, sign in ((x0 + 0.04, -1), (x1 - 0.04, 1)):
        a = math.radians(115)
        ex, ez = hinge - sign * w * math.cos(a), zf - w * math.sin(a)
        c.poly(d, [(hinge, ya, zf), (ex, ya, ez), (ex, yb, ez), (hinge, yb, zf)], "g4")
        mx, mz = hinge - sign * 0.6 * w * math.cos(a), zf - 0.6 * w * math.sin(a)
        c.line(d, (mx, ya + 0.15, mz), (mx, yb - 0.15, mz), "g3", 1)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    room(d)
    bulb(d)
    cabinet(d, v["otwarta"], v["wydruki"])
    return img


def light(h, w, v):
    x, y = CAM.pr(*BULB, ROOM[3])
    L = mine.lamp(h, w, x / 2, y / 2 + 18, 70, 52, power=0.34, halo=0.08)   # żarówka
    L += mine.glow(h, w, x / 2, y / 2, 5, 0.3)
    L += mine.lamp(h, w, 150, 66, 150, 70, power=0.2, halo=0.05)             # lampa górnicza
    return L
