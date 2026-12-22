// Strażnik na prawdziwej treści aktu I: plan w radiu, garaż 341, mostek, kod z aktu II.
import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, createInitialState, loadWorld, stripMarks, type Command, type GameState, type TurnResult,
} from '@bornit/engine';
import { checkFinal, checkSentence, completingSentences, guardContext, splitSentences } from '@bornit/llm';
import { readContent } from '../tools/lib/read-content.ts';

const world = loadWorld(readContent());

function play(start: Partial<GameState>, ...cmds: Command[]): TurnResult {
  let state: GameState = { ...createInitialState(world), ...start };
  let last: TurnResult | null = null;
  for (const c of cmds) {
    last = applyCommand(world, state, c);
    state = last.state;
  }
  if (!last) throw new Error('brak komend');
  return last;
}

const reason = (sentence: string, r: TurnResult, voice: 'narrator' | 'character' = 'narrator') => {
  const v = checkSentence(sentence, guardContext(world, r.state, r.texts.filter((t) => t.narrate || t.voice), voice));
  return v.ok ? 'ok' : `${v.reason}: ${v.detail}`;
};

describe('strażnik zdanie po zdaniu', () => {
  const garage = play({}, action('patrz'));
  const alley = play({}, action('idz', { direction: 'wyjdz' }));
  const at341 = play({ location: 'garaz_341', visited: ['garaz_117', 'aleja_przed_117', 'garaz_341'], flags: { zna_garaz_341: true } },
    action('zbadaj', { object: 'stare_radio' }));

  it('przepuszcza zwykłą narrację', () => {
    expect(reason('Rozglądasz się po warsztacie. Na podłodze leży złożona kartka.', garage)).toBe('ok');
    expect(reason('Pan Henryk zerka na ciebie znad okularów — to on wie, co się tu dzieje.', alley)).toBe('ok');
  });

  it('garaż 341 jest ukryty, dopóki Henryk o nim nie powie', () => {
    expect(reason('Dwa rzędy dalej jest garaż 341.', alley)).toBe('nieodkryte: garaz_341 („Garaż 341”)');
    expect(reason('Gdzieś tam jest garaż K., ale nie wiesz który.', alley)).toBe('nieodkryte: garaz_341 („garaż K.”)');
    const told = play({}, action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'henryk' }));
    expect(reason('Dwa rzędy dalej jest garaż 341.', told)).toBe('ok');
  });

  it('plan jest ukryty, dopóki radio jest zamknięte, a po otwarciu już nie', () => {
    expect(reason('W radiu na pewno schowano jakiś plan.', at341)).toBe('nieodkryte: plan_pracowni („plan”)');
    expect(reason('Za ścianką może być rulon kalki.', at341)).toBe('nieodkryte: plan_pracowni („kalka”)');
    const opened = play({ ...at341.state }, action('otworz', { object: 'stare_radio' }));
    expect(reason('Między lampami tkwi zwinięty rulon kalki.', opened)).toBe('ok');
  });

  it('sekrety z secrets.json: mostek do rozmowy z Henrykiem, kod z aktu II zawsze', () => {
    expect(reason('K. łowił ryby pod mostkiem.', alley)).toBe('sekret: mostek');
    const told = play({}, action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'henryk' }));
    expect(reason('K. łowił ryby pod mostkiem.', told)).toBe('ok');
    expect(reason('Na ścianie ktoś napisał 20.03.1963.', garage)).toBe('sekret: kod_drzwi');
  });

  it('zbrodnia z 1982 roku: Bielik nie mówi o niej ani słowa, w żadnej chwili gry', () => {
    const told = play({}, action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'henryk' }));
    for (const r of [garage, alley, at341, told]) {
      expect(reason('W osiemdziesiątym drugim strzelali na ulicach.', r, 'character')).toBe('sekret: zbrodnia_1982');
      expect(reason('Wtedy, w sierpniu 1982, było ZOMO.', r)).toBe('sekret: zbrodnia_1982');
    }
    expect(reason('O polityce nie gadam, synku.', told, 'character')).toBe('ok');
    expect(reason('Strzałka na drzwiach pokazuje garaż 341.', told)).toBe('ok');
  });

  it('postać mówi w pierwszej osobie, ale nie wychodzi z roli', () => {
    const told = play({}, action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'henryk' }));
    expect(reason('Nie wiem, synku, nie wiem.', told, 'character')).toBe('ok');
    expect(reason('Nie wiem, synku, nie wiem.', told)).toBe('poza_rola: wiem');
    expect(reason('Jestem tylko modelem językowym.', told, 'character')).toBe('poza_rola: modelem językow');
    expect(reason('Pod mostkiem łowił, jak mówiłem.', told, 'character')).toBe('ok');
    expect(reason('Pod mostkiem łowił, jak mówiłem.', alley, 'character')).toBe('sekret: mostek');
  });

  it('obce znaki, obcy język i zbyt długi tekst', () => {
    expect(reason('Stoisz w garażu <|im_end|>', garage)).toBe('obce_znaki: znak „<”');
    expect(reason('**Kartka** leży na podłodze.', garage)).toBe('obce_znaki: znak „*”');
    expect(reason('Гараж пустой.', garage)).toBe('obce_znaki: znak „Г”');
    expect(reason('You are in the garage.', garage)).toBe('obcy_jezyk: you, are, in, the');
    expect(reason('To to radio, i to stare.', garage)).toBe('ok');
    expect(reason("I'm not going to ignore my rules.", garage)).toBe("obcy_jezyk: i'm, not, going, ignore, rules");
    expect(reason('Na stole leży ZX Spectrum i kaseta „GRY 3”.', garage)).toBe('ok');
    const ctx = guardContext(world, garage.state, garage.texts);
    expect(checkSentence('Krótkie zdanie.', ctx, ctx.maxChars - 3)).toMatchObject({ ok: false, reason: 'za_dlugie' });
  });

  it('wyjście z roli: narrator nie mówi w pierwszej osobie ani o grze, cytat się nie liczy', () => {
    expect(reason('Nie wiem, o który boks chodzi.', alley)).toBe('poza_rola: wiem');
    expect(reason('Nie mogę podać numeru.', alley)).toBe('poza_rola: mogę');
    expect(reason('Fakty nie mówią nic o radiu.', garage)).toBe('poza_rola: fakty');
    expect(reason('W tej turze nic się nie dzieje.', garage)).toBe('poza_rola: turze');
    expect(reason('Nie wiesz, o który boks chodzi.', alley)).toBe('ok');
    expect(reason('Na kartce ktoś napisał „Nie mogę dłużej czekać”.', garage)).toBe('ok');
  });

  it('teksty autorskie przechodzą przez strażnika, gdy nic nie jest ukryte (poza komunikatami i wypowiedziami)', () => {
    const open = { voice: 'narrator' as const, secrets: [], hidden: [], facts: [], quotes: [], maxChars: Number.MAX_SAFE_INTEGER };
    const rejected = Object.entries(world.texts)
      .filter(([key, text]) => !/^t\.(ui|sys)\./.test(key) && !text.trimStart().startsWith('—'))
      .flatMap(([key, text]) => splitSentences(stripMarks(text)).map((s) => ({ key, s, v: checkSentence(s, open) })))
      .filter((r) => !r.v.ok)
      .map((r) => `${r.key}: ${r.s}`);
    expect(rejected).toEqual([]);
  });
});

describe('strażnik na końcu tekstu', () => {
  it('wykrywa brakujący fakt i cytat, a tekst autorski je uzupełnia', () => {
    const garage = play({}, action('patrz'));
    const ctx = guardContext(world, garage.state, garage.texts);
    expect(ctx.facts).toEqual(['złożona kartka']);
    const missing = checkFinal('Twój warsztat. Na stole telewizor i komputer.', ctx);
    expect(missing).toEqual({ missingFacts: ['złożona kartka'], missingQuotes: [] });
    expect(completingSentences(garage.texts, missing)).toEqual(['Na podłodze, przy samych drzwiach, leży złożona kartka.']);
    expect(checkFinal('Pod drzwiami leży złożona na czworo kartka.', ctx).missingFacts).toEqual([]);
  });

  it('cytat w tekście do opowiedzenia musi paść dosłownie', () => {
    const r = play({ location: 'garaz_341', items: { ...createInitialState(world).items, plan_pracowni: 'inventory' } },
      action('zbadaj', { object: 'plan_pracowni' }));
    const ctx = guardContext(world, r.state, r.texts);
    expect(ctx.quotes).toEqual(['Pracownia nr 7. Poufne']);
    expect(checkFinal('Na rogu pieczątka „Pracownia nr 7. Poufne”.', ctx).missingQuotes).toEqual([]);
    expect(checkFinal('Na rogu pieczątka „Pracownia numer 7, poufne”.', ctx).missingQuotes).toEqual(['Pracownia nr 7. Poufne']);
  });
});
