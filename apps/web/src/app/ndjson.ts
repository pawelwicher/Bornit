// Odczyt tury z serwera: NDJSON, jedno zdarzenie w wierszu. Kawałki z sieci tną tekst w dowolnym
// miejscu, także w środku wiersza albo w środku polskiej litery (dwa bajty w UTF-8).

export class NdjsonDecoder<T> {
  private readonly decoder = new TextDecoder();
  private buffer = '';

  /** Dokłada kawałek z sieci, oddaje zdarzenia z pełnych wierszy. */
  push(chunk: Uint8Array): T[] {
    this.buffer += this.decoder.decode(chunk, { stream: true });
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() ?? '';
    return parse<T>(lines);
  }

  /** Koniec strumienia: ostatni wiersz bez znaku końca linii też się liczy. */
  end(): T[] {
    const rest = this.buffer + this.decoder.decode();
    this.buffer = '';
    return parse<T>([rest]);
  }
}

function parse<T>(lines: string[]): T[] {
  return lines.filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as T);
}

/** Zdarzenia z ciała odpowiedzi, w miarę jak przychodzą. Przerwana pętla zamyka połączenie. */
export async function* readNdjson<T>(body: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  const reader = body.getReader();
  const decoder = new NdjsonDecoder<T>();
  let done = false;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      yield* decoder.push(chunk.value);
    }
    done = true;
    yield* decoder.end();
  } finally {
    if (!done) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
