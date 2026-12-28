// Spójność danych świata: czy wszystko, do czego dane się odwołują, istnieje.
// Błędy (error) psują grę, ostrzeżenia (warning) to rzeczy podejrzane, np. nieużywany tekst.
import { parseCondition } from './conditions.ts';
import { priceRefs, SYS, SYS_DEFAULT_PREFIX, SYSTEM_VERBS, TRADE, TRADE_VERBS } from './rules.ts';
import { SCENE_PATH_RE } from './scenes.ts';
import { isGameTime, isTimeSpec } from './state.ts';
import { textRefKeys } from './texts.ts';
import type { AmbientRef, Condition, Effect, Id, SceneRef, SceneVariant, TextKey, TextRef, World } from './world.ts';
import { INVENTORY, VERB_NEEDS } from './world.ts';

export interface Issue {
  level: 'error' | 'warning';
  where: string;
  message: string;
}

const ID_RE = /^[a-z0-9_]+$/;
/** Wartości zarezerwowane w schemacie parsera i w stanie gry. */
const RESERVED_IDS = new Set(['inne', 'brak', INVENTORY]);

export function validateWorld(world: World): Issue[] {
  const issues: Issue[] = [];
  const error = (where: string, message: string) => issues.push({ level: 'error', where, message });
  const warn = (where: string, message: string) => issues.push({ level: 'warning', where, message });

  const usedTexts = new Set<TextKey>();
  const flagsRead = new Map<string, string>();
  const flagsSet = new Set<string>(world.game.flags);
  // Znaczniki tur i liczniki: jak flagi, czytane bez ustawiania to literówka.
  const marksRead = new Map<string, string>();
  const marksSet = new Set<string>();
  const countersRead = new Map<string, string>();
  const countersSet = new Set<string>();
  /** Gdzie dane wracają do punktu zapisu i czy jakiś punkt w ogóle powstaje. */
  let restoreAt: string | null = null;
  let checkpointSet = false;

  const checkId = (where: string, id: Id) => {
    if (!ID_RE.test(id)) error(where, `id „${id}” musi być w snake_case bez polskich znaków`);
    if (RESERVED_IDS.has(id)) error(where, `id „${id}” jest zarezerwowane`);
  };
  const checkText = (where: string, key: TextKey) => {
    usedTexts.add(key);
    if (!(key in world.texts)) error(where, `brak tekstu ${key}`);
  };
  /** `allowValue`: warunek `value=` ma sens tylko w regułach, bo tylko tam jest polecenie gracza. */
  const checkConditions = (where: string, conds: Condition[], allowHere = true, allowValue = false) => {
    for (const cond of conds) {
      const c = parseCondition(cond);
      if (!c) { error(where, `zły warunek „${cond}”`); continue; }
      if (c.kind === 'value') {
        if (!allowValue) error(where, `warunek ${cond}: value= działa tylko w regułach`);
        continue;
      }
      if (c.kind === 'money' || c.kind === 'time' || c.kind === 'temp') continue;
      if (c.kind === 'since') { if (!marksRead.has(c.arg)) marksRead.set(c.arg, where); continue; }
      if (c.kind === 'count') { if (!countersRead.has(c.arg)) countersRead.set(c.arg, where); continue; }
      if (c.kind === 'flag' && !flagsRead.has(c.arg)) flagsRead.set(c.arg, where);
      if (c.kind === 'has' && !(c.arg in world.items)) error(where, `warunek ${cond}: nieznany przedmiot`);
      if (c.kind === 'here' && !(c.arg in world.items) && !(c.arg in world.npcs)) {
        error(where, `warunek ${cond}: nieznany obiekt`);
      }
      if (c.kind === 'here' && !allowHere) error(where, `warunek ${cond}: here: nie wolno tu użyć, bo zależy od miejsca gracza`);
      if (c.kind === 'at' && !(c.arg in world.locations)) error(where, `warunek ${cond}: nieznana lokacja`);
    }
  };
  const checkTextRef = (where: string, ref: TextRef | null) => {
    if (ref === null) return;
    for (const key of textRefKeys(ref)) checkText(where, key);
    if (typeof ref !== 'string') for (const v of ref) checkConditions(where, v.when ?? []);
  };

  // Gra
  const { start, minutesPerTurn, money } = world.game;
  if (!(start.location in world.locations)) error('game.json', `nieznana lokacja startowa ${start.location}`);
  if (!isGameTime(start.time)) error('game.json', `zły czas startu „${start.time}” (wzór: 1987-11-28T08:15)`);
  if (!(minutesPerTurn > 0)) error('game.json', 'minutesPerTurn musi być większe od zera');
  if (!Number.isInteger(money) || money < 0) error('game.json', 'money musi być liczbą całkowitą od 0');
  const { warm, hot } = world.game.heatLevels;
  if (!Number.isFinite(warm) || !Number.isFinite(hot) || warm >= hot) error('game.json', 'heatLevels: warm musi być niższe niż hot');
  const positive = (n: number) => Number.isInteger(n) && n > 0;
  const { ambients, sounds } = world.game.audio;
  for (const [kind, ids] of [['ambients', ambients], ['sounds', sounds]] as const) {
    const seen = new Set<Id>();
    for (const id of ids) {
      checkId(`game.json, audio.${kind}`, id);
      if (seen.has(id)) error('game.json', `audio.${kind}: ${id} występuje dwa razy`);
      seen.add(id);
    }
  }
  const ambientsUsed = new Set<Id>();

  // Ekran tytułowy i intro
  const { opening } = world.game;
  for (const { where, ambient } of [
    { where: 'game.json, opening', ambient: opening.ambient },
    ...opening.pages.map((p, i) => ({ where: `game.json, intro ${i + 1}`, ambient: p.ambient })),
  ]) {
    if (ambient === null) continue;
    ambientsUsed.add(ambient);
    if (!ambients.includes(ambient)) error(where, `dźwięk tła ${ambient} nie jest na liście audio.ambients w game.json`);
  }
  opening.pages.forEach((p, i) => {
    checkText(`game.json, intro ${i + 1}`, p.text);
    if (!SCENE_PATH_RE.test(p.scene)) error(`game.json, intro ${i + 1}`, `grafika „${p.scene}” musi mieć postać scenes/<nazwa>.png, nazwa w snake_case`);
  });

  // Czasowniki
  for (const v of Object.values(world.verbs)) {
    checkId(`czasownik ${v.id}`, v.id);
    if (v.simple !== undefined && !VERB_NEEDS.includes(v.simple)) error(`czasownik ${v.id}`, `simple: nieznana wartość ${String(v.simple)}`);
  }
  for (const v of SYSTEM_VERBS) if (!(v in world.verbs)) error('verbs.json', `brak czasownika systemowego ${v}`);

  // Teksty systemowe
  for (const key of Object.values(SYS)) checkText('silnik', key);

  // Lokacje
  const placedItems = new Map<Id, Id>();
  const checkSceneRef = (where: string, ref: SceneRef | null) => {
    if (ref === null) return;
    const variants = typeof ref === 'string' ? [{ scene: ref }] : ref;
    if (variants.length === 0) error(where, 'pusta lista grafik: bez grafiki pomiń pole scene');
    variants.forEach((v: SceneVariant, i) => {
      // Serwer podaje grafikę po nazwie, więc ścieżka musi się dać z niej odtworzyć.
      if (!SCENE_PATH_RE.test(v.scene)) error(where, `grafika „${v.scene}” musi mieć postać scenes/<nazwa>.png, nazwa w snake_case`);
      checkConditions(`${where}, grafika ${v.scene}`, v.when ?? []);
      const last = i === variants.length - 1;
      if (!last && !v.when?.length) error(where, `grafika ${v.scene} bez warunków zasłania następne warianty: musi być ostatnia`);
      if (last && v.when?.length) warn(where, `ostatnia grafika ${v.scene} ma warunki: lokacja może zostać bez grafiki`);
    });
  };

  const checkAmbientRef = (where: string, ref: AmbientRef | null) => {
    if (ref === null) return;
    const variants = typeof ref === 'string' ? [{ ambient: ref }] : ref;
    if (variants.length === 0) error(where, 'pusta lista dźwięków tła: bez dźwięku pomiń pole ambient');
    variants.forEach((v: { ambient: Id; when?: Condition[] }, i) => {
      ambientsUsed.add(v.ambient);
      if (!ambients.includes(v.ambient)) error(where, `dźwięk tła ${v.ambient} nie jest na liście audio.ambients w game.json`);
      checkConditions(`${where}, dźwięk tła ${v.ambient}`, v.when ?? []);
      const last = i === variants.length - 1;
      if (!last && !v.when?.length) error(where, `dźwięk tła ${v.ambient} bez warunków zasłania następne warianty: musi być ostatni`);
      if (last && v.when?.length) warn(where, `ostatni dźwięk tła ${v.ambient} ma warunki: lokacja może zostać w ciszy`);
    });
  };

  const placedNpcs = new Map<Id, Id>();
  for (const loc of Object.values(world.locations)) {
    const where = `lokacja ${loc.id}`;
    checkId(where, loc.id);
    checkTextRef(where, loc.text);
    checkSceneRef(where, loc.scene);
    checkAmbientRef(where, loc.ambient);
    if (loc.defaultText !== null) checkText(where, loc.defaultText);
    for (const [dir, exit] of Object.entries(loc.exits)) {
      if (exit.travel) continue; // dorobione z travel innej lokacji, sprawdzane niżej raz, przy niej
      checkId(`${where}, wyjście ${dir}`, dir);
      if (!(exit.to in world.locations)) error(where, `wyjście ${dir} prowadzi do nieznanej lokacji ${exit.to}`);
      checkConditions(`${where}, wyjście ${dir}`, exit.visibleWhen ?? [], false);
      checkConditions(`${where}, wyjście ${dir}`, exit.when ?? []);
      if (exit.else !== undefined) checkText(`${where}, wyjście ${dir}`, exit.else);
      if (exit.minutes !== undefined && !positive(exit.minutes)) error(`${where}, wyjście ${dir}`, 'minutes musi być liczbą całkowitą od 1');
      for (const id of exit.via ?? []) {
        if (!loc.objects.includes(id)) error(`${where}, wyjście ${dir}`, `via: ${id} to nie przedmiot tej lokacji`);
      }
    }
    checkConditions(`${where}, knownWhen`, loc.knownWhen, false);
    if (loc.travel !== null) {
      if (!positive(loc.travel.minutes)) error(`${where}, travel`, 'minutes musi być liczbą całkowitą od 1');
      checkConditions(`${where}, travel`, loc.travel.knownWhen ?? [], false);
      checkConditions(`${where}, travel`, loc.travel.when ?? []);
      if (loc.travel.else !== undefined) checkText(`${where}, travel`, loc.travel.else);
    }
    loc.onEnter.forEach((block, i) => {
      const w = `${where}, onEnter ${i + 1}`;
      checkConditions(w, block.when ?? []);
      for (const e of block.effects) {
        if ('goto' in e) error(w, 'goto przy wejściu do lokacji jest zabronione (pętla przejść)');
        else checkEffect(w, e);
      }
    });
    for (const id of loc.objects) {
      if (!(id in world.items)) error(where, `nieznany przedmiot ${id}`);
      const other = placedItems.get(id);
      if (other) error(where, `przedmiot ${id} leży już w lokacji ${other}`);
      placedItems.set(id, loc.id);
    }
    for (const id of loc.npcs) {
      if (!(id in world.npcs)) error(where, `nieznana postać ${id}`);
      if (world.npcs[id]?.phone) error(where, `postać ${id} mówi przez telefon, więc nie stoi w żadnej lokacji`);
      const other = placedNpcs.get(id);
      if (other) error(where, `postać ${id} jest już w lokacji ${other}`);
      placedNpcs.set(id, loc.id);
    }
    // Dwa obiekty o tej samej nazwie w jednym miejscu mylą parser.
    const names = new Map<string, Id>();
    const addName = (name: string, id: Id) => {
      const n = name.trim().toLowerCase();
      const prev = names.get(n);
      if (prev !== undefined && prev !== id) warn(where, `nazwa „${name}” pasuje do ${prev} i ${id}`);
      names.set(n, id);
    };
    for (const id of [...loc.objects, ...loc.npcs]) {
      const o = world.items[id] ?? world.npcs[id];
      if (o) for (const n of [o.name, ...o.aliases]) addName(n, id);
    }
  }

  // Przedmioty i postacie
  for (const item of Object.values(world.items)) {
    const where = `przedmiot ${item.id}`;
    checkId(where, item.id);
    checkTextRef(where, item.text);
    checkTextRef(where, item.hereText);
    checkTextRef(where, item.readText);
    checkConditions(where, item.visibleWhen, false);
    const isPresent = (id: Id) => id in world.npcs || id in world.items;
    if (item.price !== null) {
      if (!positive(item.price)) error(where, 'price musi być liczbą całkowitą od 1');
      if (item.seller === null) error(where, 'przedmiot z ceną potrzebuje sprzedawcy (seller)');
      if (!item.portable) error(where, 'przedmiot z ceną musi dać się zabrać (portable)');
    }
    if (item.minPrice !== null) {
      if (item.price === null) error(where, 'minPrice bez price');
      else if (!positive(item.minPrice) || item.minPrice > item.price) error(where, 'minPrice musi być od 1 do price');
    }
    if (item.seller !== null) {
      if (!isPresent(item.seller)) error(where, `seller: nieznany sprzedawca ${item.seller}`);
      if (item.price === null) error(where, 'sprzedawca bez ceny (price)');
    }
    if (item.sellTo !== null) {
      if (!isPresent(item.sellTo.buyer)) error(where, `sellTo: nieznany kupiec ${item.sellTo.buyer}`);
      if (!positive(item.sellTo.price)) error(where, 'sellTo.price musi być liczbą całkowitą od 1');
      if (!item.portable) error(where, 'przedmiot na sprzedaż musi dać się zabrać (portable)');
    }
    if (item.onBuy.length && item.price === null) error(where, 'onBuy bez ceny (price)');
    if (item.onSell.length && item.sellTo === null) error(where, 'onSell bez kupca (sellTo)');
    for (const e of [...item.onBuy, ...item.onSell]) checkEffect(where, e);
  }
  // Handel: teksty i czasowniki potrzebne dopiero wtedy, gdy coś ma cenę albo kupca.
  const items = Object.values(world.items);
  if (items.some((i) => i.price !== null)) {
    if (!(TRADE_VERBS.buy in world.verbs)) error('verbs.json', `coś ma cenę, więc potrzebny czasownik ${TRADE_VERBS.buy}`);
    for (const key of [TRADE.notForSale, TRADE.noSeller, TRADE.ask, TRADE.bought, TRADE.tooLow, TRADE.comesDown,
      TRADE.wontBudge, TRADE.insulted, TRADE.cantAfford, TRADE.mustBuy]) checkText('handel', key);
  }
  if (items.some((i) => i.sellTo !== null)) {
    if (!(TRADE_VERBS.sell in world.verbs)) error('verbs.json', `coś ma kupca, więc potrzebny czasownik ${TRADE_VERBS.sell}`);
    for (const key of [TRADE.noBuyer, TRADE.sold]) checkText('handel', key);
  }
  for (const npc of Object.values(world.npcs)) {
    const where = `postać ${npc.id}`;
    checkId(where, npc.id);
    checkTextRef(where, npc.text);
    checkTextRef(where, npc.hereText);
    const unique = (kind: string, ids: Id[]) => {
      const seen = new Set<Id>();
      for (const id of ids) {
        if (seen.has(id)) error(where, `${kind} ${id} występuje dwa razy`);
        seen.add(id);
      }
    };
    // Fazy i fakty nie mogą zależeć od miejsca gracza (here:), bo postać jest jedna w całej grze.
    for (const p of npc.phases) {
      checkId(`${where}, faza ${p.id}`, p.id);
      if (!p.prompt.trim()) error(`${where}, faza ${p.id}`, 'brak promptu');
      if (p.until !== null) checkConditions(`${where}, faza ${p.id}`, [p.until], false);
    }
    unique('faza', npc.phases.map((p) => p.id));
    for (const f of npc.facts) {
      checkId(`${where}, fakt ${f.id}`, f.id);
      checkText(`${where}, fakt ${f.id}`, f.text);
      checkConditions(`${where}, fakt ${f.id}`, f.revealWhen, false);
    }
    unique('fakt', npc.facts.map((f) => f.id));
    checkTextRef(where, npc.fallbackText);
    if (npc.farewell !== null) checkText(where, npc.farewell);
    if (!Number.isInteger(npc.memory) || npc.memory < 1) error(where, 'memory.lastExchanges musi być liczbą całkowitą od 1');
    if (npc.phases.length > 0 && npc.fallbackText === null) {
      error(where, 'postać mówi głosem Bielika (ma fazy), więc potrzebuje fallbackText na wypadek, gdy Bielik zawiedzie');
    }
    if (npc.phases.length === 0 && npc.facts.length > 0) {
      warn(where, 'postać bez faz nie mówi głosem Bielika, więc jej fakty nie są używane');
    }
    for (const t of npc.topics) {
      checkId(`${where}, temat ${t.id}`, t.id);
      if (!t.name.trim()) error(`${where}, temat ${t.id}`, 'brak nazwy tematu dla promptu parsera');
      checkConditions(`${where}, temat ${t.id}`, t.when);
    }
    unique('temat', npc.topics.map((t) => t.id));
    if (npc.arguments !== null) {
      const args = npc.arguments;
      if (!args.prompt.trim()) error(`${where}, argumenty`, 'brak promptu');
      if (!Number.isInteger(args.needed) || args.needed < 1 || args.needed > args.list.length) {
        error(`${where}, argumenty`, `needed musi być liczbą od 1 do ${args.list.length} (tyle jest argumentów)`);
      }
      checkConditions(`${where}, argumenty`, args.when);
      for (const e of args.effects) checkEffect(`${where}, argumenty`, e);
      for (const a of args.list) {
        checkId(`${where}, argument ${a.id}`, a.id);
        if (!a.claim.trim()) error(`${where}, argument ${a.id}`, 'brak zdania dla modelu (claim)');
        checkConditions(`${where}, argument ${a.id}`, a.when);
        for (const e of a.effects) checkEffect(`${where}, argument ${a.id}`, e);
      }
      unique('argument', args.list.map((a) => a.id));
    }
  }

  // Reguły
  const isObject = (id: Id) => id in world.items || id in world.npcs;
  for (const rule of world.rules) {
    const where = `reguła ${rule.id}`;
    checkId(where, rule.id);
    for (const v of rule.verbs) if (!(v in world.verbs)) error(where, `nieznany czasownik ${v}`);
    if (rule.object !== null && !isObject(rule.object)) error(where, `nieznany obiekt ${rule.object}`);
    if (rule.tool !== null && !(rule.tool in world.items)) error(where, `nieznane narzędzie ${rule.tool}`);
    if (rule.target !== null && !isObject(rule.target)) error(where, `nieznany cel ${rule.target}`);
    if (rule.at !== null && !(rule.at in world.locations)) error(where, `nieznana lokacja ${rule.at}`);
    if (rule.topic !== null) {
      // Temat musi znać postać z reguły, a bez postaci w regule którakolwiek.
      const owners = rule.object !== null && rule.object in world.npcs ? [world.npcs[rule.object]] : Object.values(world.npcs);
      if (!owners.some((n) => n?.topics.some((t) => t.id === rule.topic))) error(where, `nieznany temat ${rule.topic}`);
    }
    checkConditions(where, rule.when, true, true);
    for (const e of [...rule.effects, ...(rule.else ?? [])]) checkEffect(where, e);
  }

  function checkEffect(where: string, e: Effect): void {
    if ('text' in e) checkText(where, e.text);
    else if ('quote' in e) checkText(where, e.quote);
    else if ('startTalk' in e) { if (!(e.startTalk in world.npcs)) error(where, `startTalk: nieznana postać ${e.startTalk}`); }
    else if ('say' in e) {
      checkText(where, e.say.text);
      if (!(e.say.npc in world.npcs)) error(where, `say: nieznana postać ${e.say.npc}`);
    } else if ('setFlag' in e) { checkId(where, e.setFlag); flagsSet.add(e.setFlag); }
    else if ('clearFlag' in e) flagsSet.add(e.clearFlag);
    else if ('take' in e) { if (!(e.take in world.items)) error(where, `take: nieznany przedmiot ${e.take}`); }
    else if ('drop' in e) { if (!(e.drop in world.items)) error(where, `drop: nieznany przedmiot ${e.drop}`); }
    else if ('moveItem' in e) {
      if (!(e.moveItem.item in world.items)) error(where, `moveItem: nieznany przedmiot ${e.moveItem.item}`);
      const to = e.moveItem.to;
      if (to !== null && to !== INVENTORY && !(to in world.locations)) error(where, `moveItem: nieznane miejsce ${to}`);
    } else if ('goto' in e) { if (!(e.goto in world.locations)) error(where, `goto: nieznana lokacja ${e.goto}`); }
    else if ('setTime' in e) { if (!isTimeSpec(e.setTime)) error(where, `setTime: zły czas „${e.setTime}” (wzór: 1987-11-28T16:00 albo 16:00)`); }
    else if ('moveNpc' in e) {
      if (!(e.moveNpc.npc in world.npcs)) error(where, `moveNpc: nieznana postać ${e.moveNpc.npc}`);
      if (e.moveNpc.to !== null && !(e.moveNpc.to in world.locations)) error(where, `moveNpc: nieznana lokacja ${e.moveNpc.to}`);
    } else if ('money' in e) { if (!Number.isInteger(e.money) || e.money === 0) error(where, 'money: kwota musi być liczbą całkowitą różną od zera'); }
    else if ('card' in e) checkText(where, e.card);
    else if ('improvise' in e) {
      const npc = world.npcs[e.improvise];
      if (!npc) error(where, `improvise: nieznana postać ${e.improvise}`);
      else if (npc.phases.length === 0) warn(where, `improvise: postać ${e.improvise} nie ma faz, więc nie odpowie od siebie`);
    }
    else if ('mark' in e) { checkId(where, e.mark); marksSet.add(e.mark); }
    else if ('heat' in e) {
      const { set, perTurn } = e.heat;
      if (set === undefined && perTurn === undefined) error(where, 'heat: podaj set albo perTurn');
      if ((set !== undefined && set !== null && !Number.isFinite(set)) || (perTurn !== undefined && !Number.isFinite(perTurn))) {
        error(where, 'heat: set i perTurn muszą być liczbami');
      }
    }
    else if ('counter' in e) {
      const { id, set, add } = e.counter;
      checkId(where, id);
      countersSet.add(id);
      if (set === undefined && add === undefined) error(where, `counter ${id}: podaj set albo add`);
      if ((set !== undefined && !Number.isInteger(set)) || (add !== undefined && !Number.isInteger(add))) {
        error(where, `counter ${id}: set i add muszą być liczbami całkowitymi`);
      }
    }
    else if ('checkpoint' in e) { checkId(where, e.checkpoint); checkpointSet = true; }
    else if ('restore' in e) restoreAt ??= where;
    else if ('follow' in e) { if (!(e.follow in world.npcs)) error(where, `follow: nieznana postać ${e.follow}`); }
    else if ('unfollow' in e) { if (!(e.unfollow in world.npcs)) error(where, `unfollow: nieznana postać ${e.unfollow}`); }
    else if ('sound' in e) { if (!sounds.includes(e.sound)) error(where, `sound: ${e.sound} nie jest na liście audio.sounds w game.json`); }
    else if ('end' in e) checkId(where, e.end);
  }

  // Zdarzenia po turze
  for (const ev of world.events) {
    const where = `zdarzenie ${ev.id}`;
    checkId(where, ev.id);
    if (ev.when.length === 0) warn(where, 'zdarzenie bez warunków wydarzy się po pierwszej turze');
    checkConditions(where, ev.when);
    for (const e of ev.effects) checkEffect(where, e);
  }

  // Podpowiedzi. Mogą zależeć od miejsca gracza (here:, at:), bo gracz pyta tam, gdzie stoi.
  for (const h of world.hints) {
    const where = `podpowiedź ${h.id}`;
    checkId(where, h.id);
    checkConditions(where, h.when);
    if (h.done.length === 0) error(where, 'brak warunku done: podpowiedź padałaby do końca gry');
    checkConditions(`${where}, done`, h.done);
    if (h.texts.length === 0) error(where, 'brak stopni podpowiedzi (texts)');
    else if (h.texts.length !== 3) warn(where, `${h.texts.length} stopnie zamiast trzech (kierunek, konkret, rozwiązanie)`);
    for (const key of h.texts) checkText(where, key);
  }

  // Sekrety strażnika. Warunek bez here:, bo sekret nie zależy od miejsca, w którym stoi gracz.
  for (const secret of world.secrets) {
    const where = `sekret ${secret.id}`;
    checkId(where, secret.id);
    if (secret.patterns.length === 0) error(where, 'brak wzorców');
    if (secret.activeUntil !== null) checkConditions(where, [secret.activeUntil], false);
  }

  // Flagi czytane, ale nigdzie nieustawiane, to prawie zawsze literówka.
  for (const [flag, where] of flagsRead) {
    if (!flagsSet.has(flag)) error(where, `flaga ${flag} jest sprawdzana, ale nic jej nie ustawia`);
  }
  for (const flag of flagsSet) {
    if (!flagsRead.has(flag)) warn('flagi', `flaga ${flag} jest ustawiana, ale jeszcze nic jej nie sprawdza`);
  }
  for (const [mark, where] of marksRead) {
    if (!marksSet.has(mark)) error(where, `znacznik ${mark} jest sprawdzany (since:), ale nic go nie ustawia (mark)`);
  }
  for (const [counter, where] of countersRead) {
    if (!countersSet.has(counter)) error(where, `licznik ${counter} jest sprawdzany (count:), ale nic go nie zmienia (counter)`);
  }
  for (const id of ambients) {
    if (!ambientsUsed.has(id)) warn('game.json', `dźwięk tła ${id} nie gra w żadnej lokacji`);
  }
  if (restoreAt !== null && !checkpointSet) error(restoreAt, 'restore: żaden efekt nie ustawia punktu zapisu (checkpoint)');

  // Teksty systemowe z wariantami (t.sys.*) i interfejsu (t.ui.*) silnik i klient biorą po nazwie.
  for (const key of Object.keys(world.texts)) {
    if (!usedTexts.has(key) && !key.startsWith('t.sys.') && !key.startsWith('t.ui.')) {
      warn('teksty', `tekst ${key} nie jest nigdzie używany`);
    }
    if (key.startsWith(`${SYS_DEFAULT_PREFIX}.`)) {
      const verb = key.slice(SYS_DEFAULT_PREFIX.length + 1);
      if (!(verb in world.verbs)) warn('teksty', `${key}: nieznany czasownik ${verb}`);
    }
    for (const ref of priceRefs(world.texts[key] ?? '')) {
      const item = world.items[ref.id];
      if (!item) error(key, `{${ref.kind}:${ref.id}}: nieznany przedmiot`);
      else if (ref.kind === 'cena' && item.price === null) error(key, `{cena:${ref.id}}: przedmiot nie ma ceny (price)`);
      else if (ref.kind === 'skup' && item.sellTo === null) error(key, `{skup:${ref.id}}: nikt tego nie kupuje (sellTo)`);
    }
  }

  return issues;
}
