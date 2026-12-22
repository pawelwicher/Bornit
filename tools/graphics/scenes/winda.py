"""Lokacja winda: wnętrze klatki windy przed zjazdem, piątek 4 grudnia 1987, około 22:20.

Kamera stoi w długiej klatce i patrzy wzdłuż niej, ku kracie na drugim końcu. Ściany z siatki,
za nimi ciemny szyb i drewniane prowadnice. Podłoga z blachy ryflowanej, mokra. Pod stropem
żarówka w drucianym koszyku, z góry kapie woda. Przy kracie operator w kasku i gumowym płaszczu
trzyma rękę na lince sygnałowej, obok na ścianie skrzynka sygnalizatora.

Jedna grafika, w świetle żarówki i lampy górniczej.
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import Box, poly, rect
from palette import P
from sprites import OPERATOR, OPERATOR_PAL, shade, stamp

W, H = 640, 240
VARIANTS = {"winda": {"pora": "lampa"}}
BOX = Box(320, 98, 280, 58, 362, 134)        # przekrój klatki przy kracie na drugim końcu
BULB = (0.5, 0.02, 1.9)                       # żarówka: u, v, k
OPERATOR_AT = (0.8, 1.0, 1.12)                # stopy operatora: u, v, k


def mesh(d, b, u, k0, k1):
    """Siatka ściany bocznej: słupki co kawałek i gęste druty wzdłuż."""
    k = k0
    while k < k1:
        x0, y0 = b.pt(u, 0, k)
        x1, y1 = b.pt(u, 1, k)
        d.line([(round(x0), round(y0)), (round(x1), round(y1))], fill=P["g3"], width=max(1, round(k / 1.2)))
        k *= 1.18
    for i in range(1, 12):
        v = i / 12
        a, c = b.pt(u, v, k0), b.pt(u, v, k1)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g3"], width=1)
    for i in range(14):                                                     # druty ukośne (oczka siatki)
        ka = k0 * 1.12 ** i
        a, c = b.pt(u, 0, ka), b.pt(u, 1, ka * 1.25)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g2"], width=1)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    b = BOX
    rnd = random.Random(850)
    # Szyb za siatką: ciemność i drewniane prowadnice po obu stronach.
    poly(d, b.quad(0, 0, 0, 1, 1, 5), "g1")
    poly(d, b.quad(1, 0, 1, 1, 1, 5), "g1")
    for u in (0, 1):
        for k in (1.35, 2.3):
            xa, _ = b.pt(u, 0, k)
            xb, _ = b.pt(u, 0, k * 1.08)
            _, ya = b.pt(u, 0, k)
            _, yb = b.pt(u, 1, k)
            rect(d, min(xa, xb), ya - 40, max(xa, xb), yb + 40, "cu2", "ink")
    # Strop z blachy i podłoga z blachy ryflowanej.
    poly(d, b.quad(0, 0, 1, 0, 1, 5), "g2")
    for k in (1.3, 1.8, 2.6, 3.6):                                          # żebra stropu
        a, c = b.pt(0, 0, k), b.pt(1, 0, k)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g1"], width=max(1, round(k)))
    poly(d, b.quad(0, 1, 1, 1, 1, 5), "g3")
    for _ in range(260):                                                    # ryfle
        u, k = rnd.random(), 1 + rnd.random() ** 1.5 * 3.5
        x, y = b.pt(u, 1, k)
        s = k * 1.2
        d.line([(round(x - s), round(y + s * 0.3)), (round(x + s), round(y - s * 0.3))], fill=P["g4"], width=1)
    x, y = b.pt(0.4, 1, 2.2)                                                # kałuża pod kapiącą wodą
    d.ellipse([x - 40, y - 5, x + 40, y + 5], fill=P["navy"])
    # Siatki ścian bocznych.
    mesh(d, b, 0, 1, 5)
    mesh(d, b, 1, 1, 5)
    # Krata na drugim końcu: odsunięta, za nią podest z jaśniejszą podłogą.
    poly(d, [b.pt(0, 0, 1), b.pt(1, 0, 1), b.pt(1, 1, 1), b.pt(0, 1, 1)], "g2")
    poly(d, [b.pt(0, 0.62, 1), b.pt(1, 0.62, 1), b.pt(1, 1, 1), b.pt(0, 1, 1)], "g3")
    x0, y0 = b.pt(0.0, 0, 1)
    x1, y1 = b.pt(0.22, 1, 1)
    for x in range(round(x0), round(x1), 3):                                # złożona krata po lewej
        d.line([(x, round(y0)), (x, round(y1))], fill=P["g4"], width=1)
    d.line([(round(x0), round(y0) + 4), (round(x1), round(y0) + 4)], fill=P["g4"], width=2)
    # Sygnalizator na prawej ścianie przy kracie: skrzynka z dzwonkiem i czerwonym przyciskiem.
    x, y = b.pt(1, 0.42, 1.2)
    rect(d, x - 12, y - 10, x - 1, y + 10, "g4")
    rect(d, x - 10, y - 8, x - 3, y - 2, "g1", None)
    d.ellipse([x - 9, y + 2, x - 4, y + 7], fill=P["red3"], outline=P["ink"])
    # Linka sygnałowa ze stropu do ręki operatora.
    ox, oy = b.pt(*OPERATOR_AT)
    hx, hy = ox + 10, oy - 52
    tx, ty = b.pt(0.92, 0, 1.12)
    d.line([(round(tx), round(ty)), (round(hx), round(hy))], fill=P["cu4"], width=1)
    # Żarówka w drucianym koszyku pod stropem i kapiąca woda.
    bx, by = b.pt(*BULB)
    d.line([(round(bx), round(by) - 30), (round(bx), round(by))], fill=P["ink"], width=1)
    d.ellipse([bx - 6, by, bx + 6, by + 12], fill=P["och3"], outline=P["cu5"])
    for dx in (-6, 0, 6):
        d.line([(round(bx + dx), round(by)), (round(bx + dx * 0.6), round(by + 13))], fill=P["g1"], width=1)
    d.line([(round(bx - 7), round(by + 6)), (round(bx + 7), round(by + 6))], fill=P["g1"], width=1)
    for _ in range(9):
        x = rnd.uniform(240, 420)
        y = rnd.uniform(30, 200)
        d.line([(round(x), round(y)), (round(x), round(y + rnd.uniform(4, 9)))], fill=P["blue3"], width=1)
    return img


def light(h, w, v):
    """Żarówka w klatce, słabsza plama lampy górniczej i jaśniejszy podest za kratą."""
    b = BOX
    bx, by = b.pt(*BULB)
    L = mine.glow(h, w, bx / 2, by / 2 + 3, 34, 0.42)
    L += mine.glow(h, w, bx / 2, by / 2 + 3, 9, 0.3)
    L += mine.lamp(h, w, 160, 62, 120, 70, power=0.18, halo=0.05)
    x0, y0 = b.pt(0, 0, 1)
    x1, y1 = b.pt(1, 1, 1)
    L += mine.glow(h, w, (x0 + x1) / 4, (y0 + y1) / 4, 22, 0.16)
    return L


def post(a, v):
    """Operator przy kracie, z ręką na lince sygnałowej."""
    ox, oy = BOX.pt(*OPERATOR_AT)
    stamp(a, OPERATOR, shade(OPERATOR_PAL, 0.2), round(ox / 2) - 6, round(oy / 2) - len(OPERATOR) + 1)
