"""Lokacja wzgorze_zamkowe: Wzgórze Zamkowe w Lubinie, koniec listopada 1987 (scriptOnly).

Zasady z docs/projekt.md, „Wątek zbrodni lubińskiej”: w scenie z 1987 roku są tylko kaplica,
resztki starych murów, nagie drzewa i jeden znicz pod murem kaplicy. Żadnych ludzi, pomnika,
tablic, napisów ani dat. Paweł ogląda tę grafikę szczególnie uważnie.

Kamera stoi u stóp łagodnego wzgórza i patrzy w górę. Na szczycie biała kaplica z czerwonym
dachem i sygnaturką, przed nią i z boku resztki murów z kamienia polnego i cegły, z lewej
duże pochylone drzewo.

Warianty: wzgorze_zamkowe (w dzień, szaro) i wzgorze_zamkowe_wieczor (od 16:00: zmierzch,
kaplica ciemnieje na tle nieba, znicz świeci).
"""
import random

import numpy as np
from PIL import Image, ImageDraw

from flora import bare_tree, bush, leaves
from palette import P
from sprites import ZNICZ, ZNICZ_PAL, stamp

W, H = 640, 240
VX, VY, F, EYE = 320, 182, 330, 1.6
VARIANTS = {"wzgorze_zamkowe": {}, "wzgorze_zamkowe_wieczor": {"pora": "wieczor"}}

TOP = 2.5                                  # wysokość szczytu wzgórza nad kamerą
CREST_Z = 20.0                             # krawędź szczytu
CH = (3.5, 12.0, 20.6, 26.6, 4.5)          # kaplica: x0, x1, z0 (ściana od kamery), z1, wysokość ścian
RIDGE = 4.5                                # kalenica nad ścianami
ZNICZ_AT = (9.6, 20.4)                     # znicz pod murem kaplicy: X, z


def pr(X, Y, Z):
    return (VX + F * X / Z, VY + F * (EYE - Y) / Z)


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def line3(d, a, b, color, width=1):
    d.line([tuple(round(v) for v in pr(*a)), tuple(round(v) for v in pr(*b))], fill=P[color], width=width)


def front(d, x0, x1, y0, y1, z, fill, outline="ink"):
    poly(d, [pr(x0, y0, z), pr(x1, y0, z), pr(x1, y1, z), pr(x0, y1, z)], fill, outline)


def side(d, X, y0, y1, z0, z1, fill, outline="ink"):
    poly(d, [pr(X, y0, z0), pr(X, y1, z0), pr(X, y1, z1), pr(X, y0, z1)], fill, outline)


def hill_y(z):
    """Wysokość terenu na głębokości z: od podnóża łagodnie w górę do szczytu."""
    return float(np.interp(z, (0, 7, 12, 16, CREST_Z), (0, 0.15, 0.9, 1.9, TOP)))


def sky(d, evening):
    d.rectangle([0, 0, W, VY], fill=P["sky"])
    if evening:
        for cx, cy, rx in ((120, 26, 170), (480, 12, 160), (560, 70, 110)):
            d.ellipse([cx - rx, cy - 6, cx + rx, cy + 7], fill=P["g2"])
        return
    d.rectangle([0, 0, W, VY], fill=P["g4"])
    for cx, cy, rx in ((80, 24, 150), (330, 10, 150), (590, 30, 120), (200, 80, 160), (470, 96, 170)):
        d.ellipse([cx - rx, cy - 14, cx + rx, cy + 16], fill=P["g5"])
        d.line([(cx - rx + 25, cy + 16), (cx + rx - 25, cy + 16)], fill=P["g3"], width=2)


def town(d, evening):
    """Dachy miasta w dole, za wzgórzem po prawej."""
    for x0, x1, z, h, col in ((30, 52, 120, 10, "g4"), (52, 70, 130, 13, "och1"), (70, 95, 125, 9, "g5"),
                              (95, 120, 140, 12, "g4")):
        y0 = -6.0
        front(d, x0, x1, y0, y0 + h, z, col)
        poly(d, [pr(x0, y0 + h, z), pr(x1, y0 + h, z), pr(x1 - 2, y0 + h + 3.5, z + 3), pr(x0 + 2, y0 + h + 3.5, z + 3)], "red1")
        if evening:
            for xx in np.arange(x0 + 2, x1 - 2, 4.5):
                if int(xx) % 3 == 0:
                    front(d, xx, xx + 1.2, y0 + h - 5, y0 + h - 3.4, z, "och3", None)


def ground(d, rnd):
    """Zbocze wzgórza: trawa, opadłe liście, ścieżka wydeptana pod górę."""
    crest = [pr(X, TOP, CREST_Z) for X in (-60, 60)]
    poly(d, [(0, H), (0, crest[0][1]), (W, crest[1][1]), (W, H)], "gr1", None)
    # Ścieżka pod górę do kaplicy.
    pts_l = [pr(x, hill_y(z), z) for x, z in ((-0.8, 2.5), (-0.2, 8), (2.0, 13), (4.8, 17), (7.4, CREST_Z))]
    pts_r = [pr(x, hill_y(z), z) for x, z in ((0.8, 2.5), (1.2, 8), (3.2, 13), (5.8, 17), (8.4, CREST_Z))]
    poly(d, pts_l + pts_r[::-1], "cu2", None)
    for _ in range(60):                                                      # kępy suchej trawy
        x, y = rnd.uniform(0, W), rnd.uniform(crest[0][1] + 4, H)
        s = (y - VY) / 18 + 1.5
        d.line([(x, y), (x + rnd.uniform(-1, 1) * s, y - s * 2)], fill=P[rnd.choice(("gr2", "cu2", "gr2"))], width=2)
    pts = []
    for _ in range(140):
        z = rnd.uniform(2.5, 19)
        pts.append(pr(rnd.uniform(-12, 14), hill_y(z), z))
    leaves(d, pts, rnd, colors=("cu2", "cu1"))


def old_walls(d, rnd):
    """Resztki murów: jeden ciągły, wykruszony mur z kamienia polnego, zarośnięty trawą.

    Celowo bez czerwonych łat i bez osobnych bloków: nic tu nie może wyglądać jak nagrobek
    ani drugi znicz.
    """
    zf = CREST_Z - 1.2
    # Odcinek uciekający w głąb po lewej, z łagodnie falującą koroną.
    zs = np.arange(12.0, zf + 0.01, 0.4)
    top = [hill_y(z) + 1.3 + 0.35 * np.sin(z * 0.9) + rnd.uniform(-0.08, 0.08) for z in zs]
    poly(d, [pr(-7.5, hill_y(z) - 0.1, z) for z in zs] + [pr(-7.5, t, z) for t, z in zip(top[::-1], zs[::-1])], "g3")
    for z in np.arange(12.2, zf - 0.3, 0.5):
        for dy in (0.3, 0.75):
            Y = hill_y(z) + dy
            poly(d, [pr(-7.5, Y - 0.14, z), pr(-7.5, Y + 0.14, z), pr(-7.5, Y + 0.14, z + 0.32), pr(-7.5, Y - 0.14, z + 0.32)],
                 rnd.choice(("g4", "g2", "g3")), "g1")
    # Niski odcinek przed kaplicą, łączy się z lewym w narożniku; w jednym miejscu prawie się rozsypał.
    base = hill_y(zf) - 0.2
    xs = np.arange(-7.5, -1.19, 0.3)
    tops = [base + (0.25 if -3.5 < x < -2.6 else 0.95 + 0.2 * np.sin(x * 1.3) + rnd.uniform(-0.06, 0.06)) for x in xs]
    poly(d, [pr(x, base, zf) for x in xs] + [pr(x, t, zf) for x, t in zip(xs[::-1], tops[::-1])], "g3")
    for x, t in zip(xs[:-1], tops[:-1]):
        if t - base > 0.5:
            front(d, x + 0.03, x + 0.27, base + 0.2, base + 0.45, zf, rnd.choice(("g4", "g2")), "g1")
    for x in np.arange(-7.3, -1.3, 0.5):                                         # trawa u stóp muru
        gx, gy = pr(x + rnd.uniform(-0.1, 0.1), base, zf - 0.1)
        d.line([(gx, gy), (gx + rnd.uniform(-2, 2), gy - rnd.uniform(4, 9))], fill=P["gr2"], width=2)


def chapel(d, evening):
    """Kaplica: białe ściany, wysoki czerwony dach, szczyt od lewej, sygnaturka na kalenicy."""
    x0, x1, z0, z1, h = CH
    b = TOP
    zm = (z0 + z1) / 2
    # Dach: połać od kamery i trójkąt szczytu po lewej.
    poly(d, [pr(x0 - 0.3, b + h, z0 - 0.3), pr(x1 + 0.3, b + h, z0 - 0.3), pr(x1 + 0.3, b + h + RIDGE, zm),
             pr(x0 - 0.3, b + h + RIDGE, zm)], "red2")
    for t in (0.33, 0.66):
        line3(d, (x0 - 0.3, b + h + RIDGE * t, z0 - 0.3 + (zm - z0 + 0.3) * t),
              (x1 + 0.3, b + h + RIDGE * t, z0 - 0.3 + (zm - z0 + 0.3) * t), "red1")
    side(d, x0, b, b + h, z0, z1, "g5")                                      # ściana szczytowa (w cieniu)
    poly(d, [pr(x0, b + h, z0), pr(x0, b + h + RIDGE, zm), pr(x0, b + h, z1)], "g5")
    # Ściana od kamery: okna ostrołukowe, drzwi, cokół.
    front(d, x0, x1, b, b + h, z0, "white")
    front(d, x0, x1, b - 0.2, b + 0.6, z0, "g4", None)
    for xx in (x0 + 1.6, x0 + 6.6):
        front(d, xx, xx + 0.9, b + 1.6, b + 3.4, z0, "g1")
        x_l, y_l = pr(xx, b + 3.4, z0)
        x_r, _ = pr(xx + 0.9, b + 3.4, z0)
        d.pieslice([x_l, y_l - (x_r - x_l) / 2, x_r, y_l + (x_r - x_l) / 2], 180, 360, fill=P["g1"], outline=P["ink"])
    front(d, x0 + 4.0, x0 + 5.3, b, b + 2.3, z0, "cu1")                      # drzwi, zamknięte
    line3(d, (x0 + 4.65, b, z0), (x0 + 4.65, b + 2.3, z0), "ink")
    line3(d, (x0 + 5.1, b + 1.1, z0), (x0 + 5.1, b + 1.3, z0), "g4", 2)      # klamka
    for k in range(5):                                                       # zacieki pod okapem
        xx = x0 + 0.6 + k * 1.9
        front(d, xx, xx + 0.25, b + h - 1.4, b + h - 0.1, z0, "g5", None)
    # Sygnaturka na kalenicy, przy szczycie.
    sx = x0 + 1.4
    yb = b + h + RIDGE - 0.4
    front(d, sx - 0.45, sx + 0.45, yb, yb + 1.3, zm, "white")
    front(d, sx - 0.2, sx + 0.2, yb + 0.4, yb + 1.0, zm, "g1", None)
    poly(d, [pr(sx - 0.6, yb + 1.3, zm), pr(sx + 0.6, yb + 1.3, zm), pr(sx, yb + 2.9, zm)], "red1")
    xs, ys = pr(sx, yb + 2.9, zm)
    d.line([(xs, ys), (xs, ys - 4)], fill=P["ink"])


def draw(v):
    evening = v.get("pora") == "wieczor"
    rnd = random.Random(1982)
    img = Image.new("RGB", (W, H), P["sky"])
    d = ImageDraw.Draw(img)
    sky(d, evening)
    for X, Z, hgt in ((19, 34, 13), (0, 44, 15), (25, 28, 11), (-11, 36, 12)):    # drzewa na wzgórzu
        x, y = pr(X, TOP, Z)
        bare_tree(d, x, y, F * hgt / Z, rnd, depth=4)
    chapel(d, evening)
    ground(d, rnd)
    old_walls(d, rnd)
    for X, Z in ((-4.6, 17.5),):
        x, y = pr(X, hill_y(Z), Z)
        bush(d, x, y, 220 / Z, 180 / Z, rnd)
    # Duże pochylone drzewo z lewej, z przodu: pień wchodzi w kadr z dołu.
    x, y = pr(-4.2, 0, 4.2)
    bare_tree(d, x, y, 300, rnd, trunk_w=34, lean=60, color="g1", depth=4)
    return img


def light(h, w, v):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    zx, zy = pr(ZNICZ_AT[0], TOP, ZNICZ_AT[1])
    glow = np.exp(-(np.hypot(x - zx / 2, (y - zy / 2) * 1.4) / 6) ** 2)
    if v.get("pora") == "wieczor":
        return 0.3 * glow - 0.05 * ((x - 160) / 160) ** 2                       # tylko znicz świeci
    L = np.zeros((h, w), np.float32)
    L -= 0.08 * ((x - 160) / 160) ** 2
    L += 0.05 * (y < VY / 2 - 10)
    return L


def post(a, v):
    """Znicz pod murem kaplicy."""
    x, y = pr(ZNICZ_AT[0], TOP, ZNICZ_AT[1])
    stamp(a, ZNICZ, ZNICZ_PAL, int(x / 2) - 1, int(y / 2) - len(ZNICZ) + 1)
