# Narzędzia grafiki BORNIT-a

Sceny są rysowane kodem w kolorach-materiałach, a renderer nadaje im styl pixel-art: rampy odcieni, światło, faktury, dithering Bayera i kolorowe kontury.

## Instalacja i uruchomienie (PowerShell, z katalogu głównego repozytorium)

```powershell
py -m pip install -r tools/graphics/requirements.txt
py tools/graphics/render_px.py            # wszystkie sceny
py tools/graphics/render_px.py garaz_117  # jedna scena
py tools/graphics/screen_mock.py          # podgląd ekranów z panelem tekstu
py tools/graphics/title.py                # ekran tytułowy (używa gotowej sceny gniazdo)
```

Wyniki:

- `content/scenes/<nazwa>.png`: obraz 320×120 do gry,
- `content/title/`: ekran tytułowy 320×180, klatka windy i `tytul.json` z położeniem ruchomych części,
- `tools/graphics/out/<nazwa>@4x.png`: powiększony podgląd,
- `tools/graphics/out/ekran_<nazwa>.png`: ekran gry 1280×720 z opisem lokacji.

## Pliki

| Plik | Co robi |
| --- | --- |
| `palette.py` | Materiały (`P`), rampy kolorów (`RAMPS`), przypisanie materiał → rampa (`MAT`), siła faktur (`TEX_AMP`) |
| `render_px.py` | Renderer: 640×240 → 320×120, światło, pora dnia, faktury, dithering, kontury |
| `sprites.py` | Sprite'y stawiane piksel po pikselu: postacie (pan Henryk, Zenek, tajniak, starsza pani, notariusz za biurkiem, strażnik, operator windy, K. siedzący i stojący), ludzie w tle (`PEOPLE`, daleko `PEOPLE_FAR`, palety `PEOPLE_PALS`), drobny towar, cyfry, font 3x5 do szyldów (`sign()`), flagi, serce w budce, znak „6 t”, znicz, wózek, siedzący tajniak, tablica biura notarialnego z kartką, godło, pieczątki na stojaku, rower, kłódka; `shade()` przyciemnia paletę po zmroku |
| `mine.py` | Wspólne elementy kopalni: perspektywa wyrobiska, skała, kolumny, rury, kable, rumowisko, woda, ładowarka, światło lampy górniczej |
| `flora.py` | Wspólne rośliny dla scen: gołe drzewa (`bare_tree`), lipy przycięte na krótko (`pollard`), krzaki (`bush`), opadłe liście (`leaves`), rysowane w pikselach ekranu 640x240 |
| `title.py` | Ekran tytułowy: nocne miasto, wieża szybu i napis BORNIT wypełniony rudą. Animuje go przeglądarka |
| `screen_mock.py` | Podgląd ekranu gry z nazwą i opisem lokacji z `content/` |
| `scenes/<id>.py` | Jedna lokacja: `VARIANTS`, `draw(v)`, `light(h, w, v)`, opcjonalnie `post(a, v)` |
| `fonts/` | Press Start 2P (licencja OFL w `OFL.txt`), czcionka tymczasowa |

## Nowa scena

1. Skopiuj najbliższą scenę: plener → `aleja_przed_117.py` (perspektywa z modelu 3D, funkcja `pr(X, Y, z)`), wnętrze → `garaz_117.py` (perspektywa jednopunktowa, funkcja `wall_y`).
2. Nazwij plik id lokacji z `content/world`, np. `garaz_341.py`.
3. `VARIANTS` to słownik: nazwa grafiki → parametry, np. `{"rynek": {}, "rynek_wieczor": {"pora": "wieczor"}}`. Te same nazwy wpisz w `scene` lokacji w `content/world/` (`locations.json` aktu I, `akt2/` albo `epilog/`). Bez `VARIANTS` scena daje jedną grafikę o nazwie pliku.
4. `draw(v)` rysuje 640×240 wyłącznie kolorami z `palette.P`, a `v` to parametry wariantu. Kolor spoza palety renderer potraktuje jak kontur.
5. Warstwę zużycia (rdza, zacieki, pęknięcia, chwasty, drobiazgi) dodaj w tej samej scenie. Losuj przez `random.Random(<stałe ziarno>)`, żeby obraz był powtarzalny.
6. `light(h, w, v)` zwraca dodatek do jasności w rozdzielczości 320×120: cień, mgiełka, źródło światła, winieta.
7. Postacie dodaj w `post(a, v)` jako sprite'y z `sprites.py`.
8. Uruchom `render_px.py <id>` i `screen_mock.py <id>`, potem obejrzyj podgląd.

## Pora dnia

Parametr `"pora"` w wariancie: `"dzien"` (domyślnie), `"wieczor"`, `"noc"`, `"swit"` albo `"swit_snieg"` (epilog: świt pod zaciągniętym niebem, ze śniegiem). Pod ziemią są jeszcze tryby `"lampa"`, `"awaryjne"` i `"jarzeniowki"` (opis w `render_px.py`).

- Materiały ciemnieją proporcjonalnie (jasne ściany mocniej niż ciemne), a cienie przechodzą w granat (`NIGHT_TINT`).
- Ciepłe kolory zostają tylko tam, gdzie `light()` daje światło: latarnia, okno, żarówka. Tam odcień ciągnie w stronę `LAMP_TINT`.
- Materiał `och3` świeci sam: okna, lampy, żarówki rysuj nim.
- Niebo bierze rampę `dusk`, `night`, `dawn` albo `snowsky` i jaśnieje ku horyzontowi `VY`. Kałuże odbijają je lustrzanie.
- O świcie cienie przechodzą nie w granat, tylko w szary fiolet (`tint` w `PORY`), bo dzień już się zaczyna.
- Sprite'y po zmroku przyciemnia `shade(paleta, k)`.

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
| `vi1`…`vi3`, `vig` | bornit i ruda świecąca od środka |
| `ph1`, `ph2` | zielony ekran terminala |
| `al`, `tube` | czerwone światło awaryjne, zimne jarzeniówki |
