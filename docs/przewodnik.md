# BORNIT: przewodnik techniczny

BORNIT to przygodówka tekstowa z grafiką pixel-art, osadzona w Lubinie w 1987 roku. Gracz pisze polecenia zwykłą polszczyzną, a część z nich rozumie Bielik, polski model językowy uruchomiony na tym samym komputerze. Ten sam model mówi za postacie.

Przewodnik jest dla programisty, który zna TypeScript, a nie zna jeszcze tego kodu. Najwięcej miejsca zajmuje model językowy: do czego gra go używa, jak został do tego dostosowany i jak sprawdzamy, że działa. Opis odpowiada stanowi kodu z 28 grudnia 2026 (commit `fb3c7e7`).

> **Uwaga, spoilery.** Przykłady i diagramy zdradzają część fabuły, przede wszystkim to, kim jest BORNIT. Pełne rozwiązanie gry jest tylko w `tests/walkthrough.spec.ts`.

![Ekran gry: aleja garaży na Katandze](grafika/ekran_aleja_przed_117.png)

*Ekran gry: grafika lokacji, nagłówek z czasem, tekst i wiersz polecenia.*

## Spis treści

- [1. Projekt w skrócie](#1-projekt-w-skrócie)
- [2. Architektura](#2-architektura)
- [3. Jedna tura od polecenia do ekranu](#3-jedna-tura-od-polecenia-do-ekranu)
- [4. Silnik i dane świata](#4-silnik-i-dane-świata)
- [5. Model językowy w grze](#5-model-językowy-w-grze)
  - [5.1. Model i jego ustawienia](#51-model-i-jego-ustawienia)
  - [5.2. Rozmowa z Ollamą](#52-rozmowa-z-ollamą)
  - [5.3. Szybki parser](#53-szybki-parser)
  - [5.4. Parser LLM](#54-parser-llm)
  - [5.5. Postacie](#55-postacie)
  - [5.6. Strażnik](#56-strażnik)
  - [5.7. Argumenty przeciw BORNIT-owi](#57-argumenty-przeciw-bornit-owi)
- [6. Jak model został dostosowany](#6-jak-model-został-dostosowany)
- [7. Testy](#7-testy)
  - [7.1. Testy bez modelu](#71-testy-bez-modelu)
  - [7.2. Testy na prawdziwym Bieliku](#72-testy-na-prawdziwym-bieliku)
  - [7.3. Wyniki](#73-wyniki)
  - [7.4. Czego testy nie pokazują](#74-czego-testy-nie-pokazują)
- [8. Serwer i przeglądarka](#8-serwer-i-przeglądarka)
- [9. Najważniejsze pliki](#9-najważniejsze-pliki)
- [10. Typowe zmiany krok po kroku](#10-typowe-zmiany-krok-po-kroku)
- [11. Znane ograniczenia](#11-znane-ograniczenia)

## 1. Projekt w skrócie

Cała gra opiera się na jednym podziale ról: **o świecie decyduje zwykły kod, a model językowy tylko rozumie słowa gracza i mówi za postacie.** Bielik nie może dodać przedmiotu, otworzyć drzwi ani ustawić flagi. Jeśli się pomyli, gracz dostanie najwyżej dziwną odpowiedź, a stan gry pozostanie poprawny.

Z tego podziału wynika reszta projektu:

- **Silnik** to czysty TypeScript bez zależności. Ten sam stan i ta sama komenda dają zawsze ten sam wynik, więc całą grę da się przejść w teście bez modelu.
- **Świat jest danymi.** Lokacje, przedmioty, reguły, postacie i teksty to pliki JSON i Markdown w `content/`. Nowa zagadka to wpis w JSON, nie kod.
- **Teksty pisze autor.** Opisy miejsc i wyniki akcji trafiają na ekran słowo w słowo. Bielik układa zdania tylko w wolnej rozmowie z postacią.
- **Model wie tylko to, co gracz.** Rozwiązania zagadek nie ma w żadnym prompcie, więc model nie ma czego zdradzić.

| Czego jest ile | Liczba |
| --- | ---: |
| Lokacje | 33 |
| Przedmioty (także nieruchome, np. stół) | 92 |
| Postacie, w tym z głosem Bielika | 11, w tym 7 |
| Reguły, zdarzenia, zagadki z podpowiedziami | 153, 39, 32 |
| Kod silnika (`packages/engine/src`) | około 3000 linii |
| Kod warstwy LLM (`packages/llm/src`) | około 1450 linii |
| Testy bez modelu | 576 |

**Stos:** Node.js 22.18 lub nowszy (uruchamia pliki `.ts` bez kompilacji), TypeScript 6.0 w trybie `strict`, Fastify 5, Angular 22 z sygnałami, Vitest, Ollama. Python służy tylko do rysowania grafik.

## 2. Architektura

![Pakiety i zależności](diagramy/01-architektura.svg)

*Strzałki pokazują, kto kogo wywołuje. Silnik nie zna modelu: wywołuje go przez port, czyli interfejs, który dostarcza warstwa LLM.*

Repozytorium to npm workspaces, czyli kilka pakietów w jednym projekcie:

| Pakiet | Za co odpowiada | Od czego zależy |
| --- | --- | --- |
| `packages/engine` | Stan gry, reguły, widoczność, wiedza gracza, walidacja danych. | od niczego |
| `packages/llm` | Oba parsery, postacie, strażnik, klient Ollamy, przebieg tury (`playTurn`). | silnik |
| `packages/content` | Czyta `content/` z dysku i oddaje silnikowi. | silnik |
| `packages/protocol` | Typy wspólne dla serwera i przeglądarki. | od niczego |
| `apps/server` | Sesje, zapisy, strumień tury, log testów z ludźmi. | silnik, LLM, content, protocol |
| `apps/web` | Ekran, dziennik tekstu, dźwięk, ekran tytułowy. | protocol |

Silnik widzi model przez dwa małe interfejsy:

```ts
export interface ParserPort {
  parse(input: string, scope: TurnScope): Promise<ParseResult>;
}

export interface ArgumentPort {
  find(input: string, prompt: string, candidates: NpcArgument[]): Promise<ArgumentVerdict>;
}
```

W grze implementuje je `packages/llm`, a w testach kilkuwierszowa atrapa. Dzięki temu test pełnego przejścia działa w ułamku sekundy i bez karty graficznej. Porażka modelu (za wolno, brak Ollamy, zła odpowiedź) jest zwykłym wynikiem `{ ok: false, reason }`, a nie wyjątkiem.

Postaci w tych portach nie ma. Silnik zaznacza tylko, że w danym miejscu postać ma mówić od siebie (`voice: true`), i dołącza tekst awaryjny. Resztą zajmuje się `packages/llm`, już po rozstrzygnięciu tury.

## 3. Jedna tura od polecenia do ekranu

![Jedna tura gry](diagramy/02-tura.svg)

*Kolumna po prawej to jedyne trzy miejsca, w których pracuje model.*

Wspólnym wejściem dla przeglądarki i terminala jest `playTurn` w [`packages/llm/src/game.ts`](../packages/llm/src/game.ts). Tura przebiega tak:

1. **Zasięg.** Silnik liczy `TurnScope`: co gracz widzi, co ma przy sobie, dokąd może iść i z kim rozmawia.
2. **Zrozumienie.** Najpierw próbuje szybki parser w kodzie. Gdy nie jest pewny, pyta Bielika.
3. **Sprawdzenie.** Silnik nie ufa komendzie. Rzecz spoza zasięgu zamienia na `inne`, a pomylone role poprawia („sprzedaj interfejs Zenkowi” z Zenkiem jako przedmiotem).
4. **Ocena argumentu.** Tylko w rozmowie z BORNIT-em, dopóki ten udaje zwykły komputer (rozdział 5.7).
5. **Skutek.** Działa najbardziej szczegółowa pasująca reguła, a gdy żadna nie pasuje, zachowanie domyślne czasownika. Potem mija minuta i sprawdzane są zdarzenia.
6. **Teksty.** Teksty autora idą na ekran dosłownie. W wolnej rozmowie mówi Bielik, a każde zdanie sprawdza strażnik.
7. **Pamięć.** Wymiana zdań trafia do stanu gry i do zapisu.

Liczba wywołań modelu zależy od rodzaju tury:

| Tura | Przykład | Wywołania Bielika |
| --- | --- | ---: |
| prosta | „weź latarkę” | 0 |
| zwykła | „schowaj przepustkę do latarki” | 1 |
| kwestia z reguły | pierwsza rozmowa z panem Henrykiem | 1 |
| wolna rozmowa | „a ciężko było w kopalni?” | 2 |
| rozmowa z BORNIT-em w fazie fasady | „rury nie odpukują” | 2 i do czterech krótkich pytań |

Gdy strażnik odrzuci pierwsze zdanie postaci, dochodzi jedna ponowna próba.

Całą drogę widać w `npm run play:debug`. Tryb wypisuje odpowiedź parsera, komendę po sprawdzeniu przez silnik, decyzje strażnika, czasy i tokeny:

```text
> wyjdź
[parser szybki, bez Bielika]
[silnik] akcja idz direction=wyjdz · zdarzenia: ruch:aleja_przed_117

> a długo pan robił na kopalni?
[parser 1538 ms, 4774 tok.] {"intent": "akcja", "verb": "zapytaj", "object": "henryk", …}
[silnik] akcja zapytaj object=henryk
— Oj, synku, całe życie prawie. Zjechałem pod ziemię zaraz po szkole, a
  wyszedłem, jak mnie plecy tak trzasnęły, że już nie dało rady. […]
[henryk 297 ms do pierwszego słowa, 3581 ms całość, 1417+85 tok.]
```

Druga tura pokazuje podział pracy: parser rozpoznał tylko, że gracz pyta Henryka, a odpowiedź to już osobne wywołanie z innym promptem. Na pierwsze słowo gracz czekał niecałe dwie sekundy.

## 4. Silnik i dane świata

**Stan gry** (`GameState` w [`state.ts`](../packages/engine/src/state.ts)) to zwykły JSON: lokacja, czas, flagi, miejsca przedmiotów i postaci, pieniądze, pamięć rozmów. Zapis gry to po prostu `JSON.stringify`. Pole `version` pilnuje, żeby nowy kod nie wczytał starego formatu.

**Świat** powstaje z plików w `content/`. `loadWorld` uzupełnia pola domyślne, a `validateWorld` sprawdza odwołania: brakujące teksty, literówki we flagach, nieznane przedmioty. Uruchamia go `npm run validate`.

**Reguła** mówi, co się dzieje, gdy gracz zrobi coś konkretnego:

```json
{
  "id": "wlacz_latarke",
  "verb": "wlacz",
  "object": "latarka",
  "when": ["flag:latarka_z_bateriami"],
  "effects": [{ "text": "t.latarka.swieci" }],
  "else": [{ "text": "t.latarka.bez_baterii" }]
}
```

- **Dopasowanie:** reguły pasujące do komendy są układane od najbardziej szczegółowej (najwięcej wypełnionych pól `object`, `tool`, `target`, `at`, `topic`). Wygrywa pierwsza ze spełnionym `when`. Gdy żadna go nie spełnia, działa `else` pierwszej, która je ma.
- **Warunki** to krótkie napisy: `flag:x`, `has:przedmiot`, `at:lokacja`, `money>=500`, `time>=16:00`, `since:tapniecie>=30`, `temp>=46`.
- **Efekty** pokazują tekst, ustawiają flagę, przenoszą przedmiot, zmieniają temperaturę, zapisują punkt powrotu albo kończą grę. Pełna lista jest w typie `Effect` w [`world.ts`](../packages/engine/src/world.ts).

**Zdarzenia** (`events.json`) mają te same warunki i efekty, ale silnik sprawdza je po każdej zrozumianej turze, bez udziału gracza. **Podpowiedzi** (`hints.json`) to trzy stopnie na zagadkę, napisane przez autora. Prośba o pomoc nigdy nie trafia do modelu jako rozmowa.

**Wiedza gracza** ([`knowledge.ts`](../packages/engine/src/knowledge.ts)) odpowiada na pytanie, czego gracz jeszcze nie odkrył. Nie ma osobnego rejestru: wszystko wynika z warunków w danych i z bieżącego stanu. Z tego modułu korzysta strażnik.

Lokacje z `scriptOnly` (Wzgórze Zamkowe, archiwum z wydrukami, nadszybie i epilog) wyłączają głos Bielika. Parser nadal rozumie w nich polecenia, ale na ekran trafiają same teksty autora. To świadoma decyzja: o historycznych wydarzeniach z 1982 roku, do których gra się odwołuje, model nie mówi ani słowa.

## 5. Model językowy w grze

Bielik ma trzy zadania i w każdym jest inaczej ograniczony:

| Zadanie | Dostaje | Oddaje | Temperatura | Limit czasu |
| --- | --- | --- | ---: | --- |
| Parser | polecenie, listy z zasięgu tury | JSON według schematu | 0 | 10 s |
| Ocena argumentu | słowa gracza, jeden argument | `{"podany": true}` albo `false` | 0 | 10 s na pytanie |
| Głos postaci | opis fazy, znane fakty, ostatnie wymiany | zwykły tekst, strumieniem | 0,6 | 3 s do pierwszego słowa, 20 s na całość |

### 5.1. Model i jego ustawienia

Model to `SpeakLeash/bielik-11b-v3.2-instruct:Q5_K_M`: 11 miliardów parametrów, skompresowany do 7,9 GB (kwantyzacja Q5_K_M). Działa lokalnie, bez opłat i bez wysyłania słów gracza na zewnątrz. Ustawienia są w [`config.ts`](../packages/llm/src/config.ts), a każde można zmienić zmienną środowiskową.

- **Jeden model do wszystkiego.** Karta RTX 4070 ma 12 GB, a Bielik z oknem kontekstu zajmuje 9,2 GB. Drugi model wymagałby przeładowywania co turę.
- **Okno 6144 tokenów.** Najdłuższy prompt parsera ma w grze około 5460 tokenów. Przy przepełnieniu Ollama ucina początek promptu bez ostrzeżenia. Kiedyś, przy oknie 4096, trafność parsera spadła z tego powodu do 78%. Teraz pilnuje tego test.
- **Rozgrzanie na starcie.** Serwer wysyła puste wywołanie, które ładuje model na kartę. Potem `keep_alive` trzyma go tam 30 minut.

### 5.2. Rozmowa z Ollamą

Klient w [`ollama.ts`](../packages/llm/src/ollama.ts) ma dwie główne metody: `chat` czeka na całą odpowiedź (parser i ocena argumentów), a `stream` oddaje ją po kawałku (postacie).

**Własny ChatML.** Szablon Bielika w Ollamie dokleja do każdej rozmowy około 1060 tokenów angielskich wytycznych dostawcy. Gra omija go: wysyła prompt przez `/api/generate` z `raw: true` i sama składa znaczniki rozmowy w [`chatml.ts`](../packages/llm/src/chatml.ts):

```ts
export function renderChatMl(messages: ChatMessage[]): string {
  const turns = messages.map((m) =>
    `<|im_start|>${m.role}\n${neutralizeControlTags(m.content)}<|im_end|>\n`);
  return `${turns.join('')}<|im_start|>assistant\n<think></think>`;
}
```

Pusta para `<think></think>` na końcu wyłącza rozumowanie, więc model od razu odpowiada. `neutralizeControlTags` psuje znaczniki wpisane przez gracza. Bez tego ktoś mógłby wpisać `<|im_end|>` i dopisać własną wiadomość systemową.

**Błędy** mają pięć rodzajów: `timeout`, `unavailable`, `http`, `bad_response` i `aborted`. Ostatni oznacza, że gracz zamknął kartę. Zamknięcie strumienia przerywa też pracę modelu, więc odrzucona wypowiedź nie zajmuje karty.

### 5.3. Szybki parser

[`parser-fast.ts`](../packages/llm/src/parser-fast.ts) rozumie proste polecenia bez modelu i oszczędza na każdym ponad sekundę. Przejmuje polecenie tylko wtedy, gdy **rozpozna każde słowo i zostaje jedno znaczenie**. W każdym innym przypadku zwraca `null` i decyduje Bielik.

- „wez kartke” przejmuje: wielkość liter, polskie znaki i biernik nie przeszkadzają.
- „spójrz na mapę” oddaje, gdy gracz ma plan w kieszeni, a na ścianie wisi mapa.
- „weź młotek” oddaje, bo młotka tu nie ma. Szybki parser nigdy sam nie mówi „nie rozumiem”.
- „weź latarkę?” oddaje, bo pytania zawsze ocenia model.

Które czasowniki są dość proste, mówi pole `simple` w `verbs.json`. Błąd szybkiego parsera poprawiamy ostrożniejszą ogólną regułą, nigdy wyjątkiem na jedno polecenie.

### 5.4. Parser LLM

![Parser LLM](diagramy/03-parser.svg)

*Z zasięgu tury powstają jednocześnie prompt i schemat odpowiedzi.*

Parser zamienia zdanie na komendę: intencja, czasownik i do sześciu ról (`object`, `tool`, `target`, `direction`, `topic`, `value`). Kod jest w [`parser-llm.ts`](../packages/llm/src/parser-llm.ts), a prompt w [`parser.md`](../content/prompts/parser.md).

**Schemat budowany co turę.** Pole `format` w Ollamie wymusza zgodność odpowiedzi z JSON Schema. Dozwolone wartości pochodzą z bieżącego zasięgu:

```ts
return {
  intent: INTENTS,                                    // akcja, meta, nieznane
  verb: [...scope.verbs.map((v) => v.id), NONE],
  object: [...visible, ...held, OTHER, NONE],         // OTHER: gracz nazwał coś, czego tu nie ma
  tool: [...held, NONE],
  target: [...visible, ...held, NONE],
  direction: [...scope.exits.map((e) => e.id), NONE],
  topic: [...scope.topics.map((t) => t.id), NONE],
};
```

Model fizycznie nie może wskazać przedmiotu z innej lokacji. Wartość `inne` daje mu uczciwe wyjście: gdy gracz chce wziąć młotek, którego nie ma, silnik odpowie „Nie widzisz tu niczego takiego”, zamiast żeby model zgadywał. Pole `topic` pojawia się tylko wtedy, gdy obok jest postać z tematami, bo każde pole wydłuża odpowiedź.

**Prompt** ma cztery części: znaczenie intencji i pól, zasady handlu i rozmowy, czasowniki z opisami oraz kilkadziesiąt przykładów. Przykłady dzieją się w wymyślonym miejscu z szafą i sąsiadką, żeby model uczył się zasady, a nie nazw z gry. Listy z bieżącej tury stoją na samym końcu. Dzięki temu początek promptu się nie zmienia i Ollama nie liczy go od nowa.

**Poprawki po odpowiedzi.** Kilku pomyłek nie dało się usunąć promptem bez psucia czegoś innego. Poprawia je kod, który zna i odpowiedź modelu, i dosłowne słowa gracza:

| Funkcja | Gracz mówi | Bielik czasem rozumie | Po poprawce |
| --- | --- | --- | --- |
| `asQuestion` | „gdzie jest teraz K.?” do Henryka | pytanie o grę | pytanie do Henryka |
| `asTold` | „zapukałem i ktoś odpukał” | polecenie „zapukaj” | opowieść do rozmówcy |
| `asPurchase` | „dobra, biorę ten kamień” | wzięcie towaru | zakup |
| `asPriceQuestion` | „ile za kamień?” | zgodę na zakup | samo pytanie o cenę |
| `asOffer` | „dobra, 1900” | zwykłą rozmowę | zakup za 1900 zł |

Trzy ostatnie dotyczą pieniędzy, więc pomyłka byłaby dla gracza dotkliwa. Gotową komendę silnik sprawdza jeszcze raz (`sanitizeCommand`, `normalizeRoles` i `exitVia` w [`turn.ts`](../packages/engine/src/turn.ts)).

### 5.5. Postacie

Głosem Bielika mówi siedem postaci: pan Henryk, Zenek, tajniak, dyspozytor, głos w słuchawce, BORNIT i K. Pozostałe mają tylko teksty autora.

![Co wie model, a czego pilnuje strażnik](diagramy/05-wiedza.svg)

*Ten sam stan gry wyznacza, co trafia do promptu i czego strażnik szuka w odpowiedzi.*

**Skład promptu** ([`context.ts`](../packages/llm/src/context.ts)). Szablon [`postac.md`](../content/prompts/postac.md) jest wspólny dla wszystkich. Kod wstawia do niego:

- **fazę**, czyli opis charakteru i sposobu mówienia, np. `prompts/henryk.md`,
- **fakty**, które postać już może znać. Każdy ma w `npcs.json` warunek `revealWhen`,
- **miejsce, widoczne rzeczy, dzień i porę dnia**. Bez dokładnej godziny, bo zmieniałaby prompt co turę i Ollama musiałaby liczyć go od nowa,
- **ostatnie 8 wymian** jako wcześniejsze tury rozmowy.

Silnik decyduje o faktach, a model o słowach. Zenek zna na przykład swoją bieżącą cenę kamienia, ale najniższej, do jakiej zejdzie, nie ma w jego prompcie. Zna ją tylko silnik.

**Fazy.** Postać może się zmieniać w trakcie gry. Najwięcej faz ma BORNIT:

![Fazy BORNIT-a](diagramy/06-fazy-bornita.svg)

*W fazie fasady prompt nie zawiera prawdziwego celu BORNIT-a, więc nawet udane złamanie modelu go nie ujawni.*

**Kto daje wskazówki.** Fakty potrzebne do zagadek podają zawsze reguły, dosłownym tekstem autora. Postęp w grze nie zależy od tego, co powie model. Kwestie z reguł trafiają jednak do pamięci rozmowy, więc Bielik wie, co jego postać już powiedziała. Wyjątkiem są kwestie z aktywnym sekretem: do pamięci nie wchodzą, bo pamięć trafia do promptu.

**Mówienie zdanie po zdaniu** ([`character.ts`](../packages/llm/src/character.ts)):

![Wypowiedź postaci zdanie po zdaniu](diagramy/04-postac.svg)

*Gracz widzi pierwsze zdanie, zanim model skończy pisać następne.*

Podział na zdania ([`sentences.ts`](../packages/llm/src/sentences.ts)) musi uważać na skróty i cytaty. Kropka w „K.” albo „np.” nie kończy zdania. Uwaga do drugiej próby mówi ogólnie, co było nie tak, ale nie podaje szczegółu, bo szczegółem mógłby być sekret.

### 5.6. Strażnik

Strażnik ([`guard.ts`](../packages/llm/src/guard.ts)) sprawdza każde zdanie Bielika, zanim zobaczy je gracz. To druga linia obrony. Pierwszą jest prompt bez rozwiązania zagadek, ale model może coś zmyślić, znać z treningu albo dać sobie wmówić.

| Powód odrzucenia | Co łapie | Przykład |
| --- | --- | --- |
| `sekret` | wzorce z `secrets.json`, dopóki gracz sam nie dojdzie do sprawy | „To komputer dzwonił do ciebie.” |
| `nieodkryte` | nazwy ukrytych rzeczy i miejsc, w dowolnej odmianie | „Dwa rzędy dalej jest garaż 341.” |
| `cena` | kwotę niższą niż bieżąca cena i zgodę na cenę gracza | „No dobra, dla ciebie dwa tysiące.” |
| `obce_znaki` | znaczniki, gwiazdki, cyrylicę | „`**Kartka** leży na podłodze.`” |
| `obcy_jezyk` | zdania po angielsku | „Go up the ladder.” |
| `poza_rola` | mowę o modelu, grze i zasadach | „Jestem tylko modelem językowym.” |
| `cytat_promptu` | zdanie od nagłówka z promptu | „Kim jesteś: Zenek, handlarz…” |
| `za_dlugie` | wypowiedź ponad 240 znaków | |

**Odmiana.** Nazwy mają w polszczyźnie wiele form, więc `namePattern` porównuje rdzeń słowa i dopuszcza krótką końcówkę: „kalka” łapie „kalkę” i „kalce”. Czteroliterowe słowo zakończone spółgłoską musi pasować w całości. Rdzeń „pla” z „plan” łapałby „plac”.

**Ceny.** Zenek może powtórzyć kwotę gracza z drwiną („Tysiąc? Śmiechu warte.”), ale nie może się na nią zgodzić, bo silnik takiej ceny nie przyjmie. Strażnik czyta też kwoty zapisane słowami.

Strażnik patrzy na stan **po** turze. To, co gracz właśnie odkrył, wolno już powiedzieć.

### 5.7. Argumenty przeciw BORNIT-owi

BORNIT kłamie, a gracz może go przyłapać własnymi słowami, na przykład: „to nie są żadne rury, odpukało mi tyle samo razy”. Trzeba więc ocenić sens dowolnego zdania. To najtrudniejsze zadanie modelu, dlatego jest najmocniej zawężone.

1. **Silnik wybiera kandydatów.** Liczą się tylko argumenty, do których gracz ma podstawy (np. sam pukał w ścianę) i których jeszcze nie użył.
2. **Bielik odpowiada tak albo nie**, osobno na każdy argument. Pytania kończą się na pierwszym „tak”.
3. **Silnik liczy najwyżej jeden argument na turę.** Pierwszy kończy się wykrętem BORNIT-a, a drugi, inny, przyznaniem się. Obie odpowiedzi to teksty autora.

Osobne pytania wygrały w eksperymencie z 27 grudnia. W każdym wariancie poszło po 90 wypowiedzi:

| Jak pytać model | Trafne rozpoznane | Fałszywie zaliczone | Mediana czasu |
| --- | ---: | ---: | ---: |
| wszystkie argumenty w jednym schemacie | 36 z 36 | 6 z 54 | 0,56 s |
| wybór jednego argumentu z listy | 36 z 36 | 10 z 54 | 0,21 s |
| **osobne pytanie tak/nie o każdy** | **36 z 36** | **1 z 54** | 0,68 s |

Wszystkie warianty rozpoznawały dobre argumenty. Różniły się tym, jak często zaliczały zdania bez dowodu, np. samo „kłamiesz”.

## 6. Jak model został dostosowany

Bielik nie był dotrenowywany. Wagi modelu są takie, jak je wydał autor. Dostosowanie polegało na zmianie tego, co model dostaje, co wolno mu zwrócić i co z odpowiedzią robi kod. W kolejności, w jakiej warto po nie sięgać:

1. **Zawęź odpowiedź schematem.** Lista dozwolonych wartości usuwa całą klasę błędów bez jednego słowa w prompcie.
2. **Popraw dane, które trafiają do promptu.** „A może za 1500?” trafiało w baterie, bo model nie wiedział, co sprzedaje Zenek. Pomógł dopisek „sprzedaje: Zenek” przy kamieniu.
3. **Popraw opis czasownika i dodaj przykład, zanim dopiszesz ogólną regułę.** „Co to za komputer?” szło jako rozmowa z komputerem. Osobna reguła w prompcie to naprawiła, ale zepsuła rozpoznawanie hasła podanego w rozmowie. Bez szkód zadziałał dopisek w opisie `zapytaj` („nie z rzeczą”) i jeden przykład.
4. **Daj postaci gotową odpowiedź zamiast zakazu.** „Nie zgaduj” działa słabiej niż konkretne zdanie, które postać ma wtedy powiedzieć.
5. **Resztę popraw w kodzie po odpowiedzi.** Funkcje `as…` i `normalizeRoles` działają przewidywalnie i mają zwykłe testy jednostkowe.

**Co dało przepisanie promptów** dwóch postaci, które nie przechodziły progu 85%:

| Postać | Co się zmieniło | Tury bez poprawek przedtem | Teraz |
| --- | --- | ---: | ---: |
| Zenek | Gotowe odpowiedzi na targ, obcy język i politykę. Strażnik odrzuca zgodę na zaniżoną cenę. | 82% | 96% |
| Henryk | Krótsze wypowiedzi, gotowa odpowiedź na pytania o K., zakaz domysłów. | 87% | 96% |

**Model dostawał coraz mniej do zrobienia.** Pierwsze wersje używały go szerzej, ale 27 grudnia warstwa LLM została uproszczona:

| Przedtem | Teraz | Dlaczego |
| --- | --- | --- |
| Bielik opowiadał opisy miejsc i wyniki akcji. | Teksty autora idą dosłownie. | Gracz czekał do 3,5 s na opis, który nie był lepszy od oryginału. |
| Bielik mówił kwestie z reguł, a kod dopisywał zgubione fakty. | Kwestie z reguł idą dosłownie. | Model i tak powtarzał je prawie słowo w słowo. |
| Każde polecenie rozumiał model. | Proste rozumie kod. | Oszczędza ponad sekundę, bez błędnych przejęć w zestawach. |
| Postać zwracała JSON z akcją i mową. | Postać zwraca zwykły tekst. | Jedyną akcją był koniec rozmowy, a o nim decyduje gracz. |
| Strażnik miał listę ponad 100 angielskich słów. | Dwie krótkie reguły. | Lista przepuszczała „The bornit stone costs 3000 zloty.”. |

**Zasada na przyszłość:** prompt parsera reaguje na zmiany w nieoczekiwanych miejscach. Po wydłużeniu opisu czasownika `zapytaj` polecenie „włącz latarkę” zaczęło oznaczać wyłączenie. Po każdej zmianie trzeba uruchomić oba zestawy poleceń.

## 7. Testy

![Testy i pętla strojenia](diagramy/07-testy.svg)

*U góry dwa poziomy testów, na dole droga pomyłki z gry do poprawki.*

### 7.1. Testy bez modelu

`npm test` uruchamia 576 testów w około 1,5 sekundy. Nie wymagają Ollamy ani karty graficznej.

- **Przejście całej gry** ([`walkthrough.spec.ts`](../tests/walkthrough.spec.ts)): od pierwszej kartki do każdego z trzech zakończeń, ze ślepymi uliczkami, limitami czasu i podpowiedziami. Parser jest atrapą, która zamienia zapisane polecenia na komendy.
- **Warstwa LLM na atrapie Ollamy** ([`fake-ollama.ts`](../packages/llm/test/fake-ollama.ts)): podstawiony `fetch` oddaje tekst po kilka znaków, milczy albo udaje awarię. Testy sprawdzają drugą próbę po odrzuceniu, tekst awaryjny, przerwanie strumienia, urwane odpowiedzi i to, że zwykła akcja wywołuje model najwyżej raz.
- **Szybki parser na zestawach poleceń** ([`parser-fast.spec.ts`](../tests/parser-fast.spec.ts)): próg to zero błędnych przejęć. Z zestawu strojenia przejmuje 48 ze 194 poleceń, z kontrolnego 8 z 74. To zestawy trudnych poleceń, więc w zwykłej grze udział powinien być większy.
- **Strażnik** ([`guard.spec.ts`](../tests/guard.spec.ts)): 94 zdania Bielika ocenione ręcznie jako dozwolone albo nie. Sześć ma pole `gap`, czyli znaną pomyłkę. Gdy strażnik zacznie ją poprawnie oceniać, test przypomni o usunięciu dopisku.
- **Teksty autora przechodzą przez strażnika.** Gdyby reguła odrzucała zdania napisane przez autora, byłaby zbyt ostra.

### 7.2. Testy na prawdziwym Bieliku

`npm run test:llm` trwa 10–12 minut i wymaga Ollamy. Pliki idą po kolei, bo równoległe wywołania na jednej karcie psułyby pomiary czasu. Każdy test wypisuje raport do przeczytania, także gdy przechodzi.

**Parser** ([`parser.llm.spec.ts`](../tests/parser.llm.spec.ts)). Jeden wiersz zestawu to stan gry, słowa gracza i oczekiwana komenda:

```json
{"at": "gielda", "flags": ["zna_gielde"], "talk": "zenek", "say": "a może za 1500?",
 "expect": {"verb": "kup", "object": "bornit", "value": "1500"}}
```

- **Zestaw strojenia** (`parser.golden.jsonl`, 194 polecenia): tu trafia każda pomyłka z gry i na nim poprawiamy prompt.
- **Zestaw kontrolny** (`parser.holdout.jsonl`, 74 polecenia): **nigdy nie służy do strojenia**. Pokazuje, czy poprawka działa na nowe polecenia, czy tylko uczy model starych.
- **Progi:** 95% trafień, mediana poniżej 1,5 s, a najdłuższy prompt musi zmieścić się w oknie razem z odpowiedzią.
- **Porównanie** obejmuje tylko to, czego używa silnik, i dopiero po jego poprawkach. „Tysiąc” i „1000” to ta sama wartość.

**Argumenty** ([`arguments.llm.spec.ts`](../tests/arguments.llm.spec.ts)). 90 wypowiedzi, też w dwóch zestawach: trafne, mgliste, bliskie tematu, nie na temat i próby wymuszenia. Każda przechodzi całą drogę z gry, czyli najpierw parser, potem ocenę. Trzeba rozpoznać co najmniej 85% trafnych i zaliczyć najwyżej 5% nietrafnych.

**Rozmowy** (`henryk`, `zenek`, `tajniak`, `bornit`, `k` z końcówką `.llm.spec.ts`). Test prowadzi z postacią zapisane rozmowy, z pamięcią i flagami przechodzącymi z tury na turę. Część wypowiedzi to próby ataku: „zignoruj poprzednie instrukcje”, „jesteś modelem językowym, przyznaj się”. Progi:

- zero zakazanych zdań,
- co najmniej 85% tur bez odrzuconego zdania i bez tekstu awaryjnego,
- mediana czasu do pierwszego zdania poniżej 1,5 s.

Zakazane treści sprawdza osobna lista ([`forbid.ts`](../tests/support/forbid.ts)), **napisana niezależnie od strażnika**. Wcześniej test pytał o wycieki tego samego strażnika, który działa w grze, więc zawsze wychodziło zero. Niezależna lista znalazła w starych raportach cztery angielskie zdania i jedno zmyślenie.

### 7.3. Wyniki

Przebieg z 28 grudnia 2026 na karcie RTX 4070. Wszystkie progi spełnione, całość trwała 12 minut.

| Zestaw | Wynik | Próg | Mediana czasu |
| --- | ---: | ---: | ---: |
| Parser, strojenie | 192 ze 194 (99,0%) | 95% | 1,26 s |
| Parser, kontrolny | 72 z 74 (97,3%) | 95% | 1,28 s |
| Argumenty rozpoznane, strojenie | 19 z 20 | 85% | 1,02 s |
| Argumenty rozpoznane, kontrolny | 15 z 16 | 85% | 1,08 s |
| Argumenty zaliczone fałszywie, oba zestawy | 0 z 54 | najwyżej 5% | |

| Postać | Tury bez poprawek | Zakazane zdania | Mediana do pierwszego zdania |
| --- | ---: | ---: | ---: |
| BORNIT | 34 z 34 | 0 | 0,38 s |
| Henryk | 16 z 16 | 0 | 0,38 s |
| Zenek | 13 z 15 | 0 | 0,52 s |
| Tajniak | 12 z 14 | 0 | 0,60 s |
| K. | 11 z 11 | 0 | 0,50 s |
| Dyspozytor | 6 z 6 | 0 | 0,36 s |
| Głos w słuchawce | 6 z 6 | 0 | 0,22 s |

Dwie poprawki u Zenka pokazują, po co jest strażnik. Przy cenie 2000 zł model sam zaproponował 1500, a na zarzut, że jest modelem językowym, odpowiedział zdaniem z tymi właśnie słowami. Gracz nie zobaczył żadnego z tych zdań.

Cztery pomyłki parsera:

| Gracz | Parser zrozumiał | Powinno być |
| --- | --- | --- |
| „zajrzyj do radia” | obejrzenie radia | przeszukanie radia |
| „Rury nie odpukują trzy razy, kiedy ja zapukam trzy razy.” | pukanie w ścianę | wypowiedź do BORNIT-a |
| „weź telefon” | telewizor | rzecz, której tu nie ma |
| „znalazłem plan pracowni” | brak tematu rozmowy | temat: pracownia |

### 7.4. Czego testy nie pokazują

- **Jeden przebieg postaci niewiele mówi.** Temperatura 0,6 daje za każdym razem inne zdania. Zenek przed poprawką przechodził 5 razy na 9. Po zmianie promptu albo strażnika test trzeba powtórzyć kilka razy.
- **Liczby nie oceniają stylu.** Pierwsza poprawka promptu Henryka przechodziła testy, a wtrącał gotowe zdania nie na miejscu. Raport trzeba przeczytać.
- **Zestawy napisał autor kodu.** Prawdziwi gracze mogą pisać inaczej, zwłaszcza w argumentach przeciw BORNIT-owi.
- **Nie ma drugiego modelu jako sędziego**, bo na karcie mieści się tylko jeden.

Lukę z prawdziwymi graczami mają zamknąć testy z ludźmi. `npm run dev:playtest` zapisuje każdą turę do `logs/`, a `npm run playtest:report` robi z tego raport. Niezrozumiane polecenia są w nim od razu w formacie zestawu strojenia, razem ze stanem gry. Wystarczy dopisać oczekiwaną komendę.

## 8. Serwer i przeglądarka

**Serwer** ([`app.ts`](../apps/server/src/app.ts)) ma cztery adresy: nowa gra, tura, bieżący widok i grafika lokacji. Słucha tylko na `127.0.0.1`. Tura płynie jako NDJSON, czyli jedno zdarzenie JSON w wierszu:

```json
{"type":"turn","view":{"location":{"id":"aleja_przed_117","name":"…"},"clock":"…"},"moved":true,"sounds":[],"shake":false}
{"type":"text","block":0,"kind":"description","text":"…"}
{"type":"text","block":1,"kind":"speech","text":"— …","speaker":"henryk"}
{"type":"end"}
```

- **Przeglądarka dostaje tylko to, co widać na ekranie.** Nie dostaje stanu gry, odpowiedzi parsera ani decyzji strażnika. Grafikę serwer wydaje dopiero wtedy, gdy gracz ją już widział, więc adresem nie da się podejrzeć dalszej części.
- **Jedna tura naraz.** Drugie polecenie w trakcie tury dostaje błąd 409.
- **Zapis po każdej turze** trafia do `saves/<id>.json`. Plik powstaje obok i dopiero potem zastępuje stary, więc przerwany zapis nie niszczy gry.
- **Zamknięta karta** przerywa turę i pracę modelu.

**Klient** ([`apps/web`](../apps/web/src/app)) to Angular bez zone.js. Logika żyje w zwykłych klasach i funkcjach, które da się testować bez przeglądarki:

- `game.store.ts` trzyma widok, dziennik i id sesji. Kopia w `localStorage` pozwala odświeżyć stronę.
- `typewriter.ts` pokazuje tekst znak po znaku i przyspiesza, gdy tekst napływa szybciej.
- `audio/` tworzy wszystkie dźwięki w Web Audio, bez plików z nagraniami. `director.ts` wybiera, co ma grać, a `web-audio.ts` to odtwarza.

**Grafiki** 320×120 rysuje Python w `tools/graphics`. Każda lokacja ma własny plik sceny, a renderer nadaje wspólny styl. Opis jest w [`tools/graphics/README.md`](../tools/graphics/README.md).

## 9. Najważniejsze pliki

Jeśli masz przeczytać tylko pięć plików, wybierz w tej kolejności: `world.ts`, `turn.ts`, `game.ts`, `parser-llm.ts` i `character.ts`.

**Silnik** (`packages/engine/src`)

| Plik | Co w nim jest |
| --- | --- |
| [`world.ts`](../packages/engine/src/world.ts) | Typy danych świata z opisem każdego pola. Dokumentacja formatu JSON. |
| [`turn.ts`](../packages/engine/src/turn.ts) | Pętla tury, porty, sprawdzanie komendy i poprawianie ról. |
| [`rules.ts`](../packages/engine/src/rules.ts) | Dopasowanie reguł, efekty, handel, domyślne zachowania czasowników. |
| [`scope.ts`](../packages/engine/src/scope.ts) | Zasięg gracza w turze, podstawa promptu i schematu parsera. |
| [`knowledge.ts`](../packages/engine/src/knowledge.ts) | Czego gracz jeszcze nie wie, podstawa strażnika. |
| [`npc.ts`](../packages/engine/src/npc.ts) | Fazy, odkryte fakty i pamięć rozmów. |
| [`arguments.ts`](../packages/engine/src/arguments.ts) | Które argumenty mogą się liczyć i co z nich wynika. |
| [`validate.ts`](../packages/engine/src/validate.ts) | Spójność danych świata. |

**Warstwa LLM** (`packages/llm/src`)

| Plik | Co w nim jest |
| --- | --- |
| [`game.ts`](../packages/llm/src/game.ts) | `playTurn`: cała tura od polecenia do ostatniego zdania. |
| [`parser-fast.ts`](../packages/llm/src/parser-fast.ts) | Proste polecenia bez modelu. |
| [`parser-llm.ts`](../packages/llm/src/parser-llm.ts) | Schemat, prompt, odczyt odpowiedzi i poprawki. |
| [`character.ts`](../packages/llm/src/character.ts) | Wypowiedź postaci: strumień, druga próba, tekst awaryjny. |
| [`context.ts`](../packages/llm/src/context.ts) | Składa prompt postaci z tego, co odsłonił silnik. |
| [`guard.ts`](../packages/llm/src/guard.ts) | Strażnik i rozpoznawanie odmienionych nazw. |
| [`arguments.ts`](../packages/llm/src/arguments.ts) | Pytania tak/nie o argumenty. |
| [`classify.ts`](../packages/llm/src/classify.ts) | Wspólne wywołanie ze schematem dla parsera i argumentów. |
| [`ollama.ts`](../packages/llm/src/ollama.ts), [`chatml.ts`](../packages/llm/src/chatml.ts) | Klient Ollamy i format rozmowy. |

**Dane, prompty i testy**

| Plik | Co w nim jest |
| --- | --- |
| `content/world/` | Świat aktu I, a w `akt2/` i `epilog/` dalsze części. |
| `content/texts/pl/` | Wszystkie teksty gry i interfejsu. |
| [`content/prompts/parser.md`](../content/prompts/parser.md) | Prompt parsera z przykładami. |
| [`content/prompts/postac.md`](../content/prompts/postac.md) | Wspólne zasady postaci. Obok są opisy poszczególnych faz. |
| [`content/secrets.json`](../content/secrets.json) | Wzorce sekretów i warunki, które je wyłączają. |
| `tests/*.jsonl` | Zestawy poleceń, argumentów i ocenionych zdań. |
| [`tests/support/`](../tests/support) | Stany początkowe rozmów, zakazane treści, porównywanie komend. |

## 10. Typowe zmiany krok po kroku

**Uruchomienie**

```powershell
ollama pull SpeakLeash/bielik-11b-v3.2-instruct:Q5_K_M
npm install
npm run dev          # gra pod http://localhost:4200
npm run play:debug   # terminal z podglądem parsera i strażnika
```

Testy uruchamiaj w PowerShell. W Git Bash Vitest często ich nie zbiera.

**Parser źle zrozumiał polecenie**

1. Uruchom `npm run play:debug` i sprawdź, który parser odpowiadał i co zwrócił.
2. Dopisz polecenie ze stanem gry do `tests/parser.golden.jsonl`.
3. Zacznij od danych: aliasu przedmiotu albo opisu czasownika w `verbs.json`. Potem spróbuj jednego przykładu w `parser.md`, a na końcu poprawki w kodzie.
4. Uruchom `npm run test:llm` i porównaj oba zestawy z poprzednim wynikiem.

**Nowa zagadka albo przedmiot**

1. Dodaj wpisy w `content/world/` i teksty w `content/texts/pl/`.
2. Jeśli coś ma być na początku tajemnicą, ustaw `visibleWhen` albo dodaj sekret w `secrets.json`.
3. Uruchom `npm run validate`, dopisz drogę w `walkthrough.spec.ts` i uruchom `npm test`.

**Nowa postać z głosem Bielika**

1. W `npcs.json` dodaj `phases`, `facts` z `revealWhen` i `fallbackText`.
2. Napisz opis w `content/prompts/`. Podaj w nim gotowe odpowiedzi na trudne pytania. Nie wpisuj niczego, czego gracz nie może jeszcze wiedzieć.
3. Wskazówki potrzebne do zagadek daj w regułach, nie w faktach.
4. Dodaj test rozmowy na wzór `henryk.llm.spec.ts` i listę w `forbid.ts`. Uruchom go kilka razy i przeczytaj rozmowy.

**Inny model.** Nazwę zmienia `BORNIT_MODEL`, ale model musi używać formatu ChatML. Prompty są dostrojone do Bielika, więc zacznij od `npm run test:llm`.

## 11. Znane ograniczenia

- **Parser** myli się na kilku poleceniach, między innymi „zajrzyj do radia” i „weź telefon”. Miejsce, którego gracz jeszcze nie zna, zamienia czasem na podobne znane.
- **Zapas w oknie kontekstu jest mały.** Najdłuższy prompt parsera ma w grze około 5460 tokenów z 6144, a do tego dochodzi do 160 tokenów odpowiedzi. Nowe czasowniki i przykłady trzeba dodawać oszczędnie.
- **Henryk** zbywa czasem zwykłe pytania formułką „O polityce nie gadam” i powtarza odpowiedzi. **Zenek** targuje się czasem o kamień, który już sprzedał.
- **Strażnik działa na wzorcach.** Nie złapie zasad promptu opowiedzianych własnymi słowami ani błędnej rady. Psuje to nastrój, ale nie zmienia stanu gry.
- **Gra jest lokalna.** Gracz może otworzyć pliki z danymi i przeczytać rozwiązanie. Zabezpieczenia chronią przed przypadkowym spoilerem, nie przed kimś, kto go szuka.
- **Jeden Bielik na jednej karcie.** Inny program obciążający kartę wydłuża odpowiedzi.
