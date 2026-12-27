// Argumenty przeciw postaci: silnik pyta port tylko o to, co może się liczyć, i sam sprawdza odpowiedź.
import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, createInitialState, loadWorld, runTurn, validateWorld,
  type ArgumentPort, type ArgumentVerdict, type Command, type ContentBundle, type GameState,
} from '@bornit/engine';
import { fixtureBundle } from './fixtures/world.ts';

/** Listonosz twierdzi, że paczki nie ma. Dwa różne argumenty i się przyznaje. */
function bundle(): ContentBundle {
  const b = fixtureBundle();
  const say = (text: string) => ({ say: { npc: 'listonosz', text } });
  b.npcs.find((n) => n.id === 'listonosz')!.arguments = {
    prompt: 'prompts/listonosz_argumenty.md', when: ['!flag:zna_targ'], needed: 2,
    effects: [{ setFlag: 'zna_targ' }, say('t.listonosz.zakupy')],
    list: [
      { id: 'awizo', claim: 'W skrzynce było awizo.', when: ['flag:skrzynia_otwarta'], effects: [say('t.listonosz.mruczy')] },
      { id: 'torba', claim: 'Paczka wystaje z torby.', effects: [say('t.listonosz.paczka')] },
      { id: 'brama', claim: 'Brama była otwarta.', when: ['flag:brama_otwarta'], effects: [say('t.listonosz.mruczy')] },
    ],
  };
  return b;
}
const world = loadWorld(bundle());

function onStreet(...flags: string[]): GameState {
  const s = createInitialState(world);
  s.location = 'ulica';
  for (const f of ['brama_otwarta', 'zna_paczke', ...flags]) s.flags[f] = true;
  s.talk.with = 'listonosz';
  return s;
}

function judge(verdict: ArgumentVerdict): ArgumentPort & { asked: string[][] } {
  const asked: string[][] = [];
  return { asked, find: async (_input, _prompt, candidates) => { asked.push(candidates.map((a) => a.id)); return verdict; } };
}
const play = (state: GameState, cmd: Command, port: ArgumentPort | null) =>
  runTurn(world, state, 'słowa gracza', { parser: { parse: async () => ({ ok: true, command: cmd }) }, arguments: port });
const ask = action('zapytaj', { object: 'listonosz' });
const keys = (r: { texts: { key: string }[] }) => r.texts.map((t) => t.key);

describe('argumenty przeciw postaci', () => {
  it('port dostaje tylko argumenty, do których gracz ma podstawy; użyty drugi raz się nie liczy', async () => {
    const port = judge({ ok: true, id: 'torba' });
    const first = await play(onStreet(), ask, port);
    expect(port.asked).toEqual([['torba', 'brama']]);
    expect(keys(first)).toEqual(['t.listonosz.paczka']);
    expect(first.texts[0]?.voice).toBe(false);
    expect(first.events).toContain('argument:torba');
    expect(first.state.flags['zna_targ']).toBeUndefined();

    const again = await play(first.state, ask, port);
    expect(port.asked[1]).toEqual(['brama']);
    expect(again.texts[0]?.voice).toBe(true); // port upiera się przy użytym argumencie, a silnik go nie liczy
    expect(again.state.flags['zna_targ']).toBeUndefined();
  });

  it('drugi, inny argument kończy sprawę, a potem port nie dostaje już pytań', async () => {
    const first = await play(onStreet(), ask, judge({ ok: true, id: 'torba' }));
    const second = await play(first.state, ask, judge({ ok: true, id: 'brama' }));
    expect(keys(second)).toEqual(['t.listonosz.zakupy']);
    expect(second.state.flags['zna_targ']).toBe(true);
    const port = judge({ ok: true, id: 'torba' });
    expect((await play(second.state, ask, port)).verdict).toBeUndefined();
    expect(port.asked).toEqual([]);
  });

  it('argument ma pierwszeństwo przed regułą tematu', async () => {
    const r = await play(onStreet(), action('zapytaj', { object: 'listonosz', topic: 'zakupy' }), judge({ ok: true, id: 'brama' }));
    expect(keys(r)).toEqual(['t.listonosz.mruczy']);
  });

  it('argument bez podstaw albo spoza listy silnik odrzuca', () => {
    for (const id of ['awizo', 'zmyslony']) {
      const r = applyCommand(world, onStreet(), ask, null, id);
      expect(r.texts[0]?.voice).toBe(true);
      expect(Object.keys(r.state.flags).filter((f) => f.startsWith('argument_'))).toEqual([]);
    }
  });

  it('awaria portu, brak argumentu i brak portu: zwykła rozmowa', async () => {
    const ports = [judge({ ok: false, reason: 'timeout' }), judge({ ok: true, id: null }), null];
    for (const port of ports) expect((await play(onStreet(), ask, port)).texts[0]).toMatchObject({ speaker: 'listonosz', voice: true });
  });

  it('poza rozmową z tą postacią port nie dostaje pytań', async () => {
    const port = judge({ ok: true, id: 'torba' });
    await play(onStreet(), action('patrz'), port);
    await play(onStreet(), action('zbadaj', { object: 'listonosz' }), port);
    await play(onStreet(), action('zapytaj', { object: 'inne' }), port);
    expect(port.asked).toEqual([]);
    await play(onStreet(), action('zapytaj'), port); // bez obiektu mówi do rozmówcy
    expect(port.asked).toHaveLength(1);
  });

  it('walidator: liczba argumentów, zdanie dla modelu, warunki i efekty', () => {
    expect(validateWorld(world).filter((i) => i.level === 'error')).toEqual([]);
    const b = bundle();
    const args = b.npcs.find((n) => n.id === 'listonosz')!.arguments!;
    args.needed = 5;
    args.prompt = ' ';
    args.list[1]!.claim = ' ';
    args.list[1]!.effects = [{ text: 't.nie_ma' }];
    args.list[2]!.id = 'torba';
    args.list[2]!.when = ['flag:nikt_nie_ustawia'];
    expect(validateWorld(loadWorld(b)).map((i) => `${i.level}: ${i.where}: ${i.message}`)).toEqual([
      'error: postać listonosz, argumenty: brak promptu',
      'error: postać listonosz, argumenty: needed musi być liczbą od 1 do 3 (tyle jest argumentów)',
      'error: postać listonosz, argument torba: brak zdania dla modelu (claim)',
      'error: postać listonosz, argument torba: brak tekstu t.nie_ma',
      'error: postać listonosz: argument torba występuje dwa razy',
      'error: postać listonosz, argument torba: flaga nikt_nie_ustawia jest sprawdzana, ale nic jej nie ustawia',
    ]);
  });
});
