import { describe, expect, it } from 'vitest';
import { NdjsonDecoder, readNdjson } from '../src/app/ndjson';

const bytes = (s: string) => new TextEncoder().encode(s);

describe('NdjsonDecoder', () => {
  it('oddaje zdarzenia z pełnych wierszy, resztę trzyma do następnego kawałka', () => {
    const d = new NdjsonDecoder<{ n: number }>();
    expect(d.push(bytes('{"n":1}\n{"n"'))).toEqual([{ n: 1 }]);
    expect(d.push(bytes(':2}\n\n'))).toEqual([{ n: 2 }]);
    expect(d.end()).toEqual([]);
  });

  it('skleja polską literę przeciętą między kawałkami', () => {
    const all = bytes('{"t":"Garaż"}\n');
    const cut = all.indexOf(0xc5) + 1; // pierwszy bajt „ż”
    const d = new NdjsonDecoder<{ t: string }>();
    expect(d.push(all.slice(0, cut))).toEqual([]);
    expect(d.push(all.slice(cut))).toEqual([{ t: 'Garaż' }]);
  });

  it('ostatni wiersz bez końca linii też się liczy', () => {
    const d = new NdjsonDecoder<{ n: number }>();
    expect(d.push(bytes('{"n":1}'))).toEqual([]);
    expect(d.end()).toEqual([{ n: 1 }]);
  });
});

describe('readNdjson', () => {
  const body = (chunks: string[], onCancel?: () => void) =>
    new ReadableStream<Uint8Array>({
      start(c) {
        for (const ch of chunks) c.enqueue(bytes(ch));
        if (!onCancel) c.close();
      },
      cancel: onCancel,
    });

  it('czyta zdarzenia w miarę, jak przychodzą', async () => {
    const out: unknown[] = [];
    for await (const ev of readNdjson(body(['{"a":1}\n{"b"', ':2}\n{"c":3}']))) out.push(ev);
    expect(out).toEqual([{ a: 1 }, { b: 2 }, { c: 3 }]);
  });

  it('przerwana pętla zamyka połączenie', async () => {
    let cancelled = 0;
    for await (const _ of readNdjson(body(['{"a":1}\n{"b":2}\n'], () => cancelled++))) break;
    expect(cancelled).toBe(1);
  });
});
