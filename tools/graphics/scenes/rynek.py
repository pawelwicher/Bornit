"""Lokacja rynek: Rynek w Lubinie, listopad i grudzień 1987.

Kamera stoi na płycie rynku i patrzy na ratusz (biały, czerwony dach z lukarnami, wieża
zegarowa z ciemnym hełmem). Po lewej pierzeja kamienic ucieka w głąb, po prawej bliska
kamienica ze sklepem mięsnym i kolejką, a na jej rogu pomarańczowa budka telefoniczna.

Warianty: rynek (sobota przed południem), rynek_wieczor (od 16:00: latarnie, okna, zegar
świecą, ludzie z siatkami, bez kolejki) i rynek_barborka (piątek 4 grudnia: flagi na ratuszu
i kamienicy). Postacie i szyld to sprite'y (sprites.py), stawiane w post().

Ten sam rynek o świcie rysuje epilog (scenes/rynek_swit.py) przez parametry: pora "swit" albo
"swit_snieg", okna (ile okien świeci), budka_swiatlo (lampka w dzwoniącej budce), snieg (śnieg na
dachach i płycie, szron na szybach budki) i slady (ile śladów stóp prowadzi przez śnieg do kamery).
"""
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P
from sprites import FLAGA, FLAGA_PAL, FLAGA_PION, MIESO, MIESO_PAL, PEOPLE, PEOPLE_FAR, PEOPLE_PALS, shade, stamp

W, H = 640, 240
VX, VY, F, EYE = 320, 150, 330, 1.6
VARIANTS = {"rynek": {}, "rynek_wieczor": {"pora": "wieczor"}, "rynek_barborka": {"flagi": True}}

RZ, RX0, RX1, RH = 66, -25.0, -5.0, 9.0      # ratusz: fasada na głębokości RZ, szerokość, wysokość ścian
TOWER = (-16.6, -13.4)                       # wieża: od x do x
NEAR_Z, NEAR_X0 = 24.0, 5.0                  # bliska kamienica ze sklepem mięsnym (prawa strona)
SHOP = (7.0, 12.0)                           # witryna i drzwi mięsnego
BUDKA = (2.4, 3.4, 15.0)                     # budka telefoniczna: x0, x1, z
LEFT_X = -27.0                               # lewa pierzeja
LAMPS = ((-6.5, 17.0), (-13.0, 34.0), (0.5, 46.0))
DAWN = ("swit", "swit_snieg")


def lamps_on(v):
    """Latarnie i tarcza zegara świecą wieczorem i o świcie."""
    return v.get("pora") == "wieczor" or v.get("pora") in DAWN


def lerp3(a, b, t):
    return tuple(p + (q - p) * t for p, q in zip(a, b))


def snow_cap(d, bottom, top, t=0.14, fill="white"):
    """Śnieg na połaci dachu: dolna krawędź (dwa punkty 3D) podniesiona o t w stronę górnej."""
    (b1, b2), (t2, t1) = bottom, top
    poly(d, [pr(*lerp3(b1, t1, t)), pr(*lerp3(b2, t2, t)), pr(*t2), pr(*t1)], fill)


def pr(X, Y, Z):
    return (VX + F * X / Z, VY + F * (EYE - Y) / Z)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def line3(d, a, b, color, width=1):
    d.line([tuple(round(v) for v in pr(*a)), tuple(round(v) for v in pr(*b))], fill=P[color], width=width)


def front(d, x0, x1, y0, y1, z, fill, outline="ink"):
    """Prostokąt w płaszczyźnie z = const (fasada zwrócona do kamery)."""
    poly(d, [pr(x0, y0, z), pr(x1, y0, z), pr(x1, y1, z), pr(x0, y1, z)], fill, outline)


def side(d, X, y0, y1, z0, z1, fill, outline="ink"):
    """Prostokąt w płaszczyźnie X = const (ściana uciekająca w głąb)."""
    poly(d, [pr(X, y0, z0), pr(X, y1, z0), pr(X, y1, z1), pr(X, y0, z1)], fill, outline)


def sky(d, v):
    d.rectangle([0, 0, W, VY], fill=P["sky"])
    if v.get("snieg"):
        return
    if v.get("pora") == "swit":
        for cx, cy, rx in ((90, 30, 140), (390, 16, 190), (610, 42, 80), (250, 48, 70)):
            d.ellipse([cx - rx, cy - 4, cx + rx, cy + 4], fill=P["g3"])
        return
    if v.get("pora") == "wieczor":
        for cx, cy, rx in ((140, 30, 150), (470, 18, 130)):
            d.ellipse([cx - rx, cy - 6, cx + rx, cy + 7], fill=P["g2"])
        return
    for cx, cy, rx in ((110, 20, 90), (300, 10, 70), (470, 30, 90), (610, 14, 60)):
        d.ellipse([cx - rx, cy - 12, cx + rx, cy + 14], fill=P["g5"])
        d.ellipse([cx - rx // 2, cy - 20, cx + rx // 2, cy + 6], fill=P["white"])
        d.line([(cx - rx + 10, cy + 13), (cx + rx - 10, cy + 13)], fill=P["g4"])


def windows_front(d, x0, x1, z, floors, lit, rnd, y_base=3.2, wall="g4"):
    """Okna kamienicy od frontu: piętra co 3,2 m, okna co 2,2 m, gzyms między piętrami."""
    for f in range(floors):
        y = y_base + f * 3.2
        line3(d, (x0, y - 0.25, z), (x1, y - 0.25, z), "g3")
        x = x0 + 0.9
        while x + 1.1 < x1:
            col = "och3" if rnd.random() < lit else ("g1" if rnd.random() < 0.6 else "g2")
            front(d, x, x + 1.1, y + 0.5, y + 2.3, z, col)
            line3(d, (x, y + 0.45, z), (x + 1.1, y + 0.45, z), "g5")      # parapet
            x += 2.2


def windows_side(d, X, z0, z1, floors, lit, rnd, y_base=3.2):
    """Okna na ścianie X = const: te same piętra, okna co 2,2 m w głąb."""
    for f in range(floors):
        y = y_base + f * 3.2
        z = z0 + 0.9
        while z + 1.1 < z1:
            col = "och3" if rnd.random() < lit else ("g1" if rnd.random() < 0.6 else "g2")
            side(d, X, y + 0.5, y + 2.3, z, z + 1.1, col)
            z += 2.2


def left_frontage(d, lit, rnd, snow=False):
    """Lewa pierzeja: kamienice różnej wysokości i koloru, od bliskiej do ratusza."""
    z = 14.0
    for wdt, floors, wall, roof in ((9, 3, "och1", "red1"), (8, 4, "g4", "cu2"), (10, 3, "cu4", "red1"),
                                    (7, 4, "g5", "cu2"), (9, 3, "och2", "red1"), (8, 3, "g4", "cu2"),
                                    (10, 4, "cu3", "red1"), (9, 3, "g5", "cu2")):
        top = 1.2 + floors * 3.2 + 0.6
        side(d, LEFT_X, 0, top, z, z + wdt, wall)
        side(d, LEFT_X, top, top + 0.4, z, z + wdt, "g5")                # gzyms koronujący
        poly(d, [pr(LEFT_X, top + 0.4, z), pr(LEFT_X - 1.5, top + 1.9, z), pr(LEFT_X - 1.5, top + 1.9, z + wdt),
                 pr(LEFT_X, top + 0.4, z + wdt)], "white" if snow else roof)  # dolna część dachu
        if z < 40:
            side(d, LEFT_X, 0, 1.0, z, z + wdt, "g3", None)                  # brudny cokół
            gate = z + wdt / 2 - 0.9
            side(d, LEFT_X, 0, 2.8, gate, gate + 1.8, "cu1")                # brama
        windows_side(d, LEFT_X, z, z + wdt, floors, lit, rnd, 1.6)
        z += wdt
        if z > 66:
            break


def far_row(d, lit, rnd, snow=False):
    """Kamienice po drugiej stronie rynku, za ratuszem."""
    x = -40.0
    for wdt, floors, wall in ((11, 3, "g5"), (9, 4, "och1"), (12, 3, "g4"), (10, 4, "cu4"), (11, 3, "g5"),
                              (9, 3, "g4"), (12, 4, "och2"), (10, 3, "g5")):
        top = 1.2 + floors * 3.2 + 0.6
        front(d, x, x + wdt, 0, top, 96, wall)
        poly(d, [pr(x, top, 96), pr(x + wdt, top, 96), pr(x + wdt - 1, top + 2.5, 98), pr(x + 1, top + 2.5, 98)],
             "g5" if snow else "red1")
        windows_front(d, x, x + wdt, 96, floors, lit, rnd, 1.6)
        x += wdt


def ratusz(d, v):
    """Ratusz: białe ściany, czerwony dach czterospadowy z lukarnami, ryzalit z trójkątnym
    szczytem, wieża zegarowa z ciemnym hełmem."""
    evening = v.get("pora") == "wieczor"
    snow = v.get("snieg")
    z, x0, x1, h = RZ, RX0, RX1, RH
    # Dach: połać frontowa i boczna (prawa widoczna, bo ratusz stoi na lewo od kamery).
    ridge = h + 6.5
    poly(d, [pr(x0, h, z), pr(x1, h, z), pr(x1 - 4.5, ridge, z + 4.5), pr(x0 + 4.5, ridge, z + 4.5)], "red2")
    poly(d, [pr(x1, h, z), pr(x1, h, z + 12), pr(x1 - 4.5, ridge, z + 7.5), pr(x1 - 4.5, ridge, z + 4.5)], "red1")
    if snow:                                                                 # śnieg, spod niego okap
        snow_cap(d, ((x0, h, z), (x1, h, z)), ((x1 - 4.5, ridge, z + 4.5), (x0 + 4.5, ridge, z + 4.5)))
        snow_cap(d, ((x1, h, z), (x1, h, z + 12)), ((x1 - 4.5, ridge, z + 7.5), (x1 - 4.5, ridge, z + 4.5)), fill="g5")
    for t in () if snow else (0.25, 0.5, 0.75):                              # rzędy dachówek
        yy = h + (ridge - h) * t
        zz = z + 4.5 * t
        line3(d, (x0 + 4.5 * t, yy, zz), (x1 - 4.5 * t, yy, zz), "red1")
    # Lukarny: dolny rząd pięć, górny trzy.
    for row_t, xs in ((0.3, (-22.5, -19.5, -10.5, -7.5)), (0.62, (-20.5, -9.5))):
        yy = h + (ridge - h) * row_t
        zz = z + 4.5 * row_t
        for xx in xs:
            front(d, xx - 0.6, xx + 0.6, yy, yy + 1.3, zz, "white")
            front(d, xx - 0.35, xx + 0.35, yy + 0.2, yy + 1.0, zz, "och3" if evening else "g1", None)
            poly(d, [pr(xx - 0.8, yy + 1.3, zz), pr(xx + 0.8, yy + 1.3, zz), pr(xx, yy + 2.0, zz)],
                 "white" if snow else "red2")
    # Ściany.
    front(d, x0, x1, 0, h, z, "white")
    side(d, x1, 0, h, z, z + 12, "g5")
    line3(d, (x0, h - 0.3, z), (x1, h - 0.3, z), "g4", 2)                    # gzyms pod dachem
    line3(d, (x0, 3.6, z), (x1, 3.6, z), "g5")                               # gzyms nad parterem
    # Ryzalit ze szczytem (środek fasady).
    rx0, rx1 = -18.2, -11.8
    front(d, rx0, rx1, 0, h + 0.8, z - 0.6, "white")
    poly(d, [pr(rx0 - 0.3, h + 0.8, z - 0.6), pr(rx1 + 0.3, h + 0.8, z - 0.6), pr((rx0 + rx1) / 2, h + 4.2, z - 0.6)], "white")
    poly(d, [pr(rx0 + 0.8, h + 1.2, z - 0.6), pr(rx1 - 0.8, h + 1.2, z - 0.6), pr((rx0 + rx1) / 2, h + 3.5, z - 0.6)], "g5", None)
    cx, cy = pr((rx0 + rx1) / 2, h + 2.0, z - 0.6)
    d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=P["och3" if evening else "g1"], outline=P["ink"])   # okulus
    # Okna: parter łukowe, piętro prostokątne.
    for xx in np.arange(x0 + 1.2, x1 - 1.0, 2.5):
        zz = z - 0.6 if rx0 <= xx <= rx1 else z
        lit_w = evening and int(xx) % 3 == 0
        front(d, xx, xx + 1.2, 1.0, 2.8, zz, "och3" if lit_w else "g1")
        x_l, y_l = pr(xx, 2.8, zz)
        x_r, _ = pr(xx + 1.2, 2.8, zz)
        d.pieslice([x_l, y_l - (x_r - x_l) / 2, x_r, y_l + (x_r - x_l) / 2], 180, 360,
                   fill=P["och3" if lit_w else "g1"], outline=P["ink"])
        front(d, xx + 0.05, xx + 1.15, 4.6, 7.2, zz, "och3" if (evening and int(xx) % 4 == 1) else "g1")
        line3(d, (xx - 0.1, 4.5, zz), (xx + 1.3, 4.5, zz), "g4")
    front(d, -15.8, -14.2, 0, 3.0, z - 0.6, "cu1")                           # drzwi
    # Wieża: biała podstawa, ciemna ośmioboczna część z zegarem, hełm z latarnią i iglicą.
    tx0, tx1 = TOWER
    tz = z + 3.0
    tc = (tx0 + tx1) / 2
    front(d, tx0, tx1, ridge - 2, ridge + 4.5, tz, "white")
    side(d, tx1, ridge - 2, ridge + 4.5, tz, tz + 3.2, "g5")
    line3(d, (tx0, ridge + 4.5, tz), (tx1, ridge + 4.5, tz), "g4", 2)
    front(d, tx0 + 0.3, tx1 - 0.3, ridge + 4.5, ridge + 9.0, tz + 0.3, "g2")
    side(d, tx1 - 0.3, ridge + 4.5, ridge + 9.0, tz + 0.3, tz + 2.9, "g1")
    cx, cy = pr(tc, ridge + 6.6, tz + 0.3)
    d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=P["och3" if lamps_on(v) else "white"], outline=P["ink"])  # tarcza
    d.line([(cx, cy), (cx, cy - 4)], fill=P["ink"], width=2)
    d.line([(cx, cy), (cx + 3, cy + 1)], fill=P["ink"], width=2)
    # Hełm: cebula, latarnia, iglica.
    yb = ridge + 9.0
    xl, yl = pr(tx0 + 0.1, yb, tz + 0.3)
    xr, _ = pr(tx1 - 0.1, yb, tz + 0.3)
    _, ytop = pr(tc, yb + 2.4, tz + 0.3)
    d.chord([xl, ytop, xr, yl + (yl - ytop)], 180, 360, fill=P["g1"], outline=P["ink"])
    xa, ya = pr(tc - 0.35, yb + 2.4, tz + 0.3)
    xb, yb2 = pr(tc + 0.35, yb + 4.0, tz + 0.3)
    d.rectangle([xa, yb2, xb, ya], fill=P["g2"], outline=P["ink"])          # latarnia
    xs, ys = pr(tc, yb + 6.8, tz + 0.3)
    d.polygon([(xa - 1, yb2), (xb + 1, yb2), (xs, ys)], fill=P["g1"], outline=P["ink"])  # iglica
    d.line([(xs, ys), (xs, ys - 5)], fill=P["ink"], width=1)


def flag(d, X, Y, Z, length, hgt):
    """Flaga biało-czerwona na ukośnym drzewcu, wisząca lekko w dół."""
    tip = (X + length * 0.55, Y + length * 0.6, Z - length * 0.6)
    line3(d, (X, Y, Z), tip, "g1", 2)
    tx, ty, tz = tip
    a, b = pr(tx, ty, tz), pr(tx - 0.2, ty - hgt * 0.2, tz + 0.1)
    poly(d, [pr(tx, ty, tz), pr(tx + 0.1, ty - hgt / 2, tz), pr(X + 0.35, Y + 0.25 - hgt / 2, Z - 0.35),
             pr(X + 0.35, Y + 0.25, Z - 0.35)], "white")
    poly(d, [pr(tx + 0.1, ty - hgt / 2, tz), pr(tx + 0.2, ty - hgt, tz), pr(X + 0.35, Y + 0.25 - hgt, Z - 0.35),
             pr(X + 0.35, Y + 0.25 - hgt / 2, Z - 0.35)], "red3")
    del a, b


def near_house(d, v, rnd):
    """Bliska kamienica po prawej: róg, sklep mięsny z pustymi hakami w witrynie, brama."""
    evening = v.get("pora") == "wieczor"
    z, x0 = NEAR_Z, NEAR_X0
    lit = v.get("okna", 0.25 if evening else 0.0)
    side(d, x0, 0, 30, z, z + 9, "g5")                                       # ściana od rogu w głąb
    for f in range(6):
        y = 1.6 + f * 3.2
        for zz in (z + 1.5, z + 5.0):
            side(d, x0, y + 0.5, y + 2.3, zz, zz + 1.3, "och3" if (evening and f % 2) else "g2")
    side(d, x0, 0, 1.0, z, z + 9, "g4", None)
    front(d, x0, 40, 0, 30, z, "och1")
    for px, py, pw, ph in ((8.5, 6.2, 1.6, 0.9), (25.5, 9.8, 2.0, 1.1), (13.0, 13.5, 1.2, 0.8), (31.0, 4.3, 1.4, 0.7)):
        front(d, px, px + pw, py, py + ph, z, "cu3", None)                   # odpadnięty tynk, cegła
    for xx in (6.0, 14.5, 27.0, 34.5):                                       # zacieki spod gzymsów
        front(d, xx, xx + 0.5, 4.0, rnd.uniform(6.5, 9.0), z, "och1", None)
    windows_front(d, x0, 40, z, 6, lit, rnd, 4.0)
    front(d, x0, 40, 0, 3.6, z, "g3")                                        # parter: tynk ciemniejszy
    line3(d, (x0, 3.6, z), (40, 3.6, z), "g5", 2)
    sx0, sx1 = SHOP
    front(d, sx0, sx1 - 1.4, 0.7, 2.9, z, "g1")                              # witryna
    for xx in np.arange(sx0 + 0.5, sx1 - 1.6, 0.6):                          # puste haki
        line3(d, (xx, 2.75, z), (xx, 2.45, z), "g4")
    front(d, sx1 - 1.2, sx1, 0, 2.6, z, "cu1")                               # drzwi sklepu
    line3(d, (sx1 - 1.2, 1.3, z), (sx1, 1.3, z), "g2")
    front(d, 15.0, 17.2, 0, 3.0, z, "cu1")                                   # brama
    line3(d, (16.1, 0, z), (16.1, 3.0, z), "ink")
    front(d, 19.0, 24.0, 0.7, 2.9, z, "och3" if evening else "g2")           # druga witryna (spożywczy)
    for xx in (22, 30, 37):                                                  # rynny
        line3(d, (xx, 0, z), (xx, 30, z), "g3", 2)
    if v.get("flagi"):
        flag(d, 13.0, 4.0, z, 2.4, 1.5)
        flag(d, 18.0, 4.0, z, 2.4, 1.5)


def budka(d, v):
    """Pomarańczowa budka telefoniczna: szyby w ramach, w środku szary automat."""
    evening = v.get("pora") == "wieczor"
    snow = v.get("snieg")
    x0, x1, z = BUDKA
    d1 = z + 1.0
    poly(d, [pr(x0 - 0.1, 0, z), pr(x1 + 0.3, 0, z), pr(x1 + 0.4, 0, d1 + 0.2), pr(x0, 0, d1 + 0.2)],
         "g5" if snow else "g2", None)                                       # cień
    side(d, x0, 0, 2.4, z, d1, "red3")                                       # lewa ściana (widoczna)
    front(d, x0, x1, 0, 2.4, z, "red3")
    front(d, x0 - 0.05, x1 + 0.05, 2.2, 2.5, z - 0.05, "red2")               # daszek
    glass = "g5" if snow else ("g2" if lamps_on(v) else "g4")              # o świcie ciemna, w śniegu szron
    if v.get("budka_swiatlo"):
        glass = "och3"                                                       # w dzwoniącej budce pali się światło
    for gx0, gx1 in ((x0 + 0.1, x1 - 0.1),):
        front(d, gx0, gx1, 0.9, 2.05, z, glass)                              # szyba w drzwiach
        line3(d, (gx0, 1.45, z), (gx1, 1.45, z), "red2")
    side(d, x0, 0.9, 2.05, z + 0.12, d1 - 0.12, glass)                       # szyba z boku
    front(d, x0 + 0.35, x0 + 0.65, 1.15, 1.75, z + 0.6, "g3")                # automat za szybą
    if evening or v.get("budka_swiatlo"):
        front(d, x0 + 0.3, x1 - 0.3, 2.0, 2.1, z + 0.5, "och3", None)        # lampka pod sufitem
    if snow:
        front(d, x0 - 0.05, x1 + 0.05, 2.5, 2.62, z - 0.05, "white", None)   # śnieg na daszku
    line3(d, (x1 - 0.15, 1.0, z), (x1 - 0.15, 1.3, z), "g5", 2)              # klamka


def lamp(d, X, Z, evening, snow=False):
    """Stara latarnia: żeliwny słup z lampą na wysięgniku."""
    w = 2 if Z < 25 else 1
    line3(d, (X, 0, Z), (X, 4.6, Z), "g1", w + 1)
    line3(d, (X, 4.6, Z), (X + 0.6, 4.9, Z), "g1", w)
    x, y = pr(X + 0.6, 4.75, Z)
    s = max(2, round(10 / Z * 3))
    d.polygon([(x - s, y), (x + s, y), (x + s // 2, y + s + 1), (x - s // 2, y + s + 1)], fill=P["g1"], outline=P["ink"])
    d.rectangle([x - s // 2, y + 1, x + s // 2, y + s], fill=P["och3" if evening else "g4"])
    if snow:
        d.line([(x - s, y - 1), (x + s, y - 1)], fill=P["white"], width=2)


def tree(d, X, Z, hgt, wdt, rnd):
    xb, yb = pr(X, 0, Z)
    _, yt = pr(X, hgt, Z)
    r = F * wdt / Z / 2
    hh = yb - yt
    d.line([(round(xb), round(yb)), (round(xb), round(yt + hh * 0.4))], fill=P["g1"], width=3)
    for _ in range(3):
        cx = xb + rnd.uniform(-0.4, 0.4) * r
        cy = yt + hh * rnd.uniform(0.15, 0.35)
        rx, ry = r * rnd.uniform(0.45, 0.7), hh * rnd.uniform(0.2, 0.3)
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=P[rnd.choice(("cu1", "g2"))], outline=P["ink"])
    for _ in range(5):
        a = rnd.uniform(-1.0, 1.0)
        d.line([(round(xb), round(yt + hh * 0.6)),
                (round(xb + a * r * 0.7), round(yt + hh * rnd.uniform(0.05, 0.3)))], fill=P["g1"], width=2)


def footprints(d, x_start, n):
    """Ślady stóp przez śnieg: od lewej pierzei prosto do kamery. Dalsze są płytsze, bo je zasypało."""
    a, b = (x_start, 34.0), (x_start * 0.04 + 0.4, 3.2)
    for i in range(n):
        t = i / (n - 1)
        Z = a[1] + (b[1] - a[1]) * t ** 0.6                                   # kroki gęstsze w dali
        X = a[0] + (b[0] - a[0]) * (a[1] - Z) / (a[1] - b[1]) + (0.12 if i % 2 else -0.12)
        x0, y0 = pr(X - 0.09, 0, Z + 0.34)
        x1, y1 = pr(X + 0.09, 0, Z)
        d.ellipse([x0, y0, max(x1, x0 + 2), max(y1, y0 + 2)], fill=P["g5" if Z > 16 else "g4" if Z > 8 else "g3"])


def paving(d, rnd, v=None):
    """Płyty rynku: szare kwadraty, spękania, łaty, kratka ściekowa. Pod śniegiem tylko ślady."""
    if v and v.get("snieg"):
        poly(d, [(0, VY), (W, VY), (W, H), (0, H)], "white", None)
        for n, x_start in enumerate((-19.0, -18.2)[:v.get("slady", 1)]):
            footprints(d, x_start, 34 - n)
        return
    poly(d, [(0, VY), (W, VY), (W, H), (0, H)], "g4", None)
    for X in np.arange(-30, 31, 2.0):
        line3(d, (X, 0, 3.0), (X, 0, 96), "g3")
    for Z in (3.5, 4.5, 5.5, 6.5, 8, 9.5, 11.5, 14, 17, 21, 26, 33, 42, 55, 75):
        line3(d, (-40, 0, Z), (40, 0, Z), "g3")
    for _ in range(8):
        x, z = rnd.uniform(-6, 6), rnd.uniform(3.2, 9)
        pts = [pr(x, 0, z)]
        for _ in range(4):
            x += rnd.uniform(-0.4, 0.4)
            z += rnd.uniform(0.1, 0.4)
            pts.append(pr(x, 0, z))
        d.line([(round(a), round(b)) for a, b in pts], fill=P["g2"], width=1)
    poly(d, [pr(1.0, 0, 7.0), pr(1.6, 0, 7.0), pr(1.6, 0, 7.4), pr(1.0, 0, 7.4)], "g1")      # kratka
    for t in (0.25, 0.5, 0.75):
        line3(d, (1.0 + 0.6 * t, 0, 7.0), (1.0 + 0.6 * t, 0, 7.4), "g3")


def draw(v):
    evening = v.get("pora") == "wieczor"
    snow = bool(v.get("snieg"))
    rnd = random.Random(1987)
    img = Image.new("RGB", (W, H), P["sky"])
    d = ImageDraw.Draw(img)
    sky(d, v)
    lit = v.get("okna", 0.3 if evening else 0.0)
    far_row(d, lit, rnd, snow)
    paving(d, rnd, v)
    left_frontage(d, lit, rnd, snow)
    ratusz(d, v)
    near_house(d, v, rnd)
    for X, Z in LAMPS:
        lamp(d, X, Z, lamps_on(v), snow)
    budka(d, v)
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)

    def pool(X, Y, Z, r, k, flat=2.2):
        px, py = pr(X, Y, Z)
        return k * np.exp(-(np.hypot(x - px / 2, (y - py / 2) * flat) / r) ** 2)

    if v.get("pora") in DAWN:                                                 # latarnie słabsze niż wieczorem
        L = -0.04 * ((x - 160) / 160) ** 2
        for X, Z in LAMPS:
            L += pool(X + 0.6, 0, Z, 110 / Z, 0.14)
            L += pool(X + 0.6, 4.6, Z, 40 / Z, 0.3, 1.0)
        if v.get("budka_swiatlo"):                                            # dzwoniąca budka świeci
            x0, x1, z = BUDKA
            L += pool((x0 + x1) / 2, 1.5, z, 9, 0.32, 1.2)
            L += pool((x0 + x1) / 2, 0, z - 0.8, 12, 0.16, 2.2)
        return L
    if v.get("pora") == "wieczor":
        L = -0.05 * ((x - 160) / 160) ** 2
        for X, Z in LAMPS:
            L += pool(X + 0.6, 0, Z, 160 / Z, 0.3)                           # plama pod latarnią
            L += pool(X + 0.6, 4.6, Z, 50 / Z, 0.35, 1.0)                     # poświata lampy
        x0, x1, z = BUDKA
        L += pool((x0 + x1) / 2, 1.6, z, 9, 0.25, 1.2)                        # lampka w budce
        L += pool(21.5, 0.5, NEAR_Z, 14, 0.2, 1.5)                            # witryna spożywczego
        return L
    L = np.zeros((h, w), np.float32)
    L += 0.06 * (y < VY / 2)                                                  # lekka mgiełka nad dachami
    L -= 0.08 * ((x - 160) / 160) ** 2
    L -= 0.1 * (x > pr(NEAR_X0, 0, NEAR_Z)[0] / 2) * (y < 85)               # bliska kamienica w cieniu
    return L


def put(a, rows, pal, X, Z):
    x, y = pr(X, 0, Z)
    stamp(a, rows, pal, int(x / 2) - len(rows[0]) // 2, int(y / 2) - len(rows) + 1)


def post(a, v):
    """Szyld mięsnego, flagi w Barbórkę, kolejka i przechodnie."""
    evening = v.get("pora") == "wieczor"
    if v.get("flagi"):
        for xx in (-21.95, -19.45, -9.45, -6.95):                            # flagi między oknami piętra
            x, y = pr(xx, 8.4, RZ)
            stamp(a, FLAGA_PION, FLAGA_PAL, int(x / 2) - 2, int(y / 2))
        x, y = pr(-15.0, RH + 4.2, RZ - 0.6)                                  # maszt na szczycie ryzalitu
        stamp(a, FLAGA, FLAGA_PAL, int(x / 2), int(y / 2) - len(FLAGA) + 1)
    sx0, sx1 = SHOP
    x, y = pr((sx0 + sx1) / 2, 3.35, NEAR_Z)
    stamp(a, MIESO, shade(MIESO_PAL, 0.45) if evening else MIESO_PAL, int(x / 2) - len(MIESO[0]) // 2, int(y / 2))
    rnd = random.Random(11)
    k = 0.45 if evening else 0.0
    pals = [shade(p, k) for p in PEOPLE_PALS]
    far = [shade(p, 0.25 + k, "#9c98a6" if not evening else "#141c3a") for p in PEOPLE_PALS]
    if evening:
        walkers = ((-8.5, 22.5, "idzie"), (-3.0, 23.5, "chustka"), (3.5, 22.0, "idzie"), (-12.0, 21.5, "plaszcz"))
        far_people = ((-9.0, 38), (-2.0, 36), (4.0, 40))
    else:
        walkers = ((-9.5, 22.5, "chustka"), (-4.0, 23.0, "czapka"), (-13.0, 21.5, "idzie"))
        far_people = ((-10.0, 37), (-6.5, 40), (-1.0, 36), (2.5, 39), (-14.5, 35))
        for n, X in enumerate((11.2, 10.4, 9.6, 8.8, 8.0, 7.2, 6.4)):       # kolejka do mięsnego
            kind = ("chustka", "czapka", "plaszcz", "chustka", "czapka", "plaszcz", "chustka")[n]
            put(a, PEOPLE[kind], pals[(n * 5 + 1) % len(pals)], X, NEAR_Z - 1.4)
    for n, (X, Z) in enumerate(far_people):
        put(a, PEOPLE_FAR["stoi" if n % 2 else "plaszcz"], far[n % len(far)], X, Z)
    for n, (X, Z, kind) in enumerate(walkers):
        put(a, PEOPLE[kind], pals[(n * 3) % len(pals)], X, Z)
