// Postać na atrapie strumienia Ollamy: listonosz ze świata testowego silnika.
import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, createInitialState, loadWorld, type GameState, type TurnResult,
} from '@bornit/engine';
import {
  Characters, OllamaClient, promptClock, tellTurn, type ScreenEvent,
} from '@bornit/llm';
import { fixtureBundle } from '../../engine/test/fixtures/world.ts';
import { fakeOllama } from './fake-ollama.ts';

const world = loadWorld(fixtureBundle());
const CHARACTER = 'Jesteś {{imie}}. {{postac}}\nWiesz:\n{{wiedza}}\nMiejsce: {{miejsce}}. Widać: {{obiekty}}.\n'
  + '=== TURA ===\nGracz: {{polecenie}}';
const PERSONAS = {
  'prompts/listonosz.sluzbowy.md': 'Listonosz w pracy.',
  'prompts/listonosz.po_sluzbie.md': 'Listonosz po pracy.',
};

/** Gracz na ulicy, przy listonoszu. */
function onStreet(...flags: string[]): GameState {
  const s = createInitialState(world);
  s.location = 'ulica';
  s.visited.push('podworze', 'ulica');
  for (const f of ['brama_otwarta', ...flags]) s.flags[f] = true;
  return s;
}

const ask = (s: GameState) => applyCommand(world, s, action('zapytaj', { object: 'listonosz' }));

async function talk(turn: TurnResult, replies: (string | 'cisza' | 'brak')[], input = 'dzień dobry') {
  const ollama = fakeOllama(replies);
  const client = new OllamaClient({ url: 'http://ollama', model: 'bielik', keepAlive: '30m', numCtx: 4096, fetch: ollama.fetchFn });
  const timeouts = { firstTokenTimeoutMs: 200, totalTimeoutMs: 2000 };
  const characters = new Characters(client, { promptTemplate: CHARACTER, personas: PERSONAS, ...timeouts });
  const events: ScreenEvent[] = [];
  const it = tellTurn(world, turn, input, characters);
  let next = await it.next();
  while (!next.done) {
    events.push(next.value);
    next = await it.next();
  }
  const shown = events.filter((e) => e.type === 'text').map((e) => `${e.source}: ${e.text}`);
  return { events, shown, state: next.value, prompts: ollama.prompts, bodies: ollama.bodies };
}

describe('postać', () => {
  it('wolna rozmowa: postać mówi z tego, co wie, zdanie po zdaniu, a wymiana trafia do pamięci', async () => {
    const r = await talk(ask(onStreet('zna_paczke')), ['Paczka jest na piwnicę. Wydam ją lokatorowi.']);
    expect(r.shown).toEqual(['bielik: — Paczka jest na piwnicę.', 'bielik: Wydam ją lokatorowi.']);
    expect(r.state.talk.memory['listonosz']).toEqual([
      { player: 'dzień dobry', npc: 'Paczka jest na piwnicę. Wydam ją lokatorowi.' },
    ]);
    const prompt = r.prompts[0] ?? '';
    expect(prompt).toContain('Jesteś listonosz. Listonosz w pracy.');
    expect(prompt).toContain('Wiesz:\n- Listonosz roznosi pocztę na tej ulicy od dwudziestu lat.\n- Listonosz ma paczkę dla lokatora piwnicy.');
    expect(prompt).toContain('<|im_start|>user\nGracz: dzień dobry<|im_end|>');
    expect(prompt).toContain('Widać: nic szczególnego.');
    expect(r.bodies[0]?.format).toBeUndefined(); // zwykły tekst, bez schematu
  });

  it('etykieta z własną nazwą na początku („Listonosz: …”) znika, inny dwukropek zostaje', async () => {
    const s = onStreet('zna_paczke');
    s.talk = { with: 'listonosz', memory: {} };
    const named = await talk(ask(s), ['— Listonosz: Roznoszę tu pocztę od lat.'], 'długo pan tu chodzi?');
    expect(named.shown).toEqual(['bielik: — Roznoszę tu pocztę od lat.']);
    expect(named.state.talk.memory['listonosz']?.[0]?.npc).toBe('Roznoszę tu pocztę od lat.');
    const other = await talk(ask(s), ['Słuchaj: roznoszę tu pocztę od lat.'], 'długo pan tu chodzi?');
    expect(other.shown).toEqual(['bielik: — Słuchaj: roznoszę tu pocztę od lat.']);
  });

  it('kwestia z reguły: dosłownie, bez Bielika, a w następnej turze postać wie, co już powiedziała', async () => {
    const first = await talk(ask(onStreet()), []);
    expect(first.shown).toEqual(['autor: — Na piwnicę jest paczka, ale wydam ją tylko lokatorowi.']);
    expect(first.prompts).toEqual([]);
    expect(first.state.talk.memory['listonosz']).toEqual([
      { player: 'dzień dobry', npc: 'Na piwnicę jest paczka, ale wydam ją tylko lokatorowi.' },
    ]);
    const next = await talk(ask(first.state), ['Mówiłem już, tylko lokatorowi.'], 'a mnie pan da?');
    expect(next.prompts[0]).toContain('Gracz: dzień dobry<|im_end|>\n<|im_start|>assistant\nNa piwnicę jest paczka, ale wydam ją tylko lokatorowi.<|im_end|>');
    expect(next.state.talk.memory['listonosz']).toHaveLength(2);
  });

  it('poprzednie wymiany idą jako wcześniejsze tury', async () => {
    const s = onStreet('zna_paczke');
    s.talk = { with: 'listonosz', memory: { listonosz: [{ player: 'skąd pan jest?', npc: 'Stąd.' }] } };
    const r = await talk(ask(s), ['Roznoszę tu pocztę od lat.'], 'długo pan tu chodzi?');
    expect(r.shown).toEqual(['bielik: — Roznoszę tu pocztę od lat.']);
    const prompt = r.prompts[0] ?? '';
    expect(prompt).toContain('<|im_start|>user\nGracz: skąd pan jest?<|im_end|>\n<|im_start|>assistant\nStąd.<|im_end|>');
    expect(prompt).toContain('<|im_start|>user\nGracz: długo pan tu chodzi?<|im_end|>');
    expect(r.state.talk.memory['listonosz']).toHaveLength(2);
  });

  it('strażnik: postać mówi w pierwszej osobie, ale nie jak program; druga próba z uwagą', async () => {
    const s = onStreet('zna_paczke');
    const r = await talk(ask(s), ['Jestem modelem językowym.', 'Nie wiem, nie mam czasu.']);
    expect(r.events).toContainEqual(expect.objectContaining({ type: 'rejected', reason: 'poza_rola', detail: 'modelem językow' }));
    expect(r.prompts[1]).toContain('Uwaga: poprzednia odpowiedź wyszła z roli.');
    expect(r.shown).toEqual(['bielik: — Nie wiem, nie mam czasu.']);
  });

  it('bez Ollamy postać mówi tekstem awaryjnym, a gra toczy się dalej', async () => {
    const r = await talk(ask(onStreet('zna_paczke')), ['brak']);
    expect(r.shown).toEqual(['autor: — Nie mam czasu, poczta czeka.']);
    expect(r.events[0]).toMatchObject({ type: 'fallback' });
    expect(r.state.talk.memory['listonosz']?.[0]?.npc).toBe('Nie mam czasu, poczta czeka.');
  });

  it('postać bez faz mówi dosłownie, bez Bielika', async () => {
    const s = createInitialState(world);
    s.location = 'podworze';
    const r = await talk(applyCommand(world, s, action('zapytaj', { object: 'dozorca' })), []);
    expect(r.shown).toEqual(['autor: — Za szopą jest ogród, ale cicho sza.']);
    expect(r.prompts).toEqual([]);
  });

  it('zły szablon postaci to błąd przy starcie', () => {
    const client = new OllamaClient({ url: 'http://x', model: 'm', keepAlive: '1m', numCtx: 1024 });
    const opts = { personas: PERSONAS, firstTokenTimeoutMs: 1, totalTimeoutMs: 1 };
    expect(() => new Characters(client, { ...opts, promptTemplate: 'Gracz: {{polecenie}}' })).toThrow(/=== TURA ===/);
  });

  it('czas w prompcie postaci to dzień i pora dnia, bez godziny', () => {
    const texts = {
      ...world.texts,
      't.ui.dni_tygodnia': 'NIEDZIELA, PONIEDZIAŁEK, WTOREK, ŚRODA, CZWARTEK, PIĄTEK, SOBOTA',
      't.ui.pory_dnia': 'noc, rano, przed południem, po południu, wieczór',
    };
    const w = { ...world, texts };
    expect(promptClock(w, '1987-11-28T08:15')).toBe('sobota 28.11.1987, rano');
    expect(promptClock(w, '1987-11-28T11:59')).toBe('sobota 28.11.1987, przed południem');
    expect(promptClock(w, '1987-11-28T16:00')).toBe('sobota 28.11.1987, po południu');
    expect(promptClock(w, '1987-11-28T17:00')).toBe('sobota 28.11.1987, wieczór');
    expect(promptClock(w, '1987-12-04T22:47')).toBe('piątek 04.12.1987, noc');
    expect(promptClock(w, '1987-12-05T04:30')).toBe('sobota 05.12.1987, noc');
    // Świat bez tych tekstów: sama data.
    expect(promptClock(world, '1987-11-28T08:15')).toBe('28.11.1987');
  });
});
