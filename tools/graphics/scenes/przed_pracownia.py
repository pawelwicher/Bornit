"""Lokacja przed_pracownia: koniec chodnika przy kolumnie 44, w świetle lampy.

Po lewej przednia ściana kolumny 44 z numerem farbą, a pod nim kółko z napisem „P7”. Na wprost
chodnik zamyka betonowa tama ze stalowymi drzwiami bez klamki, na zawiasach grubych jak ręka,
z emaliowaną tabliczką „PRACOWNIA NR 7 / WSTĘP WZBRONIONY” (sprite). Na prawo od drzwi zamek
szyfrowy: skrzynka z ośmioma pokrętłami, a pod nią rysy wydrapane gwoździem (nieczytelne). Nad
drzwiami w tamę wchodzą grube kable.

Warianty: drzwi zamknięte; uchylone (w szparze zimne światło jarzeniówek z laboratorium).
"""
import math
import random

from PIL import Image, ImageDraw

import mine
from mine import Cam
from palette import P

W, H = 640, 240
VARIANTS = {
    "przed_pracownia": {"pora": "lampa", "otwarte": False},
    "przed_pracownia_otwarte": {"pora": "lampa", "otwarte": True},
}
CAM = Cam(320, 112, 300, 1.6)
ROOF = 3.6
P44 = (-8.0, -1.4, 3.0, 12.0)                 # kolumna 44: X, X, Z przodu, Z tyłu
PR = (2.8, 9.0, 3.0, 12.0)                    # kolumna po prawej (tylko skrawek w kadrze)
WALL_Z = 5.5                                  # tama na końcu chodnika
DOOR = (-0.7, 1.3, 2.2)                       # drzwi: X lewy (zawiasy), X prawy, wysokość
OPEN = math.radians(30)                       # o ile uchylone (do środka, na pchnięcie)
LOCK = (1.6, 2.5, 1.05, 1.5)                  # zamek szyfrowy: X, X, Y dół, Y góra


def door_pt(s, Y, opened):
    """Punkt na drzwiach: s od zawiasów (0) do krawędzi (1), Y wysokość; uchylone obracają się
    na zawiasach w głąb laboratorium."""
    x0, x1, _ = DOOR
    a = OPEN if opened else 0.0
    return CAM.pr(x0 + (x1 - x0) * s * math.cos(a), Y, WALL_Z + (x1 - x0) * s * math.sin(a))


def bulkhead(d):
    """Betonowa tama: deskowanie (poziome spoiny), zacieki rdzy pod zawiasami, kable nad drzwiami."""
    c = CAM
    c.poly(d, [(-1.4, 0, WALL_Z), (2.8, 0, WALL_Z), (2.8, ROOF, WALL_Z), (-1.4, ROOF, WALL_Z)], "g2")
    for Y in (0.55, 1.1, 1.65, 2.2, 2.75, 3.3):
        c.line(d, (-1.4, Y, WALL_Z), (2.8, Y, WALL_Z), "g1")
    rnd = random.Random(44)
    fn = lambda s, v: c.pr(-1.4 + 4.2 * s, ROOF * (1 - v), WALL_Z)  # noqa: E731
    mine.wet_streaks(d, fn, 45, n=7, mat="g1")
    for X in (-0.85, -0.78):                                                # rdza pod zawiasami
        c.line(d, (X, 0.3, WALL_Z), (X + rnd.uniform(-0.03, 0.03), 0.05, WALL_Z), "cu2", 2)
    for i, X in enumerate((0.9, 1.05, 1.2)):                                # kable wchodzą w tamę
        c.line(d, (X, ROOF, WALL_Z - 1.6 + i * 0.1), (X, 2.75 + i * 0.05, WALL_Z), "ink", 4)
    c.poly(d, [(0.8, 2.62, WALL_Z), (1.3, 2.62, WALL_Z), (1.3, 2.95, WALL_Z), (0.8, 2.95, WALL_Z)], "g2")


def doorway(d):
    """Otwór drzwi: w środku jasne laboratorium (jarzeniówki), w głębi kant szafy."""
    x0, x1, hgt = DOOR
    c = CAM
    c.poly(d, [(x0, 0, WALL_Z), (x1, 0, WALL_Z), (x1, hgt, WALL_Z), (x0, hgt, WALL_Z)], "tube")
    c.poly(d, [(x1 - 0.5, 0, WALL_Z + 2.5), (x1, 0, WALL_Z + 2.5), (x1, 1.9, WALL_Z + 2.5),
               (x1 - 0.5, 1.9, WALL_Z + 2.5)], "g4", None)
    c.poly(d, [(x0, 0, WALL_Z), (x1, 0, WALL_Z), (x1, 0, WALL_Z + 3), (x0, 0, WALL_Z + 3)], "g4", None)


def door(d, opened):
    """Stalowe drzwi: rama, dwa żebra, nity na obwodzie, dwa grube zawiasy, bez klamki."""
    x0, x1, hgt = DOOR
    c = CAM
    # futryna z kątownika
    t = 0.12
    for a, b in (((x0 - t, 0), (x0, hgt + t)), ((x1, 0), (x1 + t, hgt + t)), ((x0 - t, hgt), (x1 + t, hgt + t))):
        c.poly(d, [(a[0], a[1], WALL_Z), (b[0], a[1], WALL_Z), (b[0], b[1], WALL_Z), (a[0], b[1], WALL_Z)], "g2")
    if opened:
        doorway(d)
    face = [door_pt(0, 0, opened), door_pt(1, 0, opened), door_pt(1, hgt, opened), door_pt(0, hgt, opened)]
    if opened:                                                              # krawędź skrzydła
        e0, e1 = door_pt(1, 0, opened), door_pt(1, hgt, opened)
        mine.poly(d, [e0, (e0[0] + 4, e0[1]), (e1[0] + 4, e1[1]), e1], "g2")
    mine.poly(d, face, "g4")
    for s0, s1 in ((0.04, 0.96),):
        mine.poly(d, [door_pt(s0, 0.08, opened), door_pt(s1, 0.08, opened), door_pt(s1, hgt - 0.08, opened),
                      door_pt(s0, hgt - 0.08, opened)], "g4", "g3")
    for Y in (0.6, 1.55):                                                   # żebra
        mine.poly(d, [door_pt(0.04, Y, opened), door_pt(0.96, Y, opened), door_pt(0.96, Y + 0.08, opened),
                      door_pt(0.04, Y + 0.08, opened)], "g3")
    for i in range(9):                                                      # nity
        for s, Y in ((0.06, 0.15 + i * 0.24), (0.94, 0.15 + i * 0.24)):
            x, y = door_pt(s, Y, opened)
            d.rectangle([x - 1, y - 1, x + 1, y + 1], fill=P["g5"])
    for Y in (0.35, 1.75):                                                  # zawiasy grube jak ręka
        a, b = c.pr(x0 - 0.1, Y, WALL_Z - 0.05), c.pr(x0 + 0.06, Y + 0.32, WALL_Z - 0.05)
        mine.rect(d, a[0], b[1], b[0], a[1], "g3")
        d.line([(round(a[0]) + 3, round(b[1]) + 2), (round(a[0]) + 3, round(a[1]) - 2)], fill=P["g5"], width=2)


def lock(d):
    """Zamek szyfrowy: skrzynka z dwoma rzędami po cztery pokrętła, pod nią rysy po gwoździu."""
    c = CAM
    xa, xb, ya, yb = LOCK
    c.poly(d, [(xa, ya, WALL_Z), (xb, ya, WALL_Z), (xb, yb, WALL_Z), (xa, yb, WALL_Z)], "g2")
    for row, Y in enumerate((yb - 0.14, ya + 0.12)):
        for i in range(4):
            X = xa + 0.16 + i * (xb - xa - 0.32) / 3
            x, y = c.pr(X, Y, WALL_Z)
            mine.rect(d, x - 4, y - 5, x + 4, y + 5, "g5")
            d.line([(round(x - 4), round(y)), (round(x + 4), round(y))], fill=P["g2"])
    rnd = random.Random(7)
    for i in range(6):                                                      # „Szczęść Boże od pierwszego kubła”
        Y = ya - 0.12 - 0.12 * (i // 3)
        X = xa + 0.02 + (i % 3) * 0.3
        a, b = c.pr(X, Y, WALL_Z), c.pr(X + rnd.uniform(0.18, 0.26), Y + rnd.uniform(-0.02, 0.02), WALL_Z)
        d.line([tuple(map(round, a)), tuple(map(round, b))], fill=P["g5"], width=1)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    c = CAM
    mine.hall_shell(d, c, ROOF)
    mine.roof_bolts(d, c, ROOF, (-0.4, 1.4), [1.6, 2.3, 3.4, 4.6])
    mine.block(d, c, *PR, ROOF, seed=46)
    mine.block(d, c, *P44, ROOF, seed=44)
    bulkhead(d)
    door(d, v["otwarte"])
    lock(d)
    # kable wzdłuż boku kolumny po prawej, pod stropem
    for i in range(3):
        c.line(d, (2.75, ROOF - 0.15 - i * 0.08, 2.0), (2.75, ROOF - 0.15 - i * 0.08, WALL_Z), "ink", 3)
    # numer kolumny i kółko z „P7” farbą na przedniej ścianie kolumny 44
    from sprites import P7_KOLKO
    px, py = c.pr(-2.35, 2.0, P44[2])
    mine.number(d, "44", px, py, cell=6)
    qx, qy = c.pr(-2.35, 1.3, P44[2])
    mine.paint(d, P7_KOLKO, qx - 13, qy - 11, cell=2, mat="red3")
    rnd = random.Random(4)
    for _ in range(26):                                                     # okruchy skały na spągu
        X, Z = rnd.uniform(-1.3, 2.7), rnd.uniform(1.6, WALL_Z - 0.2)
        x, y = c.pr(X, 0, Z)
        r = rnd.uniform(0.05, 0.16) * c.f / Z
        d.ellipse([x - r, y - r * 0.5, x + r, y + r * 0.5], fill=P[rnd.choice(("g3", "g1", "g4"))])
    return img


def light(h, w, v):
    L = mine.lamp(h, w, 150, 62, 175, 88, power=0.34, halo=0.1)
    L = L * (0.5 + 0.7 * mine.nearness(h, w, 175, 56))
    if v["otwarte"]:
        x0, _ = door_pt(1, 1.0, True)
        x1, _ = CAM.pr(DOOR[1], 1.0, WALL_Z)
        _, yf = CAM.pr(DOOR[1], 0, WALL_Z - 1.2)
        L += mine.lamp(h, w, (x0 + x1) / 4 + 4, yf / 2, 30, 9, power=0.24, halo=0.0)  # smuga na spągu
    return L


def post(a, v):
    """Tabliczka na drzwiach (na uchylonych przesunięta razem ze skrzydłem)."""
    from sprites import TABLICZKA_PRACOWNI, TABLICZKA_PRACOWNI_PAL, shade, stamp
    x, y = door_pt(0.5, 1.92, v["otwarte"])
    rows = TABLICZKA_PRACOWNI
    stamp(a, rows, shade(TABLICZKA_PRACOWNI_PAL, 0.18), round(x / 2) - len(rows[0]) // 2, round(y / 2))
