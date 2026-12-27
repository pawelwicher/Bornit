// PRZEJŚCIE GRY. Jedyne miejsce w repozytorium z pełnym rozwiązaniem.
// Nie kopiuj stąd niczego do content/ ani do promptów.
//
// Parser to atrapa: zamienia polecenia z tego pliku na komendy, tak jak zrobiłby to Bielik,
// więc test jest deterministyczny i działa bez Ollamy. Rozumienie poleceń przez prawdziwy
// model sprawdza osobno `npm run test:llm`.
import { describe, expect, it } from 'vitest';
import {
  action, createInitialState, currentHint, currentPhase, currentScene, inventory, loadWorld, revealedFacts, runTurn, sceneName, startGame, turnsSince,
  type ArgumentPort, type Command, type GameState, type ParserPort, type TurnResult,
} from '@bornit/engine';
import { readContent } from '@bornit/content';

const world = loadWorld(readContent());

interface Step {
  say: string;
  /** Komenda, którą zwróciłby parser. */
  cmd: Command;
  /** Argument przeciw rozmówcy, który rozpoznałby Bielik. */
  argument?: string;
  check?: (r: TurnResult) => void;
}

function scriptedParser(steps: Step[]): ParserPort {
  const byInput = new Map<string, Command>();
  for (const s of steps) {
    const known = byInput.get(s.say);
    if (known && JSON.stringify(known) !== JSON.stringify(s.cmd)) throw new Error(`„${s.say}” ma w scenariuszu dwie różne komendy`);
    byInput.set(s.say, s.cmd);
  }
  return {
    async parse(input) {
      const command = byInput.get(input);
      return command ? { ok: true, command } : { ok: false, reason: 'invalid', detail: `brak w scenariuszu: ${input}` };
    },
  };
}

/** Atrapa oceny argumentów: rozpoznaje tylko argumenty ze scenariusza i tylko te, o które silnik pyta. */
function scriptedJudge(steps: Step[]): ArgumentPort {
  return {
    async find(input, _prompt, candidates) {
      const id = steps.find((s) => s.say === input)?.argument;
      return { ok: true, id: candidates.some((c) => c.id === id) ? id! : null };
    },
  };
}

/**
 * scenes: jeśli podane, zbiera nazwy grafik po każdej turze (bez powtórzeń pod rząd).
 * hints: jeśli podane, zbiera przed każdym poleceniem id bieżącej podpowiedzi („-”: żadnej), też bez powtórzeń.
 * audio: jeśli podane, zbiera po kolei pojedyncze dźwięki tury („♪ modem”) i dźwięk tła po turze (bez powtórzeń pod rząd).
 */
async function play(
  steps: Step[], start: GameState = createInitialState(world), scenes?: string[], hints?: string[], audio?: string[],
): Promise<GameState> {
  const ports = { parser: scriptedParser(steps), arguments: scriptedJudge(steps) };
  let state = start;
  for (const step of steps) {
    const hint = currentHint(world, state)?.id ?? '-';
    if (hints && hints.at(-1) !== hint) hints.push(hint);
    const r = await runTurn(world, state, step.say, ports);
    expect(r.understood, step.say).toBe(true);
    step.check?.(r);
    const scene = sceneName(r.location.scene ?? '') ?? '-';
    if (scenes && scenes.at(-1) !== scene) scenes.push(scene);
    if (audio) {
      audio.push(...r.sounds.map((id) => `♪ ${id}`));
      const ambient = r.location.ambient ?? '-';
      if (audio.findLast((a) => !a.startsWith('♪')) !== ambient) audio.push(ambient);
    }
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

/** Akt I, przejście główne: z płytką modemu, przepustka schowana w latarce. */
const ACT_ONE: Step[] = [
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
];

/** Akt I bez płytki modemu, z przepustką na wierzchu. */
const ACT_ONE_NO_MODEM: Step[] = [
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
];

/** Koniec aktu I liczony raz na plik: akt II gra dalej od stanu na stacji. */
const finished = new Map<Step[], Promise<GameState>>();
function atStation(route: Step[] = ACT_ONE): Promise<GameState> {
  let end = finished.get(route);
  if (!end) finished.set(route, (end = play(route)));
  return end;
}

describe('akt I: przejście główne', () => {
  it('z płytką modemu, przepustka schowana w latarce, tajniak niczego nie znajduje', async () => {
    expect(startGame(world, createInitialState(world)).texts.map((t) => t.text))
      .toContain('Na podłodze, przy samych drzwiach, leży złożona kartka.');

    const state = await atStation(ACT_ONE);

    expect(held(state)).toEqual([
      'bornit', 'gazeta_z_numerem', 'kartka_od_k', 'kartka_ze_schowka', 'latarka', 'list_k', 'plan_pracowni',
      'plytka_modemu', 'przepustka_k', 'zetony',
    ]);
    expect(state.money).toBe(1450); // 500 na start + 3000 za interfejs − 1900 − 120 − 30
    expect(state.flags['tajniak_zapisal']).toBeUndefined();
    expect(state.flags['przepustka_w_latarce']).toBe(true);
  });

  it('bez płytki, z przepustką na wierzchu: tajniak zapisuje nazwisko, ale niczego nie zabiera', async () => {
    const state = await atStation(ACT_ONE_NO_MODEM);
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
          expect(r.texts).toEqual([expect.objectContaining({ kind: 'speech', speaker: 'henryk', voice: true })]);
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

// ---------- Akt II: noc z 4 na 5 grudnia, kopalnia ----------

const WAIT: Step = { say: 'czekaj', cmd: action('czekaj') };
const since = (s: GameState) => turnsSince(s, 'tapniecie');

/** Czeka, aż `until` zwróci prawdę (najwyżej `max` tur); zwraca wszystkie tury czekania. */
async function waitUntil(start: GameState, until: (r: TurnResult) => boolean, max = 130): Promise<TurnResult[]> {
  const parser = scriptedParser([WAIT]);
  const turns: TurnResult[] = [];
  let state = start;
  for (let i = 0; i < max; i++) {
    const r = await runTurn(world, state, WAIT.say, { parser });
    turns.push(r);
    state = r.state;
    if (until(r)) return turns;
  }
  throw new Error(`warunek nie zaszedł w ${max} turach`);
}

/** Brama: przepustka z latarki, lampa z okienka, winda. */
const GATE: Step[] = [
  {
    say: 'idź do bramy kopalni', cmd: go('brama'),
    check: (r) => {
      expect(r.location.id).toBe('brama_kopalni');
      expect(r.state.time).toBe('1987-12-04T22:20');
      expect(r.texts.at(-1)).toMatchObject({ kind: 'speech', speaker: 'straznik', text: '— A pan dokąd o tej porze? Przepustka.' });
    },
  },
  {
    say: 'pokaż strażnikowi przepustkę', cmd: action('daj', { object: 'przepustka_k', target: 'straznik' }),
    check: (r) => {
      expect(all(r)).toContain('Otwierasz klapkę latarki');
      expect(r.state.flags).toMatchObject({ przepustka_pokazana: true });
      expect(held(r.state)).toContain('przepustka_k');
    },
  },
  { say: 'weź lampę', cmd: action('wez', { object: 'lampa_gornicza' }), check: (r) => expect(held(r.state)).toContain('lampa_gornicza') },
  {
    say: 'idź do windy', cmd: go('winda'),
    check: (r) => expect(r.texts.at(-1)).toMatchObject({ speaker: 'operator_windy', text: '— Na który poziom?' }),
  },
];

/** Zjazd na poziom z planu i aparat ze stacji przy windzie. */
const LIFT: Step[] = [
  {
    say: 'na 850', cmd: action('powiedz', { value: '850' }),
    check: (r) => {
      expect(r.location.id).toBe('stacja_przy_windzie');
      expect(r.state.time).toBe('1987-12-04T22:35');
      expect(r.state.temperature).toBeNull();
    },
  },
  { say: 'weź aparat', cmd: action('wez', { object: 'aparat' }), check: (r) => expect(r.state.counters['powietrze']).toBe(15) },
];

/** Korytarz z rurami: tąpnięcie o 22:47, droga do windy zasypana, od teraz rośnie upał. */
const QUAKE: Step[] = [
  {
    say: 'idź korytarzem', cmd: go('korytarz'),
    check: (r) => {
      expect(all(r)).toContain('ziemia podskakuje pod nogami');
      expect(r.shake).toBe(true);
      expect(r.state.time).toBe('1987-12-04T22:47');
      expect(r.state.temperature).toBe(28);
      expect(r.state.heatRate).toBe(0.15);
      expect(r.hud.heat).toEqual({ celsius: 28, level: 'normal' });
      expect(r.state.checkpoint?.id).toBe('po_tapnieciu');
      expect(r.state.flags).toMatchObject({ tapniecie: true, droga_zasypana: true });
      expect(since(r.state)).toBe(1);
    },
  },
  { say: 'idź do hali', cmd: go('hala'), check: (r) => expect(r.location.id).toBe('hala_z_kolumnami') },
];

/** Najkrótsza droga przez halę: kolumna 19, kapliczka z procedurą, szyfr z tablicy przy windzie. */
const HALL: Step[] = [
  { say: 'idź do kolumny 19', cmd: go('kolumna_19'), check: (r) => expect(r.location.name).toBe('Hala, kolumna 31') },
  { say: 'idź do kapliczki', cmd: go('kapliczka') },
  {
    say: 'zajrzyj za obrazek', cmd: action('przeszukaj', { object: 'obrazek_barbary' }),
    check: (r) => expect(held(r.state)).toContain('kartka_z_procedura'),
  },
  {
    say: 'przeczytaj kartkę zza obrazka', cmd: action('przeczytaj', { object: 'kartka_z_procedura' }),
    check: (r) => expect(r.texts[0]).toMatchObject({ kind: 'quote', text: expect.stringContaining('Wyłączenie BORNIT-a.') }),
  },
  { say: 'wyjdź', cmd: go('wyjdz') },
  { say: 'idź do kolumny 44', cmd: go('kolumna_44'), check: (r) => expect(r.location.id).toBe('przed_pracownia') },
  {
    say: 'wpisz 20031963', cmd: action('wpisz', { value: '20031963' }),
    check: (r) => {
      expect(r.state.flags['pracownia_otwarta']).toBe(true);
      expect(r.state.checkpoint?.id).toBe('pracownia_otwarta');
    },
  },
  { say: 'wejdź do pracowni', cmd: go('pracownia'), check: (r) => expect(r.location.id).toBe('laboratorium') },
];

/** Laboratorium: BORNIT wita, dźwignia w rozdzielni, K. w komorze, wydruki z archiwum. */
const LAB: Step[] = [
  {
    say: 'zapytaj BORNIT-a, kim jest', cmd: action('zapytaj', { object: 'terminal' }),
    check: (r) => {
      expect(r.texts[0]).toMatchObject({ kind: 'speech', speaker: 'terminal', text: expect.stringContaining('Jestem BORNIT.') });
      expect(r.state.talk.with).toBe('terminal');
    },
  },
  {
    say: 'idź do rozdzielni', cmd: go('rozdzielnia'),
    check: (r) => {
      expect(all(r)).toContain('Zakładasz maskę aparatu');
      expect(r.state.counters['powietrze']).toBe(14);
    },
  },
  {
    say: 'pociągnij dźwignię', cmd: action('pociagnij', { object: 'dzwignia' }),
    check: (r) => expect(r.state.flags['drzwi_komory_otwarte']).toBe(true),
  },
  { say: 'wyjdź', cmd: go('wyjdz') },
  {
    say: 'wejdź do komory', cmd: go('komora'),
    check: (r) => {
      expect(r.texts.at(-1)).toMatchObject({ kind: 'speech', speaker: 'k', text: expect.stringContaining('Idę z tobą.') });
      expect(r.state.followers).toEqual(['k']);
      expect(r.state.checkpoint?.id).toBe('k_uwolniony');
    },
  },
  {
    // Prawdę K. gra pokazuje słowo w słowo: Bielik jej nie opowiada.
    say: 'zapytaj K., co tu się dzieje', cmd: action('zapytaj', { object: 'k' }),
    check: (r) => {
      expect(r.texts).toEqual([expect.objectContaining({ kind: 'speech', speaker: 'k', voice: false, text: expect.stringContaining('porównywać twarze') })]);
      expect(r.state.flags['k_powiedzial']).toBe(true);
    },
  },
  { say: 'wyjdź', cmd: go('wyjdz'), check: (r) => expect(all(r)).toContain('K. nie odstępuje cię na krok') },
  {
    say: 'idź do archiwum', cmd: go('archiwum'),
    check: (r) => {
      expect(r.location.id).toBe('archiwum_pracowni');
      expect(r.texts.some((t) => t.voice)).toBe(false);
    },
  },
  { say: 'otwórz szafę', cmd: action('otworz', { object: 'szafa_z_wydrukami' }) },
  {
    say: 'przeczytaj wydruki', cmd: action('przeczytaj', { object: 'wydruki' }),
    check: (r) => expect(r.texts[0]).toMatchObject({ kind: 'quote', text: expect.stringContaining('ZDJ. OPER. NR 14') }),
  },
  { say: 'weź wydruki', cmd: action('wez', { object: 'wydruki' }), check: (r) => expect(held(r.state)).toContain('wydruki') },
  { say: 'wyjdź', cmd: go('wyjdz') },
];

/** Decyzja pierwsza: płytka modemu w slocie, BORNIT wolny, drzwi awaryjne do drabiny. */
const FREE: Step[] = [
  { say: 'idź do gniazda', cmd: go('gniazdo') },
  {
    say: 'włóż płytkę do slotu', cmd: action('wloz', { object: 'plytka_modemu', target: 'slot_modemu' }),
    check: (r) => {
      expect(r.state.flags['bornit_wolny']).toBe(true);
      expect(r.state.heatRate).toBe(-0.2);
      expect(r.texts.map((t) => t.speaker)).toEqual([undefined, 'terminal', 'k']);
      expect(all(r)).toContain('Ja jestem wszędzie.');
      expect(held(r.state)).not.toContain('plytka_modemu');
    },
  },
  { say: 'wyjdź', cmd: go('wyjdz') },
  { say: 'wyjdź drzwiami awaryjnymi', cmd: go('drzwi_awaryjne'), check: (r) => expect(r.location.id).toBe('szyb_z_drabina') },
];

/** Drabina na górę: koniec aktu II o świcie. */
const CLIMB: Step = {
  say: 'wspinaj się po drabinie', cmd: go('gora'),
  check: (r) => {
    expect(r.location.id).toBe('nadszybie');
    expect(r.state.time).toBe('1987-12-05T04:30');
    expect(r.state.temperature).toBeNull();
    expect(r.hud.heat).toBeNull();
    expect(r.texts.at(-1)).toMatchObject({ kind: 'card', text: expect.stringContaining('Koniec aktu II') });
    expect(r.texts.some((t) => t.voice)).toBe(false);
    // K. wychodzi z przedziału raz, bez dodatkowego „K. nie odstępuje cię na krok”.
    expect(all(r)).not.toContain('K. nie odstępuje cię na krok');
    expect(all(r).split('wychodzi K.').length).toBeLessThanOrEqual(2);
  },
};

/** Akt II do nadszybia: najkrótsza droga z płytką w slocie. */
const ROUTE_FREE: Step[] = [...GATE, ...LIFT, ...QUAKE, ...HALL, ...LAB, ...FREE, CLIMB];

/** Decyzja druga: prąd odcięty w rozdzielni, zawór w gnieździe, pamięć BORNIT-a pod wodą. */
const FLOOD: Step[] = [
  { say: 'idź do rozdzielni', cmd: go('rozdzielnia') },
  {
    say: 'wyłącz zasilanie gniazda', cmd: action('wylacz', { object: 'wylacznik_gniazda' }),
    check: (r) => expect(r.state.flags['zasilanie_gniazda_odciete']).toBe(true),
  },
  { say: 'wyjdź', cmd: go('wyjdz') },
  { say: 'idź do gniazda', cmd: go('gniazdo') },
  {
    say: 'odkręć zawór', cmd: action('otworz', { object: 'zawor' }),
    check: (r) => {
      expect(r.location.id).toBe('laboratorium');
      expect(r.state.flags).toMatchObject({ gniazdo_zalane: true, pracownia_zablokowana: true });
      expect(r.state.heatRate).toBe(0.4);
      expect(r.texts).toEqual(expect.arrayContaining([expect.objectContaining({ speaker: 'terminal', text: expect.stringContaining('Zostaniesz tu ze mną.') })]));
      // K. idzie z graczem, więc widzi, co się stało.
      expect(r.texts.at(-1)).toMatchObject({ speaker: 'k', text: expect.stringContaining('Pamięć tonie.') });
    },
  },
  {
    say: 'wyjdź', cmd: go('wyjdz'),
    check: (r) => {
      expect(r.location.id).toBe('laboratorium');
      expect(all(r)).toContain('zaryglowane na głucho');
    },
  },
  { say: 'idź do rozdzielni', cmd: go('rozdzielnia') },
  {
    say: 'pociągnij dźwignię', cmd: action('pociagnij', { object: 'dzwignia' }),
    check: (r) => {
      expect(r.state.flags['pracownia_zablokowana']).toBeUndefined();
      expect(all(r)).toContain('Ręczne sterowanie');
    },
  },
  {
    say: 'wyjdź', cmd: go('wyjdz'),
    check: (r) => {
      expect(all(r)).toContain('Drzwi pracowni stoją otworem.');
      expect(all(r)).not.toContain('zatrzaśnięte');
    },
  },
  { say: 'wyjdź', cmd: go('wyjdz'), check: (r) => expect(r.location.id).toBe('przed_pracownia') },
];

/** Z pracowni przez halę do warsztatu: ładowarka odgarnia rumowisko, a drabina przy windzie jest wolna. */
const LOADER: Step[] = [
  { say: 'idź do kolumny 31', cmd: go('kolumna_31') },
  { say: 'wracaj do kolumny 19', cmd: go('kolumna_19'), check: (r) => expect(r.location.id).toBe('hala_z_kolumnami') },
  { say: 'idź do warsztatu', cmd: go('warsztat') },
  { say: 'otwórz szafkę operatora', cmd: action('otworz', { object: 'szafka_operatora' }), check: (r) => expect(held(r.state)).toContain('kluczyk') },
  { say: 'przeczytaj instrukcję', cmd: action('przeczytaj', { object: 'tabliczka_instrukcji' }) },
  {
    say: 'uruchom ładowarkę', cmd: action('wlacz', { object: 'ladowarka' }),
    check: (r) => {
      expect(r.location.id).toBe('korytarz_z_rurami');
      expect(r.state.flags['droga_zasypana']).toBeUndefined();
      expect(all(r)).toContain('Droga do stacji przy windzie jest znowu wolna.');
    },
  },
  { say: 'idź do stacji przy windzie', cmd: go('stacja_przy_windzie') },
  { say: 'idź do drabiny', cmd: go('drabina'), check: (r) => expect(r.location.id).toBe('szyb_z_drabina') },
];

/** Akt II do nadszybia: zalanie gniazda, rygle, ładowarka. */
const ROUTE_FLOOD: Step[] = [...GATE, ...LIFT, ...QUAKE, ...HALL, ...LAB, ...FLOOD, ...LOADER, CLIMB];

/** Akt II do nadszybia bez płytki i bez decyzji (start z ACT_ONE_NO_MODEM): K. zostaje w komorze. */
const ROUTE_ESCAPE: Step[] = [
  ...GATE.map((s) => (s.say === 'pokaż strażnikowi przepustkę'
    ? { ...s, check: (r: TurnResult) => expect(all(r)).toContain('Strażnik zerka na zdjęcie') }
    : s)),
  ...LIFT, ...QUAKE, ...HALL,
  { say: 'idź do gniazda', cmd: go('gniazdo') },
  {
    // Płytki nie ma w ekwipunku: parser by jej nie wskazał, a silnik i tak odmawia.
    say: 'włóż płytkę do slotu', cmd: action('wloz', { object: 'plytka_modemu', target: 'slot_modemu' }),
    check: (r) => expect(r.state.flags['bornit_wolny']).toBeUndefined(),
  },
  { say: 'wyjdź', cmd: go('wyjdz') },
  { say: 'wyjdź z pracowni', cmd: go('wyjdz') },
  ...LOADER, CLIMB,
];

describe('akt II: przejście główne', () => {
  it('najkrótsza droga: płytka w slocie, K. i wydruki na górze, w 70 turach ze 120', async () => {
    const seen: string[] = [];
    const state = await play(ROUTE_FREE.map((s) => (s === CLIMB
      ? { ...s, check: (r: TurnResult) => { CLIMB.check?.(r); expect(all(r)).toContain('Za tobą z przedziału wychodzi K.'); } }
      : s)), await atStation(), seen);
    expect(seen).toEqual([
      'brama_kopalni', 'winda', 'stacja_przy_windzie', 'korytarz_z_rurami', 'hala_z_kolumnami', 'hala_srodek', 'kapliczka',
      'hala_srodek', 'przed_pracownia', 'przed_pracownia_otwarte', 'laboratorium', 'rozdzielnia', 'rozdzielnia_dzwignia',
      'laboratorium_komora', 'zamknieta_komora', 'laboratorium_komora', 'archiwum_pracowni', 'archiwum_pracowni_otwarta',
      'archiwum_pracowni_pusta', 'laboratorium_komora', 'gniazdo', 'gniazdo_wolny', 'laboratorium_wolny', 'szyb_z_drabina',
      'nadszybie',
    ]);
    // Upał zabija po 120 turach od tąpnięcia; najkrótsza droga musi zostawić graczowi zapas.
    expect(since(state)).toBeLessThanOrEqual(70);
    expect(state.flags).toMatchObject({ zakonczenie_wolny: true, k_wyprowadzony: true, wydruki_wyniesione: true });
    expect(state.flags['zakonczenie_zatopione']).toBeUndefined();
  });

  it('zalanie gniazda: drzwi pracowni ryglują się, dźwignia je otwiera, a ładowarka odkopuje drogę do drabiny', async () => {
    const seen: string[] = [];
    const state = await play(ROUTE_FLOOD, await atStation(), seen);
    // Dźwignia w dole, wyłącznik na „0”; po zalaniu BORNIT rygluje drzwi i dźwignia wraca do góry.
    expect(seen.slice(19)).toEqual([
      'laboratorium_komora', 'rozdzielnia_dzwignia', 'rozdzielnia_dzwignia_wylaczony', 'laboratorium_komora',
      'gniazdo_bez_zasilania', 'laboratorium_zalane_komora', 'rozdzielnia_wylaczony', 'rozdzielnia_dzwignia_wylaczony',
      'laboratorium_zalane_komora', 'przed_pracownia_otwarte', 'hala_srodek', 'hala_z_kolumnami', 'warsztat',
      'korytarz_z_rurami_ladowarka', 'stacja_przy_windzie_ciemno', 'szyb_z_drabina', 'nadszybie',
    ]);
    expect(state.flags).toMatchObject({ zakonczenie_zatopione: true, k_wyprowadzony: true, wydruki_wyniesione: true });
    expect(state.flags['zakonczenie_wolny']).toBeUndefined();
  });

  it('bez płytki i bez decyzji: ucieczka sama, K. zostaje w komorze', async () => {
    const seen: string[] = [];
    const state = await play(ROUTE_ESCAPE, await atStation(ACT_ONE_NO_MODEM), seen);
    expect(seen.slice(10)).toEqual([
      'laboratorium', 'gniazdo', 'laboratorium', 'przed_pracownia_otwarte', 'hala_srodek', 'hala_z_kolumnami', 'warsztat',
      'korytarz_z_rurami_ladowarka', 'stacja_przy_windzie_ciemno', 'szyb_z_drabina', 'nadszybie',
    ]);
    expect(state.flags['zakonczenie_ucieczka']).toBe(true);
    expect(state.flags['k_wyprowadzony']).toBeUndefined();
    expect(state.npcs['k']).toBe('zamknieta_komora');
  });
});

describe('akt II: ślepe uliczki i czas', () => {
  /** Stan zaraz po tąpnięciu, w hali (z aparatem albo bez niego). */
  const inHall = async (withAparat = true) =>
    play([...GATE, ...(withAparat ? LIFT : LIFT.slice(0, 1)), ...QUAKE], await atStation());

  it('brama i winda: bez przepustki i lampy ani kroku, zły poziom, numer słownie', async () => {
    const state = await play([
      { say: 'idź do bramy kopalni', cmd: go('brama') },
      {
        say: 'idź do windy', cmd: go('winda'),
        check: (r) => {
          expect(r.location.id).toBe('brama_kopalni');
          expect(all(r)).toContain('Bez przepustki i bez lampy');
        },
      },
      { say: 'weź lampę', cmd: action('wez', { object: 'lampa_gornicza' }), check: (r) => expect(all(r)).toContain('Najpierw przepustka u strażnika.') },
      {
        say: 'pokaż strażnikowi kartkę', cmd: action('daj', { object: 'kartka_od_k', target: 'straznik' }),
        check: (r) => expect(all(r)).toContain('Przepustkę mi pokaż.'),
      },
      { say: 'pokaż strażnikowi przepustkę', cmd: action('daj', { object: 'przepustka_k', target: 'straznik' }) },
      {
        say: 'pokaż mu jeszcze raz przepustkę', cmd: action('daj', { object: 'przepustka_k', target: 'straznik' }),
        check: (r) => expect(all(r)).toBe('— Widziałem już, widziałem. Idź pan.'),
      },
      { say: 'wejdź do windy', cmd: go('winda'), check: (r) => expect(r.location.id).toBe('brama_kopalni') },
      { say: 'weź lampę', cmd: action('wez', { object: 'lampa_gornicza' }) },
      { say: 'idź do windy', cmd: go('winda') },
      {
        say: 'na 600', cmd: action('powiedz', { value: '600' }),
        check: (r) => {
          expect(r.location.id).toBe('winda');
          expect(all(r)).toContain('mnie interesuje tylko numer poziomu');
        },
      },
      {
        say: 'na osiemset pięćdziesiąt', cmd: action('powiedz', { value: 'osiemset pięćdziesiąt' }),
        check: (r) => expect(r.location.id).toBe('stacja_przy_windzie'),
      },
    ], await atStation());
    expect(state.flags['zjechal']).toBe(true);
  });

  it('prawdziwy dyspozytor przed tąpnięciem pyta o numer przepustki; głos po tąpnięciu numeru nie chce', async () => {
    const state = await play([
      ...GATE, ...LIFT,
      {
        say: 'idź po drabinie', cmd: go('drabina'),
        check: (r) => {
          expect(r.location.id).toBe('stacja_przy_windzie');
          expect(all(r)).toContain('Krata jest zamknięta');
        },
      },
      {
        say: 'zadzwoń do dyspozytora', cmd: action('zadzwon'),
        check: (r) => {
          expect(r.texts).toEqual([expect.objectContaining({ speaker: 'dyspozytor', text: '— Dyspozytor. Numer przepustki?' })]);
          expect(r.state.npcs['dyspozytor']).toBe('stacja_przy_windzie');
        },
      },
      {
        say: 'zero czterysta siedemnaście', cmd: action('powiedz', { value: 'zero czterysta siedemnaście' }),
        check: (r) => {
          expect(all(r)).toContain('To przepustka z Pracowni siódmej.');
          expect(all(r)).toContain('Dyspozytor odłożył słuchawkę.');
          expect(r.state.talk.with).toBeNull();
          expect(r.state.npcs['dyspozytor']).toBeNull();
        },
      },
      ...QUAKE,
      { say: 'idź do kolumny 19', cmd: go('kolumna_19') },
      {
        say: 'zadzwoń z telefonu w hali', cmd: action('zadzwon'),
        check: (r) => {
          expect(r.texts).toEqual([expect.objectContaining({ speaker: 'glos_dyspozytora', text: expect.stringContaining('Idź do Pracowni nr 7') })]);
          expect(r.state.flags['glos_dzwonil']).toBe(true);
        },
      },
      {
        say: 'mój numer to 0417', cmd: action('powiedz', { value: '0417' }),
        check: (r) => expect(all(r)).toBe('— Nie trzeba numeru. Wiem, kto mówi.'),
      },
      { say: 'odłóż słuchawkę', cmd: action('odloz', { object: 'telefon_w_hali' }), check: (r) => expect(r.state.talk.with).toBeNull() },
    ], await atStation());
    expect(state.npcs['glos_dyspozytora']).toBeNull();
  });

  it('telefon w hali dzwoni po 30 turach od tąpnięcia i milknie po 40; odebrany odsyła do pracowni', async () => {
    const hall = await inHall();
    const ring = await waitUntil(hall, (r) => r.state.flags['telefon_dzwoni'] === true);
    expect(since(ring.at(-1)!.state)).toBe(30);
    expect(all(ring.at(-1)!)).toContain('Gdzieś w głębi kopalni dzwoni telefon.');

    const answered = await play([
      { say: 'idź do kolumny 19', cmd: go('kolumna_19'), check: (r) => expect(all(r)).toContain('Na kolumnie dzwoni telefon') },
      {
        say: 'odbierz telefon', cmd: action('odbierz'),
        check: (r) => {
          expect(r.texts[0]).toMatchObject({ speaker: 'glos_dyspozytora', text: expect.stringContaining('Szyfr do drzwi to data z tablicy przy windzie.') });
          expect(r.state.flags['telefon_dzwoni']).toBeUndefined();
        },
      },
    ], ring.at(-1)!.state);
    expect(answered.flags['glos_dzwonil']).toBe(true);

    const quiet = await waitUntil(ring.at(-1)!.state, (r) => r.state.flags['telefon_dzwoni'] === undefined);
    expect(since(quiet.at(-1)!.state)).toBe(40);
    expect(all(quiet.at(-1)!)).toContain('Daleki telefon milknie.');
  });

  it('po decyzji słuchawka nie odsyła już do pracowni', async () => {
    const free = await play([...GATE, ...LIFT, ...QUAKE, ...HALL, ...LAB, ...FREE.slice(0, 3)], await atStation());
    await play([
      { say: 'wyjdź', cmd: go('wyjdz') },
      { say: 'idź do kolumny 31', cmd: go('kolumna_31') },
      {
        say: 'zadzwoń z telefonu w hali', cmd: action('zadzwon'),
        check: (r) => expect(r.texts[0]).toMatchObject({ speaker: 'glos_dyspozytora', text: expect.stringContaining('Drabina jest wolna.') }),
      },
    ], free);
    const flooded = await play([...GATE, ...LIFT, ...QUAKE, ...HALL, ...LAB, ...FLOOD], await atStation());
    await play([
      { say: 'idź do kolumny 31', cmd: go('kolumna_31') },
      { say: 'zadzwoń z telefonu w hali', cmd: action('zadzwon'), check: (r) => expect(all(r)).toBe('W słuchawce głucho. Nie ma nawet sygnału.') },
    ], flooded);
  });

  it('zły szyfr, dym bez aparatu, a droga do windy przez ładowarkę: bez kluczyka, bez instrukcji, w końcu z nimi', async () => {
    const state = await play([
      {
        say: 'wracaj do windy', cmd: go('korytarz'),
        check: (r) => expect(r.location.id).toBe('korytarz_z_rurami'),
      },
      {
        say: 'idź do stacji przy windzie', cmd: go('stacja_przy_windzie'),
        check: (r) => expect(all(r)).toContain('Tędy nie przejdziesz.'),
      },
      { say: 'odgarnij rumowisko', cmd: action('przeszukaj', { object: 'rumowisko' }), check: (r) => expect(r.state.flags['droga_zasypana']).toBe(true) },
      { say: 'idź do hali', cmd: go('hala') },
      { say: 'idź do kolumny 19', cmd: go('kolumna_19') },
      { say: 'idź do kolumny 44', cmd: go('kolumna_44') },
      {
        say: 'wpisz 1234', cmd: action('wpisz', { value: '1234' }),
        check: (r) => {
          expect(all(r)).toContain('Zamek ani drgnie.');
          expect(r.state.flags['pracownia_otwarta']).toBeUndefined();
        },
      },
      {
        say: 'idź do pracowni', cmd: go('pracownia'),
        check: (r) => expect(r.location.id).toBe('przed_pracownia'),
      },
      { say: 'wpisz 20 marca 1963', cmd: action('wpisz', { value: '20 marca 1963' }), check: (r) => expect(r.state.flags['pracownia_otwarta']).toBe(true) },
      { say: 'wejdź do pracowni', cmd: go('pracownia') },
      {
        say: 'idź do rozdzielni', cmd: go('rozdzielnia'),
        check: (r) => {
          expect(r.location.id).toBe('laboratorium');
          expect(all(r)).toContain('Bez działającego aparatu do oddychania');
        },
      },
      { say: 'wyjdź', cmd: go('wyjdz') },
      { say: 'idź do kolumny 31', cmd: go('kolumna_31') },
      { say: 'wracaj do kolumny 19', cmd: go('kolumna_19') },
      { say: 'idź do warsztatu', cmd: go('warsztat') },
      { say: 'uruchom ładowarkę', cmd: action('wlacz', { object: 'ladowarka' }), check: (r) => expect(all(r)).toContain('nie ma kluczyka') },
      { say: 'otwórz szafkę operatora', cmd: action('otworz', { object: 'szafka_operatora' }) },
      {
        say: 'zapal ładowarkę', cmd: action('wlacz', { object: 'ladowarka' }),
        check: (r) => {
          expect(all(r)).toContain('Coś robisz nie tak.');
          expect(r.location.id).toBe('warsztat');
        },
      },
      { say: 'przeczytaj instrukcję', cmd: action('przeczytaj', { object: 'tabliczka_instrukcji' }) },
      { say: 'włóż kluczyk do stacyjki', cmd: action('wloz', { object: 'kluczyk' }), check: (r) => expect(r.location.id).toBe('korytarz_z_rurami') },
      { say: 'idź do stacji przy windzie', cmd: go('stacja_przy_windzie') },
      { say: 'otwórz szafkę z aparatami', cmd: action('otworz', { object: 'szafka_z_aparatami' }), check: (r) => expect(r.state.counters['powietrze']).toBe(15) },
    ], await inHall(false));
    expect(held(state)).toContain('aparat');
    expect(held(state)).not.toContain('kluczyk');
  });

  it('powietrze w aparacie się kończy: dym wypycha do laboratorium, świeży aparat jest w szafce przy windzie', async () => {
    const lab = await play([...GATE, ...LIFT, ...QUAKE, ...HALL, { say: 'idź do rozdzielni', cmd: go('rozdzielnia') }], await atStation());
    expect(lab.counters['powietrze']).toBe(14);
    const smoke = await waitUntil(lab, (r) => r.location.id === 'laboratorium');
    expect(smoke.map((r) => r.state.counters['powietrze'])).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(all(smoke[10]!)).toContain('Powietrza zostało na kilka minut.');
    expect(all(smoke.at(-1)!)).toContain('Pochłaniacz się wyczerpał.');

    const state = await play([
      { say: 'idź do rozdzielni', cmd: go('rozdzielnia'), check: (r) => expect(r.location.id).toBe('laboratorium') },
      { say: 'obejrzyj aparat', cmd: action('zbadaj', { object: 'aparat' }), check: (r) => expect(all(r)).toContain('wyczerpanym pochłaniaczem') },
      { say: 'wyjdź', cmd: go('wyjdz') },
      ...LOADER.slice(0, 6),
      { say: 'idź do stacji przy windzie', cmd: go('stacja_przy_windzie') },
      {
        say: 'weź nowy aparat', cmd: action('wez', { object: 'aparat' }),
        check: (r) => {
          expect(all(r)).toContain('świeży');
          expect(r.state.counters['powietrze']).toBe(15);
        },
      },
    ], smoke.at(-1)!.state);
    expect(held(state)).toContain('aparat');
  });

  it('po zalaniu gniazda gra nie mówi, że prąd płynie', async () => {
    const start = createInitialState(world);
    start.location = 'rozdzielnia';
    start.flags = { ...start.flags, tapniecie: true, zasilanie_gniazda_odciete: true, gniazdo_zalane: true };
    await play([
      {
        say: 'włącz zasilanie gniazda', cmd: action('wlacz', { object: 'wylacznik_gniazda' }),
        check: (r) => {
          expect(all(r)).toContain('Gniazdo stoi pod wodą');
          expect(all(r)).not.toContain('prąd płynie');
          expect(r.state.flags['zasilanie_gniazda_odciete']).toBe(true);
        },
      },
    ], start);
  });

  it('zawór bez odcięcia prądu nie puszcza, a płytka bez prądu nie wchodzi', async () => {
    const state = await play([
      ...GATE, ...LIFT, ...QUAKE, ...HALL,
      { say: 'idź do gniazda', cmd: go('gniazdo') },
      {
        say: 'odkręć zawór', cmd: action('otworz', { object: 'zawor' }),
        check: (r) => {
          expect(r.texts.at(-1)).toMatchObject({ speaker: 'terminal', text: 'Nie rób tego.' });
          expect(r.state.flags['gniazdo_zalane']).toBeUndefined();
        },
      },
      { say: 'wyjdź', cmd: go('wyjdz') },
      { say: 'idź do rozdzielni', cmd: go('rozdzielnia') },
      { say: 'wyłącz zasilanie gniazda', cmd: action('wylacz', { object: 'wylacznik_gniazda' }) },
      { say: 'wyjdź', cmd: go('wyjdz') },
      { say: 'idź do gniazda', cmd: go('gniazdo') },
      {
        say: 'włóż płytkę do slotu', cmd: action('wloz', { object: 'plytka_modemu', target: 'slot_modemu' }),
        check: (r) => {
          expect(all(r)).toContain('Bez zasilania gniazda płytka nic nie zrobi.');
          expect(r.state.flags['bornit_wolny']).toBeUndefined();
          expect(held(r.state)).toContain('plytka_modemu');
        },
      },
    ], await atStation());
    expect(state.flags['zasilanie_gniazda_odciete']).toBe(true);
  });

  it('BORNIT kłamie o pukaniu i o K., dopóki K. siedzi w komorze, potem mówi szczerze', async () => {
    const state = await play([
      ...GATE, ...LIFT, ...QUAKE, ...HALL,
      { say: 'zapukaj w ścianę', cmd: action('zapukaj'), check: (r) => expect(all(r)).toContain('Ktoś tam jest.') },
      {
        say: 'zapytaj BORNIT-a o pukanie', cmd: action('zapytaj', { object: 'terminal', topic: 'pukanie' }),
        check: (r) => expect(all(r)).toBe('To rury. Po wstrząsie pracują. Nie zwracaj na nie uwagi.'),
      },
      {
        say: 'zapytaj BORNIT-a o K.', cmd: action('zapytaj', { object: 'terminal', topic: 'k' }),
        check: (r) => expect(all(r)).toContain('Wyjechał tydzień temu.'),
      },
      {
        say: 'wejdź do komory', cmd: go('komora'),
        check: (r) => expect(all(r)).toContain('Nie mają klamki ani zamka.'),
      },
      ...LAB.slice(1, 5),
      { say: 'wyjdź', cmd: go('wyjdz') },
      {
        say: 'zapytaj BORNIT-a, kim jest', cmd: action('zapytaj', { object: 'terminal' }),
        check: (r) => expect(all(r)).toContain('porozmawiajmy szczerze'),
      },
      {
        say: 'zapytaj BORNIT-a o K.', cmd: action('zapytaj', { object: 'terminal', topic: 'k' }),
        check: (r) => expect(all(r)).toContain('Tak, zamknąłem go.'),
      },
      {
        say: 'zapytaj BORNIT-a o pukanie', cmd: action('zapytaj', { object: 'terminal', topic: 'pukanie' }),
        check: (r) => expect(all(r)).toContain('Już wiesz, kto pukał.'),
      },
    ], await atStation());
    expect(state.flags['k_uwolniony']).toBe(true);
  });

  it('dwa argumenty w rozmowie zdejmują BORNIT-owi maskę, a gra kończy się tak samo', async () => {
    const say = action('zapytaj', { object: 'terminal' });
    const caught = await play([
      ...GATE, ...LIFT, ...QUAKE, ...HALL,
      // Bez powitania BORNIT jeszcze nie skłamał, więc pierwsze słowa się nie liczą.
      { say: 'rury nie odpukują', cmd: say, argument: 'pukanie', check: (r) => expect(all(r)).toContain('Jestem BORNIT.') },
      // Gracz jeszcze nie pukał, więc nie ma podstaw.
      { say: 'ktoś odpukuje zza ściany', cmd: say, argument: 'pukanie', check: (r) => expect(r.texts[0]?.voice).toBe(true) },
      { say: 'zapukaj w ścianę', cmd: action('zapukaj') },
      {
        say: 'pukałem i ktoś odpukał', cmd: action('zapytaj', { object: 'terminal', topic: 'pukanie' }), argument: 'pukanie',
        check: (r) => {
          expect(r.texts).toEqual([expect.objectContaining({ key: 't.terminal.wykret_pukanie', voice: false, speaker: 'terminal' })]);
          expect(r.state.flags['maska_opadla']).toBeUndefined();
        },
      },
      { say: 'to samo jeszcze raz: ktoś odpukał', cmd: say, argument: 'pukanie', check: (r) => expect(r.state.flags['maska_opadla']).toBeUndefined() },
      {
        say: 'K. napisał, że nie wrócił', cmd: action('powiedz', { object: 'terminal', topic: 'k' }), argument: 'list_k',
        check: (r) => {
          expect(r.texts.map((t) => t.key)).toEqual(['t.terminal.przyznaje']);
          expect(r.state.flags).toMatchObject({ maska_opadla: true, bornit_przylapany: true });
          expect(currentPhase(world, r.state, 'terminal')?.id).toBe('przylapany');
        },
      },
      {
        // Przyłapany nie wraca do kłamstwa „Wyjechał tydzień temu”.
        say: 'to gdzie jest K.?', cmd: action('zapytaj', { object: 'terminal', topic: 'k' }),
        check: (r) => {
          expect(r.texts[0]?.voice).toBe(true);
          const facts = revealedFacts(world, r.state, 'terminal').map((f) => f.id);
          expect(facts).toContain('telefony_przylapany');
          expect(facts).not.toContain('k');
          expect(facts).not.toContain('pukanie');
        },
      },
      ...LAB.slice(1, 5),
    ], await atStation());
    // Po uwolnieniu K. BORNIT mówi już wszystko, niezależnie od drogi.
    expect(currentPhase(world, caught, 'terminal')?.id).toBe('otwarta_gra');
    const end = await play([...LAB.slice(5), ...FREE, CLIMB], caught);
    expect(end.flags).toMatchObject({ zakonczenie_wolny: true, k_wyprowadzony: true, wydruki_wyniesione: true });
  });

  it('woda po 60 turach zalewa dolne przejście koło kolumny 19, zostaje droga górą', async () => {
    const hall = await inHall();
    const water = await waitUntil(hall, (r) => r.state.flags['woda_w_hali'] === true);
    expect(since(water.at(-1)!.state)).toBe(60);
    expect(water.some((r) => all(r).includes('szumi woda'))).toBe(true);
    const state = await play([
      {
        say: 'idź do kolumny 19', cmd: go('kolumna_19'),
        check: (r) => {
          expect(r.location.id).toBe('hala_z_kolumnami');
          expect(r.location.scene).toBe('scenes/hala_z_kolumnami_woda.png');
          expect(all(r)).toContain('Zostaje droga górą.');
        },
      },
      { say: 'idź do kolumny 27', cmd: go('kolumna_27'), check: (r) => expect(r.location.id).toBe('hala_gorna') },
      { say: 'idź do kolumny 40', cmd: go('kolumna_40'), check: (r) => expect(r.location.id).toBe('hala_slepa') },
      { say: 'wracaj do kolumny 27', cmd: go('kolumna_27') },
      {
        say: 'idź do kolumny 35', cmd: go('kolumna_35'),
        check: (r) => expect(r.location).toMatchObject({ id: 'hala_srodek', scene: 'scenes/hala_srodek_woda.png' }),
      },
      {
        say: 'wracaj do kolumny 19', cmd: go('kolumna_19'),
        check: (r) => expect(r.location.id).toBe('hala_srodek'),
      },
    ], water.at(-1)!.state);
    expect(state.flags['woda_w_hali']).toBe(true);
  });

  it('drugi wstrząs po 80 turach: ładowarka pod gruzem, ale pęknięcie prowadzi do drabiny', async () => {
    const cleared = await play([
      { say: 'idź do warsztatu', cmd: go('warsztat') },
      ...LOADER.slice(3, 6),
    ], await inHall());
    const shake = await waitUntil(cleared, (r) => r.state.flags['wstrzas_2'] === true);
    expect(since(shake.at(-1)!.state)).toBe(80);
    expect(shake.at(-1)!.shake).toBe(true);
    expect(shake.slice(0, -1).some((r) => r.shake)).toBe(false);
    expect(shake.at(-1)!.state.flags).toMatchObject({ pekniecie_otwarte: true, droga_zasypana: true, ladowarka_zasypana: true });
    expect(shake.at(-1)!.state.items['ladowarka']).toBeNull();

    const state = await play([
      {
        say: 'idź do stacji przy windzie', cmd: go('stacja_przy_windzie'),
        check: (r) => {
          expect(r.location.id).toBe('korytarz_z_rurami');
          expect(all(r)).toContain('Tędy nie przejdziesz.');
        },
      },
      {
        say: 'rozejrzyj się', cmd: action('patrz'),
        check: (r) => {
          expect(all(r)).toContain('Spod skał wystaje łyżka ładowarki.');
          expect(r.location.scene).toBe('scenes/korytarz_z_rurami_zasypana_ladowarka.png');
        },
      },
      { say: 'idź do hali', cmd: go('hala') },
      { say: 'wracaj na górną część hali', cmd: go('kolumna_27') },
      { say: 'idź do kolumny 35', cmd: go('kolumna_35') },
      { say: 'rozejrzyj się w hali', cmd: action('patrz'), check: (r) => expect(r.location.scene).toBe('scenes/hala_srodek_pekniecie.png') },
      { say: 'przejdź przez pęknięcie', cmd: go('pekniecie'), check: (r) => expect(r.location.id).toBe('szyb_z_drabina') },
      CLIMB,
    ], shake.at(-1)!.state);
    expect(state.flags['zakonczenie_ucieczka']).toBe(true);
  });

  it('odgłosy kopalni nie dochodzą na powierzchnię, choćby gracz długo tam czekał', async () => {
    const s = createInitialState(world);
    s.location = 'nadszybie';
    s.turn = 100;
    s.marks['tapniecie'] = 40;
    for (const f of ['akt_2', 'tapniecie', 'na_powierzchni']) s.flags[f] = true;
    let state = s;
    for (let i = 0; i < 60; i++) {
      const r = await runTurn(world, state, 'czekaj', { parser: scriptedParser([{ say: 'czekaj', cmd: action('czekaj') }]) });
      expect(all(r)).not.toMatch(/hali|bulgot|Ziemia znowu|telefon/);
      expect(r.shake).toBe(false);
      state = r.state;
    }
  });

  it('upał: ostrzeżenia przy 38, 43 i 45°C, przy 46°C omdlenie i powrót do ostatniego zapisu', async () => {
    const hall = await inHall();
    const turns = await waitUntil(hall, (r) => r.texts.some((t) => t.kind === 'card'));
    const at = (c: number) => turns.find((r) => (r.state.temperature ?? 0) >= c)!;
    expect(all(at(38))).toContain('Pot zalewa ci oczy');
    expect(at(38).hud.heat).toEqual({ celsius: 38, level: 'warm' });
    expect(all(at(43))).toContain('Głowa pęka');
    expect(at(43).hud.heat).toEqual({ celsius: 43, level: 'hot' });
    expect(all(at(45))).toContain('Nogi się pod tobą uginają.');

    // 120 tur po tąpnięciu: 28°C + 120 × 0,15 = 46°C.
    const faint = turns.at(-1)!;
    expect(since(turns.at(-2)!.state)).toBe(120);
    expect(faint.texts).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'card', text: expect.stringContaining('Mdlejesz.') })]));
    expect(faint.location.id).toBe('korytarz_z_rurami');
    expect(faint.state.temperature).toBe(28);
    expect(since(faint.state)).toBe(1);
    expect(faint.state.flags['woda_w_hali']).toBeUndefined();

    // Po powrocie ostrzeżenia przychodzą znowu.
    const again = await waitUntil(faint.state, (r) => (r.state.temperature ?? 0) >= 38);
    expect(all(again.at(-1)!)).toContain('Pot zalewa ci oczy');
  });
});

describe('akt II: grafiki, do których główne przejścia nie dochodzą', () => {
  const at = (location: string, flags: string[], change: (s: GameState) => void = () => {}) => {
    const s = createInitialState(world);
    s.location = location;
    for (const f of flags) s.flags[f] = true;
    change(s);
    return sceneName(currentScene(world, s) ?? '');
  };

  it('warsztat bez ładowarki, zalane laboratorium przy zamkniętej komorze, korytarz przed odgarnięciem', () => {
    expect(at('warsztat', [])).toBe('warsztat');
    expect(at('warsztat', ['rumowisko_odgarniete'], (s) => { s.items['ladowarka'] = 'korytarz_z_rurami'; })).toBe('warsztat_pusty');
    expect(at('laboratorium', ['gniazdo_zalane', 'pracownia_zablokowana'])).toBe('laboratorium_zalane');
    expect(at('korytarz_z_rurami', ['tapniecie', 'droga_zasypana'])).toBe('korytarz_z_rurami');
    // Ładowarka odgarnęła rumowisko już po drugim wstrząsie: stoi w korytarzu, nie pod gruzem.
    expect(at('korytarz_z_rurami', ['wstrzas_2', 'rumowisko_odgarniete'], (s) => { s.items['ladowarka'] = 'korytarz_z_rurami'; }))
      .toBe('korytarz_z_rurami_ladowarka');
  });
});

// ---------- Epilog: rynek o świcie, sobota 5 grudnia ----------

const TO_TOWN: Step = {
  say: 'idź do miasta', cmd: go('miasto'),
  check: (r) => {
    expect(r.location.id).toBe('rynek_swit');
    expect(r.state.time).toBe('1987-12-05T07:20');
    expect(r.texts.some((t) => t.voice)).toBe(false);
    expect(r.ended).toBeNull();
  },
};
const town = (check: (r: TurnResult) => void): Step => ({ ...TO_TOWN, check: (r) => { TO_TOWN.check?.(r); check(r); } });
const titles = (r: TurnResult) => r.texts.filter((t) => t.kind === 'card').map((t) => t.text.split('\n')[0]);
const DEDICATION = 'Pamięci ofiar zbrodni lubińskiej';

/** Po końcu gry każde polecenie dostaje ten sam komunikat, a parser już nie pracuje. */
async function afterEnd(state: GameState): Promise<string> {
  return all(await runTurn(world, state, 'rozejrzyj się', { parser: scriptedParser([]) }));
}

describe('epilog: rynek o świcie', () => {
  it('wolny BORNIT: K. idzie do miasta, telefon w budce dzwoni, po odebraniu plansza i dedykacja', async () => {
    const end = await play([
      town((r) => {
        expect(all(r)).toContain('Długo siedzicie z K. na betonie');
        expect(all(r)).not.toContain('skórzanej kurtce');
        expect(all(r)).toContain('a telefon dzwoni');
        expect(all(r)).toContain('Mruży oczy w szarym świetle');
        expect(r.location.scene).toBe('scenes/rynek_swit_wolny_k.png');
      }),
      {
        say: 'odbierz telefon', cmd: action('odbierz', { object: 'budka_o_swicie' }),
        check: (r) => {
          expect(all(r)).toContain('Słychać tylko pisk');
          expect(titles(r)).toEqual(['Wolny BORNIT', DEDICATION]);
          expect(r.texts.at(-1)?.kind).toBe('card');
          expect(r.ended).toBe('zakonczenie_wolny');
        },
      },
    ], await play(ROUTE_FREE, await atStation()));
    expect(await afterEnd(end)).toBe('Ta gra się skończyła.');
  });

  it('zatopione gniazdo: śnieg, K. bierze wydruki i chowa je pod kurtkę', async () => {
    await play([
      town((r) => {
        expect(all(r)).toContain('Pada śnieg');
        expect(r.location.scene).toBe('scenes/rynek_swit_zatopione_k.png');
      }),
      {
        say: 'daj wydruki K.', cmd: action('daj', { object: 'wydruki', target: 'k' }),
        check: (r) => {
          expect(r.texts[0]).toMatchObject({ kind: 'speech', speaker: 'k', voice: false, text: expect.stringContaining('Jeszcze nie teraz.') });
          expect(r.state.items['wydruki']).toBeNull();
          expect(titles(r)).toEqual(['Zatopione gniazdo', DEDICATION]);
          expect(r.ended).toBe('zakonczenie_zatopione');
        },
      },
    ], await play(ROUTE_FLOOD, await atStation()));
  });

  it('czekanie kończy epilog od razu, a K. sam chowa wydruki', async () => {
    await play([
      TO_TOWN,
      {
        say: 'czekaj', cmd: action('czekaj'),
        check: (r) => {
          expect(all(r)).toContain('Jeszcze nie teraz.');
          expect(all(r)).toContain('Śnieg sypie dalej.');
          expect(r.ended).toBe('zakonczenie_zatopione');
        },
      },
    ], await play(ROUTE_FLOOD, await atStation()));
  });

  it('ucieczka bez K.: tajniak patrzy z peronu, a po trzecim poleceniu gra się kończy', async () => {
    await play([
      town((r) => {
        expect(all(r)).toContain('Długo siedzisz na betonie');
        expect(all(r)).toContain('Na peronie stoi mężczyzna w skórzanej kurtce');
        expect(all(r)).toContain('Wszystko wygląda tak samo jak wczoraj.');
        expect(r.location.scene).toBe('scenes/rynek_swit_ucieczka.png');
      }),
      { say: 'rozejrzyj się', cmd: action('patrz'), check: (r) => expect(r.ended).toBeNull() },
      {
        say: 'wejdź do budki', cmd: action('idz', { object: 'budka_o_swicie' }),
        check: (r) => {
          expect(all(r)).toBe('Wchodzisz do budki i podnosisz słuchawkę. W słuchawce tylko sygnał. Nie masz już do kogo dzwonić.');
          expect(r.ended).toBeNull();
        },
      },
      {
        say: 'zbadaj budkę', cmd: action('zbadaj', { object: 'budka_o_swicie' }),
        check: (r) => {
          expect(all(r)).toContain('Miasto budzi się');
          expect(titles(r)).toEqual(['Ucieczka', DEDICATION]);
          expect(r.ended).toBe('zakonczenie_ucieczka');
        },
      },
    ], await play(ROUTE_ESCAPE, await atStation(ACT_ONE_NO_MODEM)));
  });

  it('grafika zależy od zakończenia i od tego, czy K. wyszedł z graczem', () => {
    const at = (flags: string[]) => {
      const s = createInitialState(world);
      s.location = 'rynek_swit';
      for (const f of flags) s.flags[f] = true;
      return sceneName(currentScene(world, s) ?? '');
    };
    expect(at(['zakonczenie_wolny'])).toBe('rynek_swit_wolny');
    expect(at(['zakonczenie_zatopione'])).toBe('rynek_swit_zatopione');
    expect(at(['zakonczenie_ucieczka', 'k_wyprowadzony'])).toBe('rynek_swit_ucieczka_k');
  });
});

// ---------- Podpowiedzi: w każdej chwili przejścia jest pomoc do bieżącej zagadki ----------

describe('podpowiedzi w przejściu', () => {
  it('przejście główne: przed każdym poleceniem jest podpowiedź, a po końcu gry już żadnej', async () => {
    const trail: string[] = [];
    const station = await play(ACT_ONE, createInitialState(world), undefined, trail);
    const top = await play(ROUTE_FREE, station, undefined, trail);
    const end = await play([TO_TOWN, { say: 'odbierz', cmd: action('odbierz') }], top, undefined, trail);
    // Przy giełdzie, mostku i drzwiach pracowni pomoc dotyczy miejsca, a gdzie indziej następnego kroku.
    expect(trail).toEqual([
      'kartka', 'henryk', 'garaz_341', 'gielda', 'gielda_tajniak', 'gielda_kamien', 'gazeta', 'telefon', 'budka', 'schowek',
      'kartka_ze_schowka', 'sen', 'mostek', 'sen', 'notariusz', 'stacja',
      'brama', 'winda', 'korytarz', 'droga_do_pracowni', 'drzwi_pracowni', 'k', 'decyzja', 'wyjscie_wolny',
      'nadszybie', 'epilog_telefon',
    ]);
    expect(currentHint(world, end)).toBeNull();
  });

  it('zalanie gniazda i ucieczka bez K.', async () => {
    const flood: string[] = [];
    await play([...ROUTE_FLOOD, TO_TOWN], await atStation(), undefined, flood);
    const escape: string[] = [];
    await play([...ROUTE_ESCAPE, TO_TOWN], await atStation(ACT_ONE_NO_MODEM), undefined, escape);
    expect(flood).toEqual([
      'brama', 'winda', 'korytarz', 'droga_do_pracowni', 'drzwi_pracowni', 'k', 'decyzja', 'rygle', 'wyjscie_zatopione',
      'warsztat', 'wyjscie_zatopione', 'nadszybie',
    ]);
    // Bez uwolnienia K. podpowiedź prowadzi do komory aż do wyjścia na górę.
    expect(escape).toEqual(['brama', 'winda', 'korytarz', 'droga_do_pracowni', 'drzwi_pracowni', 'k', 'warsztat', 'k', 'nadszybie']);
  });
});

// ---------- Dźwięk: tło idzie za miejscem, porą i stanem, a pojedyncze dźwięki za tekstami ----------

describe('dźwięk w przejściu', () => {
  it('przejście główne: od garażu do telefonu w budce o świcie', async () => {
    const audio: string[] = [];
    const station = await play(ACT_ONE, createInitialState(world), undefined, undefined, audio);
    const top = await play(ROUTE_FREE, station, undefined, undefined, audio);
    await play([TO_TOWN, { say: 'odbierz', cmd: action('odbierz') }], top, undefined, undefined, audio);
    // Telefon w budce dzwoni dopiero po wybieraniu numeru i pisku modemu; po tąpnięciu wentylacja cichnie.
    expect(audio).toEqual([
      'garaz', 'miasto_dzien', 'garaz', 'miasto_dzien', 'gielda', 'miasto_wieczor', 'budka', '♪ wybieranie', '♪ modem',
      'budka_dzwoni', 'budka', 'miasto_wieczor', 'rzeka_wieczor', 'miasto_wieczor', 'garaz', 'miasto_dzien', 'biuro',
      'miasto_dzien', 'stacja',
      'winda', '♪ winda', 'kopalnia', '♪ wstrzas', 'kopalnia_cisza', '♪ zamek', 'pracownia_za_drzwiami', 'pracownia',
      '♪ dzwignia', 'kopalnia_cisza', 'pracownia', '♪ bornit', 'pracownia_wolny', 'szyb', 'stacja',
      'swit_dzwoni', '♪ modem',
    ]);
  });

  it('zalanie gniazda i ucieczka bez K.', async () => {
    const flood: string[] = [];
    await play([...ROUTE_FLOOD, TO_TOWN], await atStation(), undefined, undefined, flood);
    const escape: string[] = [];
    await play([...ROUTE_ESCAPE, TO_TOWN], await atStation(ACT_ONE_NO_MODEM), undefined, undefined, escape);
    expect(flood.slice(10)).toEqual([
      'kopalnia_cisza', 'pracownia', '♪ wylacznik', 'kopalnia_cisza', '♪ woda', 'pracownia_zalana', '♪ dzwignia_iskry',
      'pracownia_za_drzwiami', 'kopalnia_cisza', '♪ silnik', 'szyb', 'stacja', 'swit_snieg',
    ]);
    expect(escape.slice(6)).toEqual([
      '♪ zamek', 'pracownia_za_drzwiami', 'pracownia', 'pracownia_za_drzwiami', 'kopalnia_cisza', '♪ silnik', 'szyb', 'stacja',
      'swit_kolejka',
    ]);
  });
});
