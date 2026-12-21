"""Podgląd ekranu gry: grafika lokacji (320x120 -> 640x240) + panel tekstu 640x120.

Służy do oglądania scen razem z tekstem, zanim powstanie właściwy klient w Angularze.
Użycie (z katalogu głównego repozytorium, po render_px.py):
    py tools/graphics/screen_mock.py
Wynik: tools/graphics/out/ekran_<id>.png (1280x720).
"""
import pathlib
import sys

from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
from palette import P  # noqa: E402

# Press Start 2P (licencja OFL, fonts/OFL.txt) jest tymczasowa: docelowo font 8x16.
FONTS = [HERE / "fonts" / "PressStart2P-latin.ttf", HERE / "fonts" / "PressStart2P-latin-ext.ttf"]
_pil = [ImageFont.truetype(str(f), 8) for f in FONTS]
_cmaps = [TTFont(str(f)).getBestCmap() for f in FONTS]


def text(d, x, y, s, color):
    d.fontmode = "1"
    for i, ch in enumerate(s):
        f = next((f for f, cm in zip(_pil, _cmaps) if ord(ch) in cm), _pil[0])
        d.text((x + 8 * i, y), ch, font=f, fill=P[color])


def screen(scene_png, header, when, lines, scale=2):
    """lines: lista (tekst, kolor z palette.P), najwyżej 8 linii po ~78 znaków."""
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


EXAMPLES = {
    "aleja_przed_117": ("ALEJA GARAŻY, KATANGA", "SOBOTA 28.11.1987  8:20", [
        ("Dwa rzędy blaszanych drzwi ciągną się aż do topoli.", "g5"),
        ("Naprzeciwko pan Henryk dłubie przy rowerze i zerka", "g5"),
        ("na ciebie znad okularów.", "g5"),
        ("> zapytaj henryka o K.", "och3"),
        ("- K.? Od tygodnia go nie widziałem. A wczoraj", "sky"),
        ("  kręcili się tu jacyś w skórzanych kurtkach.", "sky"),
        ("  Jego garaż to 341, dwa rzędy dalej.", "sky"),
        ("> _", "och3")]),
    "garaz_117": ("GARAŻ 117", "SOBOTA 28.11.1987  8:15", [
        ("Twój warsztat. Na stole telewizor, komputer i magnetofon,", "g5"),
        ("obok szklanka wystygłej herbaty. Spod drzwi wpada smuga", "g5"),
        ("światła. Na podłodze leży złożona kartka.", "g5"),
        ("> przeczytaj kartkę", "och3"),
        ("Ktoś musiał wsunąć ją w nocy. Ołówkiem, drukowanymi:", "g5"),
        ("\"GIEŁDA, SOBOTA. STOISKO Z KRYSZTAŁKAMI. K.\"", "white"),
        ("", "g5"),
        ("> _", "och3")]),
}

if __name__ == "__main__":
    out = HERE / "out"
    out.mkdir(exist_ok=True)
    for name, (header, when, lines) in EXAMPLES.items():
        png = REPO / "content" / "scenes" / f"{name}.png"
        screen(png, header, when, lines).save(out / f"ekran_{name}.png")
        print(out / f"ekran_{name}.png")
