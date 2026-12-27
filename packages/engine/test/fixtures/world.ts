// Mały świat testowy niezależny od treści gry: piwnica, podwórze, ulica, ukryty ogród
// i wzgórze ze sceną tylko z tekstów autorskich (scriptOnly). Dozorca mówi tylko tekstami autorskimi,
// a za listonosza mówi Bielik: ma dwie fazy, fakty dawkowane flagami, dwie akcje i tematy.
// Rynek i targ to miejsca w mieście (travel): między nimi chodzi się po nazwie, a droga
// zajmuje minuty. Na targu handlarz sprzedaje lampę (do utargowania) i gazetę (stała cena).
// Testy silnika używają go zamiast content/, więc zmiany w grze ich nie psują.
import type { ContentBundle } from '@bornit/engine';

const SYSTEM_TEXTS = `
# Teksty systemowe atrapy

## t.sys.nie_rozumiem
Nie rozumiem.

## t.sys.za_dlugie
Za długie polecenie.

## t.sys.meta
Tu podpowiedź nic nie da.

## t.sys.podpowiedz
Podpowiedź {nr} z {z}: {tekst}

## t.sys.koniec_gry
Gra się skończyła.

## t.sys.nie_widzisz
Nie widzisz tu niczego takiego.

## t.sys.brak_obiektu
Co?

## t.sys.brak_obiektu.wez
Co chcesz wziąć?

## t.sys.nic_sie_nie_dzieje
Nic się nie dzieje.

## t.sys.domyslnie.wlacz
Nie ma tu czego włączyć.

## t.sys.wez.ok
Bierzesz {acc}.

## t.sys.wez.juz_masz
Już to masz.

## t.sys.wez.nieruchome
Ani drgnie.

## t.sys.wez.osoba
{name} by się nie zgodził.

## t.sys.odloz.ok
Odkładasz {acc}.

## t.sys.odloz.nie_masz
Nie masz tego przy sobie.

## t.sys.czytaj.nic
Nie ma tu nic do czytania.

## t.sys.inwentarz.pusty
Masz puste kieszenie.

## t.sys.inwentarz.lista
Masz przy sobie: {lista}.

## t.sys.inwentarz.pieniadze
Pieniędzy: {kwota} zł.

## t.sys.idz.dokad
Dokąd?

## t.sys.idz.brak_przejscia
Tędy nie przejdziesz.

## t.sys.lezy_tu
Leży tu: {lista}.

## t.sys.czekaj
Mija chwila.

## t.sys.zapytaj.osoba
{name} wzrusza ramionami.

## t.sys.zapytaj.rzecz
Rzeczy rzadko odpowiadają.

## t.sys.pozegnaj.nikt
Z nikim teraz nie rozmawiasz.

## t.sys.pozegnaj.koniec
Kończysz rozmowę.

## t.sys.kup.nie_na_sprzedaz
{name} nie jest na sprzedaż.

## t.sys.kup.brak_sprzedawcy
Nie ma od kogo kupić.

## t.sys.kup.cena
{name} kosztuje {cena} zł.

## t.sys.kup.cena.handlarz
— {cena} zł i ani grosza mniej.

## t.sys.kup.ok
Płacisz {cena} zł i bierzesz {acc}.

## t.sys.kup.za_malo
Cena jest stała: {cena} zł.

## t.sys.kup.schodzi
Niech będzie {cena} zł.

## t.sys.kup.schodzi.handlarz
— No dobra, {cena}.

## t.sys.kup.nie_zejdzie
Taniej nie będzie: {cena} zł.

## t.sys.kup.obraza
Za {oferta} zł? Obraza.

## t.sys.kup.nie_stac
Masz tylko {kwota} zł.

## t.sys.wez.na_sprzedaz
{name} jest na sprzedaż.

## t.sys.sprzedaj.nikt
Tu nikt tego nie kupi.

## t.sys.sprzedaj.ok
Sprzedajesz {acc} za {cena} zł.

## t.sys.sprzedaj.ok.handlarz
— Biorę. Masz {cena} zł.
`;

const WORLD_TEXTS = `
## t.piwnica.opis
Ciemna piwnica.
Pachnie kartoflami.

## t.podworze.opis
Podwórze. Brama jest zamknięta.

## t.podworze.opis_otwarta
Podwórze. Brama stoi otworem.

## t.podworze.brama_zamknieta
Brama jest zamknięta na kłódkę.

## t.ulica.opis
Ulica.

## t.ogrod.opis
Ukryty ogród.

## t.skrzynia.opis
Drewniana skrzynia z wiekiem.

## t.skrzynia.otwarta
Otwarta skrzynia.

## t.skrzynia.tutaj
W kącie stoi skrzynia.

## t.skrzynia.otwierasz
Podważasz wieko. W środku błyszczy klucz.

## t.skrzynia.juz_otwarta
Skrzynia jest już otwarta.

## t.skrzynia.za_mala
Skrzynia jest za mała, żeby do niej wejść.

## t.klucz.opis
Mały mosiężny klucz.

## t.klucz.tutaj
W skrzyni leży klucz.

## t.list.opis
Koperta bez znaczka.

## t.list.tutaj
Na podłodze leży list.

## t.list.tresc
„Spotkajmy się o północy.”

## t.list.bierzesz
Chowasz list do kieszeni.

## t.moneta.opis
Moneta.

## t.brama.opis
Żelazna brama.

## t.brama.otwierasz
Klucz pasuje. Brama skrzypi i ustępuje.

## t.brama.zamknieta
Brama ani drgnie. Przydałby się klucz.

## t.dozorca.opis
Dozorca w kufajce.

## t.dozorca.tutaj
Przy bramie stoi dozorca.

## t.dozorca.ogrod
— Za szopą jest ogród, ale cicho sza.

## t.wzgorze.opis
Wzgórze. Wiatr szarpie trawę.

## t.wzgorze.cisza
Stoisz chwilę w milczeniu.

## t.krzyz.opis
Drewniany krzyż.

## t.listonosz.opis
Listonosz z wypchaną torbą.

## t.listonosz.tutaj
Pod latarnią stoi listonosz.

## t.listonosz.paczka
— Na piwnicę jest paczka, ale wydam ją tylko lokatorowi.

## t.listonosz.fakt.rejon
Listonosz roznosi pocztę na tej ulicy od dwudziestu lat.

## t.listonosz.fakt.paczka
Listonosz ma paczkę dla lokatora piwnicy.

## t.listonosz.idzie
Listonosz poprawia torbę i idzie dalej.

## t.listonosz.oddaje
Listonosz wręcza ci paczkę.

## t.listonosz.mruczy
— Nie mam czasu, poczta czeka.

## t.paczka.opis
Paczka owinięta szarym papierem.

## t.listonosz.zakupy
— Na targu za rynkiem wszystko dostaniesz.

## t.dozorca.haslo
— Hasło się zgadza. Brama otwarta.

## t.dozorca.zle_haslo
— Nie znam takiego hasła.

## t.rynek.opis
Rynek z ratuszem.

## t.rynek.burza
Nadciąga burza.

## t.targ.opis
Targ pod blaszanymi daszkami.

## t.targ.burza
W taką burzę nikt nie handluje.

## t.targ.rano
Czekasz do rana, aż rozłożą stragany.

## t.lampa.opis
Lampa naftowa.

## t.gazeta.opis
Wczorajsza gazeta.

## t.gazeta.ogloszenie
„Sprzedam lampę. Tanio.”

## t.lampa.zawija
Handlarz zawija lampę w gazetę.

## t.handlarz.chowa
Handlarz chowa monetę do kieszeni.

## t.handlarz.zagaduje
— Czym mogę służyć?

## t.handlarz.opis
Handlarz w skórzanej kurtce.

## t.handlarz.tutaj
Za straganem stoi handlarz.

## t.plansza.noc
Noc mija powoli.

## t.dzwon.bije
Gdzieś bije dzwon.

## t.plansza.koniec
Wiatr cichnie. Koniec.

## t.podp.skrzynia.1
W piwnicy coś jest zamknięte.

## t.podp.skrzynia.2
Skrzynia ma wieko.

## t.podp.skrzynia.3
Napisz „otwórz skrzynię”.

## t.podp.brama.1
Klucz do czegoś pasuje.

## t.podp.brama.2
Brama na podwórzu ma kłódkę.

## t.podp.brama.3
Weź klucz i napisz „otwórz bramę”.
`;

export function fixtureBundle(): ContentBundle {
  return {
    game: {
      start: { location: 'piwnica', time: '2000-01-01T23:58' }, minutesPerTurn: 1, flags: [],
      audio: { ambients: ['piwnica', 'miasto', 'burza'], sounds: ['brama', 'grzmot'] },
    },
    verbs: ['patrz', 'zbadaj', 'wez', 'odloz', 'przeczytaj', 'idz', 'inwentarz', 'otworz', 'przeszukaj',
      'zapytaj', 'wlacz', 'uzyj', 'czekaj', 'kup', 'sprzedaj', 'powiedz', 'pozegnaj'].map((id) => ({ id, description: id, forms: [id] })),
    locations: [
      {
        id: 'piwnica', name: 'Piwnica', aliases: ['piwnica'], text: 't.piwnica.opis',
        exits: { wyjdz: 'podworze' }, objects: ['skrzynia', 'klucz', 'list'], ambient: 'piwnica',
      },
      {
        id: 'podworze', name: 'Podwórze', aliases: ['podwórze'], scene: 'scenes/podworze.png',
        text: [{ when: ['flag:brama_otwarta'], text: 't.podworze.opis_otwarta' }, { text: 't.podworze.opis' }],
        exits: {
          wejdz: 'piwnica',
          brama: { to: 'ulica', via: ['brama'], when: ['flag:brama_otwarta'], else: 't.podworze.brama_zamknieta' },
          ogrod: { to: 'ogrod', visibleWhen: ['flag:zna_ogrod'] },
        },
        objects: ['brama'], npcs: ['dozorca'],
      },
      {
        id: 'ulica', name: 'Ulica', text: 't.ulica.opis', npcs: ['listonosz'],
        exits: { wroc: 'podworze', rynek: { to: 'rynek', minutes: 5 } },
      },
      { id: 'ogrod', name: 'Ogród', text: 't.ogrod.opis', exits: { wroc: 'podworze' } },
      {
        id: 'wzgorze', name: 'Wzgórze', text: 't.wzgorze.opis', exits: { wroc: 'ulica' }, objects: ['krzyz'],
        scriptOnly: true, defaultText: 't.wzgorze.cisza',
      },
      // Miejsca w mieście: rynek gracz zna od początku, targ dopiero od listonosza.
      {
        id: 'rynek', name: 'Rynek', aliases: ['ratusz'], text: 't.rynek.opis',
        // Drogę z rynku na ulicę gracz widzi dopiero, gdy wie o bramie (ulica jest za nią ukryta).
        exits: { ulica: { to: 'ulica', visibleWhen: ['flag:brama_otwarta'] } },
        travel: { minutes: 10 },
        ambient: [{ when: ['flag:burza'], ambient: 'burza' }, { ambient: 'miasto' }],
      },
      {
        id: 'targ', name: 'Targ', aliases: ['bazar'], text: 't.targ.opis', objects: ['lampa', 'gazeta'], npcs: ['handlarz'],
        travel: { minutes: 15, knownWhen: ['flag:zna_targ'], when: ['!flag:burza'], else: 't.targ.burza' },
        onEnter: [
          { when: ['time<08:00'], effects: [{ setTime: '08:00' }, { text: 't.targ.rano' }] },
          { when: ['here:handlarz'], effects: [{ startTalk: 'handlarz' }, { say: { npc: 'handlarz', text: 't.handlarz.zagaduje' } }] },
        ],
      },
    ],
    items: [
      {
        id: 'skrzynia', name: 'skrzynia', acc: 'skrzynię', aliases: ['skrzynka', 'kufer'],
        text: [{ when: ['flag:skrzynia_otwarta'], text: 't.skrzynia.otwarta' }, { text: 't.skrzynia.opis' }],
        hereText: 't.skrzynia.tutaj',
      },
      {
        id: 'klucz', name: 'klucz', portable: true, text: 't.klucz.opis', hereText: 't.klucz.tutaj',
        visibleWhen: ['flag:skrzynia_otwarta'],
      },
      {
        id: 'list', name: 'list', portable: true, text: 't.list.opis', hereText: 't.list.tutaj',
        readText: 't.list.tresc',
      },
      {
        id: 'moneta', name: 'moneta', acc: 'monetę', portable: true, text: 't.moneta.opis',
        sellTo: { buyer: 'handlarz', price: 150 }, onSell: [{ text: 't.handlarz.chowa' }],
      },
      { id: 'brama', name: 'brama', acc: 'bramę', text: 't.brama.opis' },
      { id: 'krzyz', name: 'krzyż', text: 't.krzyz.opis' },
      { id: 'paczka', name: 'paczka', acc: 'paczkę', portable: true, text: 't.paczka.opis' },
      {
        id: 'lampa', name: 'lampa', acc: 'lampę', portable: true, text: 't.lampa.opis',
        price: 500, minPrice: 300, seller: 'handlarz', onBuy: [{ text: 't.lampa.zawija' }],
      },
      { id: 'gazeta', name: 'gazeta', acc: 'gazetę', portable: true, text: 't.gazeta.opis', price: 2, seller: 'handlarz' },
    ],
    npcs: [
      { id: 'dozorca', name: 'Dozorca', aliases: ['stróż'], text: 't.dozorca.opis', hereText: 't.dozorca.tutaj' },
      {
        id: 'listonosz', name: 'listonosz', acc: 'listonosza', aliases: ['poczta'],
        text: 't.listonosz.opis', hereText: 't.listonosz.tutaj',
        phases: [
          { id: 'sluzbowy', until: 'flag:paczka_oddana', prompt: 'prompts/listonosz.sluzbowy.md' },
          { id: 'po_sluzbie', prompt: 'prompts/listonosz.po_sluzbie.md' },
        ],
        facts: [
          { id: 'rejon', text: 't.listonosz.fakt.rejon' },
          { id: 'paczka', text: 't.listonosz.fakt.paczka', revealWhen: ['flag:zna_paczke'] },
        ],
        farewell: 't.listonosz.idzie',
        intents: [
          {
            id: 'koniec_rozmowy', description: 'kończy rozmowę i idzie dalej',
            effects: [{ endTalk: true }, { text: 't.listonosz.idzie' }],
          },
          {
            id: 'oddaj_paczke', description: 'oddaje graczowi paczkę', when: ['flag:zna_paczke', '!flag:paczka_oddana'],
            effects: [{ setFlag: 'paczka_oddana' }, { moveItem: { item: 'paczka', to: 'inventory' } }, { text: 't.listonosz.oddaje' }],
          },
        ],
        fallbackText: 't.listonosz.mruczy',
        memory: { lastExchanges: 3 },
        topics: [
          { id: 'pogoda', name: 'pogoda', aliases: ['deszcz'] },
          { id: 'zakupy', name: 'zakupy', aliases: ['sklep'] },
          { id: 'paczka', name: 'paczka', when: ['flag:zna_paczke'] },
        ],
      },
      { id: 'handlarz', name: 'handlarz', acc: 'handlarza', text: 't.handlarz.opis', hereText: 't.handlarz.tutaj' },
    ],
    rules: [
      {
        id: 'otworz_skrzynie', verb: ['otworz', 'przeszukaj'], object: 'skrzynia',
        when: ['!flag:skrzynia_otwarta'],
        effects: [{ setFlag: 'skrzynia_otwarta' }, { text: 't.skrzynia.otwierasz' }],
        else: [{ text: 't.skrzynia.juz_otwarta' }],
      },
      {
        id: 'otworz_brame', verb: 'otworz', object: 'brama', when: ['has:klucz'],
        effects: [{ setFlag: 'brama_otwarta' }, { text: 't.brama.otwierasz' }, { sound: 'brama' }],
        else: [{ text: 't.brama.zamknieta' }],
      },
      {
        id: 'wez_list', verb: 'wez', object: 'list', when: ['here:list'],
        effects: [{ take: 'list' }, { text: 't.list.bierzesz' }],
      },
      {
        id: 'zapytaj_dozorce', verb: 'zapytaj', object: 'dozorca',
        effects: [{ say: { npc: 'dozorca', text: 't.dozorca.ogrod' } }, { setFlag: 'zna_ogrod' }],
      },
      {
        id: 'listonosz_o_paczce', verb: 'zapytaj', object: 'listonosz', when: ['!flag:zna_paczke'],
        effects: [{ say: { npc: 'listonosz', text: 't.listonosz.paczka' } }, { setFlag: 'zna_paczke' }],
      },
      {
        id: 'listonosz_o_zakupach', verb: 'zapytaj', object: 'listonosz', topic: 'zakupy',
        effects: [{ say: { npc: 'listonosz', text: 't.listonosz.zakupy' } }, { setFlag: 'zna_targ' }],
      },
      {
        id: 'listonosz_o_pogodzie', verb: 'zapytaj', object: 'listonosz', topic: 'pogoda',
        effects: [{ improvise: 'listonosz' }],
      },
      {
        id: 'haslo', verb: 'powiedz', object: 'dozorca', when: ['value=Sezamie, otwórz się'],
        effects: [{ setFlag: 'brama_otwarta' }, { say: { npc: 'dozorca', text: 't.dozorca.haslo' } }],
        else: [{ say: { npc: 'dozorca', text: 't.dozorca.zle_haslo' } }],
      },
      {
        id: 'burza', verb: 'czekaj', at: 'rynek',
        effects: [{ setFlag: 'burza' }, { text: 't.rynek.burza' }, { sound: 'grzmot' }, { shake: true }],
      },
      { id: 'noc_w_ogrodzie', verb: 'czekaj', at: 'ogrod', effects: [{ card: 't.plansza.noc' }, { setFlag: 'dzwon' }] },
      { id: 'koniec', verb: 'czekaj', at: 'wzgorze', effects: [{ card: 't.plansza.koniec' }, { end: 'cisza' }] },
      { id: 'przeczytaj_gazete', verb: 'przeczytaj', object: 'gazeta', effects: [{ quote: 't.gazeta.ogloszenie' }] },
      {
        id: 'lampa_do_gazety', verb: 'uzyj', object: 'lampa', target: 'gazeta',
        effects: [{ text: 't.lampa.zawija' }],
      },
      // „Wejdź do skrzyni”: żadne wyjście nie prowadzi przez skrzynię, więc ruch obsługuje reguła.
      { id: 'wejdz_do_skrzyni', verb: 'idz', object: 'skrzynia', effects: [{ text: 't.skrzynia.za_mala' }] },
    ],
    events: [
      { id: 'swit', when: ['time>=2000-01-02T06:00'], effects: [{ moveNpc: { npc: 'listonosz', to: 'rynek' } }] },
      { id: 'dzwon', when: ['flag:dzwon'], effects: [{ text: 't.dzwon.bije' }], repeat: true },
    ],
    hints: [
      { id: 'skrzynia', done: ['flag:skrzynia_otwarta'], texts: ['t.podp.skrzynia.1', 't.podp.skrzynia.2', 't.podp.skrzynia.3'] },
      {
        id: 'brama', when: ['flag:skrzynia_otwarta'], done: ['flag:brama_otwarta'],
        texts: ['t.podp.brama.1', 't.podp.brama.2', 't.podp.brama.3'],
      },
    ],
    secrets: [
      { id: 'ogrod', patterns: ['ogr[oó]d'], activeUntil: 'flag:zna_ogrod' },
      { id: 'skarb', patterns: ['skarb', 'z[lł]ot[aoy]'] },
    ],
    texts: [
      { name: 'system.md', content: SYSTEM_TEXTS },
      { name: 'swiat.md', content: WORLD_TEXTS },
    ],
  };
}
