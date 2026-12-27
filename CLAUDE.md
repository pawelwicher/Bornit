# BORNIT – instrukcje dla Claude Code

Przygodówka tekstowa z parserem i grafiką pixel-art, Lubin 1987. Gracz pisze polecenia po polsku. Proste polecenia rozumie kod, resztę lokalny model Bielik (przez Ollamę), który mówi też za postacie. Opisy i wyniki akcji to teksty autorskie, a o świecie decyduje deterministyczny silnik.

**Pełny projekt: `docs/projekt.md`** – fabuła, postacie, architektura, format danych, warstwa LLM, prompt injection, grafika, testy, plan budowy. Przeczytaj go przed pierwszym zadaniem w sesji i trzymaj się go. Jeśli zadanie wymaga decyzji, której dokument nie rozstrzyga, zapytaj. Zmiany w projekcie zapisuj w `docs/projekt.md`.

## Zasady architektury (nie łam ich bez wyraźnej zgody)

1. **Silnik jest jedynym źródłem prawdy.** `packages/engine` to czysty TypeScript bez zależności. LLM jest dla niego portem (interfejsem), więc silnik i jego testy działają bez Ollamy.
2. **LLM nigdy nie zmienia stanu gry.** Proste polecenie („weź latarkę”) rozumie szybki parser w kodzie, tylko gdy rozpozna każde słowo i zostaje jedno znaczenie, a resztę parser LLM (decyzja z 27 grudnia). Parser LLM zwraca JSON według schematu budowanego na każdą turę (enumy tylko z widocznych obiektów, ekwipunku i wyjść), a silnik jeszcze raz sprawdza komendę z obu parserów. Opisy i wyniki akcji gra pokazuje dosłownie z tekstów autorskich wskazanych przez silnik (narratora nie ma, decyzja z 27 grudnia). Postacie zwracają zwykły tekst, który nic w świecie nie zmienia, a rozmowę kończy gracz („do widzenia”), wyjście albo reguła (decyzja z 27 grudnia).
3. **Do promptu trafia tylko wiedza gracza.** `knowledge.ts` → `context.ts`. Nigdy rozwiązanie, kody, nieodkryte lokacje ani przyszłe zdarzenia. Pełne przejście gry istnieje tylko w `tests/walkthrough.spec.ts`.
4. **Każdy wygenerowany tekst przechodzi przez `guard.ts`** (wzorce z `content/secrets.json` i słownik nieodkrytych rzeczy).
5. **W lokacjach z `scriptOnly` Bielik nic nie mówi od siebie.** Dotyczy to Wzgórza Zamkowego i sceny z wydrukami. Parser nadal rozumie polecenia (zwraca tylko JSON), ale Bielik nie mówi za postacie: gra pokazuje same teksty autorskie, a polecenia bez reguły dostają `defaultText` lokacji. Wątek zbrodni lubińskiej prowadź według zasad z `docs/projekt.md`: ofiary nie są postaciami, nic nie wymyślamy o prawdziwych ludziach i wydarzeniach.
6. **Gra jako dane.** Lokacje, przedmioty, reguły, postacie i teksty żyją w `content/`. Nowa zagadka to wpis w JSON, nie kod.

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
- Gra: `npm install`, `npm test` (bez Ollamy), `npm run typecheck`, `npm run play` (gra w terminalu, wymaga Ollamy), `npm run play:debug` (do tego JSON z parsera, decyzje strażnika, czasy i tokeny), `npm run validate` (spójność świata), `npm run test:llm` (parser i wszystkie postacie na prawdziwym Bieliku, raporty z tekstami, około 10 minut). Przeglądarka: `npm run dev` (serwer gry i `ng serve`, gra pod http://localhost:4200, wymaga Ollamy; Ctrl+C zamyka oba), `npm run dev:debug` (log serwera z diagnostyką), `npm run dev:playtest` (testy z ludźmi: każda tura do `logs/<id gry>.jsonl`, tylko na tym komputerze), `npm run playtest:report` (raport `logs/raport.md` z kandydatami do zestawów parsera), `npm run server` (sam serwer gry), `npm run web:assets` (teksty interfejsu i font do `apps/web/public`), `npm run build:web`.
- Windows PowerShell 5.1 zjada `--` w `npm run play -- --debug`, więc flaga nie dochodzi do skryptu. Stąd osobny skrypt `play:debug`; inne flagi podawaj przez `node tools/play-cli.ts …`.
- Testy uruchamiaj w PowerShell (`npm test`, `npm run test:llm`). W Git Bash Vitest często nie zbiera testów, także przez `npm test` (błąd „Cannot read properties of undefined (reading 'config')”). `npx tsc` działa w obu.

## Stan projektu (27 grudnia 2026)

- **Zrobione:** wszystkie kamienie milowe z „Planu budowy” (akt I, akt II, epilog, trzy zakończenia, grafika, dźwięk, przeglądarka, narzędzia do testów z ludźmi) i uproszczenie warstwy LLM (`PLAN.md`, etapy 0–8, gałąź `uproszczenie-llm`). Gra przechodzi od garażu do dedykacji.
- **Przebieg prac** krok po kroku, z commitami: `docs/historia.md`. Pomiary Bielika i decyzje z uproszczenia: `docs/uproszczenie.md`. Nowe wpisy historii dopisuj tam, a tutaj trzymaj tylko stan obecny.
- **Jakość:** 539 testów bez Ollamy. Na prawdziwym Bieliku: parser 98,4% (183 polecenia) i 97,3% (74), mediana 1,25 s; argumenty przeciw BORNIT-owi 19/20 i 15/16, fałszywych 0/54. `npm run test:llm` w ostatnim przebiegu przeszedł poza Zenkiem (niżej).

**Znane ograniczenia:**

- Parser myli się na „zajrzyj do radia” (daje `zbadaj`), „weź telefon”, „znalazłem plan pracowni” (bez tematu) i „Rury nie odpukują trzy razy…” (bierze za pukanie). Nieznane miejsce zamienia czasem na podobne znane, a przy dwóch kartkach „pokaż kartkę” wybiera czasem niewłaściwą. Samo „wróć” nie jest sprawdzone.
- Prompt parsera reaguje na zmiany w nieoczekiwanych miejscach: po każdej uruchom oba zestawy, a zestawu kontrolnego nie używaj do strojenia.
- Test Zenka na Bieliku przechodzi mniej więcej co drugi raz: 82% tur bez poprawek strażnika przy progu 85%. Progu nie obniżaj, trzeba poprawić prompt albo strażnika.
- Zenek czasem zgadza się w rozmowie na cenę wymienioną przez gracza („za złotówkę”). Strażnik ją przepuszcza, a silnik po niej nie sprzedaje. Wpis `gap` w `tests/guard.jsonl`.
- Test Henryka na Bieliku może czasem nie przejść: Henryk rzadko, ale zgaduje, co się stało z K.
- Najdłuższy prompt parsera ma około 5150 tokenów z 6144. Przy przepełnieniu okna Ollama po cichu ucina początek.
- Bielik idzie przez `/api/generate` z `raw: true` i własnym ChatML (`packages/llm/src/chatml.ts`), bo szablon Ollamy dokleja około 1060 tokenów wytycznych dostawcy.
- Karta mieści jeden model, więc nie ma drugiego modelu jako sędziego. Testy na Bieliku idą po kolei, a gra komputerowa na tej samej karcie psuje pomiary czasu.

**Do zrobienia przed publikacją:**

- Teksty-szkice do poprawek Pawła, nie przepisuj ich sam: lista tekstów brzmiących jak notatka w `docs/uproszczenie.md`, do tego `t.sys.pozegnaj.*`, `t.terminal.wykret_*` i `t.terminal.przyznaje`.
- Przejrzenie `tests/guard.jsonl` i odsłuch dźwięku (`http://localhost:4200/#dzwieki`) przez Pawła.
- Demo „nowej gry” w Chrome po poprawce z 23 grudnia i jedno przejście całej gry po uproszczeniu.
- Testy z ludźmi (`npm run dev:playtest`), ceny do sprawdzenia, konsultacja dedykacji z Muzeum Historycznym w Lubinie. Dedykacja jest zatwierdzona słowo w słowo (pilnuje jej test w `tests/content.spec.ts`), więc każda zmiana wymaga zgody Pawła.
