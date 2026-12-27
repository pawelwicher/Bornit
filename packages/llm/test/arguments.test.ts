// Ocena argumentów (arguments.ts) na atrapie Ollamy: kolejność pytań, pierwsze „tak” i awarie.
import { describe, expect, it } from 'vitest';
import type { NpcArgument } from '@bornit/engine';
import { LlmArguments, OllamaClient } from '@bornit/llm';

const arg = (id: string): NpcArgument => ({ id, claim: `Dowód ${id} za $& zł.`, when: [], effects: [] });
const LIST = [arg('a'), arg('b'), arg('c')];

function judge(...replies: string[]) {
  const prompts: string[] = [];
  const fetchFn = (async (_url: string | URL | Request, init?: RequestInit) => {
    const reply = replies[prompts.length];
    prompts.push((JSON.parse(String(init?.body)) as { prompt: string }).prompt);
    if (reply === 'brak') throw new TypeError('fetch failed');
    if (reply === 'cisza') {
      await new Promise((_, reject) => { init?.signal?.addEventListener('abort', () => reject(init.signal!.reason as Error)); });
    }
    return new Response(JSON.stringify({ response: reply, prompt_eval_count: 250 }), { status: 200 });
  }) as typeof fetch;
  const client = new OllamaClient({ url: 'http://ollama', model: 'bielik', keepAlive: '30m', numCtx: 4096, fetch: fetchFn });
  const port = new LlmArguments(client, { prompts: { 'prompts/x.md': 'Oceń: {{argument}}\n' }, timeoutMs: 200 });
  return { prompts, find: () => port.find('słowa gracza', 'prompts/x.md', LIST) };
}

describe('ocena argumentów', () => {
  it('pyta po kolei i kończy na pierwszym rozpoznanym', async () => {
    const { prompts, find } = judge('{"podany": false}', '{"podany": true}');
    expect(await find()).toMatchObject({ ok: true, id: 'b' });
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain('Oceń: Dowód a za $& zł.<|im_end|>');
    expect(prompts[0]).toContain('user\nGracz pisze: słowa gracza<|im_end|>');
  });

  it('same „nie” dają brak argumentu', async () => {
    const no = '{"podany": false}';
    expect(await judge(no, no, no).find()).toMatchObject({ ok: true, id: null });
  });

  it('po awarii albo złej odpowiedzi nie pyta dalej', async () => {
    for (const [reply, reason] of [['cisza', 'timeout'], ['brak', 'unavailable'], ['{}', 'invalid'], ['tak', 'invalid']] as const) {
      const { prompts, find } = judge(reply);
      expect(await find()).toMatchObject({ ok: false, reason });
      expect(prompts).toHaveLength(1);
    }
  });
});
