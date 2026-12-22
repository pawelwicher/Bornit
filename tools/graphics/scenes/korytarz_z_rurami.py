"""Lokacja korytarz_z_rurami: chodnik od windy do hali, widok w stronę windy, w świetle lampy.

Tąpnięcie zasypuje chodnik przy pierwszym wejściu, więc gracz nigdy nie widzi go pustego.
Warianty: rumowisko aż pod strop; rumowisko odgarnięte pod ściany, a w przejściu ładowarka
z opuszczoną łyżką; po drugim wstrząsie znowu rumowisko, spod którego wystaje łyżka ładowarki.
"""
import random

from PIL import Image, ImageDraw

import mine
from mine import Box, poly
from palette import P

W, H = 640, 240
VARIANTS = {
    "korytarz_z_rurami": {"pora": "lampa", "stan": "zasypane"},
    "korytarz_z_rurami_ladowarka": {"pora": "lampa", "stan": "odgarniete"},
    "korytarz_z_rurami_zasypana_ladowarka": {"pora": "lampa", "stan": "pod_gruzem"},
}
BOX = Box(320, 102, 212, 50, 428, 164)       # przekrój chodnika tam, gdzie leży rumowisko
K_RUBBLE = 1.0


def walls(d, kmin):
    """Ściany z warstwami, strop z kotwami, rury, kable, lutnia i zgaszone lampy od głębokości kmin."""
    b = BOX
    mine.shell(d, b, roof="g2", wall_l="g3", wall_r="g3", floor="g2", end="ink", kmin=kmin, kmax=6)
    for u, seed in ((0, 11), (1, 12)):
        mine.wall_strata(d, b, u, mine.ROCK_BANDS, seed, k0=kmin)
        fn = lambda s, v, u=u: b.pt(u, v, kmin + (6 - kmin) * s ** 2)  # noqa: E731
        mine.ore_flecks(d, fn, seed, n=70)
        mine.wet_streaks(d, fn, seed + 5, n=12)
    # strop: kotwy w trzech rzędach
    mine.bolts(d, b, (0.18, 0.5, 0.82), [kmin + (5 - kmin) * (i / 7) ** 1.8 for i in range(1, 8)])
    # lutnia pod stropem po lewej, kable na hakach po lewej ścianie
    mine.duct(d, b, 0.2, 0.09, 0.07, kmin, 6, mat="och1", ring="cu2")
    mine.cable(d, b, 0.0, 0.3, kmin, 6, hooks=6, sag=0.03)
    mine.cable(d, b, 0.0, 0.36, kmin, 6, hooks=6, sag=0.035, mat="g1")
    for k in (1.5, 2.6):
        mine.wall_lamp(d, b, 0.0, 0.22, k)
    # rury na wspornikach pod prawą ścianą: woda, powietrze i kable w pancerzu
    for k in (1.3, 1.9, 2.8, 4.2):
        x0, y0 = b.pt(0.93, 0.05, k)
        x1, y1 = b.pt(1.0, 0.05, k)
        d.line([(round(x0), round(y0)), (round(x1), round(y1))], fill=P["g1"], width=max(1, round(k / 1.5)))
    mine.pipe(d, b, 0.95, 0.09, 0.045, kmin, 6, fill="g3", hi="g4")
    mine.pipe(d, b, 0.93, 0.2, 0.035, kmin, 6, fill="cu2", hi="cu3")
    mine.pipe(d, b, 0.97, 0.3, 0.02, kmin, 6, fill="g1", hi="g3", flange_every=0)


def floor_wear(d, seed):
    """Błoto, kałuże i drobne kamienie na spągu."""
    rnd = random.Random(seed)
    for _ in range(6):
        x, y = rnd.uniform(120, 520), rnd.uniform(178, 232)
        w = rnd.uniform(20, 60) * (y - 102) / 120
        d.ellipse([x - w, y - w * 0.12, x + w, y + w * 0.12], fill=P["navy"])
    for _ in range(40):
        x, y = rnd.uniform(40, 600), rnd.uniform(170, 238)
        s = rnd.uniform(1.5, 4) * (y - 100) / 100
        d.ellipse([x - s, y - s * 0.6, x + s, y + s * 0.6], fill=P[rnd.choice(("g3", "g1", "g4"))])
    for _ in range(5):
        x, y = rnd.uniform(160, 480), rnd.uniform(185, 235)
        d.line([(x, y), (x + rnd.uniform(-30, 30), y + rnd.uniform(-3, 3))], fill=P["cu1"], width=2)


def bent_pipes(d):
    """Pogięte, zerwane rury wystające z rumowiska pod prawą ścianą."""
    b = BOX
    x0, y0 = b.pt(0.95, 0.09, 1.25)
    poly(d, [(x0 - 3, y0 - 3), (x0 + 3, y0 + 3), (x0 - 28, y0 + 46), (x0 - 36, y0 + 40)], "g3")
    x1, y1 = b.pt(0.93, 0.2, 1.25)
    poly(d, [(x1 - 2, y1 - 2), (x1 + 2, y1 + 2), (x1 - 46, y1 + 30), (x1 - 50, y1 + 24)], "cu2")


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    stan = v["stan"]
    b = BOX
    if stan == "odgarniete":
        walls(d, 0.2)
        # rumowisko zepchnięte pod obie ściany, przejście wolne w ciemność
        lx0, ly = b.pt(0, 1, 1.15)
        mine.rocks(d, lx0 - 30, lx0 + 92, ly + 6, ly - 86, seed=21, n=70, size=(9, 24))
        rx1, ry = b.pt(1, 1, 1.0)
        mine.rocks(d, rx1 - 80, rx1 + 40, ry + 6, ry - 60, seed=22, n=50, size=(8, 22))
        floor_wear(d, 4)
        # ładowarka pod prawą ścianą, przodem do kamery, z opuszczoną łyżką
        x, y = b.pt(0.86, 1, 1.5)
        mine.loader(d, x, y, s=1.05)
    else:
        walls(d, K_RUBBLE)
        floor_wear(d, 4)
        # rumowisko aż pod strop: od ściany do ściany
        x0, y0 = b.pt(0, 1, 1.25)
        x1, _ = b.pt(1, 1, 1.25)
        _, top = b.pt(0, 0, 1.0)
        mine.rocks(d, x0 - 40, x1 + 40, y0 + 8, top - 10, seed=23, n=210, size=(10, 30))
        bent_pipes(d)
        if stan == "pod_gruzem":
            # spod skał wystaje łyżka ładowarki, przechylona, z zębami do góry
            x, y = b.pt(0.42, 1, 1.5)
            poly(d, [(x - 70, y - 10), (x + 50, y - 30), (x + 58, y - 12), (x - 66, y + 10)], "och1")
            poly(d, [(x - 70, y - 10), (x + 50, y - 30), (x + 48, y - 36), (x - 72, y - 16)], "och2")
            for i in range(7):
                tx, ty = x - 64 + i * 18, y - 16 - i * 3.2
                poly(d, [(tx, ty), (tx + 6, ty - 1), (tx + 4, ty - 7)], "g3")
            mine.rocks(d, x - 30, x + 60, y + 16, y - 20, seed=24, n=22, size=(7, 13), fill=False)
    return img


def light(h, w, v):
    """Lampa górnicza na czole: plama na środku, mocniejsza blisko kamery, głąb w ciemności."""
    L = mine.lamp(h, w, 160, 66, 170, 96, power=0.36, halo=0.1)
    L = L * (0.6 + 0.5 * mine.nearness(h, w, 160, 51))
    if v["stan"] == "odgarniete":
        L -= 0.3 * mine.glow(h, w, 158, 50, 13, 1.0)        # przejście w głąb ginie w ciemności
    return L
