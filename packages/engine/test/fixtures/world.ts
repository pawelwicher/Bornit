// Mały świat testowy niezależny od treści gry: piwnica, podwórze, ulica, ukryty ogród
// i wzgórze ze sceną bez narratora (scriptOnly). Dozorca mówi tylko tekstami autorskimi,
// a za listonosza mówi Bielik: ma dwie fazy, fakty dawkowane flagami i dwie akcje.
// Testy silnika używają go zamiast content/, więc zmiany w grze ich nie psują.
import type { ContentBundle } from '@bornit/engine';

const SYSTEM_TEXTS = `
# Teksty systemowe atrapy

## t.sys.nie_rozumiem
Nie rozumiem.

## t.sys.za_dlugie
Za długie polecenie.

## t.sys.meta
Podpowiedzi jeszcze nie ma.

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
Podważasz wieko. W środku błyszczy **klucz**.

## t.skrzynia.juz_otwarta
Skrzynia jest już otwarta.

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
— Na piwnicę jest **paczka**, ale wydam ją tylko lokatorowi.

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
`;

export function fixtureBundle(): ContentBundle {
  return {
    game: { start: { location: 'piwnica', time: '2000-01-01T23:58' }, minutesPerTurn: 1, flags: [] },
    verbs: ['patrz', 'zbadaj', 'wez', 'odloz', 'przeczytaj', 'idz', 'inwentarz', 'otworz', 'przeszukaj',
      'zapytaj', 'wlacz', 'uzyj', 'czekaj'].map((id) => ({ id, description: id, forms: [id] })),
    locations: [
      {
        id: 'piwnica', name: 'Piwnica', aliases: ['piwnica'], text: 't.piwnica.opis',
        exits: { wyjdz: 'podworze' }, objects: ['skrzynia', 'klucz', 'list'],
      },
      {
        id: 'podworze', name: 'Podwórze', aliases: ['podwórze'], scene: 'scenes/podworze.png',
        text: [{ when: ['flag:brama_otwarta'], text: 't.podworze.opis_otwarta' }, { text: 't.podworze.opis' }],
        exits: {
          wejdz: 'piwnica',
          brama: { to: 'ulica', when: ['flag:brama_otwarta'], else: 't.podworze.brama_zamknieta' },
          ogrod: { to: 'ogrod', visibleWhen: ['flag:zna_ogrod'] },
        },
        objects: ['brama'], npcs: ['dozorca'],
      },
      { id: 'ulica', name: 'Ulica', text: 't.ulica.opis', exits: { wroc: 'podworze' }, npcs: ['listonosz'] },
      { id: 'ogrod', name: 'Ogród', text: 't.ogrod.opis', exits: { wroc: 'podworze' } },
      {
        id: 'wzgorze', name: 'Wzgórze', text: 't.wzgorze.opis', exits: { wroc: 'ulica' }, objects: ['krzyz'],
        scriptOnly: true, defaultText: 't.wzgorze.cisza',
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
      { id: 'moneta', name: 'moneta', acc: 'monetę', portable: true, text: 't.moneta.opis' },
      { id: 'brama', name: 'brama', acc: 'bramę', text: 't.brama.opis' },
      { id: 'krzyz', name: 'krzyż', text: 't.krzyz.opis' },
      { id: 'paczka', name: 'paczka', acc: 'paczkę', portable: true, text: 't.paczka.opis' },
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
      },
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
