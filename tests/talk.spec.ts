// Kwestie z reguł na prawdziwych danych gry, bez Ollamy: idą na ekran dosłownie, postać pamięta je
// w następnej turze, a Bielik mówi dopiero w wolnej rozmowie. Atrapa strumienia zapisuje prompty.
import { describe, expect, it } from 'vitest';
import { action, applyCommand, buildScope, INVENTORY, spokenWords, type Command, type GameState, type Id } from '@bornit/engine';
import { asOffer, Characters, OllamaClient, tellTurn, type ScreenEvent } from '@bornit/llm';
import { readNpcPrompts, readPrompt } from '@bornit/content';
import { fakeOllama } from '../packages/llm/test/fake-ollama.ts';
import { world } from './support/dialogs.ts';
import { alley, kFreed, lab, labAfterK, labAfterPrintouts, liftStation, market, park } from './support/states.ts';

const ask = (object: Id, topic?: string) => action('zapytaj', { object, ...(topic ? { topic } : {}) });

/** BORNIT przyznał się już do wszystkiego (t.terminal.szczerze), więc dalej rozmowa jest wolna. */
const honest = labAfterK((s) => { s.flags['bornit_szczery'] = true; });

/** Tura w grze: co widać na ekranie, stan z pamięcią rozmowy i prompty, które poszły do Bielika. */
async function play(state: GameState, cmd: Command, input: string) {
  const ollama = fakeOllama(['Nie wiem, co ci powiedzieć.']);
  const client = new OllamaClient({ url: 'http://ollama', model: 'bielik', keepAlive: '30m', numCtx: 4096, fetch: ollama.fetchFn });
  const characters = new Characters(client, {
    promptTemplate: readPrompt('postac'), personas: readNpcPrompts(world), firstTokenTimeoutMs: 1000, totalTimeoutMs: 5000,
  });
  const turn = applyCommand(world, state, cmd);
  const speech: string[] = [];
  const it = tellTurn(world, turn, input, characters);
  for (let next = await it.next(); ; next = await it.next()) {
    if (next.done) return { turn, speech, state: next.value, prompts: ollama.prompts };
    const ev: ScreenEvent = next.value;
    if (ev.type === 'text' && ev.kind === 'speech') speech.push(ev.text);
  }
}

describe('kwestie z reguł', () => {
  it('pan Henryk: pierwsza rozmowa to tekst autorski bez Bielika, a następna tura zna ją z pamięci', async () => {
    const first = await play(alley(false)(), ask('henryk'), 'co wiesz o K.?');
    expect(first.prompts).toEqual([]);
    expect(first.speech).toEqual([world.texts['t.henryk.o_k']]);
    for (const clue of ['341', 'skórzanych kurtkach', 'ryby', 'mostek']) expect(first.speech[0]).toContain(clue);

    const next = await play(first.state, ask('henryk'), 'a kim byli ci w kurtkach?');
    expect(next.prompts).toHaveLength(1);
    expect(next.prompts[0]).toContain('Gracz mówi: co wiesz o K.?');
    expect(next.prompts[0]).toContain(spokenWords(first.speech[0]!));
    expect(next.speech).toEqual(['— Nie wiem, co ci powiedzieć.']);
  });

  it('Zenek: cały targ o kamień idzie dosłownie, bez Bielika, i zostaje w pamięci', async () => {
    let state = market(true)();
    const said: string[] = [];
    for (const [input, value] of [['ile za kamień?', null], ['dam 500', '500'], ['dam 2800', '2800']] as const) {
      const r = await play(state, action('kup', { object: 'bornit', target: 'zenek', value }), input);
      expect(r.prompts).toEqual([]);
      expect(r.speech).toHaveLength(1);
      expect(r.turn.texts.filter((t) => t.speaker === 'zenek').map((t) => t.text)).toEqual(r.speech);
      said.push(...r.speech);
      state = r.state;
    }
    expect(state.talk.memory['zenek']?.map((m) => m.npc)).toEqual(said.map(spokenWords));
  });

  it('Zenek: „dobra, 1900” po targu kończy się zakupem, choć Bielik bierze to za rozmowę', () => {
    let state = market(true)();
    for (const value of ['1000', '1800']) state = applyCommand(world, state, action('kup', { object: 'bornit', value })).state;
    const money = state.money;
    // Prawdziwe odpowiedzi Bielika na te zdania.
    for (const [say, wrong] of [
      ['dobra, 1900', action('powiedz', { object: 'zenek', value: '1900' })],
      ['1900 zł', action('kup', { object: 'baterie', value: '1900' })],
      ['zgoda', action('powiedz', { object: 'zenek', value: 'zgoda' })],
    ] as const) {
      const after = applyCommand(world, state, asOffer(say, wrong, buildScope(world, state))).state;
      expect(after.items['bornit'], say).toBe(INVENTORY);
      expect(money - after.money, say).toBe(1900);
      expect(after.items['baterie'], say).not.toBe(INVENTORY);
    }
  });

  it('K.: w pamięci są jego słowa bez narracji, a prawda o wydrukach w ogóle do niej nie trafia', async () => {
    const truth = await play(kFreed()(), ask('k'), 'co się stało?');
    expect(truth.turn.texts.map((t) => t.key)).toEqual(['t.k.prawda']);
    expect(truth.prompts).toEqual([]);
    expect(truth.state.talk.memory['k'] ?? []).toEqual([]);

    // Każda kwestia K. z narracją w środku: zostają słowa, znika „K. podnosi głowę…”.
    for (const [key, narration] of [['t.k.wita', 'podnosi głowę'], ['t.k.prawda', 'mówi cicho']] as const) {
      expect(world.texts[key]).toContain(narration);
      expect(spokenWords(world.texts[key]!)).not.toContain(narration);
    }
  });

  it.each([
    ['BORNIT o K.', lab(['bornit_przywital']), 'terminal', 'k', 't.terminal.k_wyjechal'],
    ['BORNIT o K. po uwolnieniu', honest, 'terminal', 'k', 't.terminal.k_szczerze'],
    ['BORNIT o pukaniu', lab(['bornit_przywital']), 'terminal', 'pukanie', 't.terminal.rury'],
    ['BORNIT o pukaniu po uwolnieniu', honest, 'terminal', 'pukanie', 't.terminal.pukanie_po'],
    ['BORNIT o wydrukach', labAfterPrintouts(), 'terminal', 'wydruki', 't.terminal.wydruki'],
    ['tajniak o przepustce', park(false), 'tajniak', 'przepustka', 't.tajniak.przepustka'],
    ['tajniak o pracowni', park(false), 'tajniak', 'pracownia', 't.tajniak.pracownia'],
    ['Zenek o K.', market(true), 'zenek', 'k', 't.zenek.o_k'],
  ])('%s: za pierwszym razem dosłownie, potem mówi Bielik', (_name, start, npc, topic, key) => {
    const speech = (s: GameState) => {
      const r = applyCommand(world, s, ask(npc, topic));
      return { state: r.state, said: r.texts.filter((t) => t.speaker === npc) };
    };
    const first = speech(start());
    expect(first.said.map((t) => [t.key, t.voice])).toEqual([[key, false]]);
    const again = speech(first.state);
    expect(again.said.map((t) => t.voice)).toEqual([true]);
    expect(again.said[0]?.key).not.toBe(key);
  });

  it.each([
    ['henryk', alley(true), 't.henryk.wraca'],
    ['zenek', market(true), 't.zenek.wraca'],
    ['tajniak', park(true), 't.tajniak.odprawia'],
    ['dyspozytor', liftStation(false), 't.telefon.rozlaczyl'],
    ['glos_dyspozytora', liftStation(true), 't.telefon.glos_rozlaczyl'],
    ['terminal', lab(['bornit_przywital']), 't.terminal.gasnie'],
    ['k', kFreed(['k_powiedzial']), 't.k.milknie'],
  ])('%s: pożegnanie kończy rozmowę tekstem autorskim, bez Bielika', async (npc, start, key) => {
    const state = start();
    state.npcs[npc] = state.location;
    state.talk.with = npc;
    const r = await play(state, action('pozegnaj'), 'do widzenia');
    expect(r.prompts).toEqual([]);
    expect(r.state.talk.with).toBeNull();
    expect(r.turn.texts[0]).toMatchObject({ key, kind: 'narration', voice: false });
  });

  it('kwestie ze wskazówkami padają dosłownie za każdym razem', () => {
    const cases: [GameState, Command, string][] = [
      [kFreed(['k_powiedzial'])(), ask('k', 'procedura'), 't.k.procedura'],
      [kFreed(['k_powiedzial'])(), ask('k', 'wyjscie'), 't.k.wyjscie'],
      [liftStation(true, ['glos_dzwonil'])(), action('odbierz'), 't.glos_dyspozytora.znowu'],
    ];
    for (const [start, cmd, key] of cases) {
      let state = start;
      for (let i = 0; i < 3; i++) {
        const r = applyCommand(world, state, cmd);
        expect(r.texts.filter((t) => t.kind === 'speech').map((t) => [t.key, t.voice])).toEqual([[key, false]]);
        state = r.state;
      }
    }
  });
});
