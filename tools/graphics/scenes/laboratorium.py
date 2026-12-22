"""Lokacja laboratorium: laboratorium Pracowni nr 7, w świetle jarzeniówek (zalane: w czerwonym
świetle awaryjnym).

Kamera stoi wysoko przy wejściu i patrzy w głąb. Pod obiema ścianami szafy z elektroniką: szpule
taśm, rzędy lampek, kratki wentylatorów. Na lewej ścianie, w głębi, drzwi do archiwum, na prawej
zadymiony chodnik do rozdzielni. Tylna ściana: po lewej ściana komory z blachy na żebrach,
w niej stalowe drzwi bez klamki z czerwoną lampką nad nimi; w środku łukowe przejście do gniazda,
do którego po podłodze biegną grube kable; po prawej przeszklona ścianka, a za szybą ciężkie
drzwi awaryjne z kołem i zielona tabliczka „SZYB DRABINOWY” (sprite). Na środku, trochę w prawo,
biurko z terminalem o zielonym ekranie (sprite).

Warianty:
- laboratorium: komora zamknięta, czerwona lampka nad nią świeci, na ekranie tekst;
- laboratorium_komora: drzwi komory otwarte (w środku żarówka), lampka zgasła;
- laboratorium_wolny: wszystkie lampki zielone, drzwi awaryjne otwarte (drabina w szybie),
  gniazdo w przejściu świeci fioletem, na ekranie przewijają się numery;
- laboratorium_zalane, laboratorium_zalane_komora: jarzeniówki zgasły, świecą czerwone lampy
  awaryjne, z przejścia do gniazda wylewa się woda, ekran miga; komora zamknięta albo otwarta.
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw

import mine
from mine import Box, poly, rect
from palette import P

W, H = 640, 240
VARIANTS = {
    "laboratorium": {"pora": "jarzeniowki", "komora": False, "stan": "zwykly"},
    "laboratorium_komora": {"pora": "jarzeniowki", "komora": True, "stan": "zwykly"},
    "laboratorium_wolny": {"pora": "jarzeniowki", "komora": True, "stan": "wolny"},
    "laboratorium_zalane": {"pora": "awaryjne", "komora": False, "stan": "zalane"},
    "laboratorium_zalane_komora": {"pora": "awaryjne", "komora": True, "stan": "zalane"},
}
BOX = Box(320, 66, 152, 28, 488, 150)
KOMORA = (152, 250)                           # ściana komory na tylnej ścianie: x, x
KDOOR = (172, 226, 72)                        # drzwi komory: x, x, góra
GN = (258, 306, 90)                           # przejście do gniazda: x, x, szczyt łuku
GLASS = (340, 484, 36)                        # przeszklona ścianka: x, x, góra
EDOOR = (380, 444, 82)                        # drzwi awaryjne za szybą: x, x, góra
DESK = (0.40, 0.70, 1.62, 1.90, 0.731)        # biurko: u, u, k tył, k przód, v blatu
MON = (0.555, 1.72, 52, 42)                   # monitor: u środka, k frontu, szerokość, wysokość (640x240)
EMERG = [(0, 0.1, 1.3), (0.5, 0.04, 1.0), (1, 0.1, 1.3)]   # lampy awaryjne: u, v, k


def arch(x0, x1, top, bottom, spring=0.6):
    """Zarys łukowego otworu: pionowe boki, łuk od wysokości spring (ułamek od dołu do szczytu)."""
    ys = bottom - (bottom - top) * spring
    pts = [(x0, bottom), (x0, ys)]
    for i in range(1, 10):
        t = i / 10
        pts.append((x0 + (x1 - x0) * t, ys - (ys - top) * math.sin(math.pi * t)))
    return pts + [(x1, ys), (x1, bottom)]


def cabinets(d, b, right, k_edges, lamps, seed):
    """Szafy z elektroniką pod ścianą: front równoległy do ściany, u góry wnęka ze szpulami taśm,
    pod nią rzędy lampek (kolory z lamps), na dole kratka wentylatora."""
    uf = 0.93 if right else 0.07
    rnd = random.Random(seed)
    for k0, k1 in zip(k_edges[:-1], k_edges[1:]):
        f = lambda s, v, k0=k0, k1=k1: b.pt(uf, v, k0 + (k1 - k0) * s)  # noqa: E731
        poly(d, [f(0, 0.22), f(1, 0.22), f(1, 1), f(0, 1)], "g4")
        poly(d, [f(0.08, 0.27), f(0.92, 0.27), f(0.92, 0.5), f(0.08, 0.5)], "g1")
        for sc in (0.3, 0.7):                                               # szpule taśm
            pts = [f(sc + 0.16 * math.cos(t), 0.385 + 0.075 * math.sin(t)) for t in
                   [i * math.pi / 8 for i in range(16)]]
            poly(d, pts, "g5")
            hub = [f(sc + 0.05 * math.cos(t), 0.385 + 0.022 * math.sin(t)) for t in
                   [i * math.pi / 4 for i in range(8)]]
            poly(d, hub, "g2", None)
        for row in range(3):                                                # lampki
            v = 0.56 + row * 0.045
            for i in range(5):
                s = 0.14 + i * 0.16
                poly(d, [f(s, v), f(s + 0.07, v), f(s + 0.07, v + 0.022), f(s, v + 0.022)],
                     lamps(rnd), None)
        poly(d, [f(0.12, 0.74), f(0.88, 0.74), f(0.88, 0.92), f(0.12, 0.92)], "g3")
        for j in range(5):                                                  # kratka
            v = 0.76 + j * 0.033
            a, c = f(0.16, v), f(0.84, v)
            d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g1"], width=1)


def komora(d, b, opened, lamp_on):
    """Ściana komory z blachy na żebrach i stalowe drzwi bez klamki; otwarte: w środku żarówka
    w kratce, kant pryczy i koc."""
    x0, x1 = KOMORA
    rect(d, x0, b.t, x1, b.b, "g3")
    for x in range(x0 + 12, x1, 22):                                        # żebra
        rect(d, x - 2, b.t, x + 2, b.b, "g4")
    d.line([(x0, 92), (x1, 92)], fill=P["g2"], width=1)
    dx0, dx1, top = KDOOR
    rect(d, dx0 - 4, top - 4, dx1 + 4, b.b, "g2")                           # futryna
    if opened:
        rect(d, dx0, top, dx1, b.b, "g3")                                   # ściana komory w głębi
        rect(d, dx0, b.b - 16, dx1, b.b, "g2", None)
        rect(d, dx0 + 4, b.b - 30, dx1 - 14, b.b - 20, "cu3")               # prycza i koc
        rect(d, dx0 + 4, b.b - 34, dx1 - 18, b.b - 29, "gr1", None)
        d.line([(dx0 + 6, b.b - 20), (dx0 + 6, b.b - 8)], fill=P["cu2"], width=2)
        cx = (dx0 + dx1) // 2 + 8                                           # żarówka w kratce
        rect(d, cx - 5, top + 6, cx + 5, top + 16, "och3")
        for x in (cx - 2, cx + 2):
            d.line([(x, top + 6), (x, top + 16)], fill=P["g1"])
        poly(d, [(dx0, top), (dx0 - 12, top - 6), (dx0 - 12, b.b + 8), (dx0, b.b)], "g4")  # skrzydło
    else:
        rect(d, dx0, top, dx1, b.b, "g4")
        rect(d, dx0 + 4, top + 4, dx1 - 4, b.b - 4, "g4", "g3")
        for y in range(top + 8, b.b - 4, 10):                               # nity
            for x in (dx0 + 3, dx1 - 4):
                d.rectangle([x, y, x + 1, y + 1], fill=P["g5"])
    cx = (dx0 + dx1) // 2                                                   # lampka nad drzwiami
    rect(d, cx - 6, top - 15, cx + 6, top - 8, "al" if lamp_on else "red1")


def gniazdo_way(d, b, stan):
    """Łukowe przejście do gniazda: ciemność, w wolnym fiolet rudy, w zalanym woda."""
    x0, x1, top = GN
    poly(d, arch(x0, x1, top, b.b), "ink")
    poly(d, [(x0 + 10, b.b - 14), (x1 - 10, b.b - 14), (x1, b.b), (x0, b.b)], "g1", None)
    if stan == "wolny":
        cx, cy = (x0 + x1) // 2, top + 30
        d.ellipse([cx - 16, cy - 14, cx + 16, cy + 14], fill=P["vi2"])
        d.ellipse([cx - 10, cy - 9, cx + 10, cy + 9], fill=P["vig"])
        for i in range(6):
            a = i * math.pi / 3
            d.line([(cx, cy), (round(cx + 14 * math.cos(a)), round(cy + 12 * math.sin(a)))], fill=P["vi3"], width=2)
    if stan == "zalane":
        mine.water(d, [(x0, b.b - 16), (x1, b.b - 16), (x1, b.b), (x0, b.b)], seed=7, ripples=5)
        for y, xa, xb in ((b.b - 12, x0 + 10, x0 + 22), (b.b - 6, x1 - 24, x1 - 12)):
            d.line([(xa, y), (xb, y)], fill=P["al"], width=2)


def emergency(d, b, opened):
    """Przeszklona ścianka, za nią drzwi awaryjne z kołem; otwarte: drabina w szybie."""
    x0, x1, top = GLASS
    rect(d, x0, top, x1, b.b, "g2")                                         # przedsionek za szybą
    ex0, ex1, etop = EDOOR
    rect(d, ex0 - 5, etop - 5, ex1 + 5, b.b, "g1")
    if opened:
        rect(d, ex0, etop, ex1, b.b, "ink")
        for x in (ex0 + 14, ex1 - 14):                                      # drabina
            d.line([(x, etop), (x, b.b)], fill=P["g3"], width=3)
        for y in range(etop + 6, b.b, 9):
            d.line([(ex0 + 14, y), (ex1 - 14, y)], fill=P["g4"], width=2)
        poly(d, [(ex1, etop), (ex1 + 22, etop - 8), (ex1 + 22, b.b + 6), (ex1, b.b)], "g3")   # skrzydło
        d.line([(ex1 + 11, etop + 20), (ex1 + 11, etop + 46)], fill=P["g5"], width=2)
    else:
        rect(d, ex0, etop, ex1, b.b, "g3")
        cx, cy, r = (ex0 + ex1) // 2, etop + 32, 15
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=P["g5"], width=3)
        for i in range(4):
            a = i * math.pi / 4 + math.pi / 8
            d.line([(round(cx - r * math.cos(a)), round(cy - r * math.sin(a))),
                    (round(cx + r * math.cos(a)), round(cy + r * math.sin(a)))], fill=P["g4"], width=2)
        d.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=P["g5"], outline=P["ink"])
        for y in (etop + 6, b.b - 8):                                       # rygle
            rect(d, ex1 - 2, y, ex1 + 6, y + 5, "g4")
    # rama ścianki i szprosy, odblaski na szybie
    for xa, xb in ((x0, x0 + 5), (x1 - 5, x1), (x0 + 30, x0 + 33)):
        rect(d, xa, top, xb, b.b, "g2")
    rect(d, x0, top, x1, top + 5, "g2")
    rect(d, x0, b.b - 22, x1, b.b, "g2")
    for xa in (x0 + 10, x0 + 18, x1 - 30):
        d.line([(xa, b.b - 26), (xa + 14, top + 34)], fill=P["g5"], width=2)


def desk(d, b, stan):
    """Biurko z terminalem: blat, front z szufladą, monitor z obudową, klawiatura."""
    u0, u1, kb, kf, vt = DESK
    poly(d, [b.pt(u0, vt, kb), b.pt(u1, vt, kb), b.pt(u1, vt, kf), b.pt(u0, vt, kf)], "g3")
    poly(d, [b.pt(u0, vt, kf), b.pt(u1, vt, kf), b.pt(u1, 1, kf), b.pt(u0, 1, kf)], "g2")
    poly(d, [b.pt(u0 + 0.02, vt + 0.03, kf), b.pt(u0 + 0.12, vt + 0.03, kf), b.pt(u0 + 0.12, 1, kf),
             b.pt(u0 + 0.02, 1, kf)], "g3")                                  # szafka z szufladami
    for v in (vt + 0.1, vt + 0.18):
        a, c = b.pt(u0 + 0.05, v, kf), b.pt(u0 + 0.09, v, kf)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g5"], width=2)
    x0, y0, x1, y1 = monitor_box()
    poly(d, [(x0, y0), (x1, y0), (x1 - 8, y0 - 9), (x0 + 6, y0 - 9)], "g5")     # góra obudowy kineskopu
    poly(d, [(x0, y0), (x0 + 6, y0 - 9), (x0 + 6, y1 - 8), (x0, y1)], "g3")     # lewy bok
    rect(d, x0, y0, x1, y1, "g4")
    sx, sy = screen_box()
    rect(d, sx * 2 - 2, sy * 2 - 2, sx * 2 + 37, sy * 2 + 23, "g2", None)     # ramka ekranu
    rect(d, sx * 2, sy * 2, sx * 2 + 35, sy * 2 + 21, "ph1", None)          # ekran (sprite w post)
    d.line([(x1 - 12, y1 - 5), (x1 - 6, y1 - 5)], fill=P["ph2"], width=2)     # lampka zasilania
    u, km = MON[0], MON[1]
    k0, k1 = km + 0.05, km + 0.14                                           # klawiatura
    poly(d, [b.pt(u - 0.07, vt, k0), b.pt(u + 0.07, vt, k0), b.pt(u + 0.07, vt, k1), b.pt(u - 0.07, vt, k1)], "g4")
    for j in range(3):
        a, c = b.pt(u - 0.06, vt, k0 + 0.02 + j * 0.028), b.pt(u + 0.06, vt, k0 + 0.02 + j * 0.028)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g2"], width=1)


def monitor_box():
    """Front obudowy monitora w obrazie 640x240: x0, y0, x1, y1 (dół stoi na blacie)."""
    u, km, w, h = MON
    cx, y1 = BOX.pt(u, DESK[4], km)
    x0 = round(cx - w / 2) // 2 * 2
    y1 = round(y1) // 2 * 2
    return x0, y1 - h, x0 + w, y1


def screen_box():
    """Lewy górny róg ekranu (18x11) w pikselach gry (320x120)."""
    x0, y0, x1, y1 = monitor_box()
    return (x0 + x1) // 4 - 9, y0 // 2 + 4


def floor_cables(d, b):
    """Grube kable po podłodze: od szaf i od biurka do przejścia do gniazda."""
    x0, x1, _ = GN
    ends = [(x0 + 12, b.b - 1), (x0 + 20, b.b - 1), (x1 - 16, b.b - 1), (x1 - 9, b.b - 1)]
    starts = [b.pt(0.07, 1, 1.58), b.pt(0.07, 1, 1.86), b.pt(0.5, 1, 1.63), b.pt(0.93, 1, 1.5)]
    bends = [(0.55, 0.75), (0.5, 0.85), (0.2, 0.5), (0.6, 0.7)]
    for (sx, sy), (ex, ey), (fx, fy) in zip(starts, ends, bends):
        cx, cy = sx + (ex - sx) * fx, sy + (ey - sy) * (1 - fy)             # punkt kontrolny krzywej
        pts = []
        for i in range(17):
            t = i / 16
            pts.append((round((1 - t) ** 2 * sx + 2 * t * (1 - t) * cx + t * t * ex),
                        round((1 - t) ** 2 * sy + 2 * t * (1 - t) * cy + t * t * ey)))
        d.line(pts, fill=P["ink"], width=4)
        d.line([(p[0], p[1] - 1) for p in pts], fill=P["g1"], width=1)


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    b = BOX
    stan, zalane = v["stan"], v["stan"] == "zalane"
    mine.shell(d, b, roof="g4", wall_l="g4", wall_r="g4", floor="g2", end="g4", kmax=4)
    poly(d, b.quad(0, 0.85, 0, 1, 1, 4), "g3")                              # cokół
    poly(d, b.quad(1, 0.85, 1, 1, 1, 4), "g3")
    # podłoga: płyty
    for u in (0.2, 0.4, 0.6, 0.8):
        a, c = b.pt(u, 1, 1), b.pt(u, 1, 3)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g1"], width=1)
    for k in (1.18, 1.42, 1.74, 2.1):
        a, c = b.pt(0, 1, k), b.pt(1, 1, k)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g1"], width=1)
    # tylna ściana
    komora(d, b, v["komora"], lamp_on=not v["komora"])
    gniazdo_way(d, b, stan)
    emergency(d, b, stan == "wolny")
    rect(d, 262, 40, 302, 56, "g2")                                         # kratka wentylacji
    for y in range(43, 55, 3):
        d.line([(265, y), (299, y)], fill=P["g4"])
    # lewa ściana: drzwi do archiwum, szafy
    poly(d, b.quad(0, 0.3, 0, 1, 1.04, 1.28), "g2")
    poly(d, b.quad(0, 0.33, 0, 1, 1.06, 1.26), "teal1")
    x, y = b.pt(0, 0.66, 1.23)
    rect(d, x - 2, y - 1, x + 2, y + 2, "g5")
    poly(d, b.quad(0, 0.4, 0, 0.46, 1.1, 1.2), "white")                     # kartka na drzwiach
    # prawa ściana: zadymiony chodnik do rozdzielni
    poly(d, b.quad(1, 0.36, 1, 1, 1.04, 1.3), "ink")
    if zalane:
        lamps = lambda r: "al" if r.random() < 0.25 else "g1"  # noqa: E731
    elif stan == "wolny":
        lamps = lambda r: "ph2"  # noqa: E731
    else:
        lamps = lambda r: r.choice(("ph2", "ph2", "al", "och3", "g2"))  # noqa: E731
    floor_cables(d, b)
    cabinets(d, b, False, [1.32, 1.52, 1.74, 2.0], lamps, seed=1)
    cabinets(d, b, True, [1.36, 1.56, 1.78, 2.0], lamps, seed=2)
    if zalane:                                                              # woda wylewa się na podłogę
        x0, x1, _ = GN
        pts = [(x0 - 4, b.b), (x1 + 4, b.b), b.pt(0.48, 1, 1.12), b.pt(0.36, 1, 1.4), b.pt(0.16, 1, 1.46),
               b.pt(0.08, 1, 1.3), b.pt(0.22, 1, 1.08)]
        mine.water(d, pts, seed=8, ripples=10)
        rnd = random.Random(9)                                              # odblaski czerwonych lamp
        for _ in range(9):
            x, y = b.pt(rnd.uniform(0.16, 0.4), 1, rnd.uniform(1.08, 1.36))
            d.line([(round(x), round(y)), (round(x + rnd.uniform(6, 16)), round(y))], fill=P["al"], width=2)
    desk(d, b, stan)
    # jarzeniówki pod stropem i lampy awaryjne
    for u in (0.28, 0.72):
        for k0 in (1.04, 1.3):
            a, c = b.pt(u, 0.012, k0), b.pt(u, 0.012, k0 * 1.18)
            d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g2"], width=max(3, round(k0 * 3)))
            d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["g4" if zalane else "tube"],
                   width=max(1, round(k0 * 1.6)))
    for u, vv, k in EMERG:
        x, y = b.pt(u, vv, k)
        rect(d, x - 5, y - 3, x + 5, y + 3, "al" if zalane else "red1")
    # dym z chodnika do rozdzielni
    mine.smoke(d, 400, 0, 640, 150, seed=3, density=0.62, mats=("g3", "g4"), cell=18, fade=smoke_fade())
    return img


def smoke_fade():
    """Gęstość dymu (piksele gry, 120x75 od x=400): najgęściej u wylotu chodnika do rozdzielni,
    dalej smuga pod stropem, która rzednie ku środkowi."""
    y, x = np.mgrid[0:75, 0:120].astype(np.float32)
    mouth = np.exp(-(((x - 58) / 22) ** 2 + ((y - 38) / 26) ** 2))
    roof = np.exp(-((y - 6) / 14) ** 2) * np.clip((x - 5) / 60, 0, 1)
    return np.clip(mouth + 0.7 * roof, 0, 1)


def light(h, w, v):
    b = BOX
    if v["stan"] != "zalane":
        # Jarzeniówki: jasno i równo, ciemniej w kątach, w przejściach i za szybą.
        L = -0.1 * (1 - mine.lamp(h, w, 160, 52, 190, 100, power=1.0, halo=0.0))
        L -= 0.25 * mine.glow(h, w, (GN[0] + GN[1]) / 4, 62, 10, 1.0)
        x, y = b.pt(1, 0.7, 1.17)
        L -= 0.3 * mine.glow(h, w, x / 2, y / 2, 12, 1.0)
        if v["stan"] == "wolny":
            L += mine.glow(h, w, (GN[0] + GN[1]) / 4, 60, 14, 0.25)
        return L
    # Światło awaryjne: plamy przy czerwonych lampach, słaba poświata ekranu i żarówki komory.
    L = np.full((h, w), 0.05, np.float32)
    for u, vv, k in EMERG:
        x, y = b.pt(u, vv, k)
        L += mine.lamp(h, w, x / 2, y / 2 + 14, 70, 50, power=0.26, halo=0.05)
    sx, sy = screen_box()
    L += mine.glow(h, w, sx + 9, sy + 6, 16, 0.2)
    L += mine.lamp(h, w, 100, 84, 50, 12, power=0.2, halo=0.0)              # odblask na wodzie
    if v["komora"]:
        L += mine.glow(h, w, (KDOOR[0] + KDOOR[1]) / 4 + 4, (KDOOR[2] + 12) / 2, 14, 0.3)
    return L


def post(a, v):
    """Ekran terminala i tabliczka nad drzwiami awaryjnymi."""
    from sprites import (EKRAN_MIGA, EKRAN_NUMERY, EKRAN_PAL, EKRAN_TEKST, TABLICZKA_SZYBU,
                         TABLICZKA_SZYBU_PAL, shade, stamp)
    screen = {"zwykly": EKRAN_TEKST, "wolny": EKRAN_NUMERY, "zalane": EKRAN_MIGA}[v["stan"]]
    sx, sy = screen_box()
    stamp(a, screen, EKRAN_PAL, sx, sy)
    if v["stan"] == "zalane":
        pal = shade(TABLICZKA_SZYBU_PAL, 0.55, tint="#2a0408")
    else:
        pal = shade(TABLICZKA_SZYBU_PAL, 0.12)
    rows = TABLICZKA_SZYBU
    stamp(a, rows, pal, (EDOOR[0] + EDOOR[1]) // 4 - len(rows[0]) // 2, 23)
