"""Wspólne elementy kopalni (akt II): perspektywa wyrobiska, skała z warstwami, kolumny, kotwy,
rury, kable, lutnia, rumowisko, czarna woda, ładowarka i plama światła lampy górniczej.

Rysowanie jak w scenach: płaskie kształty w kolorach-materiałach z palette.P na obrazie 640x240.
Funkcje światła (lamp, nearness) liczą w rozdzielczości renderu (h x w), jak light() w scenach.

Perspektywa (klasa Box): wyrobisko to prostopadłościan widziany z jednego punktu. Punkt opisują
trzy liczby: u (0 lewa ściana, 1 prawa), v (0 strop, 1 spąg, czyli podłoga) i k, czyli skala
głębokości: k=1 to przekrój w głębi (prostokąt l, t, r, b), większe k jest bliżej kamery.
Wartości u, v poza 0..1 też działają (np. kolumny w szerokiej hali).
"""
import math
import random

import numpy as np

from palette import P


def poly(d, pts, fill, outline="ink"):
    d.polygon([(round(x), round(y)) for x, y in pts], fill=P[fill],
              outline=P[outline] if outline else None)


def rect(d, x0, y0, x1, y1, fill, outline="ink"):
    d.rectangle([round(x0), round(y0), round(x1), round(y1)], fill=P[fill],
                outline=P[outline] if outline else None)


class Box:
    """Wyrobisko w perspektywie: punkt zbiegu (vx, vy) i przekrój w głębi (l, t, r, b)."""

    def __init__(self, vx, vy, l, t, r, b):
        self.vx, self.vy, self.l, self.t, self.r, self.b = vx, vy, l, t, r, b

    def pt(self, u, v, k):
        """Punkt obrazu dla (u, v) w przekroju na głębokości k."""
        x = self.l + u * (self.r - self.l)
        y = self.t + v * (self.b - self.t)
        return self.vx + (x - self.vx) * k, self.vy + (y - self.vy) * k

    def quad(self, u0, v0, u1, v1, k0, k1):
        """Czworokąt płaszczyzny od głębokości k0 do k1: ściana (u stałe), strop/spąg (v stałe)."""
        if u0 == u1:
            return [self.pt(u0, v0, k0), self.pt(u0, v0, k1), self.pt(u0, v1, k1), self.pt(u0, v1, k0)]
        return [self.pt(u0, v0, k0), self.pt(u1, v0, k0), self.pt(u1, v1, k1), self.pt(u0, v1, k1)]


def shell(d, box, roof="g2", wall_l="g3", wall_r="g2", floor="g2", end="ink", kmin=1.0, kmax=6.0):
    """Strop, ściany, spąg od głębokości kmin do kmax i ciemny koniec wyrobiska w głębi (na kmin)."""
    poly(d, box.quad(0, 0, 1, 0, kmin, kmax), roof)
    poly(d, box.quad(0, 1, 1, 1, kmin, kmax), floor)
    poly(d, box.quad(0, 0, 0, 1, kmin, kmax), wall_l)
    poly(d, box.quad(1, 0, 1, 1, kmin, kmax), wall_r)
    poly(d, [box.pt(0, 0, kmin), box.pt(1, 0, kmin), box.pt(1, 1, kmin), box.pt(0, 1, kmin)], end)


def strata(d, fn, bands, seed, steps=10, wobble=0.012):
    """Warstwy skały na płaszczyźnie: fn(s, v) -> punkt obrazu, s od 0 do 1 wzdłuż płaszczyzny,
    v od 0 (góra) do 1 (dół). bands: [(v0, v1, materiał)], krawędzie lekko falują."""
    rnd = random.Random(seed)
    for v0, v1, mat in bands:
        top = [(s / steps, v0 + rnd.uniform(-wobble, wobble)) for s in range(steps + 1)]
        bot = [(s / steps, v1 + rnd.uniform(-wobble, wobble)) for s in range(steps, -1, -1)]
        poly(d, [fn(s, v) for s, v in top + bot], mat, None)


def wall_strata(d, box, u, bands, seed, k0=1.0, k1=6.0):
    """Warstwy na ścianie bocznej (u=0 lewa, u=1 prawa) od głębokości k0 do k1."""
    strata(d, lambda s, v: box.pt(u, v, k0 + (k1 - k0) * s ** 2), bands, seed)


# Typowy przekrój ściany w lubińskiej kopalni: szary dolomit u góry, czarny łupek z rudą
# i jasny piaskowiec w dole. Pasy są wąskie, żeby po zmniejszeniu było je widać.
ROCK_BANDS = [(0.0, 0.34, "g3"), (0.30, 0.37, "g2"), (0.42, 0.58, "g1"), (0.58, 0.62, "cu1"),
              (0.66, 1.0, "g4")]


def ore_flecks(d, fn, seed, n=40, v0=0.42, v1=0.6, mats=("cu4", "vi2", "cu3")):
    """Drobne błyski rudy (miedź, fiolet bornitu) w pasie łupka."""
    rnd = random.Random(seed)
    for _ in range(n):
        x, y = fn(rnd.random(), rnd.uniform(v0, v1))
        s = rnd.choice((1, 1, 2))
        d.rectangle([round(x), round(y), round(x) + s, round(y) + 1], fill=P[rnd.choice(mats)])


def wet_streaks(d, fn, seed, n=10, mat="g1"):
    """Zacieki wody na ścianie: pionowe smugi od stropu w dół."""
    rnd = random.Random(seed)
    for _ in range(n):
        s = rnd.random()
        v0, v1 = rnd.uniform(0.0, 0.2), rnd.uniform(0.35, 0.9)
        pts = [fn(s + rnd.uniform(-0.004, 0.004), v0 + (v1 - v0) * t / 4) for t in range(5)]
        d.line([(round(x), round(y)) for x, y in pts], fill=P[mat], width=2)


def bolts(d, box, us, ks, size=3.0):
    """Kotwy w stropie: kwadratowe podkładki z łbem śruby, w rzędach u na głębokościach k."""
    for k in ks:
        for u in us:
            x, y = box.pt(u, 0, k)
            s = max(1.0, size * k / 3)
            rect(d, x - s, y - s * 0.5, x + s, y + s * 0.5, "g4", "ink")
            rect(d, x - s * 0.3, y - s * 0.2, x + s * 0.3, y + s * 0.3, "g1", None)


def pipe(d, box, u, v, r, k0, k1, fill="g3", hi="g4", flange_every=0.6, vertical=True):
    """Rura wzdłuż wyrobiska w punkcie (u, v) przekroju, promień r w jednostkach v (vertical)
    albo u. Z kołnierzami co flange_every w skali głębokości."""
    if vertical:
        a, b = (lambda k: box.pt(u, v - r, k)), (lambda k: box.pt(u, v + r, k))
    else:
        a, b = (lambda k: box.pt(u - r, v, k)), (lambda k: box.pt(u + r, v, k))
    poly(d, [a(k0), a(k1), b(k1), b(k0)], fill)
    if vertical:
        hl = lambda k: box.pt(u, v - r * 0.35, k)  # noqa: E731
    else:
        hl = lambda k: box.pt(u - r * 0.35, v, k)  # noqa: E731
    d.line([tuple(map(round, hl(k0))), tuple(map(round, hl(k1)))], fill=P[hi], width=1)
    k = k0 + flange_every
    while flange_every and k < k1:
        (x0, y0), (x1, y1) = a(k), b(k)
        w = max(1, round(1.5 * k / 2))
        d.line([(round(x0), round(y0) - 1), (round(x1), round(y1) + 1)], fill=P["g1"], width=w + 1)
        k *= 1 + flange_every / 2.5


def cable(d, box, u, v, k0, k1, hooks=5, sag=0.025, mat="ink", width=1):
    """Kabel na hakach wzdłuż ściany: zwisa między hakami."""
    pts = []
    for i in range(hooks):
        ka, kb = k0 + (k1 - k0) * (i / hooks) ** 1.6, k0 + (k1 - k0) * ((i + 1) / hooks) ** 1.6
        for j in range(6):
            t = j / 6
            k = ka + (kb - ka) * t
            pts.append(box.pt(u, v + sag * 4 * t * (1 - t), k))
    pts.append(box.pt(u, v, k1))
    d.line([(round(x), round(y)) for x, y in pts], fill=P[mat], width=width)


def duct(d, box, u, v, r, k0, k1, mat="och1", ring="cu2"):
    """Lutnia: miękka rura wentylacyjna pod stropem, z obręczami co kawałek."""
    a, b = (lambda k: box.pt(u, v - r, k)), (lambda k: box.pt(u, v + r, k))
    poly(d, [a(k0), a(k1), b(k1), b(k0)], mat)
    k = k0 * 1.15
    while k < k1:
        (x0, y0), (x1, y1) = a(k), b(k)
        d.line([(round(x0), round(y0)), (round(x1), round(y1))], fill=P[ring], width=max(1, round(k / 3)))
        k *= 1.22


def wall_lamp(d, box, u, v, k):
    """Zgaszona lampa na ścianie: osłona z kratką."""
    x, y = box.pt(u, v, k)
    s = 2.2 * k
    rect(d, x - s, y - s * 0.7, x + s, y + s * 0.7, "g1")
    rect(d, x - s * 0.6, y - s * 0.4, x + s * 0.6, y + s * 0.4, "g4", None)
    d.line([(round(x - s * 0.6), round(y)), (round(x + s * 0.6), round(y))], fill=P["g1"])


DARKER = {"g5": "g4", "g4": "g3", "g3": "g2", "g2": "g1", "g1": "ink", "cu3": "cu2", "cu2": "cu1",
          "och2": "och1", "vi3": "vi2", "vi2": "vi1"}
LIGHTER = {v: k for k, v in DARKER.items() if v != "ink"}


def rock(d, x, y, s, mat, rnd, flat=0.6):
    """Jedna bryła: zarys w materiale, ciemny spód i jaśniejsza ścianka u góry."""
    m = rnd.randint(5, 7)
    pts = [(x + s * math.cos(2 * math.pi * j / m + rnd.uniform(-0.35, 0.35)) * rnd.uniform(0.7, 1.05),
            y + s * flat * math.sin(2 * math.pi * j / m) * rnd.uniform(0.75, 1.05)) for j in range(m)]
    poly(d, pts, mat)
    low = [p for p in pts if p[1] >= y] + [(x - s * 0.5, y + s * flat * 0.15)]
    if len(low) >= 3:
        poly(d, sorted(low, key=lambda p: math.atan2(p[1] - y, p[0] - x)), DARKER.get(mat, "g1"), None)
    top = [(x - s * 0.45, y - s * flat * 0.3), (x + s * 0.05, y - s * flat * 0.75), (x + s * 0.35, y - s * flat * 0.45),
           (x - s * 0.05, y - s * flat * 0.25)]
    poly(d, top, LIGHTER.get(mat, "g5") if rnd.random() < 0.6 else mat, None)
    d.polygon([(round(px), round(py)) for px, py in pts], outline=P["ink"])


def rocks(d, x0, x1, base, top, seed, n=60, mats=("g2", "g3", "g3", "g4"), size=(8, 26), fill=True):
    """Rumowisko: kopiec z bryłami skały od podstawy (base) do wierzchołka (top). Większe bryły
    na dole, mniejsze na górze, rysowane od tyłu (góra kopca) do przodu."""
    rnd = random.Random(seed)
    w = x1 - x0
    outline = [(x0, base)]
    for i in range(1, 12):
        t = i / 12
        h = (base - top) * (1 - (2 * t - 1) ** 2) ** 0.6
        outline.append((x0 + w * t, base - h + rnd.uniform(-4, 4)))
    outline.append((x1, base))
    if fill:
        poly(d, outline, "g1")
    pieces = []
    for _ in range(n):
        t = rnd.random()
        hmax = (base - top) * (1 - (2 * t - 1) ** 2) ** 0.6
        hy = rnd.random() ** 0.8 * hmax
        s = size[1] - (size[1] - size[0]) * (hy / max(1, base - top))
        pieces.append((base - hy, x0 + w * t, s * rnd.uniform(0.7, 1.2)))
    for y, x, s in sorted(pieces, key=lambda p: p[0]):
        rock(d, x, y, s, rnd.choice(mats), rnd)


def slabs(d, x0, x1, base, seed, n=6, mats=("g2", "g3")):
    """Płyty skały leżące płasko, jedna na drugiej, jak opadnięty strop."""
    rnd = random.Random(seed)
    y = base
    for _ in range(n):
        xa = x0 + rnd.uniform(-10, 30)
        xb = x1 - rnd.uniform(-10, 30)
        h = rnd.uniform(6, 12)
        tilt = rnd.uniform(-5, 5)
        poly(d, [(xa, y), (xb, y + tilt), (xb - 4, y + tilt - h), (xa + 6, y - h)], rnd.choice(mats))
        d.line([(round(xa + 6), round(y - h)), (round(xb - 4), round(y + tilt - h))], fill=P["g4"])
        y -= h * rnd.uniform(0.6, 0.9)
    return y


def water(d, pts, seed, ripples=14, box=None):
    """Czarna woda: płaska tafla z krótkimi zmarszczkami (odbicie lampy daje light())."""
    poly(d, pts, "navy", "ink")
    rnd = random.Random(seed)
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    for _ in range(ripples):
        x = rnd.uniform(min(xs) + 10, max(xs) - 10)
        y = rnd.uniform(min(ys) + 3, max(ys) - 3)
        L = rnd.uniform(6, 18)
        d.line([(round(x), round(y)), (round(x + L), round(y))], fill=P["blue2"], width=1)


BAYER4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16


def smoke(d, x0, y0, x1, y1, seed, density=0.5, mats=("g3", "g4"), cell=14, fade=None):
    """Dym: kłęby w prostokącie (x0, y0)-(x1, y1) obrazu 640x240, rysowane blokami 2x2 (jeden
    piksel gry), z poszarpanym, ditherowanym brzegiem. density: jaką część obszaru zakrywa (0-1).
    cell: wielkość kłębu w pikselach gry albo para (szerokość, wysokość) dla smug.
    fade: opcjonalnie tablica (wiersze, kolumny) w pikselach gry, 0-1, która gasi dym."""
    import cv2
    x0, y0 = x0 // 2 * 2, y0 // 2 * 2
    w, h = max(1, (x1 - x0) // 2), max(1, (y1 - y0) // 2)
    rng = np.random.default_rng(seed)

    cx, cy = cell if isinstance(cell, tuple) else (cell, cell)

    def octave(a, b):
        g = rng.random((h // b + 2, w // a + 2)).astype(np.float32)
        big = cv2.resize(g, ((w // a + 2) * a, (h // b + 2) * b), interpolation=cv2.INTER_CUBIC)
        return big[b:b + h, a:a + w]

    n = 0.65 * octave(cx, cy) + 0.35 * octave(max(2, cx // 3), max(2, cy // 3))
    n = (n - n.min()) / max(1e-6, n.max() - n.min())
    if fade is not None:
        n = n * fade
    thr = np.tile(BAYER4, (h // 4 + 1, w // 4 + 1))[:h, :w]
    cut = 1 - density
    show = n > cut + (thr - 0.5) * 0.18
    light = n > cut + (1 - cut) * 0.55 + (thr - 0.5) * 0.18
    for (yy, xx) in zip(*np.nonzero(show)):
        x, y = x0 + 2 * xx, y0 + 2 * yy
        d.rectangle([x, y, x + 1, y + 1], fill=P[mats[1] if light[yy, xx] else mats[0]])


def sparks(d, x, y, seed, n=7, spread=14):
    """Iskry z przepalonego kabla: kilka jasnych punktów i krótkich kresek (materiał świecący)."""
    rnd = random.Random(seed)
    d.rectangle([x - 2, y - 2, x + 1, y + 1], fill=P["white"])
    for _ in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        r = rnd.uniform(4, spread)
        ex, ey = x + r * math.cos(a), y + r * math.sin(a) * 0.8
        d.line([(round(x + 0.4 * (ex - x)), round(y + 0.4 * (ey - y))), (round(ex), round(ey))],
               fill=P["och3"], width=2)


def pillar(d, box, u0, u1, kf, kb, seed, face="g3", side="g2", bands=True):
    """Kolumna (filar skały od stropu do spągu) między u0 i u1, front na głębokości kf, tył na kb.
    Widać przednią ścianę i bok zwrócony do środka kadru. Zwraca prostokąt frontu (x0, y0, x1, y1)."""
    front = [box.pt(u0, 0, kf), box.pt(u1, 0, kf), box.pt(u1, 1, kf), box.pt(u0, 1, kf)]
    xc = (front[0][0] + front[1][0]) / 2
    us = u0 if xc > box.vx else u1                       # bok widoczny od strony punktu zbiegu
    if (us == u0 and front[0][0] > box.vx) or (us == u1 and front[1][0] < box.vx):
        poly(d, box.quad(us, 0, us, 1, kb, kf), side)
        if bands:
            strata(d, lambda s, v: box.pt(us, v, kb + (kf - kb) * s), ROCK_BANDS[1:4], seed + 1, steps=4)
    poly(d, front, face)
    if bands:
        fn = lambda s, v: box.pt(u0 + (u1 - u0) * s, v, kf)  # noqa: E731
        strata(d, fn, ROCK_BANDS, seed, steps=6, wobble=0.01)
        ore_flecks(d, fn, seed, n=int(8 * kf))
        wet_streaks(d, fn, seed + 2, n=3)
    # kontur frontu na wierzchu
    d.polygon([(round(x), round(y)) for x, y in front], outline=P["ink"])
    return front[0][0], front[0][1], front[1][0], front[2][1]


def loader(d, x, y, s=1.0, body="och2", dark="och1"):
    """Ładowarka do urobku od przodu: (x, y) to środek dołu łyżki na spągu, s skala (1 = około
    190 px szerokości). Wielkie opony po bokach, niska kabina z daszkiem po lewej, łyżka opuszczona."""
    S = lambda a: a * s  # noqa: E731
    R = lambda x0, y0, x1, y1, f, o="ink": rect(d, x + S(x0), y - S(y0), x + S(x1), y - S(y1), f, o)  # noqa: E731
    # opony: ciemna guma z jaśniejszym bieżnikiem
    for cx in (-74, 74):
        d.ellipse([x + S(cx - 22), y - S(70), x + S(cx + 22), y - S(2)], fill=P["g3"], outline=P["ink"])
        d.ellipse([x + S(cx - 17), y - S(64), x + S(cx + 17), y - S(8)], fill=P["g2"])
        for i in range(6):
            yy = y - S(62) + i * S(11)
            d.line([(round(x + S(cx - 17)), round(yy)), (round(x + S(cx + 17)), round(yy + S(3)))], fill=P["g1"],
                   width=max(1, round(S(2))))
        d.ellipse([x + S(cx - 8), y - S(42), x + S(cx + 8), y - S(30)], fill=P["och1"], outline=P["ink"])
    # rama i maska
    R(-56, 84, 56, 34, body)
    R(-56, 84, 56, 76, dark)
    for xx in range(-46, 47, 10):
        d.line([(round(x + S(xx)), round(y - S(70))), (round(x + S(xx)), round(y - S(46)))], fill=P[dark],
               width=max(1, round(S(2))))
    # czarno-żółte pasy ostrzegawcze na zderzaku
    R(-56, 40, 56, 34, "g1")
    for xx in range(-54, 54, 12):
        poly(d, [(x + S(xx), y - S(34)), (x + S(xx + 6), y - S(34)), (x + S(xx + 10), y - S(40)), (x + S(xx + 4), y - S(40))], body, None)
    # kabina po lewej: niska, z daszkiem ochronnym na słupkach
    R(-98, 104, -58, 66, body)
    R(-94, 98, -62, 78, "g1")
    d.line([(round(x - S(88)), round(y - S(88))), (round(x - S(70)), round(y - S(84)))], fill=P["g3"], width=max(1, round(S(2))))
    R(-102, 112, -54, 106, dark)
    for xx in (-100, -58):
        R(xx, 106, xx + 3, 70, "g1", None)
    # reflektory (zgaszone)
    for cx in (-42, 42):
        d.ellipse([x + S(cx - 6), y - S(94), x + S(cx + 6), y - S(82)], fill=P["g5"], outline=P["ink"])
    # siłowniki i łyżka opuszczona na spąg
    for cx in (-30, 30):
        R(cx - 5, 50, cx + 5, 22, "g4")
    poly(d, [(x - S(92), y - S(30)), (x + S(92), y - S(30)), (x + S(98), y), (x - S(98), y)], dark)
    poly(d, [(x - S(92), y - S(30)), (x + S(92), y - S(30)), (x + S(88), y - S(23)), (x - S(88), y - S(23))], body)
    for i in range(10):
        tx = x - S(90) + i * S(19.5)
        poly(d, [(tx, y), (tx + S(7), y), (tx + S(3.5), y + S(5))], "g4")


# ---------- hala z kolumnami: kamera w metrach ----------

class Cam:
    """Kamera jak w scenach na zewnątrz: X w prawo, Y w górę (spąg Y=0), Z w głąb, w metrach."""

    def __init__(self, vx=320, vy=110, f=300, eye=1.6):
        self.vx, self.vy, self.f, self.eye = vx, vy, f, eye

    def pr(self, X, Y, Z):
        return self.vx + self.f * X / Z, self.vy + self.f * (self.eye - Y) / Z

    def poly(self, d, pts, fill, outline="ink"):
        poly(d, [self.pr(*p) for p in pts], fill, outline)

    def line(self, d, a, b, fill, width=1):
        d.line([tuple(map(round, self.pr(*a))), tuple(map(round, self.pr(*b)))], fill=P[fill], width=width)


def hall_shell(d, cam, roof, x0=-60, x1=60, z0=0.6, z1=200, floor="g2", ceiling="g2"):
    """Strop na wysokości roof i spąg hali; w głębi ciemność."""
    cam.poly(d, [(x0, roof, z0), (x1, roof, z0), (x1, roof, z1), (x0, roof, z1)], ceiling)
    cam.poly(d, [(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)], floor)
    d.rectangle([0, round(cam.pr(0, roof, z1)[1]), 640, round(cam.pr(0, 0, z1)[1])], fill=P["ink"])


def roof_bolts(d, cam, roof, xs, zs):
    """Kotwy w stropie hali w siatce xs x zs."""
    for Z in zs:
        for X in xs:
            x, y = cam.pr(X, roof, Z)
            s = max(1.0, 9 / Z)
            rect(d, x - s, y - s * 0.4, x + s, y + s * 0.4, "g4", "ink")


# Warstwy na kolumnach hali: pasy łupka i miedzi wyżej niż oczy, żeby nie biegły kreską przez kadr.
HALL_BANDS = [(0.0, 0.22, "g3"), (0.22, 0.28, "g2"), (0.28, 0.42, "g1"), (0.42, 0.45, "cu1"),
              (0.58, 1.0, "g4")]


def block(d, cam, x0, x1, z0, z1, roof, seed, face="g3", side="g2", base=0.0):
    """Kolumna od spągu (base) do stropu (roof): przednia ściana na z0 i bok widoczny od strony
    kamery, z warstwami skały. Zwraca narożniki przedniej ściany (x lewy, y góra, x prawy, y dół)."""
    Y = lambda v: roof + (base - roof) * v  # noqa: E731
    for xs, visible in ((x1, x1 < 0), (x0, x0 > 0)):        # bok zwrócony do kamery
        if visible:
            cam.poly(d, [(xs, base, z0), (xs, roof, z0), (xs, roof, z1), (xs, base, z1)], side)
            fs = lambda s, v, xs=xs: cam.pr(xs, Y(v), z1 + (z0 - z1) * s)  # noqa: E731
            strata(d, fs, HALL_BANDS[1:5], seed + 1, steps=5)
            ore_flecks(d, fs, seed + 3, n=30, v0=0.28, v1=0.45)
    fn = lambda s, v: cam.pr(x0 + (x1 - x0) * s, Y(v), z0)  # noqa: E731
    cam.poly(d, [(x0, base, z0), (x1, base, z0), (x1, roof, z0), (x0, roof, z0)], face)
    strata(d, fn, HALL_BANDS, seed, steps=8, wobble=0.008)
    ore_flecks(d, fn, seed, n=50, v0=0.28, v1=0.45)
    wet_streaks(d, fn, seed + 2, n=6)
    pts = [cam.pr(x0, base, z0), cam.pr(x1, base, z0), cam.pr(x1, roof, z0), cam.pr(x0, roof, z0)]
    d.polygon([tuple(map(round, p)) for p in pts], outline=P["ink"])
    return pts[0][0], pts[3][1], pts[1][0], pts[0][1]


def paint(d, rows, x0, y0, cell=4, mat="white"):
    """Sprite z sprites.py namalowany w obrazie sceny (np. numer farbą na kolumnie): każdy znak
    „k” to kwadrat cell x cell w materiale mat, więc renderer oświetla go razem ze sceną."""
    x0, y0 = round(x0 / 2) * 2, round(y0 / 2) * 2
    for dy, row in enumerate(rows):
        for dx, ch in enumerate(row):
            if ch == "k":
                d.rectangle([x0 + dx * cell, y0 + dy * cell, x0 + dx * cell + cell - 1, y0 + dy * cell + cell - 1],
                            fill=P[mat])


def number(d, text, x, y, cell=4, mat="white"):
    """Numer kolumny cyframi z sprites.DIGITS, środkiem w (x, y)."""
    from sprites import DIGITS
    w = len(text) * 4 * cell - cell
    for i, ch in enumerate(text):
        paint(d, DIGITS[ch], x - w / 2 + i * 4 * cell, y - 2.5 * cell, cell, mat)


# ---------- światło ----------

def grid(h, w):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return y, x


def lamp(h, w, cx, cy, rx, ry, power=0.7, halo=0.1):
    """Plama lampy górniczej w rozdzielczości renderu: jasny środek, miękka krawędź, słaba poświata
    dalej. W trybie "lampa" 0,32 to pełne światło, więcej to prześwietlony środek."""
    y, x = grid(h, w)
    d = np.hypot((x - cx) / rx, (y - cy) / ry)
    e = np.clip((1 - d) / 0.75, 0, 1)
    core = e * e * (3 - 2 * e)                               # płaski środek, krótki miękki brzeg
    return (power * core + halo * np.exp(-d ** 2 * 1.2)).astype(np.float32)


def nearness(h, w, vx, vy, depth=1.0):
    """0 w punkcie zbiegu, 1 przy krawędziach kadru: blisko kamery lampa świeci mocniej."""
    y, x = grid(h, w)
    n = np.maximum(np.abs(x - vx) / (w / 2), np.abs(y - vy) / (h / 2))
    return np.clip(n * depth, 0, 1).astype(np.float32)


def glow(h, w, cx, cy, r, power):
    """Mała kula światła (świeca, iskra, żarówka, ekran)."""
    y, x = grid(h, w)
    return (power * np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r))).astype(np.float32)
