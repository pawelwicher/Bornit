# BORNIT – instrukcje dla Claude Code

Przygodówka tekstowa z parserem i grafiką pixel-art, Lubin 1987. Gracz pisze polecenia po polsku. Lokalny model Bielik (przez Ollamę) rozumie każde polecenie i opowiada grę, ale o świecie decyduje deterministyczny silnik.

**Pełny projekt: `docs/projekt.md`** – fabuła, postacie, architektura, format danych, warstwa LLM, prompt injection, grafika, testy, plan budowy. Przeczytaj go przed pierwszym zadaniem w sesji i trzymaj się go. Jeśli zadanie wymaga decyzji, której dokument nie rozstrzyga, zapytaj. Zmiany w projekcie zapisuj w `docs/projekt.md`.

## Zasady architektury (nie łam ich bez wyraźnej zgody)

1. **Silnik jest jedynym źródłem prawdy.** `packages/engine` to czysty TypeScript bez zależności. LLM jest dla niego portem (interfejsem), więc silnik i jego testy działają bez Ollamy.
2. **LLM nigdy nie zmienia stanu gry.** Każde polecenie rozumie parser LLM (parsera klasycznego nie ma). Zwraca JSON według schematu budowanego na każdą turę (enumy tylko z widocznych obiektów, ekwipunku i wyjść), a silnik jeszcze raz go sprawdza. Narrator opowiada wynik tury z tekstów autorskich wskazanych przez silnik. Postacie zwracają `{ mowa, akcja }`, gdzie `akcja` pochodzi z zamkniętej listy, a silnik sprawdza warunki, zanim ją wykona.
3. **Do promptu trafia tylko wiedza gracza.** `knowledge.ts` → `context.ts`. Nigdy rozwiązanie, kody, nieodkryte lokacje ani przyszłe zdarzenia. Pełne przejście gry istnieje tylko w `tests/walkthrough.spec.ts`.
4. **Każdy wygenerowany tekst przechodzi przez `guard.ts`** (wzorce z `content/secrets.json` i słownik nieodkrytych rzeczy).
5. **W lokacjach z `scriptOnly` Bielik nic nie mówi od siebie.** Dotyczy to Wzgórza Zamkowego i sceny z wydrukami. Parser nadal rozumie polecenia (zwraca tylko JSON), ale narrator i postacie nie są wywoływane: gra pokazuje teksty autorskie, a polecenia bez reguły dostają `defaultText` lokacji. Wątek zbrodni lubińskiej prowadź według zasad z `docs/projekt.md`: ofiary nie są postaciami, nic nie wymyślamy o prawdziwych ludziach i wydarzeniach.
6. **Gra jako dane.** Lokacje, przedmioty, reguły, postacie i teksty żyją w `content/`. Nowa zagadka to wpis w JSON, nie kod.

## Stack

- npm workspaces: `packages/engine`, `packages/llm`, `packages/content` (czytanie `content/` z dysku), `packages/protocol` (kontrakt serwer–przeglądarka, same typy), `apps/server` (Node + Fastify 5), `apps/web` (Angular 22: standalone components, sygnały, bez zone.js).
- TypeScript 6.0 w trybie `strict` w całym repozytorium (Angular 22 wymaga `>=6.0 <6.1`, nie podnoś do 7), Node.js 22.18 lub nowszy (Node uruchamia pliki `.ts` sam, bez `tsx`), testy w Vitest (silnik, LLM, serwer, logika klienta). Komponentów Angulara nie testujemy jednostkowo: logika klienta siedzi w zwykłych modułach bez dekoratorów, a komponenty sprawdza demo w Chrome.
- Ollama lokalnie pod `http://localhost:11434`. Jeden model do wszystkich ról (parser, narrator, postacie): `SpeakLeash/bielik-11b-v3.2-instruct:Q5_K_M`. Karta: RTX 4070, 12 GB.
- Grafika: Python 3 w `tools/graphics` (Pillow, NumPy, OpenCV). Instrukcja: `tools/graphics/README.md`.

## Konwencje

- Identyfikatory w kodzie po angielsku. Teksty gry, prompty, komentarze i dokumentacja po polsku.
- Id w danych świata: `snake_case` bez polskich znaków, np. `garaz_341`, `plytka_modemu`, `aleja_przed_117`.
- Teksty gry tylko w `content/texts/pl/*.md`, nigdy na sztywno w kodzie. Każdy tekst autorski jest faktem dla narratora i tekstem awaryjnym, więc musi dać się pokazać wprost.
- Gracz nie potrzebuje wiedzy górniczej: w danych potoczna nazwa jest główna, fachowe słowa najwyżej jako synonimy.
- Środowisko to Windows i PowerShell: ścieżki przez `path.join`, skrypty npm bez składni typowej dla basha.
- Paweł zna dobrze TypeScript, Angulara i .NET, a słabo Pythona. Przy zmianach w Pythonie krótko wyjaśnij, co robi kod.

## Jak pracujemy

- Pracujemy kamieniami milowymi z rozdziału „Plan budowy” w `docs/projekt.md`, po kolei.
- Przed każdym kamieniem milowym przedstaw krótki plan (pliki, typy, testy) i poczekaj na akceptację.
- Małe kroki: po każdym uruchom testy i powiedz, co działa. Kamień milowy kończy się działającym testem albo demem.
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
- Gra: `npm install`, `npm test` (bez Ollamy), `npm run typecheck`, `npm run play` (gra w terminalu, wymaga Ollamy), `npm run play:debug` (do tego JSON z parsera, decyzje strażnika, czasy i tokeny), `node tools/play-cli.ts --no-narrator` (same teksty autorskie), `npm run validate` (spójność świata), `npm run test:llm` (parser, narrator i wszystkie postacie na prawdziwym Bieliku, raporty z tekstami, około 9 minut). Przeglądarka: `npm run dev` (serwer gry i `ng serve`, gra pod http://localhost:4200, wymaga Ollamy; Ctrl+C zamyka oba), `npm run dev:debug` (log serwera z diagnostyką), `npm run server` (sam serwer gry), `npm run web:assets` (teksty interfejsu i font do `apps/web/public`), `npm run build:web`.
- Windows PowerShell 5.1 zjada `--` w `npm run play -- --debug`, więc flaga nie dochodzi do skryptu. Stąd osobny skrypt `play:debug`; inne flagi podawaj przez `node tools/play-cli.ts …`.
- Testy uruchamiaj w PowerShell (`npm test`, `npm run test:llm`). W Git Bash Vitest często nie zbiera testów, także przez `npm test` (błąd „Cannot read properties of undefined (reading 'config')”). `npx tsc` działa w obu.

## Stan projektu (22 grudnia 2026)

- Gotowe: dokument projektowy, styl graficzny, renderer, dwie sceny (`garaz_117`, `aleja_przed_117`) z panem Henrykiem jako sprite'em.
- Decyzja z 21 grudnia: wszystko rozumie i opowiada Bielik, silnik decyduje. Parsera klasycznego nie ma. Plan budowy w `docs/projekt.md` jest już zmieniony.
- Kamień milowy 1 (szkielet z parserem LLM) zrobiony 21 grudnia, czeka na przegląd Pawła: silnik, trzy lokacje, parser LLM, `npm run play`, testy. Parser: 100% w zestawie strojenia i kontrolnym, mediana 0,9 s. Teksty to szkice do poprawy. Brak grafiki `garaz_341.png`.
- Bielik jest wywoływany przez `/api/generate` z `raw: true` i własnym ChatML (`packages/llm/src/chatml.ts`), bo szablon Ollamy dokleja około 1060 tokenów wytycznych dostawcy. Szczegóły w `docs/projekt.md`, „Szablon czatu”.
- Kamień milowy 2 (narrator i strażnik) zrobiony 22 grudnia, czeka na przegląd Pawła: Bielik opowiada opisy i wyniki akcji strumieniowo, strażnik sprawdza każde zdanie, fakty obowiązkowe `**…**`, `content/secrets.json`, `scriptOnly` z `defaultText`. Na 29 turach: zero wycieków, zgubionych faktów i sprzeczności, pierwsze zdanie po medianie około 0,45 s.
- Kamień milowy 3 (pan Henryk jako postać) zrobiony 22 grudnia, czeka na przegląd Pawła: tryb rozmowy, pierwsza rozmowa z faktami z reguły mówiona głosem Henryka, wolna rozmowa z pamięcią 8 wymian, akcja `koniec_rozmowy` sprawdzana przez silnik, stały sekret `zbrodnia_1982`. Na 20 turach (`henryk.llm.spec.ts`): zero wycieków, zgubionych faktów i zmyśleń, 18–20 tur bez poprawek, pierwsze zdanie po medianie około 0,5 s.
- Kamień milowy 4 (ekran: Angular i Fastify) zrobiony 22 grudnia, czeka na przegląd Pawła: serwer gry z API `/api/games…` i turą jako strumień NDJSON, klient 640×360 z grafiką wczytywaną pasami, maszyną do pisania, historią poleceń i grą zachowaną po odświeżeniu, `npm run dev`. Przerwanie tury przy zamknięciu karty (`AbortSignal` aż do Ollamy). Całe obecne przejście działa w Chrome. 206 testów bez Ollamy.
- Zdjęcia wzorcowe lokacji z Lubina leżą w `docs/zdjecia/` (tylko wzór kompozycji, lista grafik w `docs/projekt.md`).
- Kamień milowy 5 (cały akt I) w toku, plan i decyzje 1–7 zaakceptowane 22 grudnia. Krok 1 (mechanika w silniku: pieniądze, handel z targowaniem, czas, droga po mieście, tematy, zdarzenia, plansze) w commicie `a229721`. Krok 2 (świat aktu I jako dane: 14 lokacji, Zenek, tajniak, notariusz i głos w słuchawce, teksty-szkice, ceny do sprawdzenia, przejście z wariantami w `tests/walkthrough.spec.ts`) w commicie `d800d88`. Opis w `docs/projekt.md`, „Akt I w danych”.
- Krok 3 (Bielik w akcie I) zrobiony 22 grudnia, czeka na przegląd Pawła. Parser ma pola `value` i `topic`, sprzedawców w liście obiektów i około 50 przykładów. Prompt ma 4070–4400 tokenów, więc `num_ctx` to 6144 (9,2 GB, całość na karcie). Wynik: 98,2% w zestawie strojenia (113 poleceń), 95,6% w kontrolnym (45), mediana około 1,18 s. Silnik poprawia pomylone role (`normalizeRoles`). Zenek i tajniak mówią głosem Bielika (`zenek.llm.spec.ts`, `tajniak.llm.spec.ts`, wspólny przebieg w `tests/support/dialogs.ts`). Strażnik nie przepuszcza kwoty poniżej bieżącej ceny Zenka (`{cena:bornit}`) ani zaprzeczenia narratora spoza tekstu autorskiego („nic tam nie ma”). Narrator ma 20 tur w nowych lokacjach. Wszystkie testy na Bieliku: zero wycieków, zgubionych faktów i zmyśleń. 276 testów bez Ollamy. Cały akt I przechodzi w terminalu na prawdziwym parserze i narratorze, aż do planszy „Koniec aktu I”.
- Znane granice parsera: nieznane miejsce zamienia czasem na podobne znane („park pod murami” na Park Jesionowy), „zajrzyj do radia” daje `zbadaj`, a przy dwóch kartkach „pokaż kartkę” wybiera czasem kartkę od K. (notariusz odpowiada wtedy tekstem `t.notariusz.nie_to`). Zestaw kontrolny ma zapas tylko jednego polecenia nad progiem 95%.
- Krok 3 w commicie `27ff50e`. Krok 4 (plansza na scenie) zrobiony 22 grudnia, czeka na przegląd Pawła: w przeglądarce plansza zasłania scenę, gdy maszyna do pisania do niej dojdzie, stoi do następnego polecenia i wraca po odświeżeniu (`activeCard` w `log.ts`, `screen/card-view.ts`). W terminalu plansza stoi na środku między kreskami (`formatCard`). Demo w Chrome: cały akt I wpisany skryptem, obie plansze, odświeżenie na stacji, zero błędów w konsoli. 283 testy bez Ollamy.
- Krok 4 w commicie `e90cb1e`. Krok 5 (grafika aktu I) zrobiony, plan zaakceptowany 22 grudnia: warianty grafik w danych (pora dnia od 16:00, tajniak, kartka), notariusz jako sprite, ludzie w tle jako małe sprite'y, flagi na ratuszu w Barbórkę (bez górników). Etap 0 gotowy: `scene` jako lista wariantów (`currentScene`), serwer wydaje tylko grafiki już pokazane, klient podmienia wariant tego samego miejsca bez taśmy, renderer z porą dnia (`VARIANTS`, `pora`), wieczór alei zaakceptowany.
- Paczka 1 (Katanga: `aleja_przed_341` w dzień i wieczorem, `garaz_341`) zaakceptowana. Paczka 2 (giełda z tajniakiem, bez niego i od 16:00, rynek w dzień, wieczorem i w Barbórkę, budka o zmierzchu, sprite'y Zenka, tajniaka, starszej pani, ludzi w tle, towaru i flag, font 3×5 do szyldów) zaakceptowana. Paczka 3 (park pod murami w dzień i nocą, Park Jesionowy w dzień, po zmroku i z tajniakiem na ławce, droga nad rzeką w dzień i o zmierzchu, Wzgórze Zamkowe w dzień i o zmierzchu, wspólne rośliny w `tools/graphics/flora.py`) zaakceptowana. Paczka 4 (ulica z notariuszem w dzień i o zmierzchu, z kamerą ukosem i tablicą biura jako sprite'em, biuro notarialne z notariuszem za biurkiem, stacja nocą z wagonami, nastawnią, zegarem i wieżą szybu, lipy ogłowione w `flora.py`) zaakceptowana, commit `1e44239`. Wszystkie 14 lokacji aktu I ma grafiki (`validate`: 0 ostrzeżeń).
- Krok 6 (demo aktu I w Chrome) zrobiony 22 grudnia, czeka na przegląd Pawła: cały akt I na prawdziwym Bieliku aż do planszy „Koniec aktu I”, każda lokacja we właściwym wariancie, nowe lokacje z taśmy, a wariant tego samego miejsca (kartka w garażu, tajniak odchodzi z giełdy) podmienia się od razu, odświeżenie w biurze notarialnym, zero błędów w konsoli. Tekst `t.rynek.opis_piatek` bez górników, tak jak grafika `rynek_barborka` (decyzja Pawła).
- Kamień milowy 5 w commicie `00ef320`. Kamień milowy 6 (akt II) w toku, plan i decyzje 1–7 zaakceptowane 22 grudnia (zapisane w `docs/projekt.md`, „Akt II”). Krok 1 (mechanika w silniku) zrobiony: znaczniki tur (`mark`, `since:`), temperatura (`heat`, `temp`), liczniki (`counter`, `count:`), punkty zapisu (`checkpoint`, `restore` w `save.ts`), postać idąca z graczem (`follow`), temperatura w nagłówku przeglądarki i terminala (`View.heat`, progi `heatLevels`). `GameState.version` 2. 323 testy bez Ollamy.
- Krok 1 w commicie `21af830`. Krok 2 (akt II jako dane) zrobiony 22 grudnia, czeka na przegląd Pawła: 18 lokacji, 44 przedmioty, 88 reguł i 24 zdarzenia w `content/world/akt2/` (czytnik łączy podkatalogi aktów), teksty-szkice, trzy zakończenia (`zakonczenie_wolny`, `_zatopione`, `_ucieczka`) z tymczasową planszą. Silnik: `oneWay` w `travel`, postać przez telefon (`phone`), `say` z `verbatim`, `heat.set: null`, `value=a|b`, temperatura ustawiona w turze już w niej nie rośnie. BORNIT i K. na razie tylko z tekstów autorskich, wielkie litery BORNIT-a w kroku 3. Przejście aktu II z 11 ślepymi uliczkami w `tests/walkthrough.spec.ts`, najkrótsza droga 26 tur po tąpnięciu (test pilnuje 70 ze 120). Opis w `docs/projekt.md`, „Akt II w danych”. 344 testy bez Ollamy.
- Krok 2 w commicie `a17bff4`. Krok 3 (Bielik w akcie II) zrobiony 22 grudnia, czeka na przegląd Pawła: BORNIT w czterech fazach (postać `terminal`, pole `uppercase`, wielkie litery dopiero w `playTurn`), prawdziwy dyspozytor i głos w słuchawce, K. z tematami procedury i wyjścia, data i pora z zegara gry we wspólnym szablonie postaci (`{{czas}}`), sekrety `cel_bornitu`, `k_uwieziony`, `procedura`, `glos_w_telefonie` do `maska_opadla`, `knownWhen` lokacji, wyjście przez przedmiot (`via`), narrator wie o przejściu (`{{przejscie}}`), `meta` do rozmówcy to rozmowa (`interpretParserOutput`), limit parsera 4 s. Parser 98,1% (155 poleceń) i 96,6% (58), najdłuższy prompt około 4970 tokenów. Narrator 22 tury w kopalni, BORNIT 28/29, K. 13/13, dyspozytorzy 15/15, zero wycieków. Cały akt I i II przechodzi w terminalu na prawdziwym Bieliku do planszy „Koniec aktu II”. 357 testów bez Ollamy. Opis w `docs/projekt.md`, „Akt II i Bielik”.
