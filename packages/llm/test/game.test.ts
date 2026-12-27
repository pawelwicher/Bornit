// Wspólna pętla tury (game.ts) na świecie testowym silnika: atrapa parsera i atrapa strumienia Ollamy.
import { describe, expect, it } from 'vitest';
import {
  action, createInitialState, loadWorld, type Command, type GameState, type ParserPort, type TurnText,
} from '@bornit/engine';
import {
  authoredEvents, Characters, Narrator, OllamaClient, playTurn, type GameLlm, type TurnEvent,
} from '@bornit/llm';
import { fixtureBundle } from '../../engine/test/fixtures/world.ts';
import { fakeOllama } from './fake-ollama.ts';

const world = loadWorld(fixtureBundle());
const NARRATOR = 'Miejsce: {{miejsce}}.\n=== TURA ===\nGracz próbuje: {{polecenie}}\nFakty:\n{{fakty}}{{uwaga}}';
const CHARACTER = 'Jesteś {{imie}}. {{postac}}\nWiesz:\n{{wiedza}}\nAkcje:\n{{akcje}}\nMiejsce: {{miejsce}}. Widać: {{obiekty}}.\n'
  + '=== TURA ===\nGracz: {{polecenie}}{{powiedz}}\n=== POWIEDZ ===\nPowiedz: {{tekst}}\nKoniecznie: {{koniecznie}}';
const PERSONAS = {
  'prompts/listonosz.sluzbowy.md': 'Listonosz w pracy.',
  'prompts/listonosz.po_sluzbie.md': 'Listonosz po pracy.',
};

const parser = (command: Command): ParserPort & { inputs: string[] } => {
  const inputs: string[] = [];
  return { inputs, parse: async (input) => { inputs.push(input); return { ok: true, command }; } };
};

function withNarrator(p: ParserPort, replies: (string | 'cisza' | 'brak')[], firstTokenTimeoutMs = 200, charactersOnly = false) {
  const ollama = fakeOllama(replies);
  const client = new OllamaClient({ url: 'http://ollama', model: 'bielik', keepAlive: '30m', numCtx: 4096, fetch: ollama.fetchFn });
  const timeouts = { firstTokenTimeoutMs, totalTimeoutMs: 20_000 };
  const characters = new Characters(client, { promptTemplate: CHARACTER, personas: PERSONAS, ...timeouts });
  const llm: GameLlm = { parser: p, narrator: new Narrator(client, { promptTemplate: NARRATOR, characters, charactersOnly, ...timeouts }) };
  return { llm, ollama };
}

async function collect(it: AsyncGenerator<TurnEvent, GameState>) {
  const events: TurnEvent[] = [];
  for (let next = await it.next(); ; next = await it.next()) {
    if (next.done) return { events, state: next.value };
    events.push(next.value);
  }
}

function onStreet(): GameState {
  const s = createInitialState(world);
  s.location = 'ulica';
  s.visited.push('podworze', 'ulica');
  s.flags['brama_otwarta'] = true;
  return s;
}

const tt = (kind: TurnText['kind'], text: string, speaker?: string): TurnText => ({
  kind, key: 't.x', text, facts: [], narrate: false, voice: false, ...(speaker ? { speaker } : {}),
});

describe('tura gry (game.ts)', () => {
  it('początek gry bez narratora: najpierw wynik silnika (z nagłówkiem lokacji), potem opis tekstem autorskim', async () => {
    const p = parser(action('patrz'));
    const start = createInitialState(world);
    const { events, state } = await collect(playTurn(world, start, null, { parser: p, narrator: null }));
    const [first, ...rest] = events;
    expect(first).toMatchObject({ type: 'result', result: { location: { id: start.location }, moved: true } });
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.every((e) => e.type === 'text' && e.source === 'autor')).toBe(true);
    expect(p.inputs).toEqual([]);
    expect(state).toEqual(first?.type === 'result' ? first.result.state : null);
  });

  it('teksty autorskie: kolejne opisy to jeden akapit, wypowiedź osobny, z mówiącym', () => {
    const events = [...authoredEvents([tt('description', 'Ulica.'), tt('description', 'Stoi listonosz.'), tt('speech', '— Dzień dobry.', 'listonosz')])];
    expect(events.map((e) => (e.type === 'text' ? [e.block, e.kind, e.speaker ?? null] : null))).toEqual([
      [0, 'description', null], [0, 'description', null], [1, 'speech', 'listonosz'],
    ]);
  });

  it('z narratorem: polecenie idzie przez parser, a rozmowa wraca w stanie razem z pamięcią postaci', async () => {
    const p = parser(action('zapytaj', { object: 'listonosz' }));
    const { llm } = withNarrator(p, [JSON.stringify({ akcja: 'nic', mowa: 'Paczka jest na piwnicę. Wydam ją lokatorowi.' })]);
    const { events, state } = await collect(playTurn(world, onStreet(), 'dzień dobry', llm));
    expect(p.inputs).toEqual(['dzień dobry']);
    expect(events[0]?.type).toBe('result');
    expect(events.filter((e) => e.type === 'text').map((e) => (e.type === 'text' ? e.text : ''))).toEqual([
      '— Paczka jest na piwnicę.', 'Wydam ją lokatorowi.',
    ]);
    expect(state.flags['zna_paczke']).toBe(true);
    expect(state.talk.memory['listonosz']).toEqual([
      { player: 'dzień dobry', npc: 'Paczka jest na piwnicę. Wydam ją lokatorowi.', intent: 'nic' },
    ]);
  });

  it('tryb porównania: opisy dosłownie jednym akapitem, bez wywołania narratora, a postać dalej mówi głosem Bielika', async () => {
    const look = parser(action('patrz'));
    const quiet = withNarrator(look, [], 200, true);
    const { events } = await collect(playTurn(world, onStreet(), 'rozejrzyj się', quiet.llm));
    const { events: authored } = await collect(playTurn(world, onStreet(), 'rozejrzyj się', { parser: look, narrator: null }));
    expect(events.filter((e) => e.type === 'text').length).toBeGreaterThan(1);
    expect(events).toEqual(authored);
    expect(quiet.ollama.prompts).toEqual([]);

    const talk = withNarrator(parser(action('zapytaj', { object: 'listonosz' })), [JSON.stringify({ akcja: 'nic', mowa: 'Paczka jest na piwnicę.' })], 200, true);
    const { events: spoken, state } = await collect(playTurn(world, onStreet(), 'dzień dobry', talk.llm));
    expect(spoken).toContainEqual(expect.objectContaining({ type: 'text', kind: 'speech', source: 'bielik', text: '— Paczka jest na piwnicę.' }));
    expect(state.talk.memory['listonosz']).toHaveLength(1);
  });

  it('postać z ekranu (uppercase) mówi wielkimi literami, bez myślnika, a pamięta zwykłymi', async () => {
    const bundle = fixtureBundle();
    const postman = bundle.npcs.find((n) => n.id === 'listonosz');
    if (!postman) throw new Error('brak listonosza w fixturze');
    postman.uppercase = true;
    const screen = loadWorld(bundle);
    const p = parser(action('zapytaj', { object: 'listonosz' }));
    const { llm } = withNarrator(p, [JSON.stringify({ akcja: 'nic', mowa: 'Paczka jest na piwnicę. Wydam ją lokatorowi.' })]);
    const { events, state } = await collect(playTurn(screen, onStreet(), 'dzień dobry', llm));
    expect(events.filter((e) => e.type === 'text').map((e) => (e.type === 'text' ? e.text : ''))).toEqual([
      'PACZKA JEST NA PIWNICĘ.', 'WYDAM JĄ LOKATOROWI.',
    ]);
    expect(state.talk.memory['listonosz']?.[0]?.npc).toBe('Paczka jest na piwnicę. Wydam ją lokatorowi.');
    // Bez narratora tekst autorski postaci też idzie wielkimi literami, a opis lokacji zwyczajnie.
    const { events: plain } = await collect(playTurn(screen, onStreet(), 'dzień dobry', { parser: p, narrator: null }));
    const texts = plain.flatMap((e) => (e.type === 'text' ? [[e.speaker ?? null, e.text]] : []));
    expect(texts.length).toBeGreaterThan(0);
    for (const [speaker, text] of texts) {
      if (speaker === 'listonosz') expect(text).toBe(text?.toLocaleUpperCase('pl-PL'));
      else expect(text).not.toBe(text?.toLocaleUpperCase('pl-PL'));
    }
    expect(texts.some(([speaker]) => speaker === 'listonosz')).toBe(true);
  });

  it('przerwanie w trakcie opowieści zamyka strumień Bielika', async () => {
    const { llm, ollama } = withNarrator(parser(action('patrz')), ['Pierwsze zdanie opisu. Drugie zdanie opisu. Trzecie zdanie, bardzo długie.']);
    const it = playTurn(world, onStreet(), 'rozejrzyj się', llm);
    for (let next = await it.next(); !next.done; next = await it.next()) {
      if (next.value.type === 'text') break;
    }
    await it.return(onStreet());
    expect(ollama.cancelled()).toBe(1);
  });

  it('signal przerywa turę od razu, także gdy Bielik jeszcze milczy, i nie opowiada dalszych fragmentów', async () => {
    const { llm, ollama } = withNarrator(parser(action('patrz')), ['cisza'], 10_000);
    const abort = new AbortController();
    const t0 = performance.now();
    const done = collect(playTurn(world, onStreet(), 'rozejrzyj się', llm, abort.signal));
    setTimeout(() => abort.abort(), 50);
    const { events } = await done;
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(ollama.aborted()).toBe(1);
    expect(ollama.prompts).toHaveLength(1);
    expect(events.find((e) => e.type === 'fallback')).toMatchObject({ why: 'Tura przerwana, zanim Bielik skończył' });
  });
});
