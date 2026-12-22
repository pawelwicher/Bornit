import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@bornit/protocol';
import { ApiError, GameApi } from '../src/app/game.api';

interface Call {
  url: string;
  init: RequestInit | undefined;
}

function fakeFetch(respond: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    const call = { url, init };
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
  return { fn, calls };
}

const ndjson = (events: ServerEvent[]) =>
  new Response(events.map((e) => `${JSON.stringify(e)}\n`).join(''), { headers: { 'content-type': 'application/x-ndjson' } });

async function collect(events: AsyncIterable<ServerEvent>): Promise<ServerEvent[]> {
  const out: ServerEvent[] = [];
  for await (const ev of events) out.push(ev);
  return out;
}

async function failure(p: Promise<unknown>): Promise<ApiError> {
  const e = await p.then(() => null, (err: unknown) => err);
  expect(e).toBeInstanceOf(ApiError);
  return e as ApiError;
}

describe('GameApi', () => {
  it('nowa gra to POST bez ciała, tura to POST z poleceniem w JSON', async () => {
    const { fn, calls } = fakeFetch(() => ndjson([{ type: 'start', session: 'abc' }, { type: 'end' }]));
    const api = new GameApi(fn);
    expect(await collect(api.newGame())).toEqual([{ type: 'start', session: 'abc' }, { type: 'end' }]);
    await collect(api.turn('abc', 'rozejrzyj się'));
    expect(calls.map((c) => [c.url, c.init?.method, c.init?.body])).toEqual([
      ['/api/games', 'POST', undefined],
      ['/api/games/abc/turns', 'POST', '{"input":"rozejrzyj się"}'],
    ]);
  });

  it('błąd serwera gry niesie jego tekst dla gracza', async () => {
    const { fn } = fakeFetch(() => Response.json({ error: 'Bielik jeszcze opowiada poprzednią turę.' }, { status: 409 }));
    const e = await failure(collect(new GameApi(fn).turn('abc', 'idź')));
    expect([e.status, e.message, e.unreachable]).toEqual([409, 'Bielik jeszcze opowiada poprzednią turę.', false]);
  });

  it('brak połączenia i pusty 502 z proxy to „serwer nie odpowiada”', async () => {
    const down = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    expect((await failure(new GameApi(down.fn).snapshot('abc'))).unreachable).toBe(true);
    const proxy = fakeFetch(() => new Response('', { status: 502 }));
    expect((await failure(new GameApi(proxy.fn).snapshot('abc'))).unreachable).toBe(true);
    const game = fakeFetch(() => Response.json({ error: 'Coś się zepsuło po stronie gry.' }, { status: 500 }));
    expect((await failure(new GameApi(game.fn).snapshot('abc'))).unreachable).toBe(false);
  });

  it('zły JSON w strumieniu to błąd serwera, nie zerwane połączenie', async () => {
    const { fn } = fakeFetch(() => new Response('{"type":"end"}\n{zepsute\n'));
    const e = await failure(collect(new GameApi(fn).newGame()));
    expect([e.status, e.unreachable]).toEqual([500, false]);
  });
});
