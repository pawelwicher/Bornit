"""Renderer pixel-art dla scen BORNIT-a.

Scena (tools/graphics/scenes/<id>.py) rysuje obraz 640x240 w kolorach-materiałach z palette.P
i udostępnia:
    draw()        -> PIL.Image 640x240
    light(h, w)   -> np.ndarray float32 (h x w): dodatek do jasności (światło, cień, mgiełka)
    post(a)       -> opcjonalnie: sprite'y nakładane na gotowy obraz (np. postacie)

Renderer zmniejsza scenę do 320x120, każdemu materiałowi przypisuje rampę odcieni (palette.MAT),
dodaje światło, fakturę i dithering Bayera, a kontury barwi najciemniejszym odcieniem sąsiada.

Użycie (z katalogu głównego repozytorium):
    py tools/graphics/render_px.py                 # wszystkie sceny
    py tools/graphics/render_px.py garaz_117       # jedna scena
Wynik: content/scenes/<id>.png (320x120, do gry) i tools/graphics/out/<id>@4x.png (podgląd).
"""
import argparse
import importlib
import pathlib
import sys

import cv2
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))

from palette import P, RAMPS, MAT, TEX_AMP, hx  # noqa: E402

KEYS = list(P.keys())
INK = KEYS.index("ink")
_CODE = {int(r) << 16 | int(g) << 8 | int(b): i for i, (r, g, b) in enumerate(hx(P[k]) for k in KEYS)}
SKY_KEYS = ("sky", "blue3")


def to_index(img):
    """Obraz w kolorach-materiałach -> tablica indeksów materiałów (nieznany kolor = kontur)."""
    a = np.asarray(img.convert("RGB")).astype(np.int32)
    code = a[..., 0] << 16 | a[..., 1] << 8 | a[..., 2]
    out = np.full(code.shape, INK, np.int32)
    for c, i in _CODE.items():
        out[code == c] = i
    return out


def downsample(idx, bw=2, bh=2, ink_min=2):
    """Blok bw x bh -> piksel: kontur, jeśli zajmuje >= ink_min pikseli, inaczej dominujący materiał."""
    h, w = idx.shape
    blocks = idx.reshape(h // bh, bh, w // bw, bw).transpose(0, 2, 1, 3).reshape(h // bh, w // bw, -1)
    counts = np.stack([(blocks == i).sum(-1) for i in range(len(KEYS))], -1)
    ink = counts[..., INK] >= ink_min
    counts[..., INK] = -1
    out = counts.argmax(-1)
    out[ink] = INK
    return out


def bayer4():
    b = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]])
    return (b + 0.5) / 16


def textures(h, w, seed=7):
    rng = np.random.RandomState(seed)

    def norm(a):
        a = a - a.mean()
        return a / (np.abs(a).max() + 1e-6)

    fine = cv2.GaussianBlur(rng.rand(h, w).astype(np.float32), (0, 0), 1.6)
    stains = cv2.GaussianBlur(rng.rand(h, w).astype(np.float32), (0, 0), 5.0)
    return {
        "speck": norm(norm(fine) * 0.5 + norm(stains)),
        "streak": norm(cv2.blur(rng.rand(h, w).astype(np.float32), (1, 9))),
        "grain": norm(cv2.blur(rng.rand(h, w).astype(np.float32), (11, 1))),
        "leaf": norm(cv2.GaussianBlur(rng.rand(h, w).astype(np.float32), (0, 0), 0.6)),
    }


def render(idx, light):
    h, w = idx.shape
    tex = textures(h, w)
    thr = np.tile(bayer4(), (h // 4 + 1, w // 4 + 1))[:h, :w]
    out = np.zeros((h, w, 3), np.uint8)
    ys = np.arange(h)[:, None] * np.ones((1, w))
    for i, key in enumerate(KEYS):
        m = idx == i
        if not m.any() or i == INK:
            continue
        ramp, base, t = MAT[key]
        v = np.full((h, w), base, np.float32) + light
        if key in SKY_KEYS:                                  # niebo: gradient do horyzontu
            v = base - 0.25 + 0.45 * (ys / max(1, ys[m].max()))
        if t:
            v = v + TEX_AMP[t] * tex[t]
        cols = RAMPS[ramp]
        q = np.clip(v, 0, 1) * (len(cols) - 1)
        lo = np.floor(q).astype(int)
        pick = np.clip(lo + (q - lo > thr), 0, len(cols) - 1)
        pal = np.stack([hx(c) for c in cols])
        out[m] = pal[pick[m]]
    # Kolorowe kontury: najciemniejszy odcień rampy dominującego sąsiada.
    for y, x in zip(*np.nonzero(idx == INK)):
        nb = [idx[yy, xx] for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1))
              if 0 <= yy < h and 0 <= xx < w and idx[yy, xx] != INK]
        if not nb:
            out[y, x] = hx("#0e0c14")
            continue
        key = KEYS[max(set(nb), key=nb.count)]
        ramp = RAMPS[MAT[key][0]]
        out[y, x] = hx(ramp[0]) if MAT[key][1] > 0.25 else hx("#0e0c14")
    return out


def render_scene(name):
    mod = importlib.import_module(f"scenes.{name}")
    idx = downsample(to_index(mod.draw()))
    a = render(idx, mod.light(*idx.shape))
    if hasattr(mod, "post"):
        mod.post(a)
    return a


def all_scenes():
    return sorted(p.stem for p in (HERE / "scenes").glob("*.py") if p.stem != "__init__")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("scenes", nargs="*", help="id scen (domyślnie wszystkie)")
    ap.add_argument("--out", default=str(REPO / "content" / "scenes"))
    ap.add_argument("--preview", default=str(HERE / "out"))
    a = ap.parse_args()
    out, prev = pathlib.Path(a.out), pathlib.Path(a.preview)
    out.mkdir(parents=True, exist_ok=True)
    prev.mkdir(parents=True, exist_ok=True)
    for name in a.scenes or all_scenes():
        img = Image.fromarray(render_scene(name))
        img.save(out / f"{name}.png")
        img.resize((img.width * 4, img.height * 4), Image.NEAREST).save(prev / f"{name}@4x.png")
        print(f"{name}: {out / (name + '.png')}")


if __name__ == "__main__":
    main()
