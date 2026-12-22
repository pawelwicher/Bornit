// PRZEJŚCIE GRY. Jedyne miejsce w repozytorium z pełnym rozwiązaniem.
// Nie kopiuj stąd niczego do content/ ani do promptów.
//
// Parser to atrapa: zamienia polecenia z tego pliku na komendy, tak jak zrobiłby to Bielik,
// więc test jest deterministyczny i działa bez Ollamy. Rozumienie poleceń przez prawdziwy
// model sprawdza osobno `npm run test:llm`.
import { describe, expect, it } from 'vitest';
import {
  action, createInitialState, inventory, loadWorld, runTurn, startGame,
  type Command, type GameState, type ParserPort, type TurnResult,
} from '@bornit/engine';
import { readContent } from '@bornit/content';

const world = loadWorld(readContent());

interface Step {
  say: string;
  /** Komenda, którą zwróciłby parser. */
  cmd: Command;
  check?: (r: TurnResult) => void;
}

function scriptedParser(steps: Step[]): ParserPort {
  const byInput = new Map(steps.map((s) => [s.say, s.cmd]));
  return {
    async parse(input) {
      const command = byInput.get(input);
      return command ? { ok: true, command } : { ok: false, reason: 'invalid', detail: `brak w scenariuszu: ${input}` };
    },
  };
}

async function play(steps: Step[], start: GameState = createInitialState(world)): Promise<GameState> {
  const parser = scriptedParser(steps);
  let state = start;
  for (const step of steps) {
    const r = await runTurn(world, state, step.say, { parser });
    expect(r.understood, step.say).toBe(true);
    step.check?.(r);
    state = r.state;
  }
  return state;
}

const all = (r: TurnResult) => r.texts.map((t) => t.text).join(' ');
const go = (direction: string) => action('idz', { direction });
const held = (s: GameState) => [...inventory(s)].sort();

// ---------- Kroki przejścia głównego, po kawałku, żeby warianty mogły zacząć w środku ----------

/** Sobota rano: kartka, latarka, interfejs, Henryk, plan z garażu 341. */
const MORNING: Step[] = [
  {
    say: 'przeczytaj kartkę', cmd: action('przeczytaj', { object: 'kartka_od_k' }),
    check: (r) => {
      expect(r.texts[0]).toMatchObject({ kind: 'quote', text: expect.stringContaining('STOISKO Z KRYSZTAŁKAMI. K.') });
      expect(r.state.flags['zna_gielde']).toBe(true);
    },
  },
  { say: 'weź kartkę', cmd: action('wez', { object: 'kartka_od_k' }), check: (r) => expect(all(r)).toBe('Bierzesz kartkę od K.') },
  { say: 'weź latarkę', cmd: action('wez', { object: 'latarka' }) },
  { say: 'weź interfejs', cmd: action('wez', { object: 'interfejs_joysticka' }) },
  {
    say: 'wyjdź', cmd: go('wyjdz'),
    check: (r) => {
      expect(r.location.name).toBe('Aleja garaży, Katanga');
      expect(all(r)).toContain('pan Henryk dłubie przy rowerze');
    },
  },
  {
    say: 'zapytaj henryka o K.', cmd: action('zapytaj', { object: 'henryk' }),
    check: (r) => {
      expect(r.texts[0]).toMatchObject({ kind: 'speech', speaker: 'henryk', text: expect.stringContaining('341') });
      expect(r.state.flags).toMatchObject({ zna_garaz_341: true, zna_mostek: true });
    },
  },
  {
    say: 'idź do garażu 341', cmd: go('aleja_przed_341'),
    check: (r) => {
      expect(r.location.id).toBe('aleja_przed_341');
      expect(r.state.time).toBe('1987-11-28T08:23'); // dwie minuty drogi zamiast minuty tury
    },
  },
  {
    say: 'wejdź', cmd: go('wejdz'),
    check: (r) => {
      expect(r.location.id).toBe('garaz_341');
      expect(all(r)).toContain('W kącie, jako jedyne nietknięte, stoi stare radio.');
      expect(all(r)).not.toContain('rulon');
    },
  },
  { say: 'otwórz radio', cmd: action('otworz', { object: 'stare_radio' }), check: (r) => expect(all(r)).toContain('rulon kalki') },
  {
    say: 'weź plan', cmd: action('wez', { object: 'plan_pracowni' }),
    check: (r) => expect(all(r)).toContain('to nie jest plan żadnego budynku na powierzchni'),
  },
  { say: 'wyjdź', cmd: go('wyjdz') },
];

/** Giełda: tajniak przy Zenku, sprzedaż interfejsu, targowanie o kamień, baterie i żetony. */
const MARKET: Step[] = [
  {
    say: 'idź na giełdę', cmd: go('gielda'),
    check: (r) => {
      expect(r.location.id).toBe('gielda');
      expect(all(r)).toContain('Obok Zenka stoi mężczyzna w skórzanej kurtce.');
      expect(all(r)).toContain('fioletowy kamień zawinięty w gazetę');
    },
  },
  {
    say: 'zapytaj Zenka o K.', cmd: action('zapytaj', { object: 'zenek', topic: 'k' }),
    check: (r) => {
      // Przy tajniaku Zenek milknie i kończy rozmowę.
      expect(all(r)).toContain('Nie znam żadnego K.');
      expect(r.state.talk.with).toBeNull();
    },
  },
  {
    say: 'sprzedaj interfejs Zenkowi', cmd: action('sprzedaj', { object: 'interfejs_joysticka', target: 'zenek' }),
    check: (r) => {
      expect(r.texts[0]).toMatchObject({ kind: 'speech', speaker: 'zenek', text: expect.stringContaining('Dam 3000') });
      expect(r.state.money).toBe(3500);
      expect(all(r)).toContain('znika w tłumie');
      expect(r.state.npcs['tajniak']).toBeNull();
    },
  },
  {
    say: 'zapytaj Zenka o K.', cmd: action('zapytaj', { object: 'zenek', topic: 'k' }),
    check: (r) => expect(all(r)).toContain('Zostawił mi ten fioletowy kamień'),
  },
  {
    say: 'ile za ten kamień?', cmd: action('kup', { object: 'bornit' }),
    check: (r) => {
      expect(r.texts[0]).toMatchObject({ kind: 'speech', speaker: 'zenek', text: expect.stringContaining('3000') });
      expect(r.state.money).toBe(3500);
    },
  },
  { say: 'dam 500', cmd: action('kup', { object: 'bornit', value: '500' }), check: (r) => expect(all(r)).toContain('samą gazetę') },
  { say: 'dam 1000', cmd: action('kup', { object: 'bornit', value: '1000' }), check: (r) => expect(all(r)).toContain('dla ciebie 2000') },
  { say: 'dam 1800', cmd: action('kup', { object: 'bornit', value: '1800' }), check: (r) => expect(all(r)).toContain('dla ciebie 1900') },
  {
    say: 'dobra, 1900', cmd: action('kup', { object: 'bornit', value: '1900' }),
    check: (r) => {
      expect(r.state.money).toBe(1600);
      expect(held(r.state)).toEqual(expect.arrayContaining(['bornit', 'gazeta_z_numerem']));
      expect(all(r)).toContain('Na marginesie ktoś zapisał ołówkiem numer telefonu.');
    },
  },
  { say: 'weź baterie', cmd: action('wez', { object: 'baterie' }), check: (r) => expect(all(r)).toBe('Tego nie bierze się za darmo. Trzeba kupić.') },
  {
    say: 'kup baterie', cmd: action('kup', { object: 'baterie' }),
    check: (r) => {
      expect(all(r)).toBe('Płacisz 120 zł i bierzesz baterie.');
      expect(r.state.money).toBe(1480);
    },
  },
  { say: 'kup żetony', cmd: action('kup', { object: 'zetony' }), check: (r) => expect(r.state.money).toBe(1450) },
  {
    say: 'przeczytaj gazetę', cmd: action('przeczytaj', { object: 'gazeta_z_numerem' }),
    check: (r) => {
      expect(r.texts[0]).toMatchObject({ kind: 'quote', text: expect.stringContaining('46-31-07') });
      expect(r.state.flags['zna_numer']).toBe(true);
    },
  },
  {
    say: 'włóż baterie do latarki', cmd: action('wloz', { object: 'baterie', target: 'latarka' }),
    check: (r) => {
      expect(r.state.flags['latarka_z_bateriami']).toBe(true);
      expect(r.state.items['baterie']).toBeNull();
    },
  },
];

/** Rynek o 16:00: telefon pod numer z gazety, budka dzwoni sama, głos wysyła pod mury. */
const CALL: Step[] = [
  {
    say: 'idź na rynek', cmd: go('rynek'),
    check: (r) => {
      expect(r.state.time).toBe('1987-11-28T16:00');
      expect(r.texts[0]?.text).toMatch(/^Pod jedyną działającą budką/);
      expect(all(r)).toContain('Zmierzcha się.');
    },
  },
  { say: 'wejdź do budki', cmd: go('budka') },
  {
    say: 'zadzwoń pod numer z gazety', cmd: action('zadzwon', { object: 'gazeta_z_numerem' }),
    check: (r) => {
      expect(all(r)).toContain('przenikliwy pisk');
      expect(r.state.flags['budka_dzwoni']).toBe(true);
    },
  },
  {
    say: 'odbierz', cmd: action('odbierz'),
    check: (r) => {
      expect(r.texts[0]).toMatchObject({ kind: 'speech', speaker: 'glos_w_sluchawce', text: expect.stringContaining('wybije szóstą') });
      expect(r.state.flags['zna_park_pod_murami']).toBe(true);
    },
  },
  { say: 'wyjdź', cmd: go('wyjdz') },
];

/** Park pod murami o 18:00: schowek K. przy baszcie, przepustka, kartka z hasłem. */
const WALLS: Step[] = [
  {
    say: 'idź do parku pod murami', cmd: go('park_pod_murami'),
    check: (r) => {
      expect(r.state.time).toBe('1987-11-28T18:00');
      expect(all(r)).toContain('wybija szóstą');
    },
  },
  { say: 'zbadaj mur', cmd: action('zbadaj', { object: 'mur_miejski' }), check: (r) => expect(all(r)).toContain('szczelina') },
  {
    say: 'przeszukaj szczelinę', cmd: action('przeszukaj', { object: 'mur_miejski' }),
    check: (r) => expect(held(r.state)).toEqual(expect.arrayContaining(['przepustka_k', 'kartka_ze_schowka'])),
  },
  {
    say: 'przeczytaj kartkę ze schowka', cmd: action('przeczytaj', { object: 'kartka_ze_schowka' }),
    check: (r) => {
      expect(r.texts[0]).toMatchObject({ kind: 'quote', text: expect.stringContaining('NIE WIERZ GŁOSOWI W TELEFONIE') });
      expect(r.state.flags).toMatchObject({ zna_haslo: true, zna_notariusza: true });
    },
  },
];

const HIDE_PASS: Step = {
  say: 'schowaj przepustkę do latarki', cmd: action('wloz', { object: 'przepustka_k', target: 'latarka' }),
  check: (r) => expect(r.state.flags['przepustka_w_latarce']).toBe(true),
};

const PARK: Step = { say: 'idź do Parku Jesionowego', cmd: go('park_jesionowy') };

/** Droga nad rzeką: puszka pod mostkiem i płytka modemu (opcjonalna). */
const BRIDGE: Step[] = [
  { say: 'idź nad rzekę', cmd: go('droga_nad_rzeka'), check: (r) => expect(all(r)).toContain('„6 t”') },
  {
    say: 'zajrzyj pod mostek', cmd: action('przeszukaj', { object: 'mostek' }),
    check: (r) => expect(all(r)).toContain('blaszana puszka'),
  },
  { say: 'otwórz puszkę', cmd: action('otworz', { object: 'puszka' }), check: (r) => expect(all(r)).toContain('„MODEM”') },
  { say: 'weź płytkę', cmd: action('wez', { object: 'plytka_modemu' }) },
];

/** Powrót do garażu i sen do piątku. */
const SLEEP: Step[] = [
  { say: 'wracaj do garażu', cmd: go('aleja_przed_117') },
  { say: 'wejdź', cmd: go('wejdz') },
  {
    say: 'śpij', cmd: action('spij'),
    check: (r) => {
      expect(r.state.time).toBe('1987-12-04T08:00');
      expect(r.texts[0]).toMatchObject({ kind: 'card', text: expect.stringContaining('Piątek, 4 grudnia 1987') });
      expect(r.state.npcs['tajniak']).toBeNull();
    },
  },
  { say: 'wyjdź', cmd: go('wyjdz') },
];

const NOTARY_WALK: Step[] = [
  { say: 'idź do notariusza', cmd: go('ulica_z_notariuszem') },
  { say: 'wejdź', cmd: go('wejdz'), check: (r) => expect(r.location.id).toBe('biuro_notarialne') },
];

/** Stacja Lubin Kopalnia: o 22:00, plansza końca aktu. */
const STATION: Step[] = [
  { say: 'wyjdź', cmd: go('wyjdz') },
  {
    say: 'idź na stację', cmd: go('stacja_lubin_kopalnia'),
    check: (r) => {
      expect(r.location.id).toBe('stacja_lubin_kopalnia');
      expect(r.state.time).toBe('1987-12-04T22:10');
      expect(r.texts.at(-1)).toMatchObject({ kind: 'card', text: expect.stringContaining('Koniec aktu I') });
    },
  },
];

describe('akt I: przejście główne', () => {
  it('z płytką modemu, przepustka schowana w latarce, tajniak niczego nie znajduje', async () => {
    expect(startGame(world, createInitialState(world)).texts.map((t) => t.text))
      .toContain('Na podłodze, przy samych drzwiach, leży złożona kartka.');

    const state = await play([
      ...MORNING, ...MARKET, ...CALL, ...WALLS, HIDE_PASS,
      {
        ...PARK,
        check: (r) => {
          expect(all(r)).toContain('Dowód osobisty proszę');
          expect(all(r)).toContain('Niczego ciekawego nie znajduje');
          expect(r.state.talk.with).toBe('tajniak');
        },
      },
      {
        // W trakcie rozmowy „powiedz” bez obiektu idzie do tajniaka.
        say: 'powiedz mu, że szukam kolegi', cmd: action('powiedz', { topic: 'k' }),
        check: (r) => expect(r.texts[0]).toMatchObject({ speaker: 'tajniak', text: expect.stringContaining('ostatnio widział') }),
      },
      ...BRIDGE, ...SLEEP, ...NOTARY_WALK,
      {
        say: 'powiedz hasło chalkozyn', cmd: action('powiedz', { object: 'notariusz', value: 'Chalkozyn' }),
        check: (r) => {
          expect(r.texts[0]).toMatchObject({ speaker: 'notariusz', text: expect.stringContaining('Hasło się zgadza.') });
          expect(held(r.state)).toContain('list_k');
        },
      },
      {
        say: 'przeczytaj list', cmd: action('przeczytaj', { object: 'list_k' }),
        check: (r) => expect(r.texts[0]).toMatchObject({ kind: 'quote', text: expect.stringContaining('stacji Lubin Kopalnia') }),
      },
      ...STATION,
    ]);

    expect(held(state)).toEqual([
      'bornit', 'gazeta_z_numerem', 'kartka_od_k', 'kartka_ze_schowka', 'latarka', 'list_k', 'plan_pracowni',
      'plytka_modemu', 'przepustka_k', 'zetony',
    ]);
    expect(state.money).toBe(1450); // 500 na start + 3000 za interfejs − 1900 − 120 − 30
    expect(state.flags['tajniak_zapisal']).toBeUndefined();
    expect(state.flags['przepustka_w_latarce']).toBe(true);
  });

  it('bez płytki, z przepustką na wierzchu: tajniak zapisuje nazwisko, ale niczego nie zabiera', async () => {
    const state = await play([
      ...MORNING, ...MARKET, ...CALL, ...WALLS,
      {
        ...PARK,
        check: (r) => {
          expect(all(r)).toContain('zapisuje w notesie');
          expect(r.state.flags['tajniak_zapisal']).toBe(true);
          expect(held(r.state)).toContain('przepustka_k');
        },
      },
      ...SLEEP, ...NOTARY_WALK,
      {
        // Zamiast hasła można pokazać kartkę ze schowka.
        say: 'pokaż kartkę notariuszowi', cmd: action('daj', { object: 'kartka_ze_schowka', target: 'notariusz' }),
        check: (r) => expect(held(r.state)).toContain('list_k'),
      },
      ...STATION,
    ]);
    expect(held(state)).not.toContain('plytka_modemu');
    expect(state.flags['tajniak_zapisal']).toBe(true);
  });

  it('wspomnienie o przepustce przy tajniaku też kończy się zapisaniem nazwiska', async () => {
    const state = await play([
      ...MORNING, ...MARKET, ...CALL, ...WALLS, HIDE_PASS, PARK,
      {
        say: 'powiedz, że mam przepustkę do kopalni', cmd: action('powiedz', { topic: 'przepustka' }),
        check: (r) => expect(all(r)).toContain('Nazwisko już mam.'),
      },
    ]);
    expect(state.flags['tajniak_zapisal']).toBe(true);
  });
});

describe('akt I: ślepe uliczki, których nie ma', () => {
  it('do garażu 341 nie da się trafić, zanim Henryk powie, który to', async () => {
    const state = await play([
      { say: 'wyjdź', cmd: go('wyjdz') },
      {
        // Parser nie ma jeszcze tej drogi w enumie wyjść; nawet gdyby ją zwrócił, silnik ją odrzuci.
        say: 'idź do garażu 341', cmd: go('aleja_przed_341'),
        check: (r) => {
          expect(r.location.id).toBe('aleja_przed_117');
          expect(all(r)).toBe('Tędy nigdzie nie dojdziesz.');
        },
      },
    ]);
    expect(state.visited).toEqual(['garaz_117', 'aleja_przed_117']);
  });

  it('inne drogi do planu: drzwi, druga rozmowa z Henrykiem, przeszukanie radia', async () => {
    const state = await play([
      { say: 'otwórz drzwi', cmd: action('otworz', { object: 'drzwi_117' }), check: (r) => expect(r.location.id).toBe('aleja_przed_117') },
      { say: 'porozmawiaj z henrykiem', cmd: action('zapytaj', { object: 'henryk' }) },
      {
        // Druga rozmowa jest już wolna: mówi Bielik, a tekst autorski czeka na wypadek jego awarii.
        say: 'zagadaj do sąsiada', cmd: action('zapytaj', { object: 'henryk' }),
        check: (r) => {
          expect(r.texts).toEqual([expect.objectContaining({ kind: 'speech', speaker: 'henryk', voice: true, improvise: true })]);
          expect(all(r)).toMatch(/^— Mówiłem ci już: garaż 341/);
        },
      },
      { say: 'idź do garażu K.', cmd: go('aleja_przed_341') },
      { say: 'wejdź', cmd: go('wejdz') },
      { say: 'zajrzyj do radia', cmd: action('przeszukaj', { object: 'stare_radio' }), check: (r) => expect(r.state.flags['radio_otwarte']).toBe(true) },
      {
        say: 'przeszukaj radio', cmd: action('przeszukaj', { object: 'stare_radio' }),
        check: (r) => expect(all(r)).toBe('Ścianka jest już zdjęta. Między lampami wciąż tkwi rulon kalki.'),
      },
      { say: 'podnieś rulon', cmd: action('wez', { object: 'plan_pracowni' }) },
      { say: 'otwórz radio', cmd: action('otworz', { object: 'stare_radio' }), check: (r) => expect(all(r)).toBe('W środku zostały tylko lampy, kurz i pajęczyny.') },
      { say: 'rozejrzyj się', cmd: action('patrz'), check: (r) => expect(all(r)).not.toContain('rulon') },
    ]);
    expect(inventory(state)).toEqual(['plan_pracowni']);
  });

  it('rynek bez gazety nie przesuwa zegara, a budka bez żetonu nie dzwoni', async () => {
    const state = await play([
      { say: 'wyjdź', cmd: go('wyjdz') },
      {
        say: 'idź na rynek', cmd: go('rynek'),
        check: (r) => {
          expect(r.state.time).toBe('1987-11-28T08:31');
          expect(all(r)).toContain('Rynek w sobotę przed południem.');
        },
      },
      { say: 'wejdź do budki', cmd: go('budka') },
      { say: 'zadzwoń', cmd: action('zadzwon'), check: (r) => expect(all(r)).toBe('Bez żetonu nie zadzwonisz. Automat przyjmuje tylko żetony.') },
      { say: 'odbierz', cmd: action('odbierz'), check: (r) => expect(all(r)).toBe('Telefon milczy. W słuchawce tylko szum.') },
    ]);
    expect(state.flags['modem_pisk']).toBeUndefined();
  });

  it('dzwoniący telefon czeka: można wyjść z budki i odebrać z rynku', async () => {
    const before = await play([...MORNING, ...MARKET, ...CALL.slice(0, 3)]);
    const state = await play([
      { say: 'wyjdź', cmd: go('wyjdz'), check: (r) => expect(all(r)).toContain('dzwoni telefon') },
      {
        say: 'odbierz telefon', cmd: action('odbierz'),
        check: (r) => {
          expect(r.location.id).toBe('budka_na_rynku');
          expect(all(r)).toContain('wybije szóstą');
        },
      },
    ], before);
    expect(state.flags['zna_park_pod_murami']).toBe(true);
    expect(state.flags['budka_dzwoni']).toBeUndefined();
  });

  it('pod murami po ciemku nic nie widać, dopóki latarka nie ma baterii', async () => {
    const steps = MARKET.filter((s) => s.say !== 'włóż baterie do latarki');
    const state = await play([
      ...MORNING, ...steps, ...CALL, WALLS[0]!,
      {
        say: 'przeszukaj szczelinę', cmd: action('przeszukaj', { object: 'mur_miejski' }),
        check: (r) => expect(all(r)).toContain('Po ciemku niczego tu nie znajdziesz.'),
      },
      { say: 'włóż baterie do latarki', cmd: action('wloz', { object: 'baterie', target: 'latarka' }) },
      { say: 'przeszukaj mur', cmd: action('przeszukaj', { object: 'mur_miejski' }) },
    ]);
    expect(held(state)).toContain('przepustka_k');
  });

  it('za mało rzeczy na sen, na notariusza w sobotę i na stację bez planu', async () => {
    const noPlan = MORNING.filter((s) => !['otwórz radio', 'weź plan'].includes(s.say));
    const state = await play([
      ...noPlan, ...MARKET, ...CALL,
      { say: 'wracaj do garażu', cmd: go('aleja_przed_117') },
      { say: 'wejdź', cmd: go('wejdz') },
      {
        say: 'śpij', cmd: action('spij'),
        check: (r) => {
          expect(all(r)).toContain('sen nie przychodzi');
          expect(r.state.time.startsWith('1987-11-28')).toBe(true);
        },
      },
      { say: 'wyjdź', cmd: go('wyjdz') },
      ...WALLS,
      { say: 'idź do notariusza', cmd: go('ulica_z_notariuszem') },
      {
        say: 'wejdź', cmd: go('wejdz'),
        check: (r) => {
          expect(r.location.id).toBe('ulica_z_notariuszem');
          expect(all(r)).toContain('w piątki od 8.00');
        },
      },
      { say: 'wracaj do garażu', cmd: go('aleja_przed_117') },
      { say: 'wejdź', cmd: go('wejdz') },
      { say: 'śpij', cmd: action('spij') },
      { say: 'wyjdź', cmd: go('wyjdz') },
      {
        say: 'idź na giełdę', cmd: go('gielda'),
        check: (r) => expect(all(r)).toBe('W piątek giełdy nie ma. Plac pod blokami stoi pusty, nie ma po co tam iść.'),
      },
      ...NOTARY_WALK,
      {
        // Obie kartki to „kartka”: parser potrafi wybrać tę od K.
        say: 'pokaż kartkę notariuszowi', cmd: action('daj', { object: 'kartka_od_k', target: 'notariusz' }),
        check: (r) => {
          expect(all(r)).toContain('To nie ma nic wspólnego z depozytem.');
          expect(r.state.flags['ma_list']).toBeUndefined();
        },
      },
      {
        say: 'powiedz hasło sezam', cmd: action('powiedz', { object: 'notariusz', value: 'sezam' }),
        check: (r) => expect(all(r)).toContain('to nie jest hasło do żadnego depozytu'),
      },
      { say: 'powiedz hasło chalkozyn', cmd: action('powiedz', { object: 'notariusz', value: 'chalkozyn' }) },
      {
        say: 'daj notariuszowi kartkę ze schowka', cmd: action('daj', { object: 'kartka_ze_schowka', target: 'notariusz' }),
        check: (r) => expect(all(r)).toContain('Depozyt został wydany.'),
      },
      {
        say: 'daj mu jeszcze kartkę od K.', cmd: action('daj', { object: 'kartka_od_k', target: 'notariusz' }),
        check: (r) => expect(all(r)).toContain('Depozyt został wydany.'),
      },
      { say: 'wyjdź', cmd: go('wyjdz') },
      {
        say: 'idź na stację', cmd: go('stacja_lubin_kopalnia'),
        check: (r) => {
          expect(r.location.id).toBe('ulica_z_notariuszem');
          expect(all(r)).toContain('Czegoś brakuje.');
        },
      },
      // Plan wciąż leży w radiu: można po niego wrócić w piątek.
      { say: 'idź do garażu 341', cmd: go('aleja_przed_341') },
      { say: 'wejdź', cmd: go('wejdz') },
      { say: 'otwórz radio', cmd: action('otworz', { object: 'stare_radio' }) },
      { say: 'weź plan', cmd: action('wez', { object: 'plan_pracowni' }) },
      ...STATION,
    ]);
    expect(state.location).toBe('stacja_lubin_kopalnia');
  });
});
