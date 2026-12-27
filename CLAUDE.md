# BORNIT – instrukcje dla Claude Code

Przygodówka tekstowa z parserem i grafiką pixel-art, Lubin 1987. Gracz pisze polecenia po polsku. Proste polecenia rozumie kod, resztę lokalny model Bielik (przez Ollamę), który mówi też za postacie. Opisy i wyniki akcji to teksty autorskie, a o świecie decyduje deterministyczny silnik.

**Gdzie co jest:** uruchamianie, ustawienia i układ repozytorium w `README.md`, format danych świata w komentarzach typów `packages/engine/src/world.ts`, pełne rozwiązanie gry w `tests/walkthrough.spec.ts`, fabuła w tekstach `content/texts/pl/`. Jeśli zadanie wymaga decyzji, której te miejsca nie rozstrzygają, zapytaj. Zmiany zasad zapisuj w tym pliku.

## Zasady architektury (nie łam ich bez wyraźnej zgody)

1. **Silnik jest jedynym źródłem prawdy.** `packages/engine` to czysty TypeScript bez zależności. LLM jest dla niego portem (interfejsem), więc silnik i jego testy działają bez Ollamy.
2. **LLM nigdy nie zmienia stanu gry.** Proste polecenie („weź latarkę”) rozumie szybki parser w kodzie, tylko gdy rozpozna każde słowo i zostaje jedno znaczenie, a resztę parser LLM (decyzja z 27 grudnia). Parser LLM zwraca JSON według schematu budowanego na każdą turę (enumy tylko z widocznych obiektów, ekwipunku i wyjść), a silnik jeszcze raz sprawdza komendę z obu parserów. Opisy i wyniki akcji gra pokazuje dosłownie z tekstów autorskich wskazanych przez silnik (narratora nie ma, decyzja z 27 grudnia). Postacie zwracają zwykły tekst, który nic w świecie nie zmienia, a rozmowę kończy gracz („do widzenia”), wyjście albo reguła (decyzja z 27 grudnia).
3. **Do promptu trafia tylko wiedza gracza.** `knowledge.ts` → `context.ts`. Nigdy rozwiązanie, kody, nieodkryte lokacje ani przyszłe zdarzenia. Pełne przejście gry istnieje tylko w `tests/walkthrough.spec.ts`.
4. **Każdy wygenerowany tekst przechodzi przez `guard.ts`** (wzorce z `content/secrets.json` i słownik nieodkrytych rzeczy).
5. **W lokacjach z `scriptOnly` Bielik nic nie mówi od siebie.** Dotyczy to Wzgórza Zamkowego i sceny z wydrukami. Parser nadal rozumie polecenia (zwraca tylko JSON), ale Bielik nie mówi za postacie: gra pokazuje same teksty autorskie, a polecenia bez reguły dostają `defaultText` lokacji. Zasady wątku zbrodni lubińskiej są niżej.
6. **Gra jako dane.** Lokacje, przedmioty, reguły, postacie i teksty żyją w `content/`. Nowa zagadka to wpis w JSON, nie kod.

## Wątek zbrodni lubińskiej

To moralny rdzeń gry, ale nigdy jej rozrywka.

- Ofiary nie są postaciami i nie dostają wymyślonych wypowiedzi. Strzelanina istnieje tylko w dokumentach i wspomnieniach fikcyjnych postaci, zawsze jako tekst autorski. Bielik nie mówi o niej ani słowa: pilnuje tego sekret `zbrodnia_1982` w `secrets.json`, aktywny przez całą grę.
- Na Wzgórzu Zamkowym nie ma zagadki ani przedmiotu do zabrania. W scenie z 1987 roku jest tylko znicz, bez dzisiejszego pomnika.
- Fikcją są Pracownia nr 7, BORNIT i porównywanie twarzy przez komputer. Wydruki zawierają tylko kody, żadnych nazwisk.
- Dedykacja jest zatwierdzona słowo w słowo (pilnuje jej test w `tests/content.spec.ts`), więc każda zmiana wymaga zgody Pawła.

Fakty, na których opiera się gra, ze źródłami:

- 31 sierpnia 1982, w drugą rocznicę Porozumień Sierpniowych, ZOMO i MO otworzyły ogień do pokojowej manifestacji w Lubinie ([dzieje.pl](https://dzieje.pl/node/109006)).
- Zginęli Michał Adamowicz, Andrzej Trajkowski i Mieczysław Poźniak, kilkadziesiąt osób było rannych. Winnych prawomocnie skazano w 2007 roku ([dzieje.pl](https://dzieje.pl/node/141469)).
- Tego dnia mieszkańcy układali na rynku krzyż z kwiatów ([dzieje.pl](https://dzieje.pl/node/141402)).
- SB robiła podczas zgromadzeń zdjęcia operacyjne ([Przystanek Historia](https://przystanekhistoria.pl/pa2/teksty/34897,Polowanie-na-ludzi-Zbrodnia-lubinska-31-sierpnia-1982-roku.html)).
- Pomnik Pamięci Ofiar Lubina '82 stoi dziś przy Wzgórzu Zamkowym ([dzieje.pl](https://dzieje.pl/aktualnosci/marszalek-sejmu-uczcila-pamiec-ofiar-zbrodni-lubinskiej)).

## Stack

- npm workspaces: `packages/engine`, `packages/llm`, `packages/content` (czytanie `content/` z dysku), `packages/protocol` (kontrakt serwer–przeglądarka, same typy), `apps/server` (Node + Fastify 5), `apps/web` (Angular 22: standalone components, sygnały, bez zone.js).
- TypeScript 6.0 w trybie `strict` w całym repozytorium (Angular 22 wymaga `>=6.0 <6.1`, nie podnoś do 7), Node.js 22.18 lub nowszy (Node uruchamia pliki `.ts` sam, bez `tsx`), testy w Vitest (silnik, LLM, serwer, logika klienta). Komponentów Angulara nie testujemy jednostkowo: logika klienta siedzi w zwykłych modułach bez dekoratorów, a komponenty sprawdza demo w Chrome.
- Ollama lokalnie pod `http://localhost:11434`. Jeden model do obu ról (parser, postacie): `SpeakLeash/bielik-11b-v3.2-instruct:Q5_K_M`. Karta: RTX 4070, 12 GB.
- Grafika: Python 3 w `tools/graphics` (Pillow, NumPy, OpenCV). Instrukcja: `tools/graphics/README.md`.

## Konwencje

- Identyfikatory w kodzie po angielsku. Teksty gry, prompty, komentarze i dokumentacja po polsku.
- Id w danych świata: `snake_case` bez polskich znaków, np. `garaz_341`, `plytka_modemu`, `aleja_przed_117`.
- Teksty gry tylko w `content/texts/pl/*.md`, nigdy na sztywno w kodzie. Teksty autorskie idą na ekran dosłownie, więc pisz prozę, nie notatkę z faktami.
- Gracz nie potrzebuje wiedzy górniczej: w danych potoczna nazwa jest główna, fachowe słowa najwyżej jako synonimy.
- Środowisko to Windows i PowerShell: ścieżki przez `path.join`, skrypty npm bez składni typowej dla basha.
- Paweł zna dobrze TypeScript, Angulara i .NET, a słabo Pythona. Przy zmianach w Pythonie krótko wyjaśnij, co robi kod.

## Jak pracujemy

- Przed większą zmianą przedstaw krótki plan (pliki, typy, testy) i poczekaj na akceptację.
- Małe kroki: po każdym uruchom testy i powiedz, co działa. Zmiana kończy się działającym testem albo demem.
- Nie dodawaj zależności spoza stacku bez pytania.
- Commity tylko na prośbę. Zaproponuj commit po zakończonym kroku.

## Grafika

- Styl: pixel-art 320×120 (piksel 2×2 w ekranie 640×240), rampy kolorów, dithering Bayera, kolorowe kontury, warstwa zużycia. Wzór: `docs/grafika/*.png`.
- Każda lokacja ma własną grafikę: `tools/graphics/scenes/<id_lokacji>.py` z funkcjami `draw()`, `light(h, w)` i opcjonalnie `post(a)`.
- Postacie i drobne napisy rysuj piksel po pikselu w `tools/graphics/sprites.py`, nigdy z prostokątów w scenie.
- Zdjęcia służą tylko jako wzór kompozycji. Nie konwertuj zdjęć do gry.
- Render: `py tools/graphics/render_px.py` zapisuje `content/scenes/<id>.png` (do gry) i podgląd w `tools/graphics/out/`.

## Komendy

- Grafika: `py -m pip install -r tools/graphics/requirements.txt`, potem `py tools/graphics/render_px.py` i `py tools/graphics/screen_mock.py`.
- Gra: `npm install`, `npm test` (bez Ollamy), `npm run typecheck`, `npm run play` (gra w terminalu, wymaga Ollamy), `npm run play:debug` (do tego JSON z parsera, decyzje strażnika, czasy i tokeny), `npm run validate` (spójność świata), `npm run test:llm` (parser i wszystkie postacie na prawdziwym Bieliku, raporty z tekstami, około 10 minut). Przeglądarka: `npm run dev` (serwer gry i `ng serve`, gra pod http://localhost:4200, wymaga Ollamy; Ctrl+C zamyka oba), `npm run dev:debug` (log serwera z diagnostyką), `npm run dev:playtest` (testy z ludźmi: każda tura do `logs/<id gry>.jsonl`, tylko na tym komputerze), `npm run playtest:report` (raport `logs/raport.md` z kandydatami do zestawów parsera), `npm run server` (sam serwer gry), `npm run web:assets` (teksty interfejsu i font do `apps/web/public`), `npm run build:web`.
- Windows PowerShell 5.1 zjada `--` w `npm run play -- --debug`, więc flaga nie dochodzi do skryptu. Stąd osobny skrypt `play:debug`; inne flagi podawaj przez `node tools/play-cli.ts …`.
- Testy uruchamiaj w PowerShell (`npm test`, `npm run test:llm`). W Git Bash Vitest często nie zbiera testów, także przez `npm test` (błąd „Cannot read properties of undefined (reading 'config')”). `npx tsc` działa w obu.

## Stan projektu (27 grudnia 2026)

- **Zrobione:** cała gra od garażu do dedykacji (akt I, akt II, epilog, trzy zakończenia, grafika, dźwięk, przeglądarka, narzędzia do testów z ludźmi) i uproszczenie warstwy LLM. 27 grudnia przeszła w Chrome na prawdziwym Bieliku do wszystkich trzech zakończeń, razem z „nową grą”, a błędy z tego przejścia są poprawione i mają testy. Przebieg prac jest w historii gita.
- **Jakość:** 557 testów bez Ollamy. Na prawdziwym Bieliku: parser 98,9% (190 poleceń) i 97,3% (74), mediana 1,25 s; argumenty przeciw BORNIT-owi 19/20 i 15/16, fałszywych 0/54. Postacie: co najmniej 85% tur wolnej rozmowy bez poprawek strażnika (Zenek i Henryk po 96% w dziewięciu przebiegach). Jeden przebieg postaci niewiele mówi, więc po zmianie promptu albo strażnika puść jej test kilka razy.

**Znane ograniczenia:**

- Parser myli się na „zajrzyj do radia” (daje `zbadaj`), „weź telefon”, „znalazłem plan pracowni” (bez tematu) i „Rury nie odpukują trzy razy…” (bierze za pukanie). Nieznane miejsce zamienia czasem na podobne znane, a przy dwóch kartkach „pokaż kartkę” wybiera czasem niewłaściwą. Samo „wróć” nie jest sprawdzone.
- Prompt parsera reaguje na zmiany w nieoczekiwanych miejscach: po każdej uruchom oba zestawy, a zestawu kontrolnego nie używaj do strojenia.
- Henryk zbywa czasem zwykłe pytania (np. o rodzinę) formułką „O polityce nie gadam”. Test tego nie wykrywa: po zmianie promptu postaci przeczytaj rozmowy z raportu, nie tylko liczby.
- Najdłuższy prompt parsera ma w grze około 5460 tokenów z 6144 (w zestawach około 5140). Przy przepełnieniu okna Ollama po cichu ucina początek.
- Część pomyłek Bielika poprawia kod w `parser-llm.ts`, po odpowiedzi modelu: pytanie o cenę (`asPriceQuestion`), „biorę” (`asPurchase`), pytanie do postaci wzięte za pytanie o grę (`asQuestion`), opowieść w czasie przeszłym (`asTold`).
- Zenek targuje się czasem o kamień, który już sprzedał. Henryk często kończy słowami „wracaj do roboty, synku” i powtarza odpowiedzi.
- W foncie Press Start 2P duże „Ś” i „Ż” wyglądają jak małe, a „ą” i „ę” przypominają znak zapytania. Font jest tymczasowy.
- Bielik idzie przez `/api/generate` z `raw: true` i własnym ChatML (`packages/llm/src/chatml.ts`), bo szablon Ollamy dokleja około 1060 tokenów wytycznych dostawcy.
- Karta mieści jeden model, więc nie ma drugiego modelu jako sędziego. Testy na Bieliku idą po kolei, a gra komputerowa na tej samej karcie psuje pomiary czasu.

**Do zrobienia przed publikacją:**

- Teksty-szkice do poprawek Pawła, nie przepisuj ich sam: `t.laboratorium.opis_zalane_otwarte`, `t.sys.pozegnaj.*`, `t.terminal.wykret_*`, `t.terminal.przyznaje` i teksty brzmiące jak notatka (lista niżej).
- Przejrzenie `tests/guard.jsonl` i odsłuch dźwięku (`http://localhost:4200/#dzwieki`) przez Pawła.
- Testy z ludźmi (`npm run dev:playtest`), ceny do sprawdzenia, konsultacja dedykacji z Muzeum Historycznym w Lubinie.
- Pomysły odłożone: blef przed tajniakiem, dedukcja własnymi słowami, podanie o przepustkę, reakcje na nietypowe działania.

**Teksty, które brzmią jak notatka** (do decyzji Pawła):

- Najpierw te, bo widać je od razu albo mają błąd: `t.lutownica.tutaj`, `t.interfejs_joysticka.tutaj` i `t.latarka.tutaj` (pierwszy ekran kończy się spisem), `t.bornit.tutaj`, `t.stragan.tutaj`, `t.baterie.tutaj` i `t.zetony.tutaj` (spis towaru; „Obok…” zawisa, gdy baterie są kupione), `t.laboratorium.opis` z `t.terminal.tutaj` (zielony ekran pada dwa razy), `t.stacja_przy_windzie.opis` z `t.aparat.tutaj` (szafka z aparatami pada dwa razy), `t.notariusz.wydaje_po_kartce` i `t.notariusz.nie_to` (narracja zaczęta od myślnika).
- Opisy, które wyliczają wyjścia i rzeczy: `t.hala_z_kolumnami.*`, `t.hala_srodek.*`, `t.hala_gorna.opis`, `t.hala_slepa.opis`, `t.przed_pracownia.opis`, `t.korytarz_z_rurami.opis`, `t.stacja_przy_windzie.opis_ciemno`, `t.laboratorium.opis_cisza`, `t.rozdzielnia.opis`, `t.gniazdo.opis`, `t.brama_kopalni.opis`, `t.park_jesionowy.opis`. W kopalni kierunki są potrzebne, więc chodzi o styl.
- Suche komunikaty o stanie: `t.wylacznik_gniazda.wlaczony` i `.juz`, `t.dzwignia.opis_dol` i `.juz`, `t.drzwi_pracowni.juz_otwarte`, `t.puszka.otwarta` i `.juz_otwarta`, `t.przepustka_k.juz_schowana`, `t.szafka_operatora.otwarta`, `t.szafa_z_wydrukami.otwarta`, `t.rumowisko.tutaj_odgarniete`, `t.krata.*`, `t.aparat.pusty`, `t.latarka.opis_z_bateriami`, `t.telefon.tu_nie_ma`, `t.dyspozytor.przez_telefon`, `t.k.tutaj_z_toba`.
