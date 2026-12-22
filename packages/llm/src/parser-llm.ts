// Parser LLM: zamienia polecenie gracza na komendę dla silnika.
//
// Schemat odpowiedzi powstaje w każdej turze od nowa z zasięgu gracza (TurnScope), więc model
// fizycznie nie może wskazać przedmiotu z innej lokacji ani nieznanego wyjścia. Prompt bierze się
// z content/prompts/parser.md; wejście gracza idzie osobną wiadomością `user`, nigdy do promptu.
import { OTHER, type Command, type Intent, type ParseResult, type ParserPort, type TurnScope } from '@bornit/engine';
import { OllamaError, type OllamaClient } from './ollama.ts';

/** Wartość „nic” w enumach schematu. Silnik dostaje zamiast niej null. */
export const NONE = 'brak';

const INTENTS: Intent[] = ['akcja', 'meta', 'nieznane'];
const FIELDS = ['intent', 'verb', 'object', 'tool', 'target', 'direction'] as const;
type Field = (typeof FIELDS)[number];

/** Dozwolone wartości każdego pola w tej turze. */
export function parserEnums(scope: TurnScope): Record<Field, string[]> {
  const visible = scope.visible.map((o) => o.id);
  const held = scope.inventory.map((o) => o.id);
  return {
    intent: INTENTS,
    verb: [...scope.verbs.map((v) => v.id), NONE],
    object: [...visible, ...held, OTHER, NONE],
    tool: [...held, NONE],
    target: [...visible, NONE],
    direction: [...scope.exits.map((e) => e.id), NONE],
  };
}

export function parserSchema(scope: TurnScope): object {
  const enums = parserEnums(scope);
  return {
    type: 'object',
    properties: Object.fromEntries(FIELDS.map((f) => [f, { type: 'string', enum: enums[f] }])),
    required: [...FIELDS],
  };
}

const describe = (name: string, aliases: string[]) =>
  aliases.length ? `${name} (też: ${aliases.join(', ')})` : name;

/**
 * Wypełnia szablon promptu listami z tej tury: {{czasowniki}}, {{obiekty}}, {{ekwipunek}}, {{wyjscia}}.
 * Listy zmienne stoją w szablonie na końcu, żeby Ollama mogła ponownie użyć policzonego początku.
 */
export function buildParserPrompt(template: string, scope: TurnScope): string {
  const lines = (items: string[]) => (items.length ? items.join('\n') : '(nic)');
  const lists: Record<string, string> = {
    czasowniki: lines(scope.verbs.map((v) => `- ${v.id}: ${v.description} (${v.forms.join(', ')})`)),
    obiekty: lines(scope.visible.map((o) => `- ${o.id}: ${describe(o.name, o.aliases)}${o.kind === 'npc' ? ', postać' : ''}`)),
    ekwipunek: lines(scope.inventory.map((o) => `- ${o.id}: ${describe(o.name, o.aliases)}`)),
    wyjscia: lines(scope.exits.map((e) => `- ${e.id}: ${describe(e.name, e.aliases)}`)),
    rozmowa: scope.talkingTo ? `- ${scope.talkingTo.id}: ${scope.talkingTo.name}` : '(nikt)',
  };
  return template.replace(/\{\{([a-z]+)\}\}/g, (m, name: string) => lists[name] ?? m);
}

/** Sprawdza odpowiedź modelu i zamienia ją na komendę. Silnik i tak sprawdzi ją jeszcze raz. */
export function interpretParserOutput(content: string, scope: TurnScope): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    return { ok: false, reason: 'invalid', detail: 'odpowiedź nie jest JSON-em', raw: content };
  }
  if (typeof data !== 'object' || data === null) {
    return { ok: false, reason: 'invalid', detail: 'odpowiedź nie jest obiektem', raw: content };
  }
  const enums = parserEnums(scope);
  const values = {} as Record<Field, string>;
  for (const f of FIELDS) {
    const v = (data as Record<string, unknown>)[f];
    if (typeof v !== 'string' || !enums[f].includes(v)) {
      return { ok: false, reason: 'invalid', detail: `pole ${f}: wartość spoza listy (${String(v)})`, raw: content };
    }
    values[f] = v;
  }
  const orNull = (v: string) => (v === NONE ? null : v);
  const intent = values.intent as Intent;
  // Przy meta i nieznane model wypełnia resztę pól przypadkowo, więc je pomijamy.
  const command: Command = intent === 'akcja'
    ? {
      intent,
      verb: orNull(values.verb),
      object: orNull(values.object),
      tool: orNull(values.tool),
      target: orNull(values.target),
      direction: orNull(values.direction),
      // Kwoty, numery, hasła i tematy rozmów parser dostanie w kroku 3 kamienia milowego 5.
      value: null,
      topic: null,
    }
    : { intent, verb: null, object: null, tool: null, target: null, direction: null, value: null, topic: null };
  return { ok: true, command, raw: content };
}

export interface LlmParserOptions {
  /** Szablon z content/prompts/parser.md. */
  promptTemplate: string;
  timeoutMs: number;
}

export class LlmParser implements ParserPort {
  private readonly client: OllamaClient;
  private readonly opts: LlmParserOptions;

  constructor(client: OllamaClient, opts: LlmParserOptions) {
    this.client = client;
    this.opts = opts;
  }

  async parse(input: string, scope: TurnScope): Promise<ParseResult> {
    const t0 = performance.now();
    try {
      const { content, ms, promptTokens } = await this.client.chat(
        [
          { role: 'system', content: buildParserPrompt(this.opts.promptTemplate, scope) },
          { role: 'user', content: input },
        ],
        { format: parserSchema(scope), temperature: 0, numPredict: 120, timeoutMs: this.opts.timeoutMs },
      );
      const r = interpretParserOutput(content, scope);
      return r.ok ? { ...r, ms, promptTokens } : { ...r, ms };
    } catch (e) {
      const ms = Math.round(performance.now() - t0);
      if (!(e instanceof OllamaError)) throw e;
      const reason = e.kind === 'timeout' ? 'timeout' : e.kind === 'unavailable' ? 'unavailable' : 'invalid';
      return { ok: false, reason, detail: e.message, ms };
    }
  }
}
