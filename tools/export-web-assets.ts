// Teksty interfejsu i fonty dla klienta w przeglądarce: npm run web:assets
// (npm run dev robi to sam przed startem klienta).
import path from 'node:path';
import { REPO_ROOT } from '@bornit/content';
import { WorldError } from '@bornit/engine';
import { exportWebAssets } from './lib/web-assets.ts';

try {
  for (const file of exportWebAssets()) console.log(path.relative(REPO_ROOT, file));
} catch (e) {
  console.error(e instanceof WorldError ? e.message : e);
  process.exitCode = 1;
}
