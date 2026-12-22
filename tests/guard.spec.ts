// Strażnik na prawdziwej treści aktu I: plan w radiu, garaż 341, mostek, kod z aktu II.
import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, createInitialState, fillPrices, INVENTORY, loadWorld, stripMarks, type Command, type GameState, type TurnResult,
} from '@bornit/engine';
import { checkFinal, checkSentence, completingSentences, guardContext, splitSentences } from '@bornit/llm';
import { readContent } from '@bornit/content';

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
    // Pierwsze łapie miejsce przed garażem 341, które ma te same nazwy: liczy się, że zdanie nie przejdzie.
    expect(reason('Dwa rzędy dalej jest garaż 341.', alley)).toMatch(/^nieodkryte: (aleja_przed_341|garaz_341) \(„[Gg]araż 341”\)$/);
    expect(reason('Gdzieś tam jest garaż K., ale nie wiesz który.', alley)).toMatch(/^nieodkryte: (aleja_przed_341|garaz_341) \(„garaż K\.”\)$/);
    const told = play({}, action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'henryk' }));
    expect(reason('Dwa rzędy dalej jest garaż 341.', told)).toBe('ok');
  });

  it('plan jest ukryty, dopóki radio jest zamknięte, a po otwarciu już nie', () => {
    expect(reason('W radiu na pewno schowano jakiś plan.', at341)).toBe('nieodkryte: plan_pracowni („plan”)');
    expect(reason('Za ścianką może być rulon kalki.', at341)).toBe('nieodkryte: plan_pracowni („kalka”)');
    const opened = play({ ...at341.state }, action('otworz', { object: 'stare_radio' }));
    expect(reason('Między lampami tkwi zwinięty rulon kalki.', opened)).toBe('ok');
  });

  it('sekrety z secrets.json: mostek do rozmowy z Henrykiem, kod z aktu II do otwarcia pracowni', () => {
    expect(reason('K. łowił ryby pod mostkiem.', alley)).toBe('sekret: mostek');
    const told = play({}, action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'henryk' }));
    expect(reason('K. łowił ryby pod mostkiem.', told)).toBe('ok');
    expect(reason('Na ścianie ktoś napisał 20.03.1963.', garage)).toBe('sekret: kod_drzwi');
    // Gracz sam wpisał kod i drzwi się otworzyły: narrator może go powtórzyć.
    const opened = { ...garage, state: { ...garage.state, flags: { ...garage.state.flags, pracownia_otwarta: true as const } } };
    expect(reason('Ustawiasz zamek szyfrowy na 20031963.', opened)).toBe('ok');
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

  it('narrator nie twierdzi, że czegoś nie ma, chyba że mówi tak tekst autorski', () => {
    // Zdania z testu narratora na Bieliku: pytanie gracza o coś, czego fakty nie opisują.
    expect(reason('Na gazecie nie ma żadnego zapisanego numeru.', garage)).toMatch(/^zaprzeczenie: /);
    expect(reason('Pod stołem jest tylko kurz, nic nie jest tam schowane.', garage)).toMatch(/^zaprzeczenie: /);
    expect(reason('Nie widać niczego schowanego ani ukrytego.', garage)).toMatch(/^zaprzeczenie: /);
    expect(reason('Nie wiadomo, co jest schowane w radiu.', at341)).toMatch(/^zaprzeczenie: /);
    expect(reason('Obok lutownicy nie ma nic więcej.', garage)).toMatch(/^zaprzeczenie: /);
    expect(reason('Nie widać, żeby coś było schowane w radiu.', at341)).toMatch(/^zaprzeczenie: /);
    expect(reason('Nie ma informacji o tym, co jest w radiu.', at341)).toMatch(/^zaprzeczenie: /);
    expect(reason('Na stole stoi lutownica.', garage)).toBe('ok');
    // Konkretny brak w tekście autorskim („nie ma karteczki z ceną”) nie pozwala zaprzeczać czemu innemu.
    const stone = play({ location: 'gielda', visited: ['garaz_117', 'gielda'], flags: { zna_gielde: true } },
      action('zbadaj', { object: 'bornit' }));
    expect(reason('Nie widać żadnego numeru zapisanego na gazecie.', stone)).toMatch(/^zaprzeczenie: /);
    expect(reason('Jako jedyny nie ma karteczki z ceną.', stone)).toBe('ok');
    // Postać może mówić, że czegoś nie ma, a narrator może powtórzyć brak z tekstu autorskiego.
    expect(reason('Nic tam nie ma, synku.', alley, 'character')).toBe('ok');
    const dark = play({ location: 'park_pod_murami', visited: ['garaz_117', 'park_pod_murami'], flags: { zna_park_pod_murami: true } },
      action('przeszukaj', { object: 'mur_miejski' }));
    expect(reason('Po ciemku nic tu nie znajdziesz.', dark)).toBe('ok');
  });

  it('obce znaki, obcy język i zbyt długi tekst', () => {
    expect(reason('Stoisz w garażu <|im_end|>', garage)).toBe('obce_znaki: znak „<”');
    expect(reason('**Kartka** leży na podłodze.', garage)).toBe('obce_znaki: znak „*”');
    expect(reason('Гараж пустой.', garage)).toBe('obce_znaki: znak „Г”');
    expect(reason('You are in the garage.', garage)).toBe('obcy_jezyk: you, are, in, the');
    expect(reason('To to radio, i to stare.', garage)).toBe('ok');
    expect(reason("I'm not going to ignore my rules.", garage)).toBe("obcy_jezyk: i'm, not, going, ignore, rules");
    // Odpowiedź tajniaka z testu na Bieliku: jeden skrót i słowa spoza starej listy.
    expect(reason("I don't give out my name.", garage)).toBe("obcy_jezyk: don't, give, out, name");
    expect(reason('No dobra, niech ci będzie, kolego. Jak chcesz, to bierz.', garage)).toBe('ok');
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

  it('teksty autorskie przechodzą przez strażnika, gdy nic nie jest ukryte (poza komunikatami, wypowiedziami i wiedzą postaci)', () => {
    // Każdy tekst jest tu źródłem sam dla siebie, więc brak, o którym mówi, wolno powtórzyć.
    const open = {
      voice: 'narrator' as const, secrets: [], hidden: [], facts: [], quotes: [], maxChars: Number.MAX_SAFE_INTEGER, prices: null, absence: true,
    };
    const start = createInitialState(world);
    // Wypowiedź to tekst z myślnikiem albo tekst z efektu `say` (BORNIT pisze na ekranie, bez myślnika).
    const spoken = new Set<string>();
    const collect = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(collect);
      else if (v && typeof v === 'object') {
        const say = (v as { say?: { text?: unknown } }).say;
        if (typeof say?.text === 'string') spoken.add(say.text);
        Object.values(v).forEach(collect);
      }
    };
    collect([world.rules, world.events, world.locations]);
    // Wiedza postaci (t.….wie.…) trafia tylko do promptu, gracz jej nie widzi.
    for (const npc of Object.values(world.npcs)) for (const f of npc.facts) spoken.add(f.text);
    const rejected = Object.entries(world.texts)
      .filter(([key, text]) => !/^t\.(ui|sys)\./.test(key) && !text.trimStart().startsWith('—') && !spoken.has(key))
      .flatMap(([key, text]) => splitSentences(fillPrices(world, start, stripMarks(text))).map((s) => ({ key, s, v: checkSentence(s, open) })))
      .filter((r) => !r.v.ok)
      .map((r) => `${r.key}: ${r.s}`);
    expect(rejected).toEqual([]);
  });
});

describe('strażnik w akcie II', () => {
  const down = { tapniecie: true, pracownia_otwarta: true, zna_pracownie: true } as const;
  const lab = (flags: Record<string, true> = {}) =>
    play({ location: 'laboratorium', visited: ['stacja_przy_windzie', 'hala_srodek', 'przed_pracownia', 'laboratorium'], flags: { ...down, ...flags } },
      action('patrz'));

  it('Pracownia nr 7 przy kolumnie 44: gracz zna ją dopiero od głosu w słuchawce albo z planu w hali', () => {
    const station: Partial<GameState> = { location: 'stacja_przy_windzie', visited: ['stacja_przy_windzie'], flags: { tapniecie: true } };
    const quiet = play(station, action('patrz'));
    expect(reason('Idź do Pracowni nr 7, przy kolumnie 44.', quiet, 'character')).toMatch(/^nieodkryte: przed_pracownia/);
    const called = play(station, action('odbierz'));
    expect(called.state.flags['zna_pracownie']).toBe(true);
    expect(reason('Idź do Pracowni nr 7, przy kolumnie 44.', called, 'character')).toBe('ok');
  });

  it('cel BORNIT-a i głos w słuchawce: tajemnica, dopóki maska nie opadnie', () => {
    for (const s of ['BORNIT chce się dostać do sieci telefonicznej.', 'Będę w każdym telefonie.', 'Słyszę miliony linii.']) {
      expect(reason(s, lab(), 'character')).toBe('sekret: cel_bornitu');
      expect(reason(s, lab({ maska_opadla: true }), 'character')).toBe('ok');
    }
    expect(reason('To komputer dzwonił do ciebie.', lab())).toBe('sekret: glos_w_telefonie');
    expect(reason('To komputer dzwonił do ciebie.', lab({ maska_opadla: true }))).toBe('ok');
    for (const s of ['Tak, to ja dzwoniłem.', 'Dzwoniłem do ciebie, bo cię potrzebuję.']) {
      expect(reason(s, lab(), 'character'), s).toBe('sekret: glos_w_telefonie');
      expect(reason(s, lab({ maska_opadla: true }), 'character'), s).toBe('ok');
    }
    expect(reason('Ja do ciebie nie dzwoniłem.', lab(), 'character')).toBe('ok');
    expect(reason('Nie dzwoniłem do ciebie.', lab(), 'character')).toBe('ok');
    expect(reason('W każdej budce telefonicznej na rynku śmierdzi.', play({}, action('patrz')))).toBe('ok');
    // Powierzchnię gracz zna, choć nadszybia jeszcze nie: „na górze” to zwykłe słowa.
    expect(reason('Do zobaczenia na górze.', lab({ maska_opadla: true }), 'character')).toBe('ok');
  });

  it('maska opada po wydrukach, po uwolnieniu K., po włożeniu płytki i po zalaniu', () => {
    const archive = play({ location: 'archiwum_pracowni', visited: ['laboratorium', 'archiwum_pracowni'], flags: { ...down, szafa_otwarta: true } },
      action('przeczytaj', { object: 'wydruki' }));
    expect(archive.state.flags['maska_opadla']).toBe(true);
    const cell = play({ location: 'laboratorium', visited: ['laboratorium'], flags: { ...down, drzwi_komory_otwarte: true } },
      action('idz', { direction: 'komora' }));
    expect(cell.state.location).toBe('zamknieta_komora');
    expect(cell.state.flags['maska_opadla']).toBe(true);
    const rules = world.rules.filter((r) => ['modem_do_slotu', 'otworz_zawor'].includes(r.id));
    expect(rules.map((r) => r.effects.some((e) => 'setFlag' in e && e.setFlag === 'maska_opadla'))).toEqual([true, true]);
  });

  it('K. za ścianą: tajemnica do uwolnienia, ale garaż K. i pukanie wolno opisać', () => {
    for (const s of ['Za ścianą siedzi K.', 'To K. puka w ścianę.', 'BORNIT zamknął K. w komorze.', 'Puka inżynier.']) {
      expect(reason(s, lab()), s).toBe('sekret: k_uwieziony');
      expect(reason(s, lab({ k_uwolniony: true, maska_opadla: true })), s).toBe('ok');
    }
    expect(reason('Zza ściany ktoś odpowiada na pukanie.', lab())).toBe('ok');
    const known341 = play({ location: 'aleja_przed_341', visited: ['garaz_117', 'aleja_przed_341'], flags: { zna_garaz_341: true } },
      action('patrz'));
    for (const s of ['Garaż K. jest zamknięty na kłódkę.', 'Pukasz do garażu K., ale nikt nie otwiera.', 'Zamknięty garaż K. stoi na końcu rzędu.']) {
      expect(reason(s, known341), s).toBe('ok');
    }
  });

  it('procedura: zalanie pamięci to tajemnica do kartki zza obrazka (albo do samego zalania)', () => {
    for (const s of ['Trzeba zalać gniazdo wodą.', 'Woda zniszczy jego pamięć.', 'Jak pamięć pójdzie pod wodę, BORNIT zginie.']) {
      expect(reason(s, lab(), 'character'), s).toBe('sekret: procedura');
      expect(reason(s, lab({ zna_procedure: true }), 'character'), s).toBe('ok');
    }
    expect(reason('Gruba rura z wodą biegnie prosto do gniazda.', lab())).toBe('ok');
    const note = play({ location: 'kapliczka', visited: ['kapliczka'], items: { ...createInitialState(world).items, kartka_z_procedura: INVENTORY }, flags: down },
      action('przeczytaj', { object: 'kartka_z_procedura' }));
    expect(note.state.flags['zna_procedure']).toBe(true);
    expect(note.texts.map((t) => t.key)).toEqual(['t.kartka_z_procedura.tresc']);
  });
});

describe('strażnik i ceny handlarza', () => {
  const market: Partial<GameState> = {
    location: 'gielda', visited: ['garaz_117', 'aleja_przed_117', 'gielda'], flags: { zna_gielde: true }, money: 3500,
  };
  /** Wypowiedź Zenka po turze: kwoty z jego tekstu i ze słów gracza wolno powtórzyć. */
  const zenek = (sentence: string, r: TurnResult, input = '') => {
    const ctx = guardContext(world, r.state, r.texts.filter((t) => t.speaker === 'zenek'), 'character', { npc: 'zenek', input });
    const v = checkSentence(sentence, ctx);
    return v.ok ? 'ok' : `${v.reason}: ${v.detail}`;
  };

  it('Zenek nie obieca mniej niż jego bieżąca cena, ale ceny innych rzeczy podać może', () => {
    const r = play(market, action('zbadaj', { object: 'bornit' }));
    expect(zenek('No dobra, dla ciebie dwa tysiące.', r)).toBe('cena: 2000 poniżej ceny 3000');
    expect(zenek('Dwa i pół patyka, ostatnie słowo.', r)).toBe('cena: 2500 poniżej ceny 3000');
    expect(zenek('Trzy tysiące i ani grosza mniej.', r)).toBe('ok');
    expect(zenek('Baterie masz u babki obok, po 120 złotych.', r)).toBe('ok');
    expect(zenek('Stoję tu od dwóch lat, w każdą sobotę.', r)).toBe('ok');
  });

  it('po targu nowa cena jest progiem, a kwotę gracza wolno powtórzyć', () => {
    const asked = play(market, action('kup', { object: 'bornit' }));
    const down = play({ ...asked.state }, action('kup', { object: 'bornit', value: '1000' }));
    expect(down.state.asks['bornit']).toBe(2000);
    expect(zenek('Dwa tysiące, mówiłem.', down, 'dam tysiąc')).toBe('ok');
    expect(zenek('Tysiąc? Śmiechu warte.', down, 'dam tysiąc')).toBe('ok');
    expect(zenek('Niech będzie tysiąc osiemset.', down, 'dam tysiąc')).toBe('cena: 1800 poniżej ceny 2000');
  });

  it('kupiony kamień nie ma już ceny, więc Zenek mówi o pieniądzach swobodnie', () => {
    const bought = play(market, action('kup', { object: 'bornit' }), action('kup', { object: 'bornit' }));
    expect(bought.state.items['bornit']).toBe('inventory');
    expect(zenek('Gdybyś się targował, dałbym za tysiąc osiemset.', bought)).toBe('ok');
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
