"""Ekran tytułowy: nocny Lubin, a pod nim napis BORNIT wypełniony rudą z gniazda.

Obraz ma 320x180 (cały ekran gry), więc nie idzie przez renderer lokacji, ale używa tych samych
kolorów (palette.py), ditheringu Bayera i grafiki gniazda (content/scenes/gniazdo.png).

Użycie (z katalogu głównego repozytorium):
    py tools/graphics/title.py
Wynik w content/title/:
    tytul.png   tło bez ruchomych części
    winda.png   klatka windy, którą przeglądarka przesuwa po szybie
    tytul.json  gdzie co się rusza, w pikselach 320x180: tor windy, lampka na wieży, gasnące okna
Podgląd z windą: tools/graphics/out/tytul@4x.png.
"""
import json
import pathlib
import random

import numpy as np
from PIL import Image, ImageDraw

from palette import P, RAMPS, hx

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
W, H = 320, 180
GROUND = 82             # pierwszy wiersz pod ziemią
SHAFT = 258             # środek szybu: wypada nad literą T
LOGO_Y = 100
CELL = 7                # litera to siatka klocków 7x7 pikseli
GAP = 7
LIT = ("#f0d264", "#e6c650", "#fff2b0")
DARK_WINDOW = "#1a2448"

LETTERS = {
    "B": ["11110", "11011", "11011", "11110", "11011", "11011", "11110"],
    "O": ["01110", "11011", "11011", "11011", "11011", "11011", "01110"],
    "R": ["11110", "11011", "11011", "11110", "11110", "11011", "11011"],
    "N": ["110011", "111011", "111011", "111111", "110111", "110111", "110011"],
    "I": ["11"] * 7,
    "T": ["111111", "111111", "001100", "001100", "001100", "001100", "001100"],
}


def dithered(ramp, v):
    """Jasność 0..1 dla każdego piksela -> kolor z rampy, z ditheringiem Bayera 4x4."""
    bayer = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16
    yy, xx = np.mgrid[:H, :W]
    cols = np.stack([hx(c) for c in ramp])
    k = np.clip(v * (len(cols) - 1) + bayer[yy % 4, xx % 4] - 0.5, 0, len(cols) - 1)
    return cols[np.round(k).astype(int)]


def background(rnd):
    """Nocne niebo z łuną nad miastem, a pod ziemią skała w warstwach, jaśniejsza przy rudzie."""
    yy, xx = np.mgrid[:H, :W]
    sky = dithered(RAMPS["night"] + ["#4a4a78"], np.clip(yy / GROUND, 0, 1) * 0.95)
    layers = np.zeros((H, W))
    for _ in range(9):
        f, p, s = rnd.uniform(0.02, 0.09), rnd.uniform(0, 6), rnd.uniform(0.05, 0.2)
        layers += np.sin(xx * f + p + np.sin(yy * 0.1 + p) * 1.5 + yy * s * 3)
    glow = np.exp(-(((xx - W / 2) / 130) ** 2 + ((yy - LOGO_Y - 25) / 36) ** 2))
    rock = dithered(["#07060c", "#100e18"] + RAMPS["concrete"][:4],
                    np.clip(0.19 + layers * 0.022 + glow * 0.42 - (yy - GROUND) / H * 0.12, 0, 1))
    img = Image.fromarray(np.where((yy >= GROUND)[..., None], rock, sky).astype(np.uint8))
    d = ImageDraw.Draw(img)
    for _ in range(48):
        d.point((rnd.randrange(W), rnd.randrange(52)), fill=rnd.choice(["#9c98a6", "#5f78ba", "#43589a"]))
    return img


def far_town(d, rnd):
    """Daleki plan: same bryły i drzewa, bez szczegółów."""
    x = 0
    while x < W:
        w, h = rnd.randrange(14, 34), rnd.randrange(8, 24)
        d.rectangle([x, GROUND - h, x + w, GROUND - 1], fill="#1a2448")
        for _ in range(w // 9):
            d.point((x + rnd.randrange(2, w - 1), GROUND - rnd.randrange(4, h)), fill="#c49e30")
        x += w + rnd.randrange(0, 9)


def block(d, rnd, x, floors, stairs, windows):
    """Blok z wielkiej płyty. Klatka schodowa ma 14 pikseli: okna, spoiny płyt, balkony, świecące schody."""
    w, h = stairs * 14 + 2, floors * 6 + 3
    top = GROUND - h
    d.rectangle([x, top, x + w, GROUND - 1], fill="#151c3a")
    d.line([x, top, x + w, top], fill="#43589a")                       # krawędź dachu w świetle nieba
    d.line([x, top, x, GROUND - 1], fill="#1f2c58")
    for s in range(stairs):
        sx = x + 2 + s * 14
        if s:
            d.line([sx - 1, top + 1, sx - 1, GROUND - 1], fill="#0c0e1e")  # spoina między klatkami
        for f in range(floors):
            y = top + 3 + f * 6
            for wx in (sx + 1, sx + 9):
                on = rnd.random() < 0.36
                d.rectangle([wx, y, wx + 2, y + 2], fill=rnd.choice(LIT) if on else DARK_WINDOW)
                if on:
                    windows.append((wx, y))
            d.line([sx + 8, y + 3, sx + 12, y + 3], fill="#2e4078")        # balkon
            d.point((sx + 6, y + 1), fill="#9a7422" if rnd.random() < 0.7 else "#0c0e1e")  # okno na schodach
        d.rectangle([sx + 5, GROUND - 3, sx + 6, GROUND - 1], fill="#0c0e1e")
    # Na dachu wyjście z klatki i anteny telewizyjne.
    d.rectangle([x + w // 2 - 2, top - 3, x + w // 2 + 3, top - 1], fill="#151c3a")
    for ax in range(x + 5, x + w - 3, 13):
        d.line([ax, top - 5, ax, top - 1], fill="#2e3c66")
        d.line([ax - 1, top - 5, ax + 2, top - 5], fill="#2e3c66")


def town_hall(d, rnd, x):
    """Ratusz jak w scenie rynku: czerwony dach z lukarnami, wieża z zegarem i hełmem."""
    w, base, roof = 48, GROUND - 17, GROUND - 28
    d.rectangle([x, base, x + w, GROUND - 1], fill="#1f2c58")
    d.line([x, GROUND - 9, x + w, GROUND - 9], fill="#2e4078")
    for wx in range(x + 3, x + w - 2, 6):
        for y in (base + 3, base + 11):
            on = rnd.random() < 0.6
            d.rectangle([wx, y, wx + 1, y + 2], fill=rnd.choice(LIT) if on else DARK_WINDOW)
    d.polygon([(x - 2, base), (x + 5, roof), (x + w - 5, roof), (x + w + 2, base)], fill="#3a1219")
    d.line([x + 5, roof, x + w - 5, roof], fill="#5a1a1e")
    d.line([x - 2, base, x + w + 2, base], fill="#0c0e1e")
    for wx in (x + 8, x + 14, x + w - 15, x + w - 9):
        d.rectangle([wx, base - 6, wx + 1, base - 5], fill=LIT[0])
    c = x + w // 2
    d.polygon([(c - 8, base), (c, base - 7), (c + 8, base)], fill="#1f2c58")             # szczyt nad wejściem
    d.rectangle([c - 4, GROUND - 48, c + 4, roof + 3], fill="#1f2c58")
    d.line([c - 4, GROUND - 48, c - 4, roof + 3], fill="#2e4078")
    d.rectangle([c - 5, GROUND - 49, c + 5, GROUND - 48], fill="#2e4078")
    d.rectangle([c - 2, GROUND - 45, c + 2, GROUND - 41], fill="#fff2b0")                # tarcza zegara
    d.line([c, GROUND - 44, c, GROUND - 43], fill="#6a4e18")
    d.point((c + 1, GROUND - 43), fill="#6a4e18")
    d.rectangle([c - 1, GROUND - 37, c + 1, GROUND - 34], fill="#0c0e1e")
    d.polygon([(c - 4, GROUND - 50), (c - 2, GROUND - 56), (c + 2, GROUND - 56), (c + 4, GROUND - 50)], fill="#3a1219")
    d.rectangle([c - 1, GROUND - 60, c + 1, GROUND - 56], fill="#1f2c58")
    d.line([c, GROUND - 67, c, GROUND - 60], fill="#5a1a1e")
    d.rectangle([c - 3, GROUND - 5, c + 3, GROUND - 1], fill="#0c0e1e")


def tree(d, rnd, x, h):
    """Bezlistne drzewo na tle łuny."""
    d.line([x, GROUND - h, x, GROUND - 1], fill="#0c0e1e")
    for i in range(3, h - 2, 2):
        r = min(4, (h - i) // 2 + 1)
        for s in (-1, 1):
            d.line([x, GROUND - i, x + s * r, GROUND - i - r], fill="#0c0e1e")


def headframe(d):
    """Wieża szybu: dwie nogi z kratownicą, koło, zastrzał i budynek maszyny. Pod nią szyb do napisu."""
    top = GROUND - 60
    legs = lambda y: 5 + (y - top) * 0.13                              # rozstaw nóg rośnie ku dołowi
    d.rectangle([SHAFT + 24, GROUND - 14, SHAFT + 46, GROUND - 1], fill="#151c3a")
    d.line([SHAFT + 24, GROUND - 14, SHAFT + 46, GROUND - 14], fill="#43589a")
    for x in range(SHAFT + 27, SHAFT + 45, 4):
        d.rectangle([x, GROUND - 9, x + 1, GROUND - 7], fill=LIT[2])
    for o, c in ((0, "#5f5d72"), (1, "#2e2c3c")):
        d.line([SHAFT + 6 + o, top + 6, SHAFT + 30 + o, GROUND - 15], fill=c)            # zastrzał
    y = GROUND - 1
    while y - 9 > top:
        a, b = round(legs(y)), round(legs(y - 9))
        d.line([SHAFT - a, y, SHAFT + b, y - 9], fill="#45435a")
        d.line([SHAFT + a, y, SHAFT - b, y - 9], fill="#45435a")
        d.line([SHAFT - b, y - 9, SHAFT + b, y - 9], fill="#5f5d72")
        y -= 9
    for s in (-1, 1):
        d.line([SHAFT + s * round(legs(GROUND)), GROUND - 1, SHAFT + s * 5, top + 4], fill="#7d7a8c")
    d.rectangle([SHAFT - 7, top + 2, SHAFT + 7, top + 4], fill="#5f5d72")
    d.ellipse([SHAFT - 6, top - 9, SHAFT + 6, top + 3], outline="#9c98a6")
    for a, b in (((-6, -3), (6, -3)), ((0, -9), (0, 3)), ((-4, -7), (4, 1)), ((-4, 1), (4, -7))):
        d.line([SHAFT + a[0], top + a[1], SHAFT + b[0], top + b[1]], fill="#5f5d72")
    d.line([SHAFT, top - 13, SHAFT, top - 10], fill="#5f5d72")         # maszt, na nim lampka
    d.line([SHAFT, top + 4, SHAFT, GROUND - 1], fill="#7d7a8c")        # lina


def shaft(d):
    d.rectangle([SHAFT - 5, GROUND, SHAFT + 5, LOGO_Y - 3], fill="#07060c")
    for s, c in ((-6, "#7d7a8c"), (6, "#5f5d72")):
        d.line([SHAFT + s, GROUND, SHAFT + s, LOGO_Y - 3], fill=c)
    d.line([SHAFT, GROUND, SHAFT, LOGO_Y - 3], fill="#5f5d72")          # lina
    for y in range(GROUND + 4, LOGO_Y - 3, 5):
        d.point((SHAFT - 5, y), fill="#45435a")
        d.point((SHAFT + 5, y), fill="#45435a")


def cabin():
    """Klatka windy 9x10: mosiężna rama, w środku światło i siatka."""
    img = Image.new("RGBA", (9, 10), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 1, 8, 9], fill="#6a4e18")
    d.rectangle([1, 2, 7, 8], fill="#f0d264")
    d.rectangle([2, 3, 6, 6], fill="#fffbe8")
    d.line([4, 2, 4, 8], fill="#c49e30")
    d.line([1, 7, 7, 7], fill="#c49e30")
    d.line([0, 1, 8, 1], fill="#c9a227")
    d.line([3, 0, 5, 0], fill="#9c98a6")
    return img


def logo_mask():
    """Maska napisu. Schodki na rogach liter są ścięte na ukos."""
    img = Image.new("1", (W, H))
    d = ImageDraw.Draw(img)
    width = sum(len(rows[0]) * CELL + GAP for rows in (LETTERS[c] for c in "BORNIT")) - GAP
    x = (W - width) // 2
    for c in "BORNIT":
        rows = LETTERS[c]
        on = lambda r, k: 0 <= r < 7 and 0 <= k < len(rows[0]) and rows[r][k] == "1"
        for r in range(7):
            for k in range(len(rows[0])):
                l, t = x + k * CELL, LOGO_Y + r * CELL
                e, b = l + CELL - 1, t + CELL - 1
                if on(r, k):
                    d.rectangle([l, t, e, b], fill=1)
                    continue
                left, right, up, down = on(r, k - 1), on(r, k + 1), on(r - 1, k), on(r + 1, k)
                if c == "T" or left + right != 1 or up + down != 1:       # ścięte T wyglądałoby jak Y
                    continue
                corner = (l if left else e, t if up else b)            # róg, w którym stykają się klocki
                d.polygon([corner, (corner[0], b if up else t), (e if left else l, corner[1])], fill=1)
        x += len(rows[0]) * CELL + GAP
    return np.array(img)


def shifted(m, dx, dy):
    return np.roll(np.roll(m, dy, 0), dx, 1)


def logo(img):
    """Litery z rudy: wypełnienie z grafiki gniazda, jasna krawędź z lewej i z góry, ciemna wnęka w skale."""
    m = logo_mask()
    a = np.array(img).astype(np.int32)
    hole = np.zeros_like(m)
    for dx in range(-3, 4):
        for dy in range(-3, 5):
            if abs(dx) + abs(dy) < 6:
                hole |= shifted(m, dx, dy)
    a[hole] = hx(P["ink"])
    nest = np.array(Image.open(REPO / "content" / "scenes" / "gniazdo.png").convert("RGB")).astype(np.int32)
    vein = nest[24:76, 84:172]                                         # sama ruda, bez skrzynki i elektrod
    band = np.hstack([vein, vein[:, ::-1], vein, vein[:, ::-1]])[:, :W]
    ore = np.zeros_like(a)
    ore[LOGO_Y:LOGO_Y + 7 * CELL] = np.clip(band[:7 * CELL] * 1.18 + 10, 0, 255)
    a[m] = ore[m]
    for dx, dy, c in ((0, -1, "#3c1e5e"), (-1, 0, "#4a2672"), (1, 0, "#c080f0"), (0, 1, "#f0b8ff")):
        a[m & ~shifted(m, dx, dy)] = hx(c)
    return Image.fromarray(a.astype(np.uint8))


def draw():
    """Tło, klatka windy i opis ruchu."""
    rnd = random.Random(1987)
    img = background(rnd)
    d = ImageDraw.Draw(img)
    far_town(d, rnd)
    windows = []
    block(d, rnd, -4, 5, 3, windows)
    block(d, rnd, 45, 8, 3, windows)
    town_hall(d, rnd, 112)
    block(d, rnd, 182, 5, 4, windows)
    for x, h in ((41, 13), (93, 15), (99, 11), (106, 14), (168, 15), (175, 12), (312, 13)):
        tree(d, rnd, x, h)
    headframe(d)
    d.line([0, GROUND, W, GROUND], fill="#6e5a7a")
    shaft(d)
    img = logo(img)
    cab = cabin()
    seen = [w for w in windows if 0 < w[0] < W - 4]
    motion = {
        "lift": {"x": SHAFT - 4, "top": GROUND - 46, "bottom": LOGO_Y - 3 - cab.height},
        "lamp": {"x": SHAFT, "y": GROUND - 74},
        "windows": [{"x": x, "y": y} for x, y in rnd.sample(seen, 7)],
        "dark": DARK_WINDOW,
    }
    return img, cab, motion


def main():
    out, prev = REPO / "content" / "title", HERE / "out"
    out.mkdir(parents=True, exist_ok=True)
    prev.mkdir(parents=True, exist_ok=True)
    img, cab, motion = draw()
    img.save(out / "tytul.png")
    cab.save(out / "winda.png")
    (out / "tytul.json").write_text(json.dumps(motion, indent=2) + "\n", encoding="utf-8")
    shot = img.copy()
    lift = motion["lift"]
    shot.paste(cab, (lift["x"], (lift["top"] + lift["bottom"]) // 2), cab)
    shot.putpixel((motion["lamp"]["x"], motion["lamp"]["y"]), (255, 64, 32))
    shot.resize((W * 4, H * 4), Image.NEAREST).save(prev / "tytul@4x.png")
    print(f"tytul: {out / 'tytul.png'}")


if __name__ == "__main__":
    main()
