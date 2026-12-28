// Ustawienia warstwy LLM. Domyślne wartości pasują do komputera Pawła (RTX 4070, 12 GB),
// a każdą można nadpisać zmienną środowiskową, np. w PowerShell: $env:BORNIT_MODEL = '...'
export interface LlmConfig {
  ollamaUrl: string;
  /** Jeden model do wszystkich ról. */
  model: string;
  /** Limit czasu parsera po rozgrzaniu modelu. */
  parserTimeoutMs: number;
  /** Postać: limit czasu do pierwszego fragmentu wypowiedzi. Potem gra pokazuje tekst autorski. */
  speechFirstTokenTimeoutMs: number;
  /** Postać: limit czasu całej wypowiedzi. */
  speechTotalTimeoutMs: number;
  /** Limit czasu pierwszego wywołania, które ładuje model do pamięci karty. */
  warmupTimeoutMs: number;
  keepAlive: string;
  /**
   * Okno kontekstu. Stałe, bo jego zmiana przeładowuje model. Prompt parsera ma do około
   * 5460 tokenów (27 grudnia 2026), a przy przepełnieniu Ollama po cichu ucina jego początek. Przy 6144 Bielik zajmuje
   * 9,2 GB i cały mieści się na karcie (RTX 4070, 12 GB).
   */
  numCtx: number;
}

const DEFAULT_MODEL = 'SpeakLeash/bielik-11b-v3.2-instruct:Q5_K_M';

export function loadConfig(env: Record<string, string | undefined> = process.env): LlmConfig {
  const num = (name: string, fallback: number) => {
    const v = Number(env[name]);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  return {
    ollamaUrl: env['BORNIT_OLLAMA_URL'] ?? 'http://localhost:11434',
    model: env['BORNIT_MODEL'] ?? DEFAULT_MODEL,
    // Najdłuższy prompt parsera (akt II) z zimną pamięcią podręczną Ollamy liczy się około 3 s, a karta wybudzana
    // po przerwie dodaje czasem kilka sekund. Lepiej, żeby gracz chwilę poczekał, niż dostał błąd.
    parserTimeoutMs: num('BORNIT_PARSER_TIMEOUT_MS', 10_000),
    speechFirstTokenTimeoutMs: num('BORNIT_SPEECH_TIMEOUT_MS', 3000),
    speechTotalTimeoutMs: num('BORNIT_SPEECH_TOTAL_MS', 20_000),
    warmupTimeoutMs: num('BORNIT_WARMUP_TIMEOUT_MS', 90_000),
    keepAlive: '30m',
    numCtx: num('BORNIT_NUM_CTX', 6144),
  };
}
