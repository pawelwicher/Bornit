// Narrator na atrapie strumienia Ollamy i małym świecie testowym silnika.
import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, createInitialState, loadWorld, startGame, type Command, type GameState, type TurnResult,
} from '@bornit/engine';
import { Narrator, narratorMessages, OllamaClient, type NarrationEvent } from '@bornit/llm';
import { fixtureBundle } from '../../engine/test/fixtures/world.ts';

const world = loadWorld(fixtureBundle());
const TEMPLATE = 'Miejsce: {{miejsce}}. Obiekty: {{obiekty}}. Masz: {{ekwipunek}}.\n=== TURA ===\n'
  + 'Gracz próbuje: {{polecenie}}\nFakty:\n{{fakty}}\nObowiązkowe: {{obowiazkowe}}. Długość: {{dlugosc}}.{{uwaga}}';

function play(...cmds: Command[]): TurnResult {
  let state: GameState = createInitialState(world);
  let last: TurnResult = startGame(world, state);
  for (const c of cmds) {
    last = applyCommand(world, state, c);
    state = last.state;
  }
  return last;
}

/**
 * Atrapa Ollamy: kolejne wywołania dostają kolejne odpowiedzi. Odpowiedź to tekst (płynie po
 * kilka znaków), 'cisza' (nic nie przychodzi) albo 'brak' (Ollama nie działa).
 */
function fakeOllama(replies: (string | 'cisza' | 'brak')[]) {
  const prompts: string[] = [];
  let cancelled = 0;
  const fetchFn = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { prompt: string };
    prompts.push(body.prompt);
    const reply = replies[prompts.length - 1] ?? 'brak';
    if (reply === 'brak') throw new TypeError('fetch failed');
    const signal = init?.signal;
    const chunks = reply === 'cisza' ? [] : [...reply.matchAll(/.{1,7}/gsu)].map((m) => m[0]);
    let i = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (reply === 'cisza') {
          // Nic nie przychodzi, dopóki narrator nie przerwie połączenia.
          await new Promise<void>((resolve) => signal?.addEventListener('abort', () => resolve()));
          controller.error(new DOMException('aborted', 'AbortError'));
          return;
        }
        const line = i < chunks.length
          ? { response: chunks[i], done: false }
          : { response: '', done: true, prompt_eval_count: 300, eval_count: 40 };
        i++;
        controller.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`));
        if (i > chunks.length) controller.close();
      },
      cancel() { cancelled++; },
    });
    return new Response(stream, { status: 200 });
  }) as typeof fetch;
  return { fetchFn, prompts, cancelled: () => cancelled };
}

async function tell(turn: TurnResult, replies: (string | 'cisza' | 'brak')[], input = 'polecenie') {
  const ollama = fakeOllama(replies);
  const client = new OllamaClient({ url: 'http://ollama', model: 'bielik', keepAlive: '30m', numCtx: 4096, fetch: ollama.fetchFn });
  const narrator = new Narrator(client, { promptTemplate: TEMPLATE, firstTokenTimeoutMs: 200, totalTimeoutMs: 2000 });
  const events: NarrationEvent[] = [];
  for await (const ev of narrator.tell(world, turn, input)) events.push(ev);
  const shown = events.filter((e) => e.type === 'text').map((e) => `${e.source}: ${e.text}`);
  return { events, shown, prompts: ollama.prompts, cancelled: ollama.cancelled };
}

const OPEN = action('otworz', { object: 'skrzynia' });

describe('narrator', () => {
  it('opowiada własnymi słowami, zdanie po zdaniu, gdy strażnik nie ma uwag', async () => {
    const r = await tell(play(OPEN), ['Wieko puszcza z trzaskiem. W środku leży mały klucz.']);
    expect(r.shown).toEqual(['bielik: Wieko puszcza z trzaskiem.', 'bielik: W środku leży mały klucz.']);
    expect(r.events.find((e) => e.type === 'stats')).toMatchObject({ promptTokens: 300, outputTokens: 40 });
  });

  it('cytaty, wypowiedzi i komunikaty idą dosłownie, bez wywołania Bielika', async () => {
    const r = await tell(play(action('przeczytaj', { object: 'list' })), []);
    expect(r.shown).toEqual(['autor: „Spotkajmy się o północy.”']);
    expect(r.prompts).toEqual([]);
  });

  it('prompt ma tylko wiedzę gracza: lokację, obiekty w zasięgu, fakty tury; polecenie stoi przed faktami', async () => {
    const r = await tell(play(action('patrz')), ['Piwnica, skrzynia, list.'], 'rozejrzyj się');
    const prompt = r.prompts[0] ?? '';
    expect(prompt).toContain('Miejsce: Piwnica. Obiekty: skrzynia, list. Masz: nic.');
    expect(prompt).toContain('Ciemna piwnica. Pachnie kartoflami.\nW kącie stoi skrzynia.\nNa podłodze leży list.');
    expect(prompt).not.toMatch(/klucz/); // klucz leży w zamkniętej skrzyni
    expect(prompt).toContain('<|im_start|>user\nGracz próbuje: rozejrzyj się\nFakty:\nCiemna piwnica.');
    expect(prompt).toContain('Masz: nic.<|im_end|>');
  });

  it('szablon bez linii === TURA === jest błędem już przy tworzeniu narratora', () => {
    const client = new OllamaClient({ url: 'http://x', model: 'm', keepAlive: '1m', numCtx: 1024 });
    expect(() => new Narrator(client, { promptTemplate: 'Fakty: {{fakty}}', firstTokenTimeoutMs: 1, totalTimeoutMs: 1 }))
      .toThrow(/=== TURA ===/);
  });

  it('odrzucone pierwsze zdanie: druga próba z uwagą w prompcie, gracz widzi tylko dobrą wersję', async () => {
    const r = await tell(play(OPEN), ['W skrzyni leży złoty skarb.', 'Podważasz wieko. Błyszczy klucz.']);
    expect(r.events.filter((e) => e.type === 'rejected')).toEqual([expect.objectContaining({
      attempt: 1, sentence: 'W skrzyni leży złoty skarb.', reason: 'sekret', detail: 'skarb',
    })]);
    expect(r.prompts[1]).toContain('Uwaga: poprzednia wersja wspomniała o czymś, czego gracz jeszcze nie zna.');
    expect(r.prompts[1]).not.toContain('skarb');
    expect(r.shown).toEqual(['bielik: Podważasz wieko.', 'bielik: Błyszczy klucz.']);
  });

  it('obie próby odrzucone: tekst autorski', async () => {
    const r = await tell(play(OPEN), ['Złota moneta.', 'Skarb!']);
    expect(r.events.find((e) => e.type === 'fallback')).toMatchObject({ why: 'strażnik odrzucił obie próby (sekret)' });
    expect(r.shown).toEqual(['autor: Podważasz wieko. W środku błyszczy klucz.']);
  });

  it('odrzucenie po pokazanym zdaniu kończy opowieść, przerywa strumień i dopisuje brakujący fakt', async () => {
    const r = await tell(play(OPEN), ['Podważasz wieko. Pod nim złoty blask. I coś jeszcze, długo i długo.']);
    expect(r.shown).toEqual(['bielik: Podważasz wieko.', 'autor: W środku błyszczy klucz.']);
    expect(r.events.find((e) => e.type === 'completed')).toMatchObject({ facts: ['klucz'] });
    expect(r.prompts).toHaveLength(1);
    expect(r.cancelled()).toBe(1);
  });

  it('brakujący fakt obowiązkowy dopisuje zdanie autorskie', async () => {
    const r = await tell(play(OPEN), ['Wieko ustępuje z jękiem.']);
    expect(r.shown).toEqual(['bielik: Wieko ustępuje z jękiem.', 'autor: W środku błyszczy klucz.']);
  });

  it('Ollama nie działa albo milczy: tekst autorski', async () => {
    const down = await tell(play(OPEN), ['brak']);
    expect(down.shown).toEqual(['autor: Podważasz wieko. W środku błyszczy klucz.']);
    expect(down.events[0]).toMatchObject({ type: 'fallback', why: expect.stringContaining('nie odpowiada') });
    const silent = await tell(play(OPEN), ['cisza']);
    expect(silent.shown).toEqual(['autor: Podważasz wieko. W środku błyszczy klucz.']);
    expect(silent.events[0]).toMatchObject({ type: 'fallback', why: 'Bielik nie zaczął odpowiadać w 200 ms' });
  });

  it('fragmenty tury mają osobne bloki: opowieść, potem wypowiedź postaci dosłownie', async () => {
    const turn = play(action('idz', { direction: 'wyjdz' }));
    const r = await tell(turn, ['Podwórze, brama zamknięta. Dozorca stoi przy bramie.']);
    expect(r.events.filter((e) => e.type === 'text').map((e) => e.block)).toEqual([0, 0]);
    const talk = await tell(play(action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'dozorca' })), []);
    expect(talk.events).toEqual([{
      type: 'text', block: 0, kind: 'speech', text: '— Za szopą jest ogród, ale cicho sza.', source: 'autor', speaker: 'dozorca',
    }]);
  });

  it('długość w prompcie: najwyżej o jedno zdanie więcej niż tekst autorski', () => {
    const turn = play(OPEN);
    const [, user] = narratorMessages({ template: '=== TURA ===\n{{dlugosc}}', world, state: turn.state, texts: turn.texts, input: '' });
    expect(user?.content).toBe('3 zdania');
  });
});
