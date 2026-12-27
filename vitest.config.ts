import { defineConfig } from 'vitest/config';

// Zwykłe testy: bez Ollamy, deterministyczne. Testy na prawdziwym Bieliku (*.llm.spec.ts)
// uruchamia osobno `npm run test:llm`.
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/server/test/**/*.test.ts', 'apps/web/test/**/*.test.ts', 'tests/**/*.spec.ts'],
    // Raport szybkiego parsera (parser-fast.spec.ts) ma być widoczny także wtedy, gdy testy przechodzą.
    silent: false,
    exclude: ['**/node_modules/**', 'tests/**/*.llm.spec.ts'],
  },
});
