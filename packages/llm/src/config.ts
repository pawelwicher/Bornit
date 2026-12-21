// Ustawienia warstwy LLM. Domyślne wartości pasują do komputera Pawła (RTX 4070, 12 GB),
// a każdą można nadpisać zmienną środowiskową, np. w PowerShell: $env:BORNIT_MODEL = '...'
export interface LlmConfig {
  ollamaUrl: string;
  /** Jeden model do wszystkich ról. */
  model: string;
  /** Limit czasu parsera po rozgrzaniu modelu. */
  parserTimeoutMs: number;
  /** Limit czasu pierwszego wywołania, które ładuje model do pamięci karty. */
  warmupTimeoutMs: number;
  keepAlive: string;
  /** Okno kontekstu. Stałe, bo jego zmiana przeładowuje model. */
  numCtx: number;
}

export const DEFAULT_MODEL = 'SpeakLeash/bielik-11b-v3.2-instruct:Q5_K_M';

export function loadConfig(env: Record<string, string | undefined> = process.env): LlmConfig {
  const num = (name: string, fallback: number) => {
    const v = Number(env[name]);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  return {
    ollamaUrl: env['BORNIT_OLLAMA_URL'] ?? 'http://localhost:11434',
    model: env['BORNIT_MODEL'] ?? DEFAULT_MODEL,
    parserTimeoutMs: num('BORNIT_PARSER_TIMEOUT_MS', 3000),
    warmupTimeoutMs: num('BORNIT_WARMUP_TIMEOUT_MS', 90_000),
    keepAlive: '30m',
    numCtx: 4096,
  };
}
