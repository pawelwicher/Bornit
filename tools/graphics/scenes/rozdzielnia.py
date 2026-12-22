"""Lokacja rozdzielnia: rozdzielnia elektryczna w gęstym dymie, w świetle lampy.

Na lewej ścianie i w lewej części tylnej szafy z bezpiecznikami (jedna otwarta: rzędy korków).
Na środku tylnej ściany tablica ręcznego sterowania drzwiami: wskaźniki, rząd przełączników
i duża dźwignia z czerwoną gałką w górnym położeniu, pod nią tabliczka z podpisem (nieczytelna).
Po prawej, osobno, skrzynka wyłącznika zasilania gniazda: pokrętło z czerwoną plombą, dwie zielone
lampki i tabliczka „GNIAZDO” (sprite). W prawym górnym rogu z korytka zwisają przepalone kable,
osmalona ściana i iskry. Dym zasnuwa strop i rzednie w plamie lampy.

Warianty: dźwignia w górze albo w dole (drzwi komory otwarte); wyłącznik gniazda włączony albo na
„0” (zerwana plomba, lampki zgasły).
"""
import random

import numpy as np
from PIL import Image, ImageDraw

import mine
from mine import Box, poly, rect
from palette import P

W, H = 640, 240
VARIANTS = {
    "rozdzielnia": {"pora": "lampa", "dol": False, "wylaczony": False},
    "rozdzielnia_dzwignia": {"pora": "lampa", "dol": True, "wylaczony": False},
    "rozdzielnia_wylaczony": {"pora": "lampa", "dol": False, "wylaczony": True},
    "rozdzielnia_dzwignia_wylaczony": {"pora": "lampa", "dol": True, "wylaczony": True},
}
BOX = Box(320, 96, 150, 36, 490, 172)
PANEL = (262, 384, 58)                        # tablica: x, x, góra
LEVER = (290, 124, 28)                        # dźwignia: x, y osi, długość ramienia
SWITCH = (404, 468, 96, 140)                  # skrzynka wyłącznika gniazda: x, x, y, y
SPARK = [(478, 112), (500, 132)]              # iskry na końcach kabli (640x240)


def fuse_cabinet(d, x0, x1, top, bottom, opened, seed):
    rect(d, x0, top, x1, bottom, "g3")
    rect(d, x0 + 4, top + 4, x1 - 4, bottom - 18, "g3", "g2")
    rect(d, x0 + 4, bottom - 14, x1 - 4, bottom - 4, "g2")                 # cokół z kratką
    if opened:
        rect(d, x0 + 6, top + 6, x1 - 6, bottom - 20, "g1")
        rnd = random.Random(seed)
        for y in range(top + 12, bottom - 26, 14):                          # rzędy korków
            for x in range(x0 + 10, x1 - 10, 9):
                rect(d, x, y, x + 5, y + 8, rnd.choice(("white", "g5", "och2")), "ink")
        poly(d, [(x0, top), (x0 - 16, top + 6), (x0 - 16, bottom - 22), (x0, bottom - 18)], "g4")   # drzwiczki
    else:
        d.line([(x1 - 10, top + 30), (x1 - 10, top + 44)], fill=P["g5"], width=2)
        rect(d, x0 + 10, top + 10, x0 + 26, top + 18, "white", None)        # znak wysokiego napięcia
        d.line([(x0 + 18, top + 11), (x0 + 15, top + 15), (x0 + 20, top + 15), (x0 + 17, top + 18)], fill=P["red2"], width=1)


def knob_y(down):
    _, ly, arm = LEVER
    return ly + arm if down else ly - arm


def panel(d, down):
    """Tablica sterowania: wskaźniki, pokrętła, dźwignia w górnym albo dolnym położeniu."""
    x0, x1, top = PANEL
    rect(d, x0, top, x1, 172, "g3")
    rect(d, x0 + 4, top + 4, x1 - 4, top + 34, "g2")
    for i in range(4):                                                      # wskaźniki
        cx = x0 + 18 + i * 28
        d.ellipse([cx - 9, top + 9, cx + 9, top + 27], fill=P["white"], outline=P["ink"])
        d.line([(cx, top + 21), (cx + 5 - 3 * i, top + 13)], fill=P["ink"], width=1)
    for i in range(3):                                                      # pokrętła
        cx, cy = x0 + 62 + i * 18, top + 50
        d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=P["g1"], outline=P["ink"])
        d.line([(cx, cy), (cx + (2, -2, 4)[i], cy - 4)], fill=P["white"], width=2)
    lx, ly, arm = LEVER
    ky = knob_y(down)
    rect(d, lx - 4, ly - arm - 2, lx + 4, ly + arm + 2, "ink")              # szczelina
    rect(d, lx - 10, ly - 6, lx + 10, ly + 6, "g2")                         # oś
    d.line([(lx, ly), (lx, ky)], fill=P["g5"], width=5)
    d.ellipse([lx - 8, ky - 7, lx + 8, ky + 7], fill=P["red3"], outline=P["ink"])
    rect(d, lx + 12, ly - 4, lx + 54, ly + 6, "white")                      # podpis (nieczytelny)
    d.line([(lx + 15, ly - 1), (lx + 51, ly - 1)], fill=P["g2"], width=1)
    d.line([(lx + 15, ly + 3), (lx + 44, ly + 3)], fill=P["g2"], width=1)
    for i in range(3):                                                      # kontrolki
        rect(d, x1 - 26, top + 64 + i * 16, x1 - 14, top + 72 + i * 16, ("red1", "g2", "och1")[i])


def switch(d, off):
    """Wyłącznik zasilania gniazda: skrzynka, pokrętło z plombą, dwie zielone lampki. Na „0”
    rączka leży poziomo, plomba zerwana zwisa na drucie, lampki zgasły."""
    x0, x1, y0, y1 = SWITCH
    rect(d, x0, y0, x1, y1, "g3")
    rect(d, x0 + 3, y0 + 3, x1 - 3, y1 - 3, "g3", "g2")
    cx, cy = (x0 + x1) // 2, y0 + 28
    d.ellipse([cx - 13, cy - 13, cx + 13, cy + 13], fill=P["g2"], outline=P["ink"])
    if off:
        rect(d, cx - 12, cy - 3, cx + 12, cy + 3, "g1")                     # rączka na „0”
        d.line([(cx - 10, cy), (cx - 4, cy)], fill=P["white"], width=2)
        d.line([(x1 - 4, y0 + 4), (x1 - 6, y0 + 14), (x1 - 8, y0 + 22)], fill=P["red3"], width=1)
        d.ellipse([x1 - 11, y0 + 21, x1 - 5, y0 + 27], fill=P["red3"], outline=P["ink"])
    else:
        rect(d, cx - 3, cy - 12, cx + 3, cy + 12, "g1")                     # rączka pokrętła
        d.line([(cx, cy - 10), (cx, cy - 4)], fill=P["white"], width=2)
        d.line([(cx + 3, cy - 8), (cx + 12, cy - 15), (x1 - 4, y0 + 4)], fill=P["red3"], width=1)   # drut plomby
        d.ellipse([cx + 9, cy - 19, cx + 15, cy - 13], fill=P["red3"], outline=P["ink"])          # plomba
    lamps(d, off)


def lamps(d, off):
    """Lampki przy wyłączniku: zielone (rysowane też na dymie, bo światło go przebija) albo zgasłe."""
    x0, x1, _, y1 = SWITCH
    for x in (x0 + 10, x1 - 14):
        d.ellipse([x, y1 - 12, x + 6, y1 - 6], fill=P["g1" if off else "ph2"], outline=P["ink"])


def cables(d):
    """Korytko pod stropem, z którego zwisają przepalone kable, osmalona ściana."""
    rnd = random.Random(12)
    d.ellipse([440, 60, 520, 140], fill=P["g1"])                            # osmalenie
    poly(d, [(392, 46), (488, 46), (600, 8), (640, 8), (640, 18), (488, 54), (392, 54)], "g2")
    for (ex, ey), x in zip(SPARK, (470, 494)):
        pts = [(x, 52)]
        for i in range(1, 6):
            t = i / 5
            pts.append((x + (ex - x) * t + rnd.uniform(-4, 4), 52 + (ey - 52) * t))
        d.line([(round(px), round(py)) for px, py in pts], fill=P["ink"], width=4)
        d.line([(round(ex) - 3, round(ey)), (round(ex) + 2, round(ey) + 2)], fill=P["cu4"], width=2)   # gołe druty
    for x in (452, 516, 530):                                               # kable w korytku
        d.line([(x, 50), (x + rnd.randint(-6, 6), 50 + rnd.randint(12, 30))], fill=P["ink"], width=3)


def smoke_fade(down):
    """Gęstość dymu w pikselach gry (120x320): gęsto pod stropem i przy kablach, rzadziej nisko
    i w środku plamy lampy."""
    y, x = np.mgrid[0:120, 0:320].astype(np.float32)
    roof = np.clip(1.2 - y / 95, 0, 1)
    burn = np.exp(-(((x - 262) / 40) ** 2 + ((y - 28) / 26) ** 2))
    hole = 1 - 0.3 * np.exp(-(((x - 150) / 60) ** 2 + ((y - 72) / 26) ** 2))
    lx, ky = LEVER[0], knob_y(down)                                         # gałka dźwigni widoczna
    hole = hole * (1 - 0.9 * np.exp(-(((x - lx / 2) / 12) ** 2 + ((y - ky / 2) / 10) ** 2)))
    return np.clip((0.75 * roof + 0.6 * burn + 0.25) * hole, 0, 1)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    b = BOX
    mine.shell(d, b, roof="g2", wall_l="g3", wall_r="g3", floor="g2", end="g3", kmax=4)
    # lewa ściana: szafy z bezpiecznikami w perspektywie
    for k0, k1 in ((1.05, 1.35), (1.4, 1.8)):
        poly(d, b.quad(0, 0.2, 0, 1, k0, k1), "g3")
        poly(d, b.quad(0, 0.24, 0, 0.82, k0 + 0.03, k1 - 0.03), "g3", "g2")
    fuse_cabinet(d, 156, 204, 50, 172, False, 1)
    fuse_cabinet(d, 210, 254, 50, 172, True, 2)
    panel(d, v["dol"])
    switch(d, v["wylaczony"])
    cables(d)
    rnd = random.Random(5)
    for _ in range(14):                                                     # okruchy izolacji na podłodze
        x, y = rnd.uniform(160, 520), rnd.uniform(176, 236)
        d.ellipse([x - 3, y - 1, x + 3, y + 1], fill=P["g1"])
    mine.smoke(d, 0, 0, 640, 240, seed=31, density=0.6, mats=("g2", "g5"), cell=(46, 12), fade=smoke_fade(v["dol"]))
    for i, (x, y) in enumerate(SPARK):                                      # iskry i lampki przebijają dym
        mine.sparks(d, x, y, seed=20 + i, n=8, spread=16)
    if not v["wylaczony"]:
        lamps(d, False)
    return img


def light(h, w, v):
    L = mine.lamp(h, w, 158, 62, 135, 70, power=0.36, halo=0.08)            # lampa: dym skraca zasięg
    L = L * (0.6 + 0.4 * mine.nearness(h, w, 160, 50))
    L += mine.lamp(h, w, 165, 34, 160, 46, power=0.16, halo=0.06)           # światło rozproszone w dymie
    for x, y in SPARK:
        L += mine.glow(h, w, x / 2, y / 2, 9, 0.35)
    if not v["wylaczony"]:
        x0, x1, _, y1 = SWITCH
        L += mine.glow(h, w, (x0 + x1) / 4, (y1 - 9) / 2, 6, 0.15)
    return L


def post(a, v):
    """Tabliczka „GNIAZDO” nad wyłącznikiem."""
    from sprites import TABLICZKA_GNIAZDO, TABLICZKA_GNIAZDO_PAL, shade, stamp
    x0, x1, y0, _ = SWITCH
    rows = TABLICZKA_GNIAZDO
    stamp(a, rows, shade(TABLICZKA_GNIAZDO_PAL, 0.3), (x0 + x1) // 4 - len(rows[0]) // 2, y0 // 2 - len(rows) - 1)
