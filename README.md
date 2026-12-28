# BORNIT

Przygodówka tekstowa z parserem i grafiką pixel-art. Lubin, listopad 1987: znika twój kolega K., a pod drzwiami twojego garażu leży kartka. Piszesz polecenia zwykłą polszczyzną. Proste rozumie kod, trudniejsze lokalny model Bielik (przez Ollamę), który mówi też za postacie. Opisy i wyniki akcji to teksty autorskie, a o świecie decyduje deterministyczny silnik.

![Aleja garaży na Katandze](docs/grafika/ekran_aleja_przed_117.png)

## Czego potrzebujesz

- Node.js 22.18 lub nowszy,
- [Ollama](https://ollama.com) z modelem `SpeakLeash/bielik-11b-v3.2-instruct:Q5_K_M` i karta graficzna z około 10 GB wolnej pamięci (gra powstaje na RTX 4070, 12 GB),
- Python 3 tylko do rysowania grafik.

## Uruchomienie

```powershell
ollama pull SpeakLeash/bielik-11b-v3.2-instruct:Q5_K_M
npm install
npm run dev
```

Gra działa pod <http://localhost:4200>, a Ctrl+C zamyka serwer i klienta. Na ekranie tytułowym wybierasz strzałkami i Enterem albo myszą. Przed nową grą jest krótkie intro: Enter prowadzi dalej, Esc je pomija. Zapis powstaje po każdej turze, więc można odświeżyć stronę albo zamknąć przeglądarkę, a potem wybrać „Graj dalej”. F2 zmienia głośność, strzałki przywołują poprzednie polecenia, a „podpowiedź” pomaga, gdy utkniesz.

| Polecenie | Co robi |
| --- | --- |
| `npm run dev` | Gra w przeglądarce: serwer i klient razem. |
| `npm run dev:debug` | To samo z diagnostyką w logu serwera. |
| `npm run dev:playtest` | Testy z ludźmi: każda tura trafia do `logs/`, tylko na tym komputerze. Uprzedź o tym graczy. |
| `npm run playtest:report` | Raport z tych logów: `logs/raport.md`. |
| `npm run play`, `npm run play:debug` | Gra w terminalu. |
| `npm test` | Testy bez Ollamy. |
| `npm run test:llm` | Parser i postacie na prawdziwym Bieliku, około 10 minut. |
| `npm run typecheck`, `npm run validate` | Typy i spójność danych świata. |
| `npm run build:web` | Klient do publikacji. |
| `npm run docs:pdf` | [Przewodnik techniczny](docs/przewodnik.md) w PDF. Wymaga Chrome albo Edge i `py -m pip install -r tools/docs/requirements.txt`. |

Testy uruchamiaj w PowerShell, bo w Git Bash Vitest często ich nie zbiera.

## Ustawienia

Domyślne wartości wystarczą. Inne podasz zmienną środowiskową, np. `$env:BORNIT_MODEL = '…'` przed `npm run dev`.

| Zmienna | Domyślnie | Co ustawia |
| --- | --- | --- |
| `BORNIT_OLLAMA_URL` | `http://localhost:11434` | Adres Ollamy. |
| `BORNIT_MODEL` | `SpeakLeash/bielik-11b-v3.2-instruct:Q5_K_M` | Model do wszystkich ról. Musi używać ChatML. |
| `BORNIT_NUM_CTX` | 6144 | Okno kontekstu. Mniejsze ucina prompt parsera. |
| `BORNIT_PARSER_TIMEOUT_MS` | 10000 | Limit czasu parsera. |
| `BORNIT_SPEECH_TIMEOUT_MS` | 3000 | Postać: czas do pierwszych słów. |
| `BORNIT_SPEECH_TOTAL_MS` | 20000 | Postać: czas całej wypowiedzi. |
| `BORNIT_WARMUP_TIMEOUT_MS` | 90000 | Pierwsze wywołanie, które ładuje model na kartę. |
| `BORNIT_PORT` | 3000 | Port serwera gry (`npm run server`). `npm run dev` zawsze używa 3000. |
| `BORNIT_SAVES`, `BORNIT_LOGS` | `saves/`, `logs/` | Katalogi zapisów i logów. |

## Jak to jest zbudowane

| Katalog | Co w nim jest |
| --- | --- |
| `packages/engine` | Silnik: czysty TypeScript bez zależności, jedyne źródło prawdy o świecie. |
| `packages/llm` | Parser, postacie i strażnik, który sprawdza każde zdanie Bielika. |
| `packages/content`, `packages/protocol` | Czytanie `content/` z dysku i typy wspólne dla serwera i przeglądarki. |
| `apps/server`, `apps/web` | Serwer gry (Fastify) i klient (Angular). |
| `content` | Cała gra jako dane: świat (JSON), teksty i prompty (Markdown), grafiki. |
| `tools` | Gra w terminalu, walidacja, raport z testów z ludźmi, budowanie PDF-a przewodnika i [narzędzia grafiki](tools/graphics/README.md). |
| `tests` | Przejście gry do każdego zakończenia (uwaga, spoilery) i zestawy poleceń dla parsera. |

Zasady architektury, konwencje i stan prac są w [`CLAUDE.md`](CLAUDE.md).
