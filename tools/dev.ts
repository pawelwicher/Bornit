// Gra w przeglądarce do pracy nad nią: npm run dev (npm run dev:debug: log serwera z diagnostyką,
// npm run dev:playtest: testy z ludźmi, każda tura do logs/*.jsonl na tym komputerze).
// node tools/dev.ts --characters-only: tryb porównania bez narratora, ale z postaciami.
// 1. Zapisuje teksty interfejsu i fonty dla klienta (apps/web/public).
// 2. Uruchamia serwer gry (apps/server) i czeka, aż zacznie przyjmować połączenia.
// 3. Uruchamia klienta (ng serve), który przekazuje /api do serwera gry (apps/web/proxy.conf.json).
// Ctrl+C zamyka oba. Gdy jeden proces się skończy, drugi też.
// Bez powłoki: node uruchamia CLI Angulara wprost, więc działa tak samo w PowerShell i w cmd.
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { REPO_ROOT } from '@bornit/content';
import { exportWebAssets } from './lib/web-assets.ts';

const SERVER_PORT = 3000; // ten sam co w apps/web/proxy.conf.json
const flags = ['--debug', '--playtest', '--characters-only'].filter((f) => process.argv.includes(f));
const children: ChildProcess[] = [];
let stopping = false;

function start(args: string[], cwd = REPO_ROOT): ChildProcess {
  const child = spawn(process.execPath, args, { cwd, stdio: 'inherit', env: { ...process.env, BORNIT_PORT: String(SERVER_PORT) } });
  children.push(child);
  child.on('exit', (code) => stop(code ?? 1));
  return child;
}

function stop(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const c of children) if (c.exitCode === null) c.kill();
  process.exitCode = code;
}

/** Czy ktoś słucha na porcie (serwer gry wstaje dopiero po obudzeniu Bielika). */
function listening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
  });
}

async function main(): Promise<void> {
  exportWebAssets();
  process.on('SIGINT', () => stop(0));
  process.on('SIGTERM', () => stop(0));

  start([path.join('apps', 'server', 'src', 'main.ts'), ...flags]);
  while (!stopping && !(await listening(SERVER_PORT))) await new Promise((r) => setTimeout(r, 300));
  if (stopping) return;

  const ng = path.join(path.dirname(createRequire(import.meta.url).resolve('@angular/cli/package.json')), 'bin', 'ng.js');
  start([ng, 'serve'], path.join(REPO_ROOT, 'apps', 'web'));
}

main().catch((e: unknown) => {
  console.error(e);
  stop(1);
});
