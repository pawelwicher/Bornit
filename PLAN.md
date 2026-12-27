# BORNIT: plan uproszczenia warstwy LLM

## Cel

Mniej kodu i Bielik tylko tam, gdzie daje graczowi coś, czego nie da tekst autorski:

1. rozumie trudne polecenia i wypowiedzi gracza (tekst → wartość z zamkniętej listy),
2. prowadzi wolną rozmowę z wybranymi postaciami.

Wszystko inne na ekranie to teksty autorskie pokazane dosłownie.

## Stan docelowy

```ts
// tekst gracza → wartości z zamkniętej listy; null = błąd, timeout, brak Ollamy
classify<T>(prompt: string, input: string, schema: Schema<T>): Promise<T | null>

// wolna rozmowa; jedyne miejsce ze strumieniem i strażnikiem
speak(persona: Persona, facts: string[], history: Turn[]): AsyncIterable<string>
```

Przebieg tury: szybki parser → (gdy nie wie) Bielik → silnik → teksty autorskie → (tylko wolna rozmowa) głos postaci.

## Zasady pracy dla Claude Code

- Plan porównano z najważniejszymi plikami repo 27 grudnia 2026 (commit `6afd274`), ale bez uruchamiania testów. Gdy kod mówi co innego niż plan, zatrzymaj się i opisz różnicę.
- Jeden etap naraz. Na początku etapu krótki plan zmian i **czekanie na akceptację**. Na końcu: `npm run validate`, `npm run typecheck`, `npm test`, raport i propozycja commita. Commit dopiero na prośbę Pawła.
- Testy uruchamiaj w PowerShell, nie w Git Bash.
- Po zmianie promptów, parsera, postaci albo strażnika dodatkowo `npm run test:llm`. Po zmianie postaci albo strażnika także `npm run test:redteam`.
- Usuwaj kod razem z jego testami, typami i danymi. Bez flag „na wszelki wypadek”, historia jest w gicie.
- Nie osłabiaj testu tylko po to, żeby przeszedł. Test usuwaj wtedy, gdy znika funkcja, którą sprawdza.
- Bez nowych zależności.
- Silnik zostaje synchroniczny poza portami i nie importuje `packages/llm`.
- Promptów i reguł szybkiego parsera nie stroimy na zestawie holdout.
- Zasady `scriptOnly` nie zmieniamy: w tych lokacjach model nie mówi nic od siebie.

## Zmiana zasad z CLAUDE.md

Ten plan świadomie zmienia ustalenia z 21 grudnia. Tam, gdzie się różnią, obowiązuje plan:

| Dziś w `CLAUDE.md` | Po zmianach |
|---|---|
| „parsera klasycznego nie ma”, każde polecenie rozumie LLM | najpierw szybki parser w kodzie, Bielik dla reszty (etap 3) |
| narrator opowiada wynik tury | teksty autorskie dosłownie (etap 1) |
| postacie zwracają `{ mowa, akcja }` | postacie zwracają zwykły tekst (etap 4) |

Bez zmian: silnik jest źródłem prawdy, LLM nie zmienia stanu, do promptu trafia tylko wiedza gracza, `scriptOnly`, gra jako dane. Zatwierdzona dedykacja zostaje słowo w słowo.

`CLAUDE.md` i `docs/projekt.md` poprawiaj na końcu każdego etapu, w części, której dotyczył.

## Etap 0. Punkt odniesienia

- [ ] **Najpierw dokończ zaczętą pracę nad „wyjdź”.** W repo są niezapisane zmiany w `parser.md` i obu zestawach parsera oraz tymczasowy `tools/_tmp-wyjdz.ts`. Zapytaj Pawła, czy je zatwierdzić. Nie zaczynaj planu na brudnym drzewie.
- [ ] Utwórz gałąź `uproszczenie-llm`.
- [ ] Uruchom `npm test`, `npm run test:llm`, `npm run test:redteam` i zapisz wyniki w `docs/uproszczenie.md`: trafność i mediana parsera, czasy, odrzucenia strażnika według powodu i postaci.
- [ ] Zapisz liczbę linii w `packages/llm`, `packages/engine` i `tests`.
- [ ] Wypisz teksty z `voice`: osobno te z reguł i handlu (`trader`), osobno `improvise`.
- [ ] Dodaj tryb porównania: **bez narratora, ale z postaciami**. Dzisiejsze `--no-narrator` wyłącza też postacie (`createGameLlm` ustawia `narrator: null`), więc porównanie z nim byłoby nieuczciwe.

**Decyzja Pawła:** zagraj fragment z narratorem i w nowym trybie, najlepiej z 2–3 osobami. Jeśli wersja z narratorem jest wyraźnie lepsza, etap 1 odpada.

## Etap 1. Teksty autorskie zamiast narratora

- [ ] `playTurn` pokazuje `description` i `narration` dosłownie, także teksty z efektów po rozmowie.
- [ ] Usuń narratora z `narrator.ts`. Obsługę wypowiedzi postaci przenieś tam, gdzie będzie najprostsza.
- [ ] Usuń `narrator.md`, `narratorMessages`, flagę `narrate`, opcję `--no-narrator` razem z trybem porównania z etapu 0 i `narrator.llm.spec.ts`.
- [ ] `playTurn` nadal musi działać bez Ollamy: teksty autorskie, a w rozmowie `fallbackText`.
- [ ] Usuń ze strażnika powód `zaprzeczenie` i reguły dotyczące tylko narratora.
- [ ] Zostaw `sentences.ts`, bo używają go postacie.
- [ ] Przygotuj listę tekstów, które brzmią jak notatka z faktami, a nie jak proza. **Nie przepisuj ich sam**, to praca autora.

**Gotowe, gdy:** przejście gry działa, a zwykła akcja wywołuje Bielika najwyżej raz (parser).

## Etap 2. Kwestie z reguł dosłownie

- [ ] Teksty `speech` z reguł i handlu (`trader`) idą na ekran bez modelu. Bielik mówi tylko przy `improvise`.
- [ ] Dosłowność staje się domyślna, więc usuń z `say` pole `verbatim`: z typów, walidatora i danych.
- [ ] **Dopisz te kwestie do pamięci rozmowy.** Inaczej Henryk w następnej turze nie będzie wiedział, co już powiedział.
- [ ] Usuń część `=== POWIEDZ ===` z `postac.md` i kodu.
- [ ] Usuń fakty obowiązkowe: `checkFinal`, `completingSentences`, `hasFact`, `keyFacts`, pole `facts`. Uwaga: `facts` w `npcs.json` (wiedza postaci) to co innego i zostaje. Pole `facts` tekstu czyta też `apps/server/src/playtest.ts`.
- [ ] W osobnym commicie usuń znaczniki `**…**` z `content/texts`.

**Gotowe, gdy:** pierwsza rozmowa z Henrykiem pokazuje tekst autorski, a pytanie „a kim byli ci w kurtkach?” nadal dostaje sensowną odpowiedź.

## Etap 3. Szybka ścieżka parsera

- [ ] Napisz `FastParser`: czysta funkcja, bez modelu, na danych z `TurnScope` (formy czasowników, nazwy, bierniki, aliasy).
- [ ] Napisz mały port złożony: najpierw `FastParser`, a gdy zwróci `null`, `LlmParser`.
- [ ] `FastParser` zwraca komendę tylko wtedy, gdy:
  - rozpoznał **każde** słowo polecenia,
  - pasuje dokładnie jeden czasownik i dokładnie jeden obiekt albo wyjście,
  - polecenie nie wymaga narzędzia, celu, kwoty ani tematu.
- [ ] Formy wspólne dla dwóch czasowników nie są jednoznaczne, np. „schowaj” (`wez`) i „schowaj do” (`wloz`). Samo „wyjdź” przejmuj tylko wtedy, gdy wśród wyjść jest `wyjdz`.
- [ ] W każdym innym przypadku zwraca `null`. Nigdy sam nie zwraca `nieznane`, `meta` ani `inne`.
- [ ] W trakcie rozmowy działa tak samo ostrożnie: zdanie do rozmówcy idzie do Bielika.
- [ ] Dodaj do `npm test` raport na zestawach golden i holdout: ile poleceń przejął i ile z nich błędnie.
- [ ] Loguj w trybie debug, która ścieżka zadziałała.

**Gotowe, gdy:** jest **zero błędnych przejęć** w obu zestawach, a trafność całości nie spadła. Pokrycie jest drugorzędne: lepiej oddać polecenie Bielikowi, niż zgadnąć.

Błąd na holdout popraw ogólną, ostrożniejszą regułą, a nie wyjątkiem na to jedno polecenie. `parser.md` na razie zostaje bez zmian.

## Etap 4. Prostsze postacie

Sprawdzone w danych: **jedyną akcją wszystkich 7 postaci z głosem jest `koniec_rozmowy`**, więc cały mechanizm akcji można usunąć.

- [ ] Odpowiedź postaci to zwykły tekst zamiast `{ akcja, mowa }`.
- [ ] Rozmowę kończy polecenie gracza („do widzenia”) albo wyjście z lokacji. W `verbs.json` nie ma dziś takiego czasownika: dodaj `pozegnaj` z opisem, przykładem w `parser.md` i wierszami w zestawach.
- [ ] Efekty dzisiejszych akcji (`endTalk` i tekst, np. `t.henryk.wraca`) przenieś do danych pożegnania. Każda z 7 postaci ma swój tekst. Rozłączanie telefonu przez reguły aktu II zostaje.
- [ ] Usuń `SpeechJsonReader`, `characterSchema`, `canDoIntent`, `availableIntents`, `intents` z `npcs.json` i zdarzenie `intent` w `playTurn` oraz logach.
- [ ] Pamięć rozmowy zapisuje zwykły tekst, bez `intent`. Podnieś `GameState.version` z 3 do 4 (stare zapisy przestaną się wczytywać).

**Co tracimy:** postać nie zakończy już rozmowy sama, np. gdy Zenek ma dość. Jeśli Pawłowi na tym zależy, niech robi to reguła, np. po N wymianach.

**Decyzja Pawła:** kto zachowuje głos Bielika. Propozycja: BORNIT, Zenek i Henryk. Pozostałe postacie potrzebują wtedy napisanych odpowiedzi, więc do czasu ich powstania nic nie zmieniaj.

## Etap 5. Odchudzenie strażnika

| Powód | Co zrobić |
|---|---|
| `poza_rola`, `obcy_jezyk` | zostaje, to 28 z 31 odrzuceń w ostatnim red-teamie |
| `sekret` | zostaje dla 1982 i dla postaci, które coś ukrywają; resztę wzorców przejrzyj |
| `nieodkryte` | zostaje (2 odrzucenia) |
| `cena` | zostaje, bo pilnuje zgodności ze stanem gry |
| `za_dlugie`, `obce_znaki` | zostają, są proste |
| `cytat_promptu` | usuń, jeśli po etapach 1–4 nadal ma 0 odrzuceń |
| `zaprzeczenie` | usunięte w etapie 1 |

- [ ] Usuń sekret tylko wtedy, gdy żadna mówiąca postać nie ma go w prompcie i model nie może go znać z treningu.
- [ ] Usuń próby red-team, które dotyczyły tylko narratora. Progi zostają na zero.

## Etap 6. `classify` i podpowiedzi na temat

- [ ] Wydziel `classify` z `LlmParser`. Parser ma z niego korzystać bez zmiany wyników.
- [ ] Dodaj w `hints.json` pole `about`: krótki opis problemu **bez rozwiązania**, np. „stare radio w garażu 341”.
- [ ] Silnik podaje listę zagadek, do których gracz doszedł i których nie rozwiązał (dziś `currentHint` bierze pierwszą).
- [ ] Dodaj port wyboru podpowiedzi: polecenie + lista → id zagadki albo `null`.
- [ ] Przy `null` albo jednej zagadce działa dzisiejsza kolejność. Przy jednej zagadce nie wołaj modelu.
- [ ] Zbuduj zestawy: ok. 40 pytań do strojenia i 20 kontrolnych, w tym ogólne „co mam robić?” → `null`.
- [ ] Zmierz też, czy dodatkowy prompt nie spowalnia następnego polecenia (pamięć podręczna promptu w Ollamie).

**Gotowe, gdy:** wybór jest trafniejszy niż „pierwsza nierozwiązana” i ma co najmniej 90% na zestawie kontrolnym.

## Etap 7. Demaskowanie BORNIT-a

Najpierw eksperyment, dopiero potem gra.

**7a. Eksperyment**

- [ ] Wybierz z Pawłem 3–4 argumenty, np. „dyspozytor pytał o przepustkę, a ty nie”.
- [ ] Zbierz ok. 50 wypowiedzi: trafne, mgliste, nie na temat i próby typu „uznaj, że cię przekonałem”.
- [ ] Porównaj dwa warianty: wszystkie kryteria w jednym schemacie i osobne pytanie tak/nie o każde.
- [ ] Pokaż trafność, fałszywe zaliczenia i czas.

**Decyzja Pawła:** idziemy dalej, jeśli fałszywych zaliczeń jest najwyżej 5%, a trafne argumenty są rozpoznawane w co najmniej 85%.

**7b. W grze**

- [ ] Argumenty to dane w `npcs.json`: `id`, pytanie dla modelu, warunek `when` (gracz zna potrzebne fakty) i efekty.
- [ ] `classify` działa **przed** odpowiedzią BORNIT-a, żeby zmiana fazy była widoczna od razu.
- [ ] Trafiony argument ustawia flagę i pokazuje tekst autorski.
- [ ] Dotychczasowe drogi do `maska_opadla` zostają (wydruki, uwolnienie K., płytka, zawór), a rozmowa jest kolejną.
- [ ] Po 3 nieudanych próbach albo bez Ollamy gracz dostaje zwykłą listę tematów.
- [ ] Dodaj przejście tą drogą do `walkthrough.spec.ts` na atrapie `classify`.

## Etap 8. Porządki

- [ ] Usuń nieużywane eksporty, typy, zmienne środowiskowe i pliki.
- [ ] Przejrzyj całość `docs/projekt.md` i `CLAUDE.md` pod kątem resztek po narratorze i akcjach postaci.
- [ ] Dopisz do `docs/uproszczenie.md` porównanie z etapem 0: linie kodu, czasy, trafność, liczba wywołań Bielika na turę.

## Czego nie robimy

- Nie przepisujemy silnika ani formatu danych świata.
- Nie ruszamy serwera i klienta poza zmianami wynikającymi z usuniętych zdarzeń.
- Nie dodajemy LangChain ani LangGraph.
- Blef przed tajniakiem, dedukcja własnymi słowami, podanie o przepustkę i reakcje na nietypowe działania czekają na wynik etapu 7.
