"""Renderer pixel-art dla scen BORNIT-a.

Scena (tools/graphics/scenes/<id>.py) rysuje obraz 640x240 w kolorach-materiałach z palette.P
i udostępnia:
    VARIANTS        -> opcjonalnie: nazwa grafiki -> parametry, np. {"rynek_wieczor": {"pora": "wieczor"}};
                       bez tego jedna grafika o nazwie sceny i parametrach {}
    draw(v)         -> PIL.Image 640x240
    light(h, w, v)  -> np.ndarray float32 (h x w): dodatek do jasności (światło, cień, mgiełka)
    post(a, v)      -> opcjonalnie: sprite'y nakładane na gotowy obraz (np. postacie)
Scena z niebem podaje VY: wysokość horyzontu w 640x240 (do gradientu nieba po zmroku).
Parametr "pora" ("dzien", "wieczor", "noc", "swit", "swit_snieg") ściemnia i ochładza cały obraz. Ciepłe kolory zostają
tylko tam, gdzie light() daje światło (latarnie, okna, żarówka), a materiał "och3" świeci sam.

Renderer zmniejsza scenę do 320x120, każdemu materiałowi przypisuje rampę odcieni (palette.MAT),
dodaje światło, fakturę i dithering Bayera, a kontury barwi najciemniejszym odcieniem sąsiada.

Użycie (z katalogu głównego repozytorium):
    py tools/graphics/render_px.py                 # wszystkie sceny
    py tools/graphics/render_px.py garaz_117       # jedna scena ze wszystkimi wariantami
Wynik: content/scenes/<nazwa>.png (320x120, do gry) i tools/graphics/out/<nazwa>@4x.png (podgląd).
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

from palette import P, RAMPS, MAT, GLOW, TEX_AMP, NIGHT_TINT, LAMP_TINT, hx  # noqa: E402

KEYS = list(P.keys())
INK = KEYS.index("ink")
_CODE = {int(r) << 16 | int(g) << 8 | int(b): i for i, (r, g, b) in enumerate(hx(P[k]) for k in KEYS)}
SKY_KEYS = ("sky", "blue3")

# Pora dnia. Jasność materiału po zmroku: v * (1 - mul) - add, więc jasne ściany ciemnieją
# mocniej niż ciemne. Do tego ochłodzenie cieni (domieszka granatu), rampa nieba i jasność
# nieba u góry i przy horyzoncie.
PORY = {
    "dzien": {"mul": 0.0, "add": 0.0, "cool": 0.0, "sky": "sky", "sky_top": None, "sky_bottom": None},
    "wieczor": {"mul": 0.45, "add": 0.1, "cool": 0.45, "sky": "dusk", "sky_top": 0.05, "sky_bottom": 0.95},
    "noc": {"mul": 0.5, "add": 0.1, "cool": 0.6, "sky": "night", "sky_top": 0.1, "sky_bottom": 0.75},
    # Świt (epilog): jaśniej niż wieczorem, cienie w szarym fiolecie zamiast granatu, latarnie
    # jeszcze się palą. swit_snieg: zaciągnięte niebo, płaskie światło, mniej koloru.
    "swit": {"mul": 0.3, "add": 0.05, "cool": 0.38, "tint": "#3a4070", "sky": "dawn", "sky_top": 0.1,
             "sky_bottom": 1.0},
    "swit_snieg": {"mul": 0.24, "add": 0.04, "cool": 0.34, "tint": "#50557a", "sky": "snowsky", "sky_top": 0.2,
                   "sky_bottom": 0.95},
    # Pod ziemią (akt II). "dark": ciemność, z której światło z light() wydobywa materiał w pełnym
    # kolorze (0 ciemno, 0,3 pełne światło, więcej to prześwietlony środek plamy). "tint": domieszka
    # w cieniu, "lamp" i "lamp_k": domieszka w świetle.
    # lampa: tylko lampa górnicza i to, co świeci samo (świeca, iskry, ekran); światło białe, lekko ciepłe.
    "lampa": {"mul": 0.85, "add": 0.16, "cool": 0.72, "tint": "#06070f", "lamp": "#f6e4c4", "lamp_k": 0.14,
              "dark": True, "sky": "night", "sky_top": 0.05, "sky_bottom": 0.3},
    # awaryjne: czerwone światło awaryjne w zalanym laboratorium.
    "awaryjne": {"mul": 0.7, "add": 0.1, "cool": 0.6, "tint": "#2a0408", "lamp": "#e8402c", "lamp_k": 0.42,
                 "dark": True, "sky": "night", "sky_top": 0.05, "sky_bottom": 0.3},
    # jarzeniowki: jasne wnętrze w zimnym, lekko zielonkawym świetle (stacja przy windzie, laboratorium).
    "jarzeniowki": {"mul": 0.0, "add": 0.0, "cool": 0.12, "tint": "#a0d4c8", "lamp": "#a0d4c8", "lamp_k": 0.12,
                    "sky": "sky", "sky_top": None, "sky_bottom": None},
}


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


def cooled(cols, k, tint=NIGHT_TINT):
    """Rampa zabarwiona: każdy odcień zmieszany z kolorem tint w proporcji k (domyślnie granat półmroku)."""
    t = hx(tint).astype(np.float32)
    return np.stack([np.round(hx(c) * (1 - k) + t * k) for c in cols]).astype(np.uint8)


def render(idx, light, pora="dzien", horizon=None):
    """horizon: wiersz horyzontu w 320x120. Po zmroku niebo jaśnieje ku niemu, a kałuże odbijają łunę."""
    h, w = idx.shape
    horizon = horizon or h
    p = PORY[pora]
    tex = textures(h, w)
    thr = np.tile(bayer4(), (h // 4 + 1, w // 4 + 1))[:h, :w]
    thr2 = (thr + 0.5) % 1.0                                 # drugi próg: przejście światło/półmrok
    # Gdzie scena daje światło (latarnia, okno), kolory zostają ciepłe; dalej przechodzą w granat.
    warm = np.clip(np.maximum(light, 0) / 0.2, 0, 1) > thr2
    if p.get("dark"):                                        # pod ziemią ciepło dopiero w plamie światła
        warm = np.clip((light - 0.06) / 0.25, 0, 1) > thr2
    out = np.zeros((h, w, 3), np.uint8)
    ys = np.arange(h)[:, None] * np.ones((1, w))
    for i, key in enumerate(KEYS):
        m = idx == i
        if not m.any() or i == INK:
            continue
        ramp, base, t = MAT[key]
        glows = ramp in GLOW                                 # żarówki, okna, lampy, ekran świecą same
        sky = key in SKY_KEYS
        v = np.full((h, w), base, np.float32)
        if t:
            v = v + TEX_AMP[t] * tex[t]
        if sky:                                              # niebo: gradient do horyzontu
            if p["sky_top"] is None:
                v = base - 0.25 + 0.45 * (ys / max(1, ys[m].max()))
            else:
                # Pod horyzontem (kałuże) odbicie lustrzane: bliska kałuża odbija ciemne niebo nad głową.
                k = np.clip(np.where(ys <= horizon, ys, 2 * horizon - ys) / horizon, 0, 1)
                v = p["sky_top"] + (p["sky_bottom"] - p["sky_top"]) * k ** 1.5
            ramp = p["sky"]
        elif glows:
            v = v + light
        elif p.get("dark"):
            # Pod ziemią światło nie dodaje jasności do ciemności, tylko odsłania materiał:
            # w pełnym świetle ma swoją jasność i fakturę, a środek plamy jest prześwietlony.
            lit = np.clip(light / 0.32, 0, 1) ** 0.8
            dim = v * (1 - p["mul"]) - p["add"]
            v = dim + (v - dim) * lit + np.minimum(light, 0) + 0.4 * np.maximum(light - 0.32, 0)
        else:
            v = v * (1 - p["mul"]) - p["add"] + light
        cols = RAMPS[ramp]
        q = np.clip(v, 0, 1) * (len(cols) - 1)
        lo = np.floor(q).astype(int)
        pick = np.clip(lo + (q - lo > thr), 0, len(cols) - 1)
        pal = np.stack([hx(c) for c in cols])
        if p["cool"] and not glows and not sky:
            night = cooled(cols, p["cool"], p.get("tint", NIGHT_TINT))
            # w świetle lampy odcień cieplejszy (pod ziemią: barwa lampy górniczej albo awaryjnej)
            lamp = cooled(cols, p.get("lamp_k", 0.22), p.get("lamp", LAMP_TINT))
            out[m] = np.where(warm[m][:, None], lamp[pick[m]], night[pick[m]])
        else:
            out[m] = pal[pick[m]]
    # Kolorowe kontury: najciemniejszy odcień rampy dominującego sąsiada (po zmroku ochłodzony).
    for y, x in zip(*np.nonzero(idx == INK)):
        nb = [idx[yy, xx] for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1))
              if 0 <= yy < h and 0 <= xx < w and idx[yy, xx] != INK]
        if not nb:
            out[y, x] = hx("#0e0c14")
            continue
        key = KEYS[max(set(nb), key=nb.count)]
        ramp_name, base, _ = MAT[key]
        if base <= 0.25:
            out[y, x] = hx("#0e0c14")
        elif p["cool"] and ramp_name not in GLOW and not warm[y, x]:
            out[y, x] = cooled(RAMPS[ramp_name][:1], p["cool"], p.get("tint", NIGHT_TINT))[0]
        else:
            out[y, x] = hx(RAMPS[ramp_name][0])
    return out


def variants(mod, name):
    """Grafiki sceny: nazwa -> parametry. Bez VARIANTS jedna grafika o nazwie sceny."""
    return getattr(mod, "VARIANTS", None) or {name: {}}


def render_scene(name):
    """Wszystkie warianty sceny: nazwa grafiki -> obraz 320x120 (np.ndarray RGB)."""
    mod = importlib.import_module(f"scenes.{name}")
    out = {}
    for vname, v in variants(mod, name).items():
        idx = downsample(to_index(mod.draw(v)))
        horizon = getattr(mod, "VY", None)
        a = render(idx, mod.light(*idx.shape, v), v.get("pora", "dzien"), horizon / 2 if horizon else None)
        if hasattr(mod, "post"):
            mod.post(a, v)
        out[vname] = a
    return out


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
        for vname, arr in render_scene(name).items():
            img = Image.fromarray(arr)
            img.save(out / f"{vname}.png")
            img.resize((img.width * 4, img.height * 4), Image.NEAREST).save(prev / f"{vname}@4x.png")
            print(f"{vname}: {out / (vname + '.png')}")


if __name__ == "__main__":
    main()
