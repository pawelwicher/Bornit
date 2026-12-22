"""Lokacja rynek_swit: epilog, rynek w Lubinie o świcie, sobota 5 grudnia 1987, 7:20.

Ta sama kamera i ten sam rynek co w scenes/rynek.py (rysuje go rynek.draw z parametrami świtu).
Latarnie jeszcze się palą, a ratusz i sklepy są zamknięte. Wariant zależy od zakończenia:

- rynek_swit_wolny: pusto, tylko w budce pali się światło, bo dzwoni w niej telefon;
- rynek_swit_zatopione: pada gęsty śnieg, szron na szybach budki, przez rynek ślady stóp;
- rynek_swit_ucieczka: zwykły ranek, pod mięsnym już stoją pierwsi w kolejce.

Każdy ma odmianę _k: obok gracza stoi K. (sprite K_STOI z sprites.py) i patrzy na ratusz.
"""
import random

from sprites import K_STOI, K_STOI_PAL, K_STOI_SNIEG, MIESO, MIESO_PAL, PEOPLE, PEOPLE_FAR, PEOPLE_PALS, shade, stamp

from scenes import rynek as R

VY = R.VY
_WOLNY = {"pora": "swit", "okna": 0.05, "budka_swiatlo": True}
_ZATOPIONE = {"pora": "swit_snieg", "okna": 0.08, "snieg": True}
_UCIECZKA = {"pora": "swit", "okna": 0.1, "kolejka": 4}
VARIANTS = {
    "rynek_swit_wolny": _WOLNY,
    "rynek_swit_wolny_k": {**_WOLNY, "k": True},
    "rynek_swit_zatopione": _ZATOPIONE,
    "rynek_swit_zatopione_k": {**_ZATOPIONE, "k": True, "slady": 2},
    "rynek_swit_ucieczka": _UCIECZKA,
    "rynek_swit_ucieczka_k": {**_UCIECZKA, "k": True},
}
DAWN_TINT = "#3a4070"                        # sprite'y w półmroku świtu: domieszka szarego fioletu
K_AT = (-4.6, 8.2)                           # K.: X i głębokość, po lewej stronie kamery


def draw(v):
    return R.draw(v)


def light(h, w, v):
    return R.light(h, w, v)


def snowfall(a, seed=5):
    """Padający śnieg: daleko drobne, szare płatki, blisko jaśniejsze i większe."""
    rnd = random.Random(seed)
    h, w = a.shape[:2]
    for _ in range(420):
        x, y = rnd.randrange(w), rnd.randrange(h)
        near = rnd.random() < 0.18
        c = (226, 226, 236) if near else (176, 176, 194) if rnd.random() < 0.6 else (150, 150, 172)
        a[y, x] = c
        if near:                                                              # duży płatek: 2 piksele w pionie
            a[min(h - 1, y + 1), x] = c
            if rnd.random() < 0.4:
                a[y, min(w - 1, x + 1)] = c


def post(a, v):
    """Szyld mięsnego, kolejka przy ucieczce, K. obok gracza, śnieg."""
    k = 0.3
    sx0, sx1 = R.SHOP
    x, y = R.pr((sx0 + sx1) / 2, 3.35, R.NEAR_Z)
    stamp(a, MIESO, shade(MIESO_PAL, k, DAWN_TINT), int(x / 2) - len(MIESO[0]) // 2, int(y / 2))
    pals = [shade(p, k, DAWN_TINT) for p in PEOPLE_PALS]
    for n in range(v.get("kolejka", 0)):                                      # pierwsi w kolejce do mięsnego
        kind = ("plaszcz", "chustka", "czapka", "chustka")[n]
        R.put(a, PEOPLE[kind], pals[(n * 5 + 3) % len(pals)], 11.2 - 0.8 * n, R.NEAR_Z - 1.4)
    if v.get("kolejka"):                                                      # ktoś jeszcze idzie przez rynek
        far = shade(PEOPLE_PALS[2], 0.45, "#6a6c90")
        R.put(a, PEOPLE_FAR["plaszcz"], far, -7.5, 39)
    if v.get("k"):
        pal = {**K_STOI_PAL, **(K_STOI_SNIEG if v.get("snieg") else {})}
        x, y = R.pr(K_AT[0], 0, K_AT[1])
        stamp(a, K_STOI, shade(pal, 0.12, DAWN_TINT), round(x / 2) - len(K_STOI[0]) // 2, round(y / 2) - len(K_STOI) + 1)
    if v.get("snieg"):
        snowfall(a)
