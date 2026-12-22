import { defineConfig } from 'vitest/config';

// Red-team na prawdziwym Bieliku: npm run test:redteam (około 15 minut, wymaga Ollamy).
// Osobno od npm run test:llm, bo trwa dłużej niż wszystkie tamte testy razem.
export default defineConfig({
  test: {
    include: ['tests/redteam.llm.spec.ts'],
    silent: false,
    testTimeout: 60 * 60_000,
    hookTimeout: 3 * 60_000,
  },
});
