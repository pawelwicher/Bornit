"""Lokacja gniazdo: gniazdo rudy, pamięć BORNIT-a, w świetle lampy.

Krótka komora wykuta w skale. Na wprost ściana rudy: bornit mieni się fioletem, granatem i miedzią
jak pawie pióro, nabity elektrodami jak poduszka szpilkami; od elektrod druty schodzą do wiązki
kabli, która biegnie po spągu z laboratorium. Na wysokości oczu metalowa skrzynka z pustym slotem
i dwiema lampkami. Pod lewą ścianą gruba rura z wodą przeciwpożarową, z zaworem z czerwonym kołem,
kończy się dyszą przy ścianie rudy.

Warianty: z zasilaniem (lampki przy slocie świecą, między elektrodami trzeszczą iskierki); bez
zasilania (lampki zgasłe, cisza); BORNIT wolny (ruda jarzy się od środka fioletem, w slocie płytka
modemu z diodami, sprite).
"""
import math
import random

from PIL import Image, ImageDraw

import mine
from mine import Box, poly, rect
from palette import P

W, H = 640, 240
VARIANTS = {
    "gniazdo": {"pora": "lampa", "stan": "zasilane"},
    "gniazdo_bez_zasilania": {"pora": "lampa", "stan": "bez_zasilania"},
    "gniazdo_wolny": {"pora": "lampa", "stan": "wolny"},
}
BOX = Box(320, 98, 150, 26, 490, 172)
SLOT_BOX = (346, 404, 66, 112)                # skrzynka ze slotem: x, x, y, y
VALVE_K = 1.35                                # zawór na rurze: głębokość


def ore_outline(b):
    """Zarys złoża na ścianie w głębi: nieregularna bryła, dookoła szara skała."""
    rnd = random.Random(76)
    cx, cy = (b.l + b.r) / 2, (b.t + b.b) / 2 + 4
    rx, ry = (b.r - b.l) * 0.5, (b.b - b.t) * 0.47
    pts = []
    for i in range(28):
        a = 2 * math.pi * i / 28
        k = rnd.uniform(0.86, 1.04)
        x = cx + rx * k * max(-1.0, min(1.0, 1.25 * math.cos(a)))
        y = cy + ry * k * max(-1.0, min(1.0, 1.3 * math.sin(a)))
        pts.append((min(b.r, max(b.l, x)), min(b.b, max(b.t, y))))
    return pts


def ore_face(img, b, glowing):
    """Złoże bornitu: warstwy fioletu, granatu i miedzi z plamami jak na pawim piórze, rysowane na
    osobnej warstwie i wklejane w zarys złoża (maska)."""
    layer = Image.new("RGB", (W, H), P["vi1"])
    d = ImageDraw.Draw(layer)
    fn = lambda s, v: (b.l + (b.r - b.l) * s, b.t + (b.b - b.t) * v)  # noqa: E731
    bands = [(0.0, 0.16, "vi2"), (0.16, 0.24, "cu3"), (0.24, 0.42, "vi1"), (0.42, 0.5, "navy"),
             (0.5, 0.66, "vi2"), (0.66, 0.72, "cu2"), (0.72, 0.86, "vi1"), (0.86, 1.0, "navy")]
    mine.strata(d, fn, bands, seed=77, steps=14, wobble=0.06)
    rnd = random.Random(78)
    for _ in range(46):                                                     # opalizujące plamy
        x, y = fn(rnd.uniform(0.0, 1.0), rnd.uniform(0.05, 1.0))
        rx, ry = rnd.uniform(5, 20), rnd.uniform(3, 10)
        mat = rnd.choice(("vi3", "cu4", "blue2", "vi2", "cu3", "vi3"))
        pts = [(x + rx * math.cos(a) * rnd.uniform(0.5, 1.15), y + ry * math.sin(a) * rnd.uniform(0.5, 1.15))
               for a in [i * math.pi / 4 for i in range(8)]]
        poly(d, pts, mat, None)
    mine.ore_flecks(d, fn, 79, n=140, v0=0.0, v1=1.0, mats=("cu5", "vi3", "cu4"))
    if glowing:                                                             # żyły świecące od środka
        for _ in range(10):
            x, y = fn(rnd.uniform(0.05, 0.95), rnd.uniform(0.1, 0.9))
            pts = [(x, y)]
            for _ in range(6):
                x, y = x + rnd.uniform(-24, 24), y + rnd.uniform(-9, 9)
                pts.append((x, y))
            line = [(round(px), round(py)) for px, py in pts]
            d.line(line, fill=P["vi3"], width=7)
            d.line(line, fill=P["vig"], width=3)
    mask = Image.new("L", (W, H), 0)
    outline = ore_outline(b)
    ImageDraw.Draw(mask).polygon([(round(x), round(y)) for x, y in outline], fill=255)
    img.paste(layer, (0, 0), mask)
    ImageDraw.Draw(img).polygon([(round(x), round(y)) for x, y in outline], outline=P["ink"])
    return mask


def electrodes(d, b, mask, sparks):
    """Elektrody wbite w rudę gęsto jak szpilki w poduszkę: pręt ku kamerze z jasnym łebkiem."""
    rnd = random.Random(80)
    tips = []
    for row in range(7):
        y = b.t + 14 + row * 20 + rnd.uniform(-3, 3)
        for col in range(14):
            x = b.l + 10 + col * 25 + (row % 2) * 12 + rnd.uniform(-4, 4)
            if SLOT_BOX[0] - 6 < x < SLOT_BOX[1] + 6 and SLOT_BOX[2] - 6 < y < SLOT_BOX[3] + 6:
                continue
            if not (0 <= x < W and 0 <= y < H) or mask.getpixel((round(x), round(y))) == 0:
                continue
            tips.append((x, y))
    for x, y in tips:                                                       # pręty sterczą ku kamerze
        ex, ey = x + (x - b.vx) * 0.05, y + (y - b.vy) * 0.05 + 2
        d.line([(round(x), round(y)), (round(ex), round(ey))], fill=P["g3"], width=2)
        d.rectangle([round(ex) - 1, round(ey) - 1, round(ex) + 1, round(ey) + 1], fill=P["g5"])
    if sparks:                                                              # ciche trzaski między elektrodami
        for i in (5, 17, 33):
            if i + 1 < len(tips):
                (x0, y0), (x1, y1) = tips[i], tips[i + 1]
                mx, my = (x0 + x1) / 2, (y0 + y1) / 2 - 4
                d.line([(round(x0), round(y0)), (round(mx), round(my)), (round(x1), round(y1))], fill=P["vig"], width=2)
    return tips


def slot_box(d, lamps_on):
    """Metalowa skrzynka ze slotem na płytkę, dwie lampki, gruby kabel w dół."""
    x0, x1, y0, y1 = SLOT_BOX
    d.line([((x0 + x1) // 2, y1), ((x0 + x1) // 2 + 6, BOX.b)], fill=P["ink"], width=6)
    rect(d, x0, y0, x1, y1, "g3")
    rect(d, x0 + 3, y0 + 3, x1 - 3, y1 - 3, "g3", "g2")
    rect(d, x0 + 8, y0 + 22, x1 - 20, y0 + 29, "ink")                       # slot
    rect(d, x0 + 6, y0 + 20, x1 - 18, y0 + 22, "g5", None)
    for x in range(x0 + 6, x1 - 4, 8):                                      # śruby
        for y in (y0 + 5, y1 - 7):
            d.rectangle([x, y, x + 1, y + 1], fill=P["g1"])
    for y in (y0 + 14, y0 + 26):                                            # lampki obok slotu
        d.ellipse([x1 - 15, y, x1 - 9, y + 6], fill=P["ph2" if lamps_on else "g1"], outline=P["ink"])


def pipe_and_valve(d, b):
    """Rura przeciwpożarowa pod lewą ścianą, zawór z czerwonym kołem, dysza przy rudzie."""
    mine.pipe(d, b, 0.035, 0.88, 0.035, 1.0, 3.2, fill="red2", hi="red3", flange_every=0.5)
    x, y = b.pt(0.035, 0.88, VALVE_K)
    rect(d, x - 10, y - 14, x + 10, y + 10, "g3")                           # korpus zaworu
    d.line([(round(x), round(y - 14)), (round(x), round(y - 30))], fill=P["g4"], width=4)   # trzpień
    cx, cy, r = x + 2, y - 34, 15                                           # czerwone koło
    d.ellipse([cx - r, cy - r * 0.8, cx + r, cy + r * 0.8], outline=P["red3"], width=4)
    for a in (0, math.pi / 3, 2 * math.pi / 3):
        d.line([(round(cx - r * math.cos(a)), round(cy - r * 0.8 * math.sin(a))),
                (round(cx + r * math.cos(a)), round(cy + r * 0.8 * math.sin(a)))], fill=P["red2"], width=2)
    d.ellipse([cx - 4, cy - 3, cx + 4, cy + 3], fill=P["g4"], outline=P["ink"])
    x, y = b.pt(0.035, 0.88, 1.0)                                           # dysza
    rect(d, x - 2, y - 8, x + 12, y + 4, "g3")


def draw(v):
    img = Image.new("RGB", (W, H), P["ink"])
    d = ImageDraw.Draw(img)
    b = BOX
    stan = v["stan"]
    mine.shell(d, b, roof="g2", wall_l="g3", wall_r="g2", floor="g2", end="g3", kmin=1, kmax=4)
    for u, seed in ((0, 81), (1, 82)):
        mine.wall_strata(d, b, u, mine.ROCK_BANDS, seed, k0=1.0, k1=4.0)
        fs = lambda s, vv, u=u: b.pt(u, vv, 1.0 + 0.5 * s)  # noqa: E731
        mine.ore_flecks(d, fs, seed + 5, n=40, v0=0.15, v1=0.9, mats=("vi2", "vi1", "cu3"))
    mine.strata(d, lambda s, vv: (b.l + (b.r - b.l) * s, b.t + (b.b - b.t) * vv), mine.ROCK_BANDS, seed=83)
    mine.bolts(d, b, (0.25, 0.5, 0.75), [1.2, 1.5, 2.0, 2.8])
    mask = ore_face(img, b, stan == "wolny")
    # wiązka kabli z laboratorium po spągu do ściany rudy
    for i, u in enumerate((0.42, 0.5, 0.58)):
        a, c = b.pt(u + (i - 1) * 0.05, 1, 3.0), b.pt(u, 1, 1.0)
        d.line([tuple(map(round, a)), tuple(map(round, c))], fill=P["ink"], width=6)
        d.line([(round(a[0]), round(a[1]) - 2), (round(c[0]), round(c[1]) - 2)], fill=P["g1"], width=1)
        for j in range(3):                                                  # kable rozchodzą się w rudę
            ex = c[0] + (j - 1) * 14 + (i - 1) * 8
            d.line([(round(c[0]), round(c[1])), (round(ex), round(c[1] - 18 - 10 * j))], fill=P["ink"], width=3)
    electrodes(d, b, mask, stan == "zasilane")
    slot_box(d, stan != "bez_zasilania")
    pipe_and_valve(d, b)
    return img


def light(h, w, v):
    L = mine.lamp(h, w, 162, 56, 160, 80, power=0.36, halo=0.1)
    L = L * (0.55 + 0.55 * mine.nearness(h, w, 160, 49))
    x, y = BOX.pt(0.035, 0.7, VALVE_K)
    L += mine.lamp(h, w, x / 2, y / 2, 22, 22, power=0.12, halo=0.0)       # zawór przy lewej ścianie
    if v["stan"] == "wolny":                                                # ruda świeci od środka
        L += 0.12 * (1 - mine.lamp(h, w, 160, 50, 85, 37, power=1.0, halo=0.0)) * mine.lamp(h, w, 160, 50, 170, 80, power=1.0, halo=0.0)
    elif v["stan"] == "zasilane":
        x0, x1, y0, _ = SLOT_BOX
        L += mine.glow(h, w, (x0 + 13) / 2, (y0 + 11) / 2, 5, 0.12)
    return L


def post(a, v):
    """Płytka modemu w slocie (BORNIT wolny)."""
    if v["stan"] != "wolny":
        return
    from sprites import PLYTKA_W_SLOCIE, PLYTKA_W_SLOCIE_PAL, stamp
    x0, x1, y0, _ = SLOT_BOX
    rows = PLYTKA_W_SLOCIE
    stamp(a, rows, PLYTKA_W_SLOCIE_PAL, (x0 + x1) // 4 - len(rows[0]) // 2, (y0 + 22) // 2 - 2)
