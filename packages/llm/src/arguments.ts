// Ocena argumentów: czy gracz własnymi słowami podał konkretny dowód kłamstwa postaci?
//
// Osobne pytanie tak/nie o każdy argument: w eksperymencie (docs/uproszczenie.md, etap 7a) jedno
// pytanie o wszystkie naraz zaliczało trzy razy więcej wypowiedzi bez dowodu. Pytania idą po kolei
// i kończą się na pierwszym „tak”, bo silnik i tak liczy jeden argument na turę.
import type { ArgumentPort, ArgumentVerdict, NpcArgument } from '@bornit/engine';
import { classify, type Read } from './classify.ts';
import type { OllamaClient } from './ollama.ts';

const FIELD = 'podany';
const SCHEMA = { type: 'object', properties: { [FIELD]: { type: 'boolean' } }, required: [FIELD] };

function readAnswer(data: unknown): Read<boolean> {
  const v = typeof data === 'object' && data !== null ? (data as Record<string, unknown>)[FIELD] : undefined;
  return typeof v === 'boolean' ? { value: v } : { error: `brak pola ${FIELD}` };
}

export interface ArgumentOptions {
  /** Ścieżka z npcs.json → treść promptu z miejscem na `{{argument}}`. */
  prompts: Record<string, string>;
  /** Limit jednego pytania. */
  timeoutMs: number;
}

export class LlmArguments implements ArgumentPort {
  private readonly client: OllamaClient;
  private readonly options: ArgumentOptions;

  constructor(client: OllamaClient, options: ArgumentOptions) {
    this.client = client;
    this.options = options;
  }

  async find(input: string, prompt: string, candidates: NpcArgument[]): Promise<ArgumentVerdict> {
    const template = this.options.prompts[prompt];
    if (template === undefined) throw new Error(`Brak promptu oceny argumentów: ${prompt}`);
    let ms = 0;
    for (const argument of candidates) {
      const r = await classify(this.client, {
        prompt: template.trim().replace('{{argument}}', () => argument.claim),
        input: `Gracz pisze: ${input}`,
        schema: SCHEMA, read: readAnswer, numPredict: 20, timeoutMs: this.options.timeoutMs,
      });
      ms += r.ms;
      // Po pierwszej porażce koniec: przy martwej Ollamie gracz nie czeka na kolejne limity.
      if (!r.ok) return { ok: false, reason: r.reason, detail: r.detail, ms };
      if (r.value) return { ok: true, id: argument.id, ms };
    }
    return { ok: true, id: null, ms };
  }
}
