// Wspólna pętla tury (game.ts) na świecie testowym silnika: atrapa parsera i atrapa strumienia Ollamy.
import { describe, expect, it } from 'vitest';
import {
  action, createInitialState, loadWorld, type Command, type GameState, type ParserPort, type TurnText,
} from '@bornit/engine';
import {
  Characters, OllamaClient, playTurn, tellTurn, type GameLlm, type ScreenEvent, type TurnEvent,
} from '@bornit/llm';
import { fixtureBundle } from '../../engine/test/fixtures/world.ts';
import { fakeOllama } from './fake-ollama.ts';

const world = loadWorld(fixtureBundle());
const CHARACTER = 'Jesteś {{imie}}. {{postac}}\nWiesz:\n{{wiedza}}\nAkcje:\n{{akcje}}\nMiejsce: {{miejsce}}. Widać: {{obiekty}}.\n'
  + '=== TURA ===\nGracz: {{polecenie}}';
const PERSONAS = {
  'prompts/listonosz.sluzbowy.md': 'Listonosz w pracy.',
  'prompts/listonosz.po_sluzbie.md': 'Listonosz po pracy.',
};

const parser = (command: Command): ParserPort & { inputs: string[] } => {
  const inputs: string[] = [];
  return { inputs, parse: async (input) => { inputs.push(input); return { ok: true, command }; } };
};

function withCharacters(p: ParserPort, replies: (string | 'cisza' | 'brak')[], firstTokenTimeoutMs = 200) {
  const ollama = fakeOllama(replies);
  const client = new OllamaClient({ url: 'http://ollama', model: 'bielik', keepAlive: '30m', numCtx: 4096, fetch: ollama.fetchFn });
  const timeouts = { firstTokenTimeoutMs, totalTimeoutMs: 20_000 };
  const characters = new Characters(client, { promptTemplate: CHARACTER, personas: PERSONAS, ...timeouts });
  const llm: GameLlm = { parser: p, characters };
  return { llm, ollama };
}

async function collect<E extends TurnEvent>(it: AsyncGenerator<E, GameState>) {
  const events: E[] = [];
  for (let next = await it.next(); ; next = await it.next()) {
    if (next.done) return { events, state: next.value };
    events.push(next.value);
  }
}

/** Gracz na ulicy, przy listonoszu, który powiedział już o paczce: dalej rozmowa jest wolna. */
function onStreet(): GameState {
  const s = createInitialState(world);
  s.location = 'ulica';
  s.visited.push('podworze', 'ulica');
  s.flags['brama_otwarta'] = true;
  s.flags['zna_paczke'] = true;
  return s;
}

const tt = (kind: TurnText['kind'], text: string, speaker?: string): TurnText => ({
  kind, key: 't.x', text, voice: false, ...(speaker ? { speaker } : {}),
});

describe('tura gry (game.ts)', () => {
  it('początek gry: najpierw wynik silnika (z nagłówkiem lokacji), potem opis tekstem autorskim', async () => {
    const p = parser(action('patrz'));
    const start = createInitialState(world);
    const { events, state } = await collect(playTurn(world, start, null, { parser: p, characters: null }));
    const [first, ...rest] = events;
    expect(first).toMatchObject({ type: 'result', result: { location: { id: start.location }, moved: true } });
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.every((e) => e.type === 'text' && e.source === 'autor')).toBe(true);
    expect(p.inputs).toEqual([]);
    expect(state).toEqual(first?.type === 'result' ? first.result.state : null);
  });

  it('teksty autorskie: kolejne opisy to jeden akapit, wypowiedź osobny, z mówiącym', async () => {
    const start = await collect(playTurn(world, onStreet(), 'rozejrzyj się', { parser: parser(action('patrz')), characters: null }));
    const turn = start.events[0]?.type === 'result' ? start.events[0].result : null;
    if (!turn) throw new Error('tura bez wyniku silnika');
    const { events } = await collect<ScreenEvent>(tellTurn(world, { ...turn, texts: [tt('description', 'Ulica.'), tt('description', 'Stoi listonosz.'), tt('speech', '— Dzień dobry.', 'listonosz')] }, '', null));
    expect(events.map((e) => (e.type === 'text' ? [e.block, e.kind, e.speaker ?? null] : null))).toEqual([
      [0, 'description', null], [0, 'description', null], [1, 'speech', 'listonosz'],
    ]);
  });

  it('polecenie idzie przez parser, a rozmowa wraca w stanie razem z pamięcią postaci', async () => {
    const p = parser(action('zapytaj', { object: 'listonosz' }));
    const { llm } = withCharacters(p, [JSON.stringify({ akcja: 'nic', mowa: 'Paczka jest na piwnicę. Wydam ją lokatorowi.' })]);
    const { events, state } = await collect(playTurn(world, onStreet(), 'dzień dobry', llm));
    expect(p.inputs).toEqual(['dzień dobry']);
    expect(events[0]?.type).toBe('result');
    expect(events.filter((e) => e.type === 'text').map((e) => (e.type === 'text' ? e.text : ''))).toEqual([
      '— Paczka jest na piwnicę.', 'Wydam ją lokatorowi.',
    ]);
    expect(state.talk.memory['listonosz']).toEqual([
      { player: 'dzień dobry', npc: 'Paczka jest na piwnicę. Wydam ją lokatorowi.', intent: 'nic' },
    ]);
  });

  it('zwykła akcja wywołuje Bielika najwyżej raz (parser): opisy i wyniki idą dosłownie, bez postaci', async () => {
    const street = onStreet();
    street.items['klucz'] = 'inventory';
    for (const cmd of [action('patrz'), action('zbadaj', { object: 'klucz' }), action('idz', { direction: 'wroc' }), action('wez', { object: 'inne' })]) {
      const p = parser(cmd);
      const { llm, ollama } = withCharacters(p, []);
      const { events } = await collect(playTurn(world, street, 'polecenie', llm));
      const texts = events.filter((e) => e.type === 'text');
      expect(texts.length).toBeGreaterThan(0);
      expect(texts.every((e) => e.type === 'text' && e.source === 'autor')).toBe(true);
      expect(p.inputs).toHaveLength(1);
      expect(ollama.prompts).toEqual([]);
    }
  });

  it('powrót do punktu zapisu: rozmowa z tej tury nie zostaje w pamięci', async () => {
    const start = await collect(playTurn(world, onStreet(), 'rozejrzyj się', { parser: parser(action('patrz')), characters: null }));
    const turn = start.events[0]?.type === 'result' ? start.events[0].result : null;
    if (!turn) throw new Error('tura bez wyniku silnika');
    const texts = [tt('speech', '— Dzień dobry.', 'listonosz')];
    const memory = async (restored: boolean) => (await collect<ScreenEvent>(tellTurn(world, { ...turn, texts, restored }, 'cześć', null))).state.talk.memory['listonosz'];
    expect(await memory(false)).toEqual([{ player: 'cześć', npc: 'Dzień dobry.', intent: 'nic' }]);
    expect(await memory(true)).toBeUndefined();
  });

  it('bez Ollamy gra toczy się dalej: opisy bez zmian, a w rozmowie tekst awaryjny postaci', async () => {
    const s = onStreet();
    const { llm } = withCharacters(parser(action('zapytaj', { object: 'listonosz' })), ['brak']);
    const { events } = await collect(playTurn(world, s, 'co słychać?', llm));
    expect(events.filter((e) => e.type === 'text')).toEqual([
      expect.objectContaining({ kind: 'speech', source: 'autor', speaker: 'listonosz', text: '— Nie mam czasu, poczta czeka.' }),
    ]);
  });

  it('postać z ekranu (uppercase) mówi wielkimi literami, bez myślnika, a pamięta zwykłymi', async () => {
    const bundle = fixtureBundle();
    const postman = bundle.npcs.find((n) => n.id === 'listonosz');
    if (!postman) throw new Error('brak listonosza w fixturze');
    postman.uppercase = true;
    const screen = loadWorld(bundle);
    const p = parser(action('zapytaj', { object: 'listonosz' }));
    const { llm } = withCharacters(p, [JSON.stringify({ akcja: 'nic', mowa: 'Paczka jest na piwnicę. Wydam ją lokatorowi.' })]);
    const { events, state } = await collect(playTurn(screen, onStreet(), 'dzień dobry', llm));
    expect(events.filter((e) => e.type === 'text').map((e) => (e.type === 'text' ? e.text : ''))).toEqual([
      'PACZKA JEST NA PIWNICĘ.', 'WYDAM JĄ LOKATOROWI.',
    ]);
    expect(state.talk.memory['listonosz']?.[0]?.npc).toBe('Paczka jest na piwnicę. Wydam ją lokatorowi.');
    // Bez Bielika tekst autorski postaci też idzie wielkimi literami, a opis lokacji zwyczajnie.
    const { events: plain } = await collect(playTurn(screen, onStreet(), 'dzień dobry', { parser: p, characters: null }));
    const texts = plain.flatMap((e) => (e.type === 'text' ? [[e.speaker ?? null, e.text]] : []));
    expect(texts.length).toBeGreaterThan(0);
    for (const [speaker, text] of texts) {
      if (speaker === 'listonosz') expect(text).toBe(text?.toLocaleUpperCase('pl-PL'));
      else expect(text).not.toBe(text?.toLocaleUpperCase('pl-PL'));
    }
    expect(texts.some(([speaker]) => speaker === 'listonosz')).toBe(true);
  });

  it('przerwanie w trakcie wypowiedzi zamyka strumień Bielika', async () => {
    const { llm, ollama } = withCharacters(parser(action('zapytaj', { object: 'listonosz' })), [JSON.stringify({ akcja: 'nic', mowa: 'Pierwsze zdanie o paczce. Drugie zdanie o paczce. Trzecie zdanie, bardzo długie.' })]);
    const it = playTurn(world, onStreet(), 'dzień dobry', llm);
    for (let next = await it.next(); !next.done; next = await it.next()) {
      if (next.value.type === 'text') break;
    }
    await it.return(onStreet());
    expect(ollama.cancelled()).toBe(1);
  });

  it('signal przerywa turę od razu, także gdy Bielik jeszcze milczy, i nie pokazuje dalszych tekstów', async () => {
    const { llm, ollama } = withCharacters(parser(action('zapytaj', { object: 'listonosz' })), ['cisza'], 10_000);
    const abort = new AbortController();
    const t0 = performance.now();
    const done = collect(playTurn(world, onStreet(), 'dzień dobry', llm, abort.signal));
    setTimeout(() => abort.abort(), 50);
    const { events } = await done;
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(ollama.aborted()).toBe(1);
    expect(ollama.prompts).toHaveLength(1);
    expect(events.find((e) => e.type === 'fallback')).toMatchObject({ why: 'Tura przerwana, zanim Bielik skończył' });
  });
});
