# Narzędzia grafiki BORNIT-a

Sceny są rysowane kodem w kolorach-materiałach, a renderer nadaje im styl pixel-art: rampy odcieni, światło, faktury, dithering Bayera i kolorowe kontury.

## Instalacja i uruchomienie (PowerShell, z katalogu głównego repozytorium)

```powershell
py -m pip install -r tools/graphics/requirements.txt
py tools/graphics/render_px.py            # wszystkie sceny
py tools/graphics/render_px.py garaz_117  # jedna scena
py tools/graphics/screen_mock.py          # podgląd ekranów z panelem tekstu
```

Wyniki:

- `content/scenes/<id>.png`: obraz 320×120 do gry,
- `tools/graphics/out/<id>@4x.png`: powiększony podgląd,
- `tools/graphics/out/ekran_<id>.png`: ekran gry 1280×720 z tekstem.

## Pliki

| Plik | Co robi |
| --- | --- |
| `palette.py` | Materiały (`P`), rampy kolorów (`RAMPS`), przypisanie materiał → rampa (`MAT`), siła faktur (`TEX_AMP`) |
| `render_px.py` | Renderer: 640×240 → 320×120, światło, faktury, dithering, kontury |
| `sprites.py` | Sprite'y stawiane piksel po pikselu: pan Henryk, cyfry, rower |
| `screen_mock.py` | Podgląd ekranu gry z panelem tekstu |
| `scenes/<id>.py` | Jedna lokacja: `draw()`, `light(h, w)`, opcjonalnie `post(a)` |
| `fonts/` | Press Start 2P (licencja OFL w `OFL.txt`), czcionka tymczasowa |

## Nowa scena

1. Skopiuj najbliższą scenę: plener → `aleja_przed_117.py` (perspektywa z modelu 3D, funkcja `pr(X, Y, z)`), wnętrze → `garaz_117.py` (perspektywa jednopunktowa, funkcja `wall_y`).
2. Nazwij plik id lokacji z `content/world`, np. `garaz_341.py`.
3. `draw()` rysuje 640×240 wyłącznie kolorami z `palette.P`. Kolor spoza palety renderer potraktuje jak kontur.
4. Warstwę zużycia (rdza, zacieki, pęknięcia, chwasty, drobiazgi) dodaj w tej samej scenie. Losuj przez `random.Random(<stałe ziarno>)`, żeby obraz był powtarzalny.
5. `light(h, w)` zwraca dodatek do jasności w rozdzielczości 320×120: cień, mgiełka, źródło światła, winieta.
6. Postacie dodaj w `post(a)` jako sprite'y z `sprites.py`.
7. Uruchom `render_px.py <id>` i obejrzyj podgląd.

## Materiały (`palette.P`)

| Klucze | Materiał |
| --- | --- |
| `ink` | kontur, barwiony potem na kolor sąsiada |
| `g1`…`g5`, `white` | beton i tynk, od najciemniejszego do najjaśniejszego |
| `cu1`…`cu4` | drewno, rdza, karton |
| `cu5` | skóra |
| `red1`…`red3` | czerwona blacha drzwi |
| `och1`…`och3` | ochra, mosiądz, światło żarówki |
| `navy`, `blue2` | granat (ubrania, cienie) |
| `teal1`, `teal2` | turkus (ekrany, szkło) |
| `sky`, `blue3` | niebo, odbicia w kałużach |
| `gr1`…`gr4` | zieleń: drzewa, trawa, chwasty |
