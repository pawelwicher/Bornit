import { defineConfig } from 'vitest/config';

// Testy na prawdziwym Bieliku: npm run test:llm. Wymagają działającej Ollamy.
export default defineConfig({
  test: {
    include: ['tests/**/*.llm.spec.ts'],
    testTimeout: 15 * 60_000,
    hookTimeout: 3 * 60_000,
  },
});
