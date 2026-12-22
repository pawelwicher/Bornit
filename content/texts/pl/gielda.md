# Giełda, sobota (szkic)

<!-- Ceny są w items.json (bornit, baterie, żetony, interfejs). Paweł: sprawdzić z realiami 1987. -->

## t.gielda.opis
Plac pod blokami zastawiony łóżkami polowymi i kocami rozłożonymi na ziemi. Sprzedają tu wszystko:
części do maluchów, kasety, dżinsy z Turcji, kamienie. Między straganami tłum, z czyjegoś magnetofonu
leci zachodnia muzyka. Na skraju placu jest **stoisko z kryształkami**.

## t.gielda.opis_wieczor
Giełda się zwija. Ludzie pakują towar do toreb i bagażników, na placu zostają papiery i pety.
Przy **stoisku z kryształkami** jeszcze ktoś stoi.

## t.gielda.piatek
W piątek giełdy nie ma. Plac pod blokami stoi pusty, nie ma po co tam iść.

## t.stoisko_zenka.opis
Łóżko polowe przykryte zielonym suknem, a na nim rzędy kamieni: ametysty, kwarce, kawałki malachitu.
Każdy z karteczką z ceną. Obok karton z częściami: lampy, tranzystory, złącza.

## t.bornit.tutaj
Na brzegu stoiska leży **fioletowy kamień** zawinięty w gazetę.

## t.bornit.opis_na_stoisku
Kamień wielkości pięści, owinięty w gazetę. Tam, gdzie papier się rozchylił, mieni się fioletem,
granatem i miedzią jak pawie pióro. Jako jedyny nie ma karteczki z ceną.

## t.bornit.opis
Ciężki kamień, fioletowy i granatowy, z miedzianym połyskiem. Zenek nazwał go bornitem.
Pod światło mieni się jak pawie pióro.

<!-- Po zakupie kamienia (onBuy). Numer jest sekretem, dopóki gracz nie przeczyta gazety. -->
## t.gazeta_z_numerem.dostajesz
Kamień jest zawinięty w starą gazetę. Na marginesie ktoś zapisał ołówkiem **numer telefonu**.

## t.gazeta_z_numerem.opis
Pognieciona gazeta sprzed tygodnia. Na marginesie pierwszej strony ktoś zapisał ołówkiem
**numer telefonu**.

## t.gazeta_z_numerem.numer
Ołówkiem, na marginesie:

„46-31-07”

## t.stragan.tutaj
Obok, na kocu, ktoś rozłożył **stragan z drobiazgami**.

## t.stragan.opis
Koc na ziemi, a na nim wszystko, czego brakuje w sklepach: żarówki, żyletki, baterie, żetony
telefoniczne. Ceny wypisane flamastrem na tekturze. Starsza pani pilnuje towaru jak oka w głowie.

## t.baterie.tutaj
Na kocu, między żarówkami, leżą płaskie **baterie**.

## t.zetony.tutaj
Obok, w pudełku po zapałkach, **żetony telefoniczne**.

## t.baterie.opis
Dwie płaskie baterie. Powinny pasować do twojej latarki.

## t.baterie.wkladasz
Wkładasz baterie do latarki. Pstryk: żarówka świeci żółtym światłem. Gasisz ją, żeby nie marnować
baterii.

## t.zetony.opis
Trzy żetony telefoniczne z rowkiem pośrodku.

<!--
Zenek mówi głosem Bielika (prompts/zenek.md). Jego wiedza (t.zenek.wie.*) trafia do promptu
w drugiej osobie. Cenę zna zawsze bieżącą ({cena:bornit} po targu), minimum zna tylko silnik,
a strażnik odrzuca każde jego zdanie z kwotą niższą niż ta cena.
-->
## t.zenek.tutaj
Za stoiskiem przytupuje z zimna **Zenek**, handlarz kamieniami.

## t.zenek.opis
Chudy facet w kożuchu i czapce z nausznikami. Palce ma żółte od papierosów, a oczy szybkie,
jak to handlarz.

## t.zenek.zachwala
— Kamienie, kryształy, części! Dla fachowca wszystko. Czego szukasz?

## t.zenek.zbywa
— Kupujesz coś czy tylko oglądasz? Nie zasłaniaj towaru.

## t.zenek.wraca
Zenek macha ręką i odwraca się do następnego klienta.

## t.zenek.wie.towar
Sprzedajesz na giełdzie minerały: ametysty, kwarce, kawałki malachitu. W kartonie obok masz części
do elektroniki: lampy, tranzystory, złącza. Kupujesz też od ludzi porządną elektronikę.

## t.zenek.wie.kamien
Na brzegu stoiska leży fioletowy kamień zawinięty w gazetę. To bornit, ruda miedzi, mieni się jak
pawie pióro. Chcesz za niego {cena:bornit} złotych. Sam z tej ceny nie schodzisz: kto chce taniej,
niech powie, ile daje.

## t.zenek.wie.sprzedany
Gracz kupił od ciebie fioletowy kamień razem z gazetą, w którą był zawinięty.

## t.zenek.wie.interfejs
Za porządny interfejs joysticka do Spectrum dasz {skup:interfejs_joysticka} złotych, ani grosza więcej.

## t.zenek.wie.kupiony_interfejs
Kupiłeś od gracza interfejs joysticka do Spectrum. Porządna robota, sprzedasz go z zyskiem.

## t.zenek.wie.stragan
Baterie i żetony telefoniczne sprzedaje starsza pani na kocu obok. Ty ich nie masz.

## t.zenek.wie.k
K. był u ciebie w zeszłą sobotę. Zostawił fioletowy kamień w gazecie i powiedział, że przyjdzie
po niego kolega. Nie zapłacił, więc kamień sprzedajesz jak każdy inny. Nic więcej o K. nie wiesz.

## t.zenek.wie.tajniak
Obok stoiska stoi facet w skórzanej kurtce i słucha każdego słowa. Przy nim mówisz tylko o towarze,
a o ludziach nic: nikogo nie znasz.

## t.zenek.nie_zna
— K.? Nie znam żadnego K. Kupujesz coś czy tylko oglądasz?

## t.zenek.milknie
Zenek zerka na mężczyznę w skórzanej kurtce i odwraca się do ciebie plecami.

## t.zenek.o_k
— K.? Był tu w zeszłą sobotę. Zostawił mi ten **fioletowy kamień** w gazecie i powiedział, że przyjdzie
po niego kolega. Ale zapłacić nie zapłacił, a ja tu nie prowadzę przechowalni. Chcesz kamień, płać
jak wszyscy.

## t.zenek.o_k_znowu
— Mówiłem ci: K. zostawił kamień. Chcesz go, to płać.

<!-- Handel z Zenkiem: warianty tekstów t.sys.kup.* i t.sys.sprzedaj.* mówi on sam. -->
## t.sys.kup.cena.zenek
— Ten? **{cena}** złotych. Prawdziwy bornit, pawie oczko. Taniej w całym Zagłębiu nie znajdziesz.

## t.sys.kup.schodzi.zenek
— No dobra, dla ciebie **{cena}**. Ale to już po kosztach.

## t.sys.kup.nie_zejdzie.zenek
— **{cena}** i ani grosza mniej. Ja tu nie rozdaję.

## t.sys.kup.obraza.zenek
— {oferta}? Za tyle to mogę ci sprzedać samą gazetę. **{cena}**, kolego.

## t.sys.kup.ok.zenek
— **{cena}**, liczone. Interes zrobiony. Bierz, zawinięty, jak był.

## t.sys.kup.nie_stac.zenek
— Najpierw pieniądze, kolego. Z **{kwota}** złotymi to możesz sobie popatrzeć.

## t.sys.sprzedaj.ok.zenek
— Interfejs do Spectrum? Pokaż no. Porządna robota. Dam **{cena}**, więcej nikt ci tu nie da.

<!-- Tajniak na giełdzie: stoi przy Zenku, odchodzi po sprzedaży interfejsu albo zakupie baterii. -->
## t.tajniak.tutaj_gielda
Obok Zenka stoi **mężczyzna w skórzanej kurtce**. Niczego nie ogląda, tylko patrzy na ludzi.

## t.tajniak.opis
Mężczyzna w skórzanej kurtce, krótko ostrzyżony. Niczego nie kupuje i niczego nie sprzedaje,
tylko patrzy.

## t.tajniak.spadaj
— Idź pan, idź. Nie ma tu nic do oglądania.

## t.tajniak.odchodzi
Mężczyzna w skórzanej kurtce odchodzi powoli między stragany i znika w tłumie. Zenek oddycha z ulgą.
