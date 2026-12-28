// Składa świat z danych (ContentBundle). Rzuca WorldError, gdy dane nie dają się złożyć
// (zdublowane id, zepsute teksty). Spójność odwołań sprawdza osobno validate.ts.
import { parseTexts, TextsError } from './texts.ts';
import type {
  ContentBundle, ExitDef, GameEvent, Hint, Id, Item, Location, Npc, Rule, Secret, TextKey, VerbDef, World,
} from './world.ts';

/** Domyślnie postać pamięta 8 ostatnich wymian. */
const DEFAULT_MEMORY = 8;

/** Progi kolorów temperatury w HUD-zie, gdy game.json ich nie podaje. */
const DEFAULT_HEAT_LEVELS = { warm: 38, hot: 43 };

export class WorldError extends Error {
  override name = 'WorldError';
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Nie da się wczytać świata:\n- ${problems.join('\n- ')}`);
    this.problems = problems;
  }
}

export function loadWorld(bundle: ContentBundle): World {
  const problems: string[] = [];

  const index = <T extends { id: Id }>(kind: string, list: T[]): Record<Id, T> => {
    const out: Record<Id, T> = {};
    for (const x of list) {
      if (x.id in out) problems.push(`${kind}: id ${x.id} występuje dwa razy`);
      out[x.id] = x;
    }
    return out;
  };

  const verbs: Record<Id, VerbDef> = index('czasowniki', bundle.verbs);

  const locations = index('lokacje', bundle.locations.map((d): Location => ({
    id: d.id,
    name: d.name,
    aliases: d.aliases ?? [],
    scene: d.scene ?? null,
    text: d.text,
    exits: Object.fromEntries(Object.entries(d.exits ?? {}).map(
      ([dir, e]): [Id, ExitDef] => [dir, typeof e === 'string' ? { to: e } : e],
    )),
    objects: d.objects ?? [],
    npcs: d.npcs ?? [],
    scriptOnly: d.scriptOnly ?? false,
    defaultText: d.defaultText ?? null,
    travel: d.travel ?? null,
    knownWhen: d.knownWhen ?? [],
    onEnter: d.onEnter ?? [],
    ambient: d.ambient ?? null,
  })));
  addTravelExits(locations);

  const items = index('przedmioty', bundle.items.map((d): Item => ({
    id: d.id,
    name: d.name,
    acc: d.acc ?? d.name,
    aliases: d.aliases ?? [],
    text: d.text,
    hereText: d.hereText ?? null,
    readText: d.readText ?? null,
    portable: d.portable ?? false,
    visibleWhen: d.visibleWhen ?? [],
    price: d.price ?? null,
    minPrice: d.minPrice ?? null,
    seller: d.seller ?? null,
    sellTo: d.sellTo ?? null,
    onBuy: d.onBuy ?? [],
    onSell: d.onSell ?? [],
  })));

  const npcs = index('postacie', bundle.npcs.map((d): Npc => ({
    id: d.id,
    name: d.name,
    acc: d.acc ?? d.name,
    aliases: d.aliases ?? [],
    text: d.text,
    hereText: d.hereText ?? null,
    phases: (d.phases ?? []).map((p) => ({ id: p.id, until: p.until ?? null, prompt: p.prompt })),
    facts: (d.facts ?? []).map((f) => ({ id: f.id, text: f.text, revealWhen: f.revealWhen ?? [] })),
    fallbackText: d.fallbackText ?? null,
    farewell: d.farewell ?? null,
    memory: d.memory?.lastExchanges ?? DEFAULT_MEMORY,
    topics: (d.topics ?? []).map((t) => ({ id: t.id, name: t.name, aliases: t.aliases ?? [], when: t.when ?? [] })),
    arguments: d.arguments
      ? { ...d.arguments, when: d.arguments.when ?? [], list: d.arguments.list.map((a) => ({ ...a, when: a.when ?? [] })) }
      : null,
    phone: d.phone ?? false,
    uppercase: d.uppercase ?? false,
  })));

  // Przedmioty i postacie dzielą jedną przestrzeń nazw: parser LLM dostaje je w jednym enumie.
  for (const id of Object.keys(npcs)) {
    if (id in items) problems.push(`id ${id} jest jednocześnie przedmiotem i postacią`);
  }

  index('reguły', bundle.rules);
  const rules = bundle.rules.map((d, order): Rule => {
    const r = {
      id: d.id,
      verbs: Array.isArray(d.verb) ? d.verb : [d.verb],
      object: d.object ?? null,
      tool: d.tool ?? null,
      target: d.target ?? null,
      at: d.at ?? null,
      topic: d.topic ?? null,
      when: d.when ?? [],
      effects: d.effects,
      else: d.else ?? null,
      specificity: 0,
      order,
    };
    r.specificity = [r.object, r.tool, r.target, r.at, r.topic].filter((x) => x !== null).length;
    return r;
  });

  const eventDefs = bundle.events ?? [];
  index('zdarzenia', eventDefs);
  const events = eventDefs.map((d): GameEvent => ({ id: d.id, when: d.when, effects: d.effects, repeat: d.repeat ?? false }));

  const hintDefs = bundle.hints ?? [];
  index('podpowiedzi', hintDefs);
  const hints = hintDefs.map((d): Hint => ({ id: d.id, when: d.when ?? [], done: d.done, texts: d.texts }));

  index('sekrety', bundle.secrets);
  const secrets = bundle.secrets.map((d): Secret => ({
    id: d.id,
    patterns: d.patterns.map((p) => {
      try {
        return new RegExp(p, 'iu');
      } catch (e) {
        problems.push(`sekret ${d.id}: zły wzorzec „${p}”: ${(e as Error).message}`);
        return /(?!)/;
      }
    }),
    activeUntil: d.activeUntil ?? null,
  }));

  const texts: Record<TextKey, string> = {};
  for (const file of bundle.texts) {
    try {
      for (const [k, v] of Object.entries(parseTexts(file.content, file.name))) {
        if (k in texts) problems.push(`${file.name}: klucz ${k} jest już w innym pliku`);
        texts[k] = v;
      }
    } catch (e) {
      if (e instanceof TextsError) problems.push(e.message);
      else throw e;
    }
  }

  if (problems.length) throw new WorldError(problems);

  return {
    game: {
      ...bundle.game,
      flags: bundle.game.flags ?? [],
      money: bundle.game.money ?? 0,
      heatLevels: bundle.game.heatLevels ?? DEFAULT_HEAT_LEVELS,
      audio: bundle.game.audio ?? { ambients: [], sounds: [] },
      opening: bundle.game.opening ?? { ambient: null, pages: [] },
    },
    verbs,
    locations,
    items,
    npcs,
    rules,
    events,
    hints,
    secrets,
    texts,
  };
}

/**
 * Miejsca w mieście (z `travel`) są dostępne z każdego innego miejsca w mieście: wyjście
 * nazywa się jak lokacja docelowa (`gielda`), a gracz mówi „idź na giełdę”. Wyjście wpisane
 * w danych ręcznie (np. sąsiednia aleja o minutę drogi) ma pierwszeństwo.
 */
function addTravelExits(locations: Record<Id, Location>): void {
  const places = Object.values(locations).filter((l) => l.travel !== null);
  for (const from of places) {
    if (from.travel?.oneWay) continue;
    const reachable = new Set(Object.values(from.exits).map((e) => e.to));
    for (const to of places) {
      const t = to.travel;
      if (to.id === from.id || reachable.has(to.id) || to.id in from.exits || t === null) continue;
      const exit: ExitDef = { to: to.id, minutes: t.minutes, travel: true };
      if (t.knownWhen?.length) exit.visibleWhen = t.knownWhen;
      if (t.when?.length) exit.when = t.when;
      if (t.else !== undefined) exit.else = t.else;
      from.exits[to.id] = exit;
    }
  }
}
