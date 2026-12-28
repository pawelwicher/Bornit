# Teksty interfejsu (gra w terminalu i w przeglądarce)

## t.ui.tytul
BORNIT · Lubin 1987

## t.ui.wskazowka
Pisz po polsku, co chcesz zrobić. Wpisz „koniec”, żeby wyjść.

## t.ui.budzenie
Bielik się budzi…

## t.ui.brak_ollamy
Ollama nie odpowiada pod adresem {adres}. Uruchom ją i spróbuj jeszcze raz.

## t.ui.brak_modelu
W Ollamie nie ma modelu {model}. Pobierz go poleceniem: ollama pull {model}

## t.ui.blad_modelu
Bielik nie wstał: {blad}

<!-- Dopisek pod „Nie rozumiem”, gdy parser nie zdążył albo Ollama przestała odpowiadać w trakcie gry. -->
## t.ui.parser_za_wolno
(Bielik nie zdążył odpowiedzieć. Spróbuj jeszcze raz.)

## t.ui.parser_bez_ollamy
(Ollama przestała odpowiadać. Sprawdź, czy działa.)

## t.ui.koniec
Do zobaczenia.

<!-- Polecenia kończące grę w terminalu, po przecinku. Nie trafiają do parsera. -->
## t.ui.slowa_wyjscia
koniec, quit, exit

<!-- Nazwy dni dla nagłówka, od niedzieli, po przecinku. -->
## t.ui.dni_tygodnia
NIEDZIELA, PONIEDZIAŁEK, WTOREK, ŚRODA, CZWARTEK, PIĄTEK, SOBOTA

<!-- Pory dnia dla promptu postaci („teraz jest sobota 28.11.1987, rano”), po przecinku:
     noc (do 5:00), rano (do 10:00), przed południem (do 12:00), po południu (do 17:00), wieczór (do 22:00). -->
## t.ui.pory_dnia
noc, rano, przed południem, po południu, wieczór

<!-- Gra w przeglądarce. Klient dostaje te teksty z public/ui.json (tools/export-web-assets.ts), także gdy serwer nie działa.
     Listę kluczy klienta trzyma apps/web/src/app/ui-keys.ts. -->
## t.ui.wskazowka_ekran
Pisz po polsku, co chcesz zrobić. Strzałki w górę i w dół przywołują poprzednie polecenia. F2 przełącza dźwięk.

<!-- Etykieta pola polecenia dla czytników ekranu. -->
## t.ui.polecenie
Polecenie dla gry

<!-- Ekran tytułowy: pod napisem BORNIT, menu i pytanie przed skasowaniem zapisanej gry. -->
## t.ui.podtytul
LUBIN 1987

## t.ui.menu_dalej
Graj dalej

## t.ui.menu_nowa
Nowa gra

## t.ui.menu_pytanie
Zacząć od początku? Zapisana gra przepadnie.

## t.ui.menu_tak
Tak, nowa gra

## t.ui.menu_nie
Nie, wróć

<!-- W rogu ekranu intra. -->
## t.ui.intro_klawisze
Enter: dalej, Esc: pomiń

## t.ui.serwer_nie_odpowiada
Serwer gry nie odpowiada. Uruchom npm run dev i odśwież stronę.

## t.ui.gra_od_nowa
Zapisu tej gry nie da się już wczytać (np. po zmianie wersji gry), więc gra zaczyna się od początku.

<!-- Na planszy, gdy w tej samej turze czeka następna (dedykacja po zakończeniu). -->
## t.ui.dalej
Enter: dalej

<!-- Pod ostatnią planszą gry, w dzienniku. -->
## t.ui.nowa_gra
Koniec gry. Napisz „nowa gra”, żeby zagrać od początku.

<!-- Polecenia, które po końcu gry zaczynają nową, po przecinku. Nie trafiają do parsera. -->
## t.ui.slowa_nowej_gry
nowa gra, od nowa, jeszcze raz, zagraj jeszcze raz, zacznij od nowa

<!-- Napis na chwilę w nagłówku po naciśnięciu F2 (wielkimi literami). -->
## t.ui.dzwiek_wlaczony
Dźwięk: włączony

## t.ui.dzwiek_ciszej
Dźwięk: ciszej

## t.ui.dzwiek_wylaczony
Dźwięk: wyłączony

## t.ui.brak_grafiki
Grafiki tego miejsca jeszcze nie ma.

## t.ui.blad_serwera
Coś się zepsuło po stronie gry. Spróbuj jeszcze raz.

## t.ui.zajety
Bielik jeszcze opowiada poprzednią turę.

## t.ui.zle_polecenie
Polecenie musi mieć od 1 do 120 znaków.

## t.ui.brak_gry
Nie ma takiej gry. Odśwież stronę, żeby zacząć od nowa.

<!-- Konsola serwera gry (apps/server). -->
## t.ui.serwer_dziala
Serwer gry działa pod adresem {adres}. Grę otwiera npm run dev w przeglądarce.

## t.ui.playtest
Testy z ludźmi: każda tura trafia do katalogu {katalog} na tym komputerze. Nic nie jest wysyłane. Raport: npm run playtest:report.
