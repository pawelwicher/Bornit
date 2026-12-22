"""Sprite'y stawiane piksel po pikselu (postacie, cyfry, drobne obiekty).

Każdy znak w wierszu to kolor z palety sprite'a; znaki spoza palety są przezroczyste.
Rysuj postacie tutaj, nie z prostokątów w scenie: po zmniejszeniu straciłyby charakter.
"""
import numpy as np

from palette import NIGHT_TINT, hx


HENRYK = [
    "......kkkkk.....",
    ".....kcccCCk....",
    "....kcccccCCk...",
    "..kkkkkkkkkkk...",
    "....kfgffFk.....",
    "...kffgfffFk....",
    "..kfffffFFk.....",
    "....kffFFk......",
    ".....kFFk.......",
    "...kkjjjjkk.....",
    "..kjjjjjjJJk....",
    ".kjjjjjjjjJJk...",
    ".kjjkjjjjjJJk...",
    ".kjjkjjjjjjJk...",
    ".kjjkjjjjjjJk...",
    ".kjjkjjjjjjJk...",
    ".kjjkjjjjjjJk...",
    ".khhkjjjjjjJk...",
    ".khhkjjjjjjJk...",
    "kwwwkkjjjjjjk...",
    ".kw..kttttttk...",
    ".....kttkttk....",
    ".....kttkttk....",
    ".....kttkttk....",
    ".....kttkttk....",
    ".....kttkttk....",
    "....ksssksssk...",
    "...kssskssssk...",
]
HENRYK_PAL = {"k": "#0e0c14", "c": "#45435a", "C": "#5f5d72", "f": "#dc9a6a", "F": "#b8704a",
              "g": "#2e2c3c", "j": "#1f2c58", "J": "#2e4078", "h": "#dc9a6a", "w": "#9c98a6",
              "t": "#2e2c3c", "s": "#1c1a26"}
DIGITS = {
    "1": [".k.", "kk.", ".k.", ".k.", "kkk"],
    "3": ["kkk", "..k", ".kk", "..k", "kkk"],
    "4": ["k.k", "k.k", "kkk", "..k", "..k"],
    "7": ["kkk", "..k", ".k.", ".k.", ".k."],
}
# Wyrwana kłódka ze skoblem, leżąca w trawie (przed garażem 341).
KLODKA = [
    ".ss...",
    "s..s..",
    "s..s..",
    "kkkkk.",
    "kbbbkw",
    "kbkbkw",
    "kkkkk.",
]
KLODKA_PAL = {"k": "#1c1a26", "b": "#9c98a6", "s": "#bdb8c0", "w": "#5f5d72"}


def shade(pal, k, tint=NIGHT_TINT):
    """Paleta sprite'a w półmroku: kolory zmieszane z granatem (k=0 bez zmian, k=1 sam granat)."""
    t = hx(tint).astype(float)
    return {ch: "#%02x%02x%02x" % tuple(int(round(c)) for c in hx(col) * (1 - k) + t * k)
            for ch, col in pal.items()}


def stamp(img, rows, pal, x0, y0):
    for dy, row in enumerate(rows):
        for dx, ch in enumerate(row):
            if ch in pal and 0 <= y0 + dy < img.shape[0] and 0 <= x0 + dx < img.shape[1]:
                img[y0 + dy, x0 + dx] = hx(pal[ch])


def bike(img, x, y, dim=0.0):
    """Rower pana Henryka. dim: przyciemnienie po zmroku, jak w shade()."""
    c = shade({"k": "#0e0c14", "r": "#9c3229", "g": "#7d7a8c"}, dim)
    k, r, g = hx(c["k"]), hx(c["r"]), hx(c["g"])
    for cx in (x, x + 14):
        for a in np.linspace(0, 2 * np.pi, 40):
            img[int(round(y + 4.5 * np.sin(a))), int(round(cx + 4.5 * np.cos(a)))] = k
        img[y, cx] = g
    for (x0, y0), (x1, y1) in (((x, y), (x + 5, y - 6)), ((x + 5, y - 6), (x + 12, y - 6)),
                               ((x + 12, y - 6), (x + 14, y)), ((x + 5, y - 6), (x + 7, y)),
                               ((x + 7, y), (x, y)), ((x + 7, y), (x + 12, y - 6))):
        for t in np.linspace(0, 1, 16):
            img[int(round(y0 + (y1 - y0) * t)), int(round(x0 + (x1 - x0) * t))] = r
    img[y - 8, x + 3:x + 7] = k
    img[y - 9, x + 11:x + 15] = k
