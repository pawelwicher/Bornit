# Teksty systemowe silnika

<!--
Silnik bierze te klucze po nazwie (rules.ts, SYS). Warianty dla czasowników:
- t.sys.brak_obiektu.<czasownik>: pytanie, gdy czasownik nie ma obiektu,
- t.sys.domyslnie.<czasownik>: odpowiedź, gdy żadna reguła nie pasuje.
Szablony: {name} i {acc} (nazwa obiektu w mianowniku i bierniku), {lista}.
Handel: {cena} (cena w tej chwili), {oferta} (kwota gracza), {kwota} (pieniądze gracza).
Wariant z id postaci (t.sys.kup.cena.zenek) mówi ona sama, inaczej pada tekst ogólny.
-->

## t.sys.nie_rozumiem
Nie rozumiem. Spróbuj powiedzieć to inaczej.

## t.sys.za_dlugie
To za długie polecenie. Spróbuj krócej.

## t.sys.meta
Tu podpowiedź nic nie da. Pisz zwyczajnie, co chcesz zrobić, np. „obejrzyj stół”, „weź latarkę”, „wyjdź na zewnątrz”.

## t.sys.podpowiedz
Podpowiedź {nr} z {z}: {tekst}

## t.sys.koniec_gry
Ta gra się skończyła.

## t.sys.nie_widzisz
Nie widzisz tu niczego takiego.

## t.sys.brak_obiektu
Co dokładnie?

## t.sys.brak_obiektu.wez
Co chcesz wziąć?

## t.sys.brak_obiektu.zbadaj
Co chcesz obejrzeć?

## t.sys.brak_obiektu.przeczytaj
Co chcesz przeczytać?

## t.sys.brak_obiektu.odloz
Co chcesz odłożyć?

## t.sys.brak_obiektu.kup
Co chcesz kupić?

## t.sys.brak_obiektu.sprzedaj
Co chcesz sprzedać?

## t.sys.brak_obiektu.wloz
Co i gdzie chcesz włożyć?

## t.sys.brak_obiektu.daj
Co i komu chcesz dać?

## t.sys.brak_obiektu.zadzwon
Stąd nie ma jak zadzwonić. Telefon w domu to rzadkość, budka jest na rynku.

## t.sys.brak_obiektu.odbierz
Nic tu nie dzwoni.

## t.sys.brak_obiektu.spij
Nie tutaj. Wyśpisz się u siebie w garażu.

## t.sys.brak_obiektu.powiedz
Komu i co chcesz powiedzieć?

## t.sys.brak_obiektu.zapytaj
Z kim chcesz porozmawiać?

## t.sys.brak_obiektu.wpisz
Gdzie chcesz to wpisać?

## t.sys.brak_obiektu.zapukaj
W co chcesz zapukać?

## t.sys.brak_obiektu.pociagnij
Co chcesz pociągnąć?

## t.sys.nic_sie_nie_dzieje
Nic się nie dzieje.

## t.sys.domyslnie.otworz
Tego nie da się otworzyć.

## t.sys.domyslnie.zamknij
Nie ma tu czego zamykać.

## t.sys.domyslnie.przeszukaj
Nie znajdujesz nic ciekawego.

## t.sys.domyslnie.wlacz
Tego nie da się włączyć.

## t.sys.domyslnie.wpisz
Nie ma tu czego wpisywać.

## t.sys.domyslnie.zapukaj
Pukasz. Nikt nie odpowiada.

## t.sys.domyslnie.pociagnij
Nic tu nie daje się pociągnąć.

## t.sys.domyslnie.wylacz
Tego nie da się wyłączyć.

## t.sys.domyslnie.uzyj
Nie bardzo wiesz, jak miałoby się to przydać.

## t.sys.domyslnie.wloz
Tego nie da się tam włożyć.

## t.sys.domyslnie.daj
Nikt tu tego od ciebie nie chce.

## t.sys.domyslnie.zadzwon
Stąd nie ma jak zadzwonić. Telefon w domu to rzadkość, budka jest na rynku.

## t.sys.domyslnie.odbierz
Nic tu nie dzwoni.

## t.sys.domyslnie.spij
Nie tutaj. Wyśpisz się u siebie w garażu.

## t.sys.wez.ok
Bierzesz {acc}.

## t.sys.wez.juz_masz
Masz to już przy sobie.

## t.sys.wez.nieruchome
Tego nie zabierzesz.

## t.sys.wez.osoba
{name} raczej by sobie tego nie życzył.

## t.sys.odloz.ok
Odkładasz {acc}.

## t.sys.odloz.nie_masz
Nie masz tego przy sobie.

## t.sys.czytaj.nic
Nie ma tu nic do czytania.

## t.sys.inwentarz.pusty
Kieszenie masz puste.

## t.sys.inwentarz.lista
Masz przy sobie: {lista}.

## t.sys.inwentarz.pieniadze
W portfelu masz {kwota} zł.

## t.sys.idz.dokad
Dokąd?

## t.sys.idz.brak_przejscia
Tędy nigdzie nie dojdziesz.

## t.sys.lezy_tu
Leży tu: {lista}.

## t.sys.czekaj
Czekasz chwilę. Nic się nie dzieje.

## t.sys.zapytaj.osoba
{name} wzrusza ramionami.

## t.sys.zapytaj.rzecz
Rzeczy rzadko odpowiadają.

## t.sys.pozegnaj.nikt
Żeby się pożegnać, trzeba najpierw z kimś rozmawiać.

## t.sys.pozegnaj.koniec
Na tym rozmowa się kończy.

<!-- Handel (rules.ts, TRADE). Zawsze dosłownie, także u Zenka. -->
## t.sys.kup.nie_na_sprzedaz
Tego nikt tu nie sprzedaje.

## t.sys.kup.brak_sprzedawcy
Nie ma tu nikogo, kto by ci to sprzedał.

## t.sys.kup.cena
Cena: {cena} zł.

## t.sys.kup.ok
Płacisz {cena} zł i bierzesz {acc}.

## t.sys.kup.za_malo
Cena jest stała: {cena} zł.

## t.sys.kup.schodzi
Cena spada do {cena} zł.

## t.sys.kup.nie_zejdzie
Taniej nie będzie: {cena} zł.

## t.sys.kup.obraza
Za {oferta} zł? Nie ma mowy. Cena zostaje: {cena} zł.

## t.sys.kup.nie_stac
Masz przy sobie tylko {kwota} zł.

## t.sys.wez.na_sprzedaz
Tego nie bierze się za darmo. Trzeba kupić.

## t.sys.sprzedaj.nikt
Nikt tu tego od ciebie nie kupi.

## t.sys.sprzedaj.ok
Sprzedajesz {acc} za {cena} zł.
