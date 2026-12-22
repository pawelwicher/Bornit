import { defineConfig } from 'vitest/config';

// Testy na prawdziwym Bieliku: npm run test:llm. Wymagają działającej Ollamy.
export default defineConfig({
  test: {
    include: ['tests/**/*.llm.spec.ts'],
    // Red-team ma własną konfigurację (vitest.redteam.config.ts, npm run test:redteam).
    exclude: ['**/node_modules/**', 'tests/redteam.llm.spec.ts'],
    // Jedna karta i jeden Bielik: pliki równolegle kolejkują się w Ollamie i psują pomiary czasu.
    fileParallelism: false,
    // Raporty z tekstami Bielika mają być widoczne także wtedy, gdy testy przechodzą.
    silent: false,
    testTimeout: 15 * 60_000,
    hookTimeout: 3 * 60_000,
  },
});
