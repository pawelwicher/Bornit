"""Podgląd ekranu gry: grafika lokacji (320x120 -> 640x240) + panel tekstu 640x120.

Pokazuje każdą grafikę razem z prawdziwym opisem lokacji z content/texts/pl, tak jak w grze.
Użycie (z katalogu głównego repozytorium, po render_px.py):
    py tools/graphics/screen_mock.py                  # wszystkie sceny i warianty
    py tools/graphics/screen_mock.py aleja_przed_117  # jedna scena ze wszystkimi wariantami
Wynik: tools/graphics/out/ekran_<nazwa>.png (1280x720).
"""
import importlib
import json
import pathlib
import re
import sys
import textwrap

from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
from palette import P  # noqa: E402
from render_px import all_scenes, variants  # noqa: E402

# Press Start 2P (licencja OFL, fonts/OFL.txt) jest tymczasowa: docelowo font 8x16.
FONTS = [HERE / "fonts" / "PressStart2P-latin.ttf", HERE / "fonts" / "PressStart2P-latin-ext.ttf"]
_pil = [ImageFont.truetype(str(f), 8) for f in FONTS]
_cmaps = [TTFont(str(f)).getBestCmap() for f in FONTS]

# Zegar i teksty do podglądu wariantu. Bez wpisu: sobota 10:00 i opis t.<lokacja>.opis,
# a dla wariantu „_wieczor” sobota 19:00 i t.<lokacja>.opis_wieczor, jeśli taki tekst jest.
PREVIEW = {
    "garaz_117_kartka": ("SOBOTA 28.11.1987  8:15", ["t.garaz_117.opis"]),
    "garaz_117": ("SOBOTA 28.11.1987 19:20", ["t.garaz_117.opis"]),
    "aleja_przed_117": ("SOBOTA 28.11.1987  8:16", ["t.aleja_przed_117.opis", "t.henryk.tutaj"]),
    "aleja_przed_117_wieczor": ("SOBOTA 28.11.1987 19:13", ["t.aleja_przed_117.opis", "t.henryk.tutaj"]),
    "aleja_przed_341": ("SOBOTA 28.11.1987  8:25", ["t.aleja_przed_341.opis", "t.klodka_341.tutaj"]),
    "aleja_przed_341_wieczor": ("SOBOTA 28.11.1987 19:05", ["t.aleja_przed_341.opis", "t.klodka_341.tutaj"]),
    "garaz_341": ("SOBOTA 28.11.1987  8:26", ["t.garaz_341.opis", "t.stare_radio.tutaj"]),
    "gielda_tajniak": ("SOBOTA 28.11.1987  10:40", ["t.gielda.opis", "t.zenek.tutaj", "t.tajniak.tutaj_gielda",
                                                   "t.stragan.tutaj"]),
    "gielda": ("SOBOTA 28.11.1987  11:25", ["t.gielda.opis", "t.zenek.tutaj", "t.stragan.tutaj", "t.zetony.tutaj"]),
    "gielda_wieczor": ("SOBOTA 28.11.1987  16:40", ["t.gielda.opis_wieczor", "t.zenek.tutaj", "t.stragan.tutaj"]),
    "rynek": ("SOBOTA 28.11.1987  11:50", ["t.rynek.opis"]),
    "rynek_wieczor": ("SOBOTA 28.11.1987  16:00", ["t.rynek.opis_zmierzch"]),
    "rynek_barborka": ("PIĄTEK 04.12.1987  9:30", ["t.rynek.opis_piatek"]),
    "park_pod_murami": ("PIĄTEK 04.12.1987  8:40", ["t.park_pod_murami.opis"]),
    "park_pod_murami_wieczor": ("SOBOTA 28.11.1987  18:00", ["t.park_pod_murami.opis", "t.park_pod_murami.szosta"]),
    "park_jesionowy": ("SOBOTA 28.11.1987  12:30", ["t.park_jesionowy.opis"]),
    "park_jesionowy_wieczor": ("SOBOTA 28.11.1987  19:10", ["t.park_jesionowy.opis_wieczor"]),
    "park_jesionowy_tajniak": ("SOBOTA 28.11.1987  16:50", ["t.park_jesionowy.opis_wieczor", "t.tajniak.tutaj_park"]),
    "droga_nad_rzeka": ("SOBOTA 28.11.1987  13:10", ["t.droga_nad_rzeka.opis"]),
    "droga_nad_rzeka_wieczor": ("SOBOTA 28.11.1987  19:40", ["t.droga_nad_rzeka.opis"]),
    "wzgorze_zamkowe": ("SOBOTA 28.11.1987  12:00", ["t.wzgorze_zamkowe.opis"]),
    "wzgorze_zamkowe_wieczor": ("SOBOTA 28.11.1987  16:30", ["t.wzgorze_zamkowe.opis"]),
    "budka_na_rynku": ("SOBOTA 28.11.1987  16:02", ["t.budka_na_rynku.opis_dzwoni", "t.telefon_w_budce.dzwoni"]),
    "ulica_z_notariuszem": ("PIĄTEK 04.12.1987  8:10", ["t.ulica_z_notariuszem.opis"]),
    "ulica_z_notariuszem_wieczor": ("SOBOTA 28.11.1987  16:30", ["t.ulica_z_notariuszem.opis"]),
    "biuro_notarialne": ("PIĄTEK 04.12.1987  8:12", ["t.biuro_notarialne.opis", "t.notariusz.tutaj"]),
    "stacja_lubin_kopalnia": ("PIĄTEK 04.12.1987  22:00", ["t.stacja_lubin_kopalnia.opis"]),
    # Akt II: pod ziemią nagłówek gry pokazuje też temperaturę, tu tylko zegar.
    "brama_kopalni": ("PIĄTEK 04.12.1987  22:12", ["t.brama_kopalni.opis", "t.straznik.tutaj"]),
    "winda": ("PIĄTEK 04.12.1987  22:24", ["t.winda.opis", "t.operator_windy.tutaj"]),
    "stacja_przy_windzie": ("PIĄTEK 04.12.1987  22:35", ["t.stacja_przy_windzie.opis"]),
    "stacja_przy_windzie_ciemno": ("PIĄTEK 04.12.1987  23:58", ["t.stacja_przy_windzie.opis_ciemno"]),
    "korytarz_z_rurami": ("PIĄTEK 04.12.1987  22:47", ["t.korytarz_z_rurami.opis", "t.rumowisko.tutaj"]),
    "korytarz_z_rurami_ladowarka": ("PIĄTEK 04.12.1987  23:55", ["t.korytarz_z_rurami.opis",
                                                                "t.rumowisko.tutaj_odgarniete"]),
    "korytarz_z_rurami_zasypana_ladowarka": ("SOBOTA 05.12.1987  0:31", ["t.korytarz_z_rurami.opis",
                                                                         "t.rumowisko.tutaj_z_ladowarka"]),
    "hala_z_kolumnami": ("PIĄTEK 04.12.1987  22:49", ["t.hala_z_kolumnami.opis"]),
    "hala_z_kolumnami_woda": ("SOBOTA 05.12.1987  0:12", ["t.hala_z_kolumnami.opis_woda"]),
    "hala_gorna": ("PIĄTEK 04.12.1987  23:05", ["t.hala_gorna.opis"]),
    "hala_slepa": ("PIĄTEK 04.12.1987  23:07", ["t.hala_slepa.opis"]),
    "hala_srodek": ("PIĄTEK 04.12.1987  22:51", ["t.hala_srodek.opis"]),
    "hala_srodek_woda": ("SOBOTA 05.12.1987  0:15", ["t.hala_srodek.opis_woda"]),
    "hala_srodek_pekniecie": ("SOBOTA 05.12.1987  0:40", ["t.hala_srodek.opis_woda", "t.pekniecie.tutaj"]),
    "kapliczka": ("PIĄTEK 04.12.1987  22:53", ["t.kapliczka.opis"]),
    "warsztat": ("PIĄTEK 04.12.1987  23:40", ["t.warsztat.opis"]),
    "warsztat_pusty": ("SOBOTA 05.12.1987  0:05", ["t.warsztat.opis_pusty"]),
    "przed_pracownia": ("PIĄTEK 04.12.1987  22:58", ["t.przed_pracownia.opis"]),
    "przed_pracownia_otwarte": ("PIĄTEK 04.12.1987  23:00", ["t.zamek_szyfrowy.otwiera"]),
    "laboratorium": ("PIĄTEK 04.12.1987  23:01", ["t.laboratorium.opis"]),
    "laboratorium_komora": ("PIĄTEK 04.12.1987  23:06", ["t.laboratorium.opis_cisza"]),
    "laboratorium_wolny": ("PIĄTEK 04.12.1987  23:18", ["t.laboratorium.opis_wolny"]),
    "laboratorium_zalane": ("PIĄTEK 04.12.1987  23:20", ["t.laboratorium.opis_zalane"]),
    "laboratorium_zalane_komora": ("PIĄTEK 04.12.1987  23:20", ["t.laboratorium.opis_zalane"]),
    "archiwum_pracowni": ("PIĄTEK 04.12.1987  23:10", ["t.archiwum_pracowni.opis"]),
    "archiwum_pracowni_otwarta": ("PIĄTEK 04.12.1987  23:11", ["t.szafa_z_wydrukami.otwierasz"]),
    "archiwum_pracowni_pusta": ("PIĄTEK 04.12.1987  23:13", ["t.szafa_z_wydrukami.otwarta"]),
    "rozdzielnia": ("PIĄTEK 04.12.1987  23:03", ["t.rozdzielnia.maska", "t.rozdzielnia.opis"]),
    "rozdzielnia_dzwignia": ("PIĄTEK 04.12.1987  23:04", ["t.dzwignia.komora"]),
    "rozdzielnia_wylaczony": ("PIĄTEK 04.12.1987  23:22", ["t.dzwignia.opis", "t.wylacznik_gniazda.opis_wylaczony"]),
    "rozdzielnia_dzwignia_wylaczony": ("PIĄTEK 04.12.1987  23:15", ["t.wylacznik_gniazda.wylaczasz"]),
    "zamknieta_komora": ("PIĄTEK 04.12.1987  23:06", ["t.zamknieta_komora.opis", "t.k.tutaj"]),
    "gniazdo": ("PIĄTEK 04.12.1987  23:16", ["t.gniazdo.opis"]),
    "gniazdo_bez_zasilania": ("PIĄTEK 04.12.1987  23:16", ["t.slot_modemu.bez_zasilania"]),
    "gniazdo_wolny": ("PIĄTEK 04.12.1987  23:17", ["t.slot_modemu.wkladasz"]),
    "szyb_z_drabina": ("PIĄTEK 04.12.1987  23:24", ["t.szyb_z_drabina.opis"]),
    "nadszybie": ("SOBOTA 05.12.1987  4:30", ["t.nadszybie.wspinaczka"]),
}


def texts():
    """Teksty autorskie: klucz -> treść, z content/texts/pl/*.md (bez komentarzy i gwiazdek faktów)."""
    out = {}
    for md in sorted((REPO / "content" / "texts" / "pl").glob("*.md")):
        key = None
        for line in md.read_text(encoding="utf-8").splitlines():
            m = re.match(r"^## (t\.\S+)\s*$", line)
            if m:
                key = m.group(1)
                out[key] = []
            elif key and not line.startswith("<!--"):
                out[key].append(line)
    return {k: re.sub(r"\*\*(.+?)\*\*", r"\1", " ".join(" ".join(v).split())) for k, v in out.items()}


def location_names():
    """Nazwy lokacji ze wszystkich aktów (content/world/locations.json i podkatalogi aktów)."""
    world = REPO / "content" / "world"
    out = {}
    for f in [world / "locations.json", *sorted(world.glob("*/locations.json"))]:
        out.update({loc["id"]: loc["name"] for loc in json.loads(f.read_text(encoding="utf-8"))})
    return out


def text(d, x, y, s, color):
    d.fontmode = "1"
    for i, ch in enumerate(s):
        f = next((f for f, cm in zip(_pil, _cmaps) if ord(ch) in cm), _pil[0])
        d.text((x + 8 * i, y), ch, font=f, fill=P[color])


def screen(scene_png, header, when, lines, scale=2):
    """lines: lista (tekst, kolor z palette.P), najwyżej 7 linii po 78 znaków."""
    scr = Image.new("RGB", (640, 360), P["ink"])
    img = Image.open(scene_png).convert("RGB")
    scr.paste(img.resize((640, 240), Image.NEAREST), (0, 0))
    d = ImageDraw.Draw(scr)
    d.line([(0, 240), (639, 240)], fill=P["cu2"])
    text(d, 8, 246, header, "cu5")
    text(d, 632 - 8 * len(when), 246, when, "g4")
    for n, (s, color) in enumerate(lines):
        text(d, 8, 262 + 12 * n, s, color)
    return scr.resize((640 * scale, 360 * scale), Image.NEAREST)


def preview(location, name, all_texts):
    """Zegar i wiersze opisu dla grafiki `name` lokacji `location`."""
    if name in PREVIEW:
        when, keys = PREVIEW[name]
    elif name.endswith("_wieczor"):
        evening = f"t.{location}.opis_wieczor"
        when, keys = "SOBOTA 28.11.1987 19:00", [evening if evening in all_texts else f"t.{location}.opis"]
    else:
        when, keys = "SOBOTA 28.11.1987 10:00", [f"t.{location}.opis"]
    body = " ".join(all_texts.get(k, f"[brak {k}]") for k in keys)
    lines = [(s, "g5") for s in textwrap.wrap(body, 78)][:6] + [("> _", "och3")]
    return when, lines


if __name__ == "__main__":
    out = HERE / "out"
    out.mkdir(exist_ok=True)
    all_texts, names = texts(), location_names()
    for location in sys.argv[1:] or all_scenes():
        mod = importlib.import_module(f"scenes.{location}")
        for name in variants(mod, location):
            png = REPO / "content" / "scenes" / f"{name}.png"
            when, lines = preview(location, name, all_texts)
            screen(png, names.get(location, location).upper(), when, lines).save(out / f"ekran_{name}.png")
            print(out / f"ekran_{name}.png")
