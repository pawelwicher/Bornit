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
import { readContent } from '../tools/lib/read-content.ts';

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

async function play(steps: Step[]): Promise<GameState> {
  const parser = scriptedParser(steps);
  let state = createInitialState(world);
  for (const step of steps) {
    const r = await runTurn(world, state, step.say, { parser });
    step.check?.(r);
    state = r.state;
  }
  return state;
}

const all = (r: TurnResult) => r.texts.map((t) => t.text).join(' ');

describe('akt I, sobota rano: od garażu 117 do planu pracowni', () => {
  it('przejście główne', async () => {
    expect(startGame(world, createInitialState(world)).texts.map((t) => t.text))
      .toContain('Na podłodze, przy samych drzwiach, leży złożona kartka.');

    const state = await play([
      {
        say: 'przeczytaj kartkę', cmd: action('przeczytaj', { object: 'kartka_od_k' }),
        check: (r) => expect(r.texts[0]).toMatchObject({ kind: 'quote', text: expect.stringContaining('STOISKO Z KRYSZTAŁKAMI. K.') }),
      },
      {
        say: 'weź kartkę', cmd: action('wez', { object: 'kartka_od_k' }),
        check: (r) => expect(all(r)).toBe('Bierzesz kartkę od K.'),
      },
      {
        say: 'wyjdź', cmd: action('idz', { direction: 'wyjdz' }),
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
        say: 'idź do garażu 341', cmd: action('idz', { direction: 'garaz_341' }),
        check: (r) => {
          expect(r.location.id).toBe('garaz_341');
          expect(all(r)).toContain('W kącie, jako jedyne nietknięte, stoi stare radio.');
          expect(all(r)).not.toContain('rulon');
        },
      },
      {
        say: 'zbadaj radio', cmd: action('zbadaj', { object: 'stare_radio' }),
        check: (r) => expect(all(r)).toContain('jakby ktoś je niedawno odkręcał'),
      },
      {
        say: 'otwórz radio', cmd: action('otworz', { object: 'stare_radio' }),
        check: (r) => expect(all(r)).toContain('Między lampami tkwi zwinięty rulon kalki.'),
      },
      {
        say: 'weź plan', cmd: action('wez', { object: 'plan_pracowni' }),
        check: (r) => expect(all(r)).toContain('to nie jest plan żadnego budynku na powierzchni'),
      },
    ]);

    expect(inventory(state)).toEqual(['kartka_od_k', 'plan_pracowni']);
    expect(state.location).toBe('garaz_341');
    expect(state.turn).toBe(8);
    expect(state.time).toBe('1987-11-28T08:23');
  });

  it('do garażu 341 nie da się trafić, zanim Henryk powie, który to', async () => {
    const state = await play([
      { say: 'wyjdź', cmd: action('idz', { direction: 'wyjdz' }) },
      {
        // Parser nie ma jeszcze garażu 341 w enumie wyjść; nawet gdyby go zwrócił, silnik go odrzuci.
        say: 'idź do garażu 341', cmd: action('idz', { direction: 'garaz_341' }),
        check: (r) => {
          expect(r.location.id).toBe('aleja_przed_117');
          expect(all(r)).toBe('Tędy nigdzie nie dojdziesz.');
        },
      },
    ]);
    expect(state.visited).toEqual(['garaz_117', 'aleja_przed_117']);
  });

  it('inne drogi do tego samego celu', async () => {
    const state = await play([
      {
        say: 'otwórz drzwi', cmd: action('otworz', { object: 'drzwi_117' }),
        check: (r) => expect(r.location.id).toBe('aleja_przed_117'),
      },
      { say: 'porozmawiaj z henrykiem', cmd: action('zapytaj', { object: 'henryk' }) },
      {
        // Druga rozmowa jest już wolna: mówi Bielik, a tekst autorski czeka na wypadek jego awarii.
        say: 'zagadaj do sąsiada', cmd: action('zapytaj', { object: 'henryk' }),
        check: (r) => {
          expect(r.texts).toEqual([expect.objectContaining({ kind: 'speech', speaker: 'henryk', voice: true, improvise: true })]);
          expect(all(r)).toMatch(/^— Mówiłem ci już: garaż 341/);
        },
      },
      { say: 'wejdź do garażu K.', cmd: action('idz', { direction: 'garaz_341' }) },
      {
        say: 'zajrzyj do radia', cmd: action('przeszukaj', { object: 'stare_radio' }),
        check: (r) => expect(r.state.flags['radio_otwarte']).toBe(true),
      },
      {
        say: 'przeszukaj radio', cmd: action('przeszukaj', { object: 'stare_radio' }),
        check: (r) => expect(all(r)).toBe('Ścianka jest już zdjęta. Między lampami wciąż tkwi rulon kalki.'),
      },
      { say: 'podnieś rulon', cmd: action('wez', { object: 'plan_pracowni' }) },
      {
        say: 'otwórz radio', cmd: action('otworz', { object: 'stare_radio' }),
        check: (r) => expect(all(r)).toBe('W środku zostały tylko lampy, kurz i pajęczyny.'),
      },
      {
        say: 'rozejrzyj się', cmd: action('patrz'),
        check: (r) => expect(all(r)).not.toContain('rulon'),
      },
    ]);
    expect(inventory(state)).toEqual(['plan_pracowni']);
  });
});
