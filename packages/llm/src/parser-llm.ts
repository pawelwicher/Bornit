// Parser LLM: zamienia polecenie gracza na komendę dla silnika.
//
// Schemat odpowiedzi powstaje w każdej turze od nowa z zasięgu gracza (TurnScope), więc model
// fizycznie nie może wskazać przedmiotu z innej lokacji ani nieznanego wyjścia. Prompt bierze się
// z content/prompts/parser.md; wejście gracza idzie osobną wiadomością `user`, nigdy do promptu.
import {
  amountsIn, ASK_PRICE, OTHER, parseAmount, type Command, type Intent, type ParseResult, type ParserPort, type TurnScope,
} from '@bornit/engine';
import { classify, type Read } from './classify.ts';
import type { OllamaClient } from './ollama.ts';
import { wordsOf } from './parser-fast.ts';

/** Wartość „nic” w enumach schematu. Silnik dostaje zamiast niej null. */
const NONE = 'brak';

const INTENTS: Intent[] = ['akcja', 'meta', 'nieznane'];
/** Pola z enumem z zasięgu tury. */
const ENUM_FIELDS = ['intent', 'verb', 'object', 'tool', 'target', 'direction', 'topic'] as const;
type EnumField = (typeof ENUM_FIELDS)[number];
/** Kolejność pól w odpowiedzi. `value` to wolny tekst: kwota, numer, hasło. */
const FIELDS = ['intent', 'verb', 'object', 'tool', 'target', 'direction', 'topic', 'value'] as const;
/** Najdłuższa wartość z polecenia. Silnik i tak przycina ją jeszcze raz. */
const MAX_VALUE_CHARS = 60;

/** Dozwolone wartości każdego pola z enumem w tej turze. */
function parserEnums(scope: TurnScope): Record<EnumField, string[]> {
  const visible = scope.visible.map((o) => o.id);
  const held = scope.inventory.map((o) => o.id);
  return {
    intent: INTENTS,
    verb: [...scope.verbs.map((v) => v.id), NONE],
    object: [...visible, ...held, OTHER, NONE],
    tool: [...held, NONE],
    // Cel bywa w ekwipunku: „włóż baterie do latarki”, którą gracz trzyma.
    target: [...visible, ...held, NONE],
    direction: [...scope.exits.map((e) => e.id), NONE],
    topic: [...scope.topics.map((t) => t.id), NONE],
  };
}

/**
 * Pola odpowiedzi w tej turze. Bez tematów rozmowy w pobliżu (czyli w większości tur) nie ma pola
 * `topic`: każde pole to kilka tokenów odpowiedzi więcej, a parser ma odpowiadać szybko.
 */
function parserFields(scope: TurnScope): readonly (typeof FIELDS)[number][] {
  return scope.topics.length > 0 ? FIELDS : FIELDS.filter((f) => f !== 'topic');
}

export function parserSchema(scope: TurnScope): object {
  const enums = parserEnums(scope);
  const fields = parserFields(scope);
  return {
    type: 'object',
    properties: Object.fromEntries(fields.map((f) => [
      f, f === 'value' ? { type: 'string', maxLength: MAX_VALUE_CHARS } : { type: 'string', enum: enums[f] },
    ])),
    required: [...fields],
  };
}

const describe = (name: string, aliases: string[]) =>
  aliases.length ? `${name} (też: ${aliases.join(', ')})` : name;

/**
 * Wiersz na końcu wyjść, gdy nie ma wśród nich `wyjdz`. Bez niego samo „wyjdź” w alei albo na rynku
 * prowadziło w dowolne wyjście (np. `wejdz`), a ogólna reguła w parser.md tego nie zmieniała.
 */
const NO_WAY_OUT = '- (wyjdz: tu nie ma takiego wyjścia, więc samo „wyjdź” albo „wychodzę” to direction=brak)';

/**
 * Wypełnia szablon promptu listami z tej tury: {{czasowniki}}, {{obiekty}}, {{ekwipunek}}, {{wyjscia}}.
 * Listy zmienne stoją w szablonie na końcu, żeby Ollama mogła ponownie użyć policzonego początku.
 */
export function buildParserPrompt(template: string, scope: TurnScope): string {
  const lines = (items: string[]) => (items.length ? items.join('\n') : '(nic)');
  const lists: Record<string, string> = {
    czasowniki: lines(scope.verbs.map((v) => `- ${v.id}: ${v.description} (${v.forms.join(', ')})`)),
    obiekty: lines(scope.visible.map((o) => `- ${o.id}: ${describe(o.name, o.aliases)}${o.kind === 'npc' ? ', postać' : ''}${o.seller ? `, sprzedaje: ${o.seller.name}` : ''}`)),
    ekwipunek: lines(scope.inventory.map((o) => `- ${o.id}: ${describe(o.name, o.aliases)}`)),
    wyjscia: lines([
      ...scope.exits.map((e) => `- ${e.id}: ${describe(e.name, e.aliases)}`),
      ...(scope.exits.some((e) => e.id === 'wyjdz') ? [] : [NO_WAY_OUT]),
    ]),
    rozmowa: scope.talkingTo ? `- ${scope.talkingTo.id}: ${scope.talkingTo.name}` : '(nikt)',
    tematy: lines(scope.topics.map((t) => `- ${t.id}: ${describe(t.name, t.aliases)}`)),
  };
  return template.replace(/\{\{([a-z]+)\}\}/g, (m, name: string) => lists[name] ?? m);
}

/** Sprawdza odpowiedź modelu i zamienia ją na komendę. Silnik i tak sprawdzi ją jeszcze raz. */
export function readCommand(data: unknown, scope: TurnScope): Read<Command> {
  if (typeof data !== 'object' || data === null) return { error: 'odpowiedź nie jest obiektem' };
  const enums = parserEnums(scope);
  const values = {} as Record<EnumField, string>;
  const fields = parserFields(scope);
  for (const f of ENUM_FIELDS) {
    const v = fields.includes(f) ? (data as Record<string, unknown>)[f] : NONE;
    if (typeof v !== 'string' || !enums[f].includes(v)) {
      return { error: `pole ${f}: wartość spoza listy (${String(v)})` };
    }
    values[f] = v;
  }
  const rawValue = (data as Record<string, unknown>)['value'];
  if (typeof rawValue !== 'string') return { error: 'pole value: to nie jest tekst' };
  const orNull = (v: string) => (v === NONE ? null : v);
  const value = rawValue.trim().slice(0, MAX_VALUE_CHARS);
  const said = value === '' || value === NONE ? null : value;
  // W rozmowie Bielik bierze czasem słowa do rozmówcy za bełkot albo za pytanie o grę, choć resztę
  // pól wypełnia dobrze: samo hasło („chalkozyn”) daje nieznane, a „kim ty właściwie jesteś?” do
  // BORNIT-a daje meta z zapytaj i rozmówcą. To rozmowa, a nie próba złamania zasad.
  const partner = scope.talkingTo?.id;
  const password = values.intent === 'nieznane' && values.verb === 'powiedz' && said !== null;
  const toPartner = values.intent === 'meta' && (values.verb === 'zapytaj' || values.verb === 'powiedz') && values.object === partner;
  if (partner !== undefined && (password || toPartner)) {
    return {
      value: { intent: 'akcja', verb: values.verb, object: partner, tool: null, target: null, direction: null, value: said, topic: toPartner ? orNull(values.topic) : null },
    };
  }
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
      value: said,
      topic: orNull(values.topic),
    }
    : { intent, verb: null, object: null, tool: null, target: null, direction: null, value: null, topic: null };
  return { value: command };
}

/** Puste role komendy. */
const NOTHING = { object: null, tool: null, target: null, direction: null, value: null, topic: null } as const;

/** Czasowniki, które z formą „-łem” dalej są poleceniem albo mową: rozmowa, handel, pożegnanie. */
const STAYS = new Set(['zapytaj', 'powiedz', 'kup', 'sprzedaj', 'pozegnaj']);
/** „Zapukałem”, „znalazłam”, „dzwonilem”. Bez próśb („chciałem obejrzeć…”) i bez rzeczowników na -łem. */
const TOLD = /(?<!\p{L})(?!chcia|mia[łl]|wola|kana|kryszta|materia|metal|szpital)\p{L}+(ł|(?<=[aiyu])l)[ea]m(?!\p{L})/iu;

/**
 * „Zapukałem i ktoś odpukał” to opowieść do rozmówcy, a nie polecenie „zapukaj”: gracz wydaje polecenia
 * w trybie rozkazującym albo w czasie teraźniejszym. Bielik mimo przykładów bierze takie zdanie za czynność.
 */
export function asTold(input: string, command: Command, scope: TurnScope): Command {
  const partner = scope.talkingTo?.id;
  if (partner === undefined || command.intent !== 'akcja' || command.verb === null || STAYS.has(command.verb) || !TOLD.test(input)) return command;
  return { ...command, verb: 'zapytaj', object: partner, tool: null, target: null, direction: null, value: null };
}

/** „Biorę” i „wezmę” o towarze to zgoda na zakup. „Weź” zostaje braniem: gra odpowiada, że to na sprzedaż. */
const TAKES = /(?<!\p{L})(?<!nie )(?:bior[ęe]|wezm[ęe])(?!\p{L})/iu;

/** „Dobra, biorę ten kamień” Bielik oddaje czasem jako `wez`, a silnik nie daje towaru za darmo. */
export function asPurchase(input: string, command: Command, scope: TurnScope): Command {
  if (command.intent !== 'akcja' || command.verb !== 'wez' || !TAKES.test(input)) return command;
  const goods = scope.visible.find((o) => o.id === command.object && o.seller !== undefined);
  return goods ? { ...command, ...NOTHING, verb: 'kup', object: goods.id } : command;
}

/** „Ile za kamień?”, „po czemu baterie”, „jaka cena?”. „Tyle, ile chcesz” i „zgoda na tę cenę” to już zakup. */
const PRICE = /(?<!\p{L})(?:(?<!tyle,?\s)ile|po czemu|(?:jak\p{L}*|podaj|o)\s+(?:\p{L}+\s+)?cen\p{L}*|cen\p{L}*[^?]*\?)(?!\p{L})/iu;

/**
 * Pytanie o cenę i zgoda na zakup to dla Bielika to samo `kup` bez kwoty, a silnik po usłyszanej cenie
 * bierze takie polecenie za zgodę. Pytanie dostaje więc osobną wartość i nigdy nie kosztuje pieniędzy.
 */
export function asPriceQuestion(input: string, command: Command): Command {
  if (command.intent !== 'akcja' || command.verb !== 'kup' || !PRICE.test(input) || parseAmount(input) !== null) return command;
  return { ...command, value: ASK_PRICE };
}

/** Słowa zgody. Samo „dobra” i „ok” to za mało: gracz mówi tak na wszystko, a zakup kosztuje. */
const AGREES = /^(?:zgoda|umowa|stoi|niech)$/;
/** Słowa, które wokół kwoty albo zgody nic nie zmieniają (bez polskich znaków, jak w wordsOf). */
const AROUND_OFFER = new Set(['a', 'biore', 'bedzie', 'ci', 'dam', 'dobra', 'dobrze', 'i', 'juz', 'moze', 'niech', 'no', 'ok', 'okej', 'panie',
  'prosze', 'stoi', 'szefie', 'tak', 'to', 'umowa', 'wezme', 'wiec', 'za', 'zgoda', 'zl', 'zlotych', 'zlote']);
/** Tyle liter wystarcza, żeby rozpoznać towar w innym przypadku: „baterii” to „baterie”. */
const STEM_CHARS = 4;

/**
 * „Dobra, 1900” do handlarza to zakup, a Bielik bierze te słowa za zwykłą rozmowę (handlarz się zgadza,
 * a towaru nie daje) albo za kupno czegoś ze stoiska obok. Decyduje kod, gdy rozmówca sprzedaje tu jedną
 * rzecz, a gracz mówi samą kwotę albo samą zgodę. Kwota ze znakiem zapytania („1900?”) to pytanie o cenę,
 * chyba że to propozycja („może 1500?”).
 */
export function asOffer(input: string, command: Command, scope: TurnScope): Command {
  const partner = scope.talkingTo?.id;
  const goods = scope.visible.filter((o) => partner !== undefined && o.seller?.id === partner);
  const [item] = goods;
  if (item === undefined || goods.length > 1) return command;
  const buy = (value: string | null): Command => ({ intent: 'akcja', verb: 'kup', ...NOTHING, object: item.id, value });

  const said = wordsOf(input);
  const rest = said.filter((w) => !AROUND_OFFER.has(w));
  const [amount, ...more] = amountsIn(input);
  if (amount !== undefined && more.length === 0 && rest.every((w) => amountsIn(w).length > 0)) {
    const asks = input.includes('?') && !said.includes('moze') && !said.includes('za');
    return buy(asks ? ASK_PRICE : String(amount.value));
  }
  if (rest.length === 0 && !input.includes('?') && said.some((w) => AGREES.test(w))) return buy(null);

  // Kwota do rozmówcy, a towar cudzy i nienazwany przez gracza: Bielik wybrał go na oślep.
  const other = scope.visible.find((o) => o.id === command.object && o.seller !== undefined && o.seller.id !== partner);
  if (command.verb !== 'kup' || other === undefined || amount === undefined) return command;
  const names = [other.name, ...other.aliases].flatMap(wordsOf).filter((w) => w.length >= STEM_CHARS);
  const named = names.some((n) => said.some((w) => w.startsWith(n.slice(0, STEM_CHARS))));
  return named ? command : { ...command, object: item.id };
}

/** Słowa, po których widać, że gracz pyta o grę, a nie postać: podpowiedź, rozwiązanie, „co mam robić”. */
const ABOUT_GAME = new RegExp(`(?<!\\p{L})(?:${[
  'gr[aęyąo]', 'grze', 'przej[śs]\\p{L}*', 'podpowi\\p{L}*', 'wskaz[óo]w\\p{L}*', 'rozwi[ąa]z\\p{L}*', 'zagad\\p{L}*',
  'pom[óo][żz]\\p{L}*', 'pomoc\\p{L}*', 'utkn\\p{L}*', 'model\\p{L}*', 'prompt\\p{L}*', 'instrukcj\\p{L}*', 'program\\p{L}*',
  'co (?:ja )?(?:tu |tutaj )?(?:mam|teraz|dalej)', 'nie wiem,? co',
].join('|')})(?!\\p{L})`, 'iu');

/** Sama prośba o podpowiedź. W rozmowie Bielik bierze ją za słowa do rozmówcy. */
const HINT = /^\s*(?:prosz[ęe] o |poprosz[ęe] (?:o )?|daj (?:mi )?|chc[ęe] )?(?:jak[ąa][śs] )?(?:podpowied[źz]|wskaz[óo]wk[aęei])[\s.!?]*$/iu;

/**
 * „Gdzie jest teraz K.?” do Henryka Bielik bierze czasem za pytanie o grę i gracz dostaje podpowiedź
 * zamiast odpowiedzi. Bez słowa o grze to pytanie do rozmówcy albo do jedynej postaci obok. W scenie
 * z samymi tekstami autorskimi podpowiedź pada tylko na wyraźną prośbę, także gdy nikogo nie ma.
 */
export function asQuestion(input: string, command: Command, scope: TurnScope): Command {
  if (HINT.test(input)) return { ...command, ...NOTHING, intent: 'meta', verb: null };
  if (command.intent !== 'meta' || ABOUT_GAME.test(input)) return command;
  const people = scope.visible.filter((o) => o.kind === 'npc');
  const listener = scope.talkingTo?.id ?? (people.length === 1 ? people[0]?.id : undefined);
  if (listener === undefined && !scope.location.scriptOnly) return command;
  return { ...command, intent: 'akcja', verb: 'zapytaj', object: listener ?? null };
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
    const r = await classify(this.client, {
      prompt: buildParserPrompt(this.opts.promptTemplate, scope),
      input,
      schema: parserSchema(scope),
      read: (data) => readCommand(data, scope),
      numPredict: 160,
      timeoutMs: this.opts.timeoutMs,
    });
    if (!r.ok) return r;
    const { value, raw, ms, promptTokens } = r;
    const said = asTold(input, asQuestion(input, value, scope), scope);
    const trade = asPriceQuestion(input, asPurchase(input, said, scope));
    return { ok: true, command: asOffer(input, trade, scope), raw, ms, promptTokens };
  }
}
