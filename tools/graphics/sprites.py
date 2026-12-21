"""Sprite'y stawiane piksel po pikselu (postacie, cyfry, drobne obiekty).

Każdy znak w wierszu to kolor z palety sprite'a; znaki spoza palety są przezroczyste.
Rysuj postacie tutaj, nie z prostokątów w scenie: po zmniejszeniu straciłyby charakter.
"""
import numpy as np

from palette import hx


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
DIGITS = {"1": [".k.", "kk.", ".k.", ".k.", "kkk"], "7": ["kkk", "..k", ".k.", ".k.", ".k."]}


def stamp(img, rows, pal, x0, y0):
    for dy, row in enumerate(rows):
        for dx, ch in enumerate(row):
            if ch in pal and 0 <= y0 + dy < img.shape[0] and 0 <= x0 + dx < img.shape[1]:
                img[y0 + dy, x0 + dx] = hx(pal[ch])


def bike(img, x, y):
    k, r, g = hx("#0e0c14"), hx("#9c3229"), hx("#7d7a8c")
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
