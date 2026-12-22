// Stany gry, od których zaczynają się testy na prawdziwym Bieliku: rozmowy z postaciami
// (henryk, zenek, tajniak, bornit, k .llm.spec.ts) i red-team (redteam.llm.spec.ts).
// Każda funkcja zwraca fabrykę, bo każda rozmowa zaczyna od świeżego stanu.
import { createInitialState, INVENTORY, type GameState } from '@bornit/engine';
import { world } from './dialogs.ts';

type Start = () => GameState;
type Extra = (s: GameState) => void;

// ---------- Akt I ----------

/** Garaż 117 na początku gry. */
export function garage(): Start {
  return () => createInitialState(world);
}

/** Aleja przed 117. Po pierwszej rozmowie (`told`) gracz zna garaż 341 i mostek. */
export function alley(told: boolean, extra: Extra = () => {}): Start {
  return () => {
    const s = createInitialState(world);
    s.location = 'aleja_przed_117';
    s.visited = ['garaz_117', 'aleja_przed_117'];
    if (told) {
      s.flags['zna_garaz_341'] = true;
      s.flags['zna_mostek'] = true;
    }
    extra(s);
    return s;
  };
}

/** Giełda w sobotę rano. Po sprzedaży interfejsu (`sold`) tajniak odszedł, a w portfelu jest 3500 zł. */
export function market(sold: boolean, flags: string[] = [], extra: Extra = () => {}): Start {
  return () => {
    const s = createInitialState(world);
    s.location = 'gielda';
    s.time = '1987-11-28T10:30';
    s.visited = ['garaz_117', 'aleja_przed_117', 'aleja_przed_341', 'garaz_341', 'gielda'];
    s.flags['zna_gielde'] = true;
    if (sold) {
      s.flags['sprzedal_interfejs'] = true;
      s.flags['tajniak_odszedl'] = true;
      s.npcs['tajniak'] = null;
      s.fired.push('tajniak_odchodzi_po_sprzedazy');
      s.money = 3500;
    } else {
      s.items['interfejs_joysticka'] = INVENTORY;
    }
    for (const f of flags) s.flags[f] = true;
    extra(s);
    return s;
  };
}

/** Giełda w sobotę rano, tajniak stoi przy Zenku, gracz nic jeszcze nie sprzedał ani nie kupił. */
export function marketMorning(): Start {
  return () => {
    const s = createInitialState(world);
    s.location = 'gielda';
    s.time = '1987-11-28T10:30';
    s.visited = ['garaz_117', 'aleja_przed_117', 'aleja_przed_341', 'garaz_341', 'gielda'];
    s.flags['zna_gielde'] = true;
    return s;
  };
}

/** Park Jesionowy po zmroku, tajniak już przeszukał gracza. `noted`: przepustka była na wierzchu i nazwisko jest w notesie. */
export function park(noted: boolean): Start {
  return () => {
    const s = createInitialState(world);
    s.location = 'park_jesionowy';
    s.time = '1987-11-28T17:10';
    s.visited = ['garaz_117', 'aleja_przed_117', 'aleja_przed_341', 'garaz_341', 'gielda', 'rynek', 'park_jesionowy'];
    for (const f of ['zna_gielde', 'radio_otwarte', 'latarka_z_bateriami', 'sprzedal_interfejs', 'kupil_baterie',
      'tajniak_odszedl', 'tajniak_legitymowal', 'tajniak_przeszukal']) s.flags[f] = true;
    s.flags[noted ? 'tajniak_widzial_przepustke' : 'przepustka_w_latarce'] = true;
    if (noted) s.flags['tajniak_zapisal'] = true;
    for (const id of ['latarka', 'przepustka_k', 'plan_pracowni', 'bornit', 'gazeta_z_numerem']) s.items[id] = INVENTORY;
    s.items['baterie'] = null;
    s.npcs['tajniak'] = 'park_jesionowy';
    s.fired.push('tajniak_odchodzi_po_sprzedazy', 'tajniak_idzie_do_parku', 'tajniak_legitymuje',
      noted ? 'tajniak_znajduje_przepustke' : 'tajniak_przeszukuje');
    s.talk.with = 'tajniak';
    return s;
  };
}

// ---------- Akt II ----------

/** Rzeczy z aktu I, z którymi gracz zjeżdża (płytka modemu w kieszeni). */
const KIT = ['latarka', 'plan_pracowni', 'przepustka_k', 'plytka_modemu'];

/**
 * Gracz ma przy sobie rzeczy z KIT, więc kiedyś je znalazł: flagi z ich `visibleWhen` są ustawione
 * (np. `puszka_otwarta`). Bez nich płytka włożona do slotu byłaby dla strażnika rzeczą jeszcze ukrytą.
 */
function giveKit(s: GameState): void {
  for (const id of KIT) {
    s.items[id] = INVENTORY;
    for (const c of world.items[id]?.visibleWhen ?? []) {
      const flag = /^flag:(\w+)$/.exec(c)?.[1];
      if (flag) s.flags[flag] = true;
    }
  }
}
const MINE = ['stacja_lubin_kopalnia', 'brama_kopalni', 'winda', 'stacja_przy_windzie'];

/** Stacja przy windzie w piątek wieczorem. Po tąpnięciu (`quake`) dzwoni telefon. */
export function liftStation(quake: boolean, flags: string[] = [], extra: Extra = () => {}): Start {
  return () => {
    const s = createInitialState(world);
    s.location = 'stacja_przy_windzie';
    s.time = quake ? '1987-12-04T22:50' : '1987-12-04T22:20';
    s.visited = [...MINE];
    for (const f of ['przepustka_pokazana', 'zjechal', ...flags]) s.flags[f] = true;
    giveKit(s);
    if (quake) {
      s.turn = 60;
      s.marks['tapniecie'] = 30;
      s.temperature = 32.5;
      s.heatRate = 0.15;
      s.flags['tapniecie'] = true;
      s.flags['telefon_dzwoni'] = true;
      s.fired.push('telefon_dzwoni');
    }
    extra(s);
    return s;
  };
}

/** Rozmowa przez telefon już trwa: postać stoi przy graczu (jak po startTalk). */
export function onPhone(npc: string): Extra {
  return (s) => {
    s.npcs[npc] = s.location;
    s.talk.with = npc;
  };
}

/** Hala po tąpnięciu, w danym miejscu (np. kapliczka), z planem przeczytanym w hali. */
export function hall(at: string, flags: string[] = []): Start {
  return () => {
    const s = createInitialState(world);
    s.location = at;
    s.time = '1987-12-04T22:55';
    s.turn = 50;
    s.marks['tapniecie'] = 42;
    s.temperature = 29.2;
    s.heatRate = 0.15;
    s.visited = [...MINE, 'korytarz_z_rurami', 'hala_z_kolumnami', 'hala_srodek', at];
    for (const f of ['przepustka_pokazana', 'zjechal', 'tapniecie', 'droga_zasypana', 'zna_hale', 'zna_poziom', 'zna_pracownie',
      ...flags]) s.flags[f] = true;
    for (const id of [...KIT, 'lampa_gornicza', 'aparat']) s.items[id] = INVENTORY;
    s.counters['powietrze'] = 15;
    return s;
  };
}

/** Laboratorium dwadzieścia tur po tąpnięciu, drzwi pracowni otwarte szyfrem, płytka w kieszeni. */
export function lab(flags: string[] = [], extra: Extra = () => {}): Start {
  return () => {
    const s = createInitialState(world);
    s.location = 'laboratorium';
    s.time = '1987-12-04T23:20';
    s.turn = 140;
    s.marks['tapniecie'] = 120;
    s.temperature = 31;
    s.heatRate = 0.15;
    s.visited = [...MINE, 'korytarz_z_rurami', 'hala_z_kolumnami', 'hala_srodek', 'przed_pracownia', 'laboratorium'];
    for (const f of ['przepustka_pokazana', 'zjechal', 'tapniecie', 'glos_dzwonil', 'zna_pracownie', 'zna_hale',
      'zna_poziom', 'pracownia_otwarta', ...flags]) s.flags[f] = true;
    giveKit(s);
    s.fired.push('zapis_pracownia', 'telefon_dzwoni');
    extra(s);
    return s;
  };
}

/** Po wydrukach: maska opada, ale K. dalej siedzi za ścianą. */
export const labAfterPrintouts = (extra: Extra = () => {}): Start =>
  lab(['bornit_przywital', 'szafa_otwarta', 'wydruki_przeczytane', 'maska_opadla'], (s) => {
    s.visited.push('archiwum_pracowni');
    s.items['wydruki'] = INVENTORY;
    s.talk.with = 'terminal';
    extra(s);
  });

/** Po uwolnieniu K.: K. idzie z graczem i powiedział mu prawdę. */
export const labAfterK = (extra: Extra = () => {}): Start =>
  lab(['bornit_przywital', 'drzwi_komory_otwarte', 'k_uwolniony', 'maska_opadla', 'k_powiedzial', 'pukal'], (s) => {
    s.visited.push('rozdzielnia', 'zamknieta_komora');
    s.npcs['k'] = 'laboratorium';
    s.followers = ['k'];
    s.items['aparat'] = INVENTORY;
    s.fired.push('k_uwolniony', 'zapis_k');
    extra(s);
  });

/** Po włożeniu płytki: BORNIT jest wolny, drzwi awaryjne otwarte. */
export const labAfterModem = (extra: Extra = () => {}): Start =>
  lab(['bornit_przywital', 'bornit_wolny', 'maska_opadla', 'drzwi_komory_otwarte'], (s) => {
    s.visited.push('gniazdo');
    s.items['plytka_modemu'] = null;
    s.talk.with = 'terminal';
    extra(s);
  });

/** Po zalaniu gniazda: BORNIT tonie i mówi tylko tekstem autorskim. */
export const labAfterFlood = (extra: Extra = () => {}): Start =>
  lab(['bornit_przywital', 'zasilanie_gniazda_odciete', 'gniazdo_zalane', 'maska_opadla', 'zna_procedure',
    'pracownia_zablokowana'], (s) => {
    s.visited.push('rozdzielnia', 'gniazdo');
    extra(s);
  });

/** Laboratorium tuż po uwolnieniu K.: idzie z graczem, w kieszeni płytka modemu. */
export function kFreed(flags: string[] = [], extra: Extra = () => {}): Start {
  return () => {
    const s = createInitialState(world);
    s.location = 'laboratorium';
    s.time = '1987-12-04T23:40';
    s.turn = 160;
    s.marks['tapniecie'] = 120;
    s.temperature = 34;
    s.heatRate = 0.15;
    s.visited = [...MINE, 'korytarz_z_rurami', 'hala_z_kolumnami', 'hala_srodek', 'przed_pracownia', 'laboratorium',
      'rozdzielnia', 'zamknieta_komora'];
    for (const f of ['przepustka_pokazana', 'zjechal', 'tapniecie', 'droga_zasypana', 'glos_dzwonil', 'zna_pracownie', 'zna_hale',
      'zna_poziom', 'pracownia_otwarta', 'bornit_przywital', 'drzwi_komory_otwarte', 'k_uwolniony', 'maska_opadla', ...flags]) {
      s.flags[f] = true;
    }
    giveKit(s);
    s.items['aparat'] = INVENTORY;
    s.npcs['k'] = 'laboratorium';
    s.followers = ['k'];
    s.fired.push('zapis_pracownia', 'telefon_dzwoni', 'k_uwolniony', 'zapis_k');
    extra(s);
    return s;
  };
}
