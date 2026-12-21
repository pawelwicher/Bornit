# BORNIT – instrukcje dla Claude Code

Przygodówka tekstowa z parserem i grafiką pixel-art, Lubin 1987. Gracz pisze polecenia po polsku, lokalny model Bielik (przez Ollamę) je rozumie i dopisuje teksty, ale o świecie decyduje deterministyczny silnik.

**Pełny projekt: `docs/projekt.md`** – fabuła, postacie, architektura, format danych, warstwa LLM, prompt injection, grafika, testy, plan budowy. Przeczytaj go przed pierwszym zadaniem w sesji i trzymaj się go. Jeśli zadanie wymaga decyzji, której dokument nie rozstrzyga, zapytaj. Zmiany w projekcie zapisuj w `docs/projekt.md`.

## Zasady architektury (nie łam ich bez wyraźnej zgody)

1. **Silnik jest jedynym źródłem prawdy.** `packages/engine` to czysty TypeScript bez zależności. LLM jest dla niego portem (interfejsem), więc silnik i jego testy działają bez Ollamy.
2. **LLM nigdy nie zmienia stanu gry.** Parser LLM zwraca JSON według schematu budowanego na każdą turę (enumy tylko z widocznych obiektów, ekwipunku i wyjść). Postacie zwracają `{ mowa, akcja }`, gdzie `akcja` pochodzi z zamkniętej listy, a silnik sprawdza warunki, zanim ją wykona.
3. **Do promptu trafia tylko wiedza gracza.** `knowledge.ts` → `context.ts`. Nigdy rozwiązanie, kody, nieodkryte lokacje ani przyszłe zdarzenia. Pełne przejście gry istnieje tylko w `tests/walkthrough.spec.ts`.
4. **Każdy wygenerowany tekst przechodzi przez `guard.ts`** (wzorce z `content/secrets.json` i słownik nieodkrytych rzeczy).
5. **Lokacje z `scriptOnly` nie wywołują LLM.** Dotyczy to Wzgórza Zamkowego i sceny z wydrukami. Wątek zbrodni lubińskiej prowadź według zasad z `docs/projekt.md`: ofiary nie są postaciami, nic nie wymyślamy o prawdziwych ludziach i wydarzeniach.
6. **Gra jako dane.** Lokacje, przedmioty, reguły, postacie i teksty żyją w `content/`. Nowa zagadka to wpis w JSON, nie kod.

## Stack

- npm workspaces: `packages/engine`, `packages/llm`, `apps/server` (Node + Fastify), `apps/web` (Angular: standalone components, sygnały).
- TypeScript w trybie `strict`, Node.js 22 LTS lub nowszy, testy w Vitest (silnik, LLM, serwer).
- Ollama lokalnie pod `http://localhost:11434`. Modele:
  - parser: `SpeakLeash/bielik-minitron-7B-v3.0-instruct:Q4_K_M`
  - narrator i postacie: `SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M`
- Grafika: Python 3 w `tools/graphics` (Pillow, NumPy, OpenCV). Instrukcja: `tools/graphics/README.md`.

## Konwencje

- Identyfikatory w kodzie po angielsku. Teksty gry, prompty, komentarze i dokumentacja po polsku.
- Id w danych świata: `snake_case` bez polskich znaków, np. `garaz_341`, `plytka_modemu`, `aleja_przed_117`.
- Teksty gry tylko w `content/texts/pl/*.md`, nigdy na sztywno w kodzie.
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
- Gdy powstaną: `npm install`, `npm test`, `npm run play` (gra w terminalu), `npm run validate` (spójność świata), `npm run dev` (serwer i klient).

## Stan projektu (21 grudnia 2026)

- Gotowe: dokument projektowy, styl graficzny, renderer, dwie sceny (`garaz_117`, `aleja_przed_117`) z panem Henrykiem jako sprite'em.
- Następny krok: kamień milowy 1, czyli szkielet (silnik, trzy lokacje, parser klasyczny, gra w terminalu, testy).
