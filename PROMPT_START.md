# Prompt startowy dla Claude Code

Wklej poniższy tekst jako pierwszą wiadomość w Claude Code, uruchomionym w folderze `C:\Users\wichu\Documents\Code\Bornit`.

---

Cześć! Zaczynamy budowę gry BORNIT. Wszystko, co do tej pory ustaliłem, jest w repozytorium.

1. Przeczytaj `CLAUDE.md` i cały `docs/projekt.md`. Obejrzyj `docs/grafika/*.png`.
2. Zainstaluj zależności grafiki i uruchom `py tools/graphics/render_px.py` oraz `py tools/graphics/screen_mock.py`, żeby sprawdzić, że rendering działa na moim komputerze. Jeśli coś nie działa, napraw to i powiedz, co było nie tak.
3. Napisz w 5–8 punktach, jak rozumiesz projekt i jego zasady architektury. Wypisz pytania, jeśli coś w dokumencie jest niejasne albo sprzeczne.
4. Przygotuj plan kamienia milowego 1 (szkielet):
   - struktura monorepo na npm workspaces, z samym `packages/engine` i `tools/play-cli.ts` (bez LLM, serwera i Angulara, to kolejne kamienie milowe),
   - typy w `packages/engine/src/world.ts` i `state.ts`,
   - dane trzech lokacji z aktu I w `content/world/`: `garaz_117`, `aleja_przed_117`, `garaz_341`, z przedmiotami, wyjściami i regułami według `docs/projekt.md` (kartka od K., klucz nie jest potrzebny, bo drzwi 341 są wyważone, plan pracowni w starym radiu),
   - teksty w `content/texts/pl/`,
   - parser klasyczny z polskimi czasownikami i synonimami (np. „weź”, „podnieś”, „zabierz”; „idź”, „wyjdź”, „wejdź”; „zbadaj”, „obejrzyj”; „przeczytaj”; „inwentarz”, „i”),
   - testy w Vitest, w tym przejście tych trzech lokacji od startu do znalezienia planu.
5. Poczekaj na moją akceptację planu. Potem implementuj krok po kroku i po każdym kroku uruchamiaj testy.
