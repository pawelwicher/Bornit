// Atrapa strumienia Ollamy dla testów narratora i postaci.

/**
 * Kolejne wywołania dostają kolejne odpowiedzi. Odpowiedź to tekst (płynie po kilka znaków),
 * 'cisza' (nic nie przychodzi, dopóki klient nie przerwie) albo 'brak' (Ollama nie działa).
 */
export function fakeOllama(replies: (string | 'cisza' | 'brak')[]) {
  const prompts: string[] = [];
  const bodies: { prompt: string; format?: unknown; options?: Record<string, number> }[] = [];
  let cancelled = 0;
  let aborted = 0;
  const fetchFn = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { prompt: string; format?: unknown };
    prompts.push(body.prompt);
    bodies.push(body);
    const reply = replies[prompts.length - 1] ?? 'brak';
    if (reply === 'brak') throw new TypeError('fetch failed');
    const signal = init?.signal;
    signal?.addEventListener('abort', () => { aborted++; });
    const chunks = reply === 'cisza' ? [] : [...reply.matchAll(/.{1,7}/gsu)].map((m) => m[0]);
    let i = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (reply === 'cisza') {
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
  return { fetchFn, prompts, bodies, cancelled: () => cancelled, aborted: () => aborted };
}
