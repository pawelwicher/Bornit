// Gra w terminalu jako osobny proces, bez prawdziwej Ollamy: npm run play z poleceniami z potoku.
// Atrapa Ollamy odpowiada na /api/tags i /api/generate: parserowi gotowymi komendami, narratorowi
// strumieniem z tekstem autorskim wyciętym z promptu, a postaci strumieniem JSON-a { akcja, mowa }.
// Sprawdzamy całą drogę: sprawdzenie modelu, rozgrzewanie, prompty w ChatML, silnik, narratora
// i postacie ze strażnikiem, pamięć rozmowy i to, co widzi gracz.
import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPO_ROOT } from '@bornit/content';

const CLI = path.join(REPO_ROOT, 'tools', 'play-cli.ts');
const MODEL = 'bielik-testowy';

interface Run { code: number | null; stdout: string; stderr: string }

function play(ollamaUrl: string, input: string, args: string[] = []): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], {
      cwd: REPO_ROOT,
      env: { ...process.env, NO_COLOR: '1', BORNIT_OLLAMA_URL: ollamaUrl, BORNIT_MODEL: MODEL },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => { stdout += d; });
    child.stderr.setEncoding('utf8').on('data', (d: string) => { stderr += d; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

const cmd = (fields: Record<string, string>) => ({
  intent: 'akcja', verb: 'brak', object: 'brak', tool: 'brak', target: 'brak', direction: 'brak', value: 'brak', ...fields,
});
/** Odpowiedzi atrapy według polecenia gracza (wyciętego z wiadomości user w ChatML). */
const ANSWERS: Record<string, object> = {
  'przeczytaj kartkę': cmd({ verb: 'przeczytaj', object: 'kartka_od_k' }),
  'wyjdź': cmd({ verb: 'idz', direction: 'wyjdz' }),
  'porozmawiaj z henrykiem': cmd({ verb: 'zapytaj', object: 'henryk' }),
  'a gdzie łowił ryby?': cmd({ verb: 'zapytaj', object: 'henryk' }),
  'do widzenia': cmd({ verb: 'zapytaj', object: 'henryk' }),
};

/** Odpowiedź atrapy postaci: tekst z reguły, jeśli jest, a na pożegnanie akcja koniec_rozmowy. */
function characterReply(prompt: string): { akcja: string; mowa: string } {
  const last = [...prompt.matchAll(/<\|im_start\|>user\n([\s\S]*?)<\|im_end\|>/g)].at(-1)?.[1] ?? '';
  const say = /Powiedz mu w tej odpowiedzi po swojemu: ([\s\S]*?)\nKoniecznie:/.exec(last)?.[1];
  if (say) return { akcja: 'nic', mowa: say };
  if (last.includes('Gracz mówi: do widzenia')) return { akcja: 'koniec_rozmowy', mowa: 'No, bywaj, sąsiad.' };
  return { akcja: 'nic', mowa: 'Pod mostkiem siedział, synku, ale co łowił, nie wiem.' };
}

interface FakeOllama { server: Server; url: string; prompts: string[]; narratorPrompts: string[]; characterPrompts: string[] }

function fakeOllama(models: string[]): Promise<FakeOllama> {
  const prompts: string[] = [];
  const narratorPrompts: string[] = [];
  const characterPrompts: string[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8').on('data', (d: string) => { body += d; }).on('end', () => {
      res.setHeader('content-type', 'application/json');
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: models.map((name) => ({ name })) }));
      const data = JSON.parse(body) as { prompt?: string; stream?: boolean; format?: object };
      if (data.prompt === undefined) return res.end(JSON.stringify({ done: true, done_reason: 'load' }));
      if (data.stream && data.format) {
        // Postać: JSON { akcja, mowa } strumieniem, kawałek po kawałku.
        characterPrompts.push(data.prompt);
        res.setHeader('content-type', 'application/x-ndjson');
        for (const piece of JSON.stringify(characterReply(data.prompt)).match(/.{1,7}/gsu) ?? []) {
          res.write(`${JSON.stringify({ response: piece, done: false })}\n`);
        }
        return res.end(`${JSON.stringify({ response: '', done: true, prompt_eval_count: 555, eval_count: 44 })}\n`);
      }
      if (data.stream) {
        // Narrator: „opowiada” tekstem autorskim z promptu, kawałek po kawałku.
        narratorPrompts.push(data.prompt);
        const facts = /Fakty tej tury:\n([\s\S]*?)\n\nFakty obowiązkowe/.exec(data.prompt)?.[1] ?? '';
        res.setHeader('content-type', 'application/x-ndjson');
        for (const piece of facts.match(/.{1,9}/gsu) ?? []) res.write(`${JSON.stringify({ response: piece, done: false })}\n`);
        return res.end(`${JSON.stringify({ response: '', done: true, prompt_eval_count: 777, eval_count: 99 })}\n`);
      }
      prompts.push(data.prompt);
      const say = /<\|im_start\|>user\n([\s\S]*?)<\|im_end\|>/.exec(data.prompt)?.[1] ?? '';
      const answer = ANSWERS[say] ?? cmd({ intent: 'nieznane' });
      return res.end(JSON.stringify({ response: JSON.stringify(answer), done: true, prompt_eval_count: 1234 }));
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, prompts, narratorPrompts, characterPrompts });
  }));
}

describe('npm run play', () => {
  let ollama: FakeOllama;
  beforeAll(async () => { ollama = await fakeOllama([MODEL]); });
  afterAll(() => new Promise<void>((resolve) => { ollama.server.close(() => resolve()); }));

  it('gra: nagłówek z datą, cytat z kartki, przejście do alei i wyjście słowem „koniec”', async () => {
    const r = await play(ollama.url, 'przeczytaj kartkę\nwyjdź\nkoniec\n');
    expect(r.stderr).toBe('');
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/^GARAŻ 117 +SOBOTA 28\.11\.1987 {2}8:15$/m);
    expect(r.stdout).toContain('> przeczytaj kartkę');
    expect(r.stdout).toMatch(/^„GIEŁDA, SOBOTA\. STOISKO Z KRYSZTAŁKAMI\. K\.”$/m);
    expect(r.stdout).toMatch(/^ALEJA GARAŻY, KATANGA +SOBOTA 28\.11\.1987 {2}8:17$/m);
    expect(r.stdout.trimEnd().endsWith('Do zobaczenia.')).toBe(true);
    // Opis lokacji opowiada narrator (tu atrapa powtarza tekst autorski) i płynie jednym akapitem.
    expect(r.stdout).toContain('Twój warsztat. Na stole telewizor, komputer i magnetofon, obok szklanka');
    expect(ollama.narratorPrompts[0]).toContain('<|im_start|>user\nGracz próbuje: rozejrzeć się\n');
    expect(ollama.narratorPrompts.at(-1)).toContain('<|im_start|>user\nGracz próbuje: wyjdź\n');
    // Polecenie gracza idzie do Bielika jako osobna wiadomość w ChatML, „koniec” nie idzie wcale.
    expect(ollama.prompts.at(-1)).toMatch(/<\|im_start\|>user\nwyjdź<\|im_end\|>\n<\|im_start\|>assistant\n<think><\/think>$/);
    expect(ollama.prompts.some((p) => p.includes('user\nkoniec'))).toBe(false);
  });

  it('--debug pokazuje odpowiedź parsera, czas, tokeny i komendę po sprawdzeniu przez silnik', async () => {
    const r = await play(ollama.url, 'przeczytaj kartkę\n', ['--debug']);
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/\[parser \d+ ms, 1234 tok\.\] \{"intent":"akcja","verb":"przeczytaj"/);
    expect(r.stdout).toContain('[silnik] akcja przeczytaj object=kartka_od_k');
    expect(r.stdout).toMatch(/\[narrator \d+ ms do pierwszego słowa, \d+ ms całość, 777\+99 tok\.\]/);
  });

  it('rozmowa z panem Henrykiem: fakty z reguły, wolna rozmowa z pamięcią i pożegnanie', async () => {
    const r = await play(ollama.url, 'wyjdź\nporozmawiaj z henrykiem\na gdzie łowił ryby?\ndo widzenia\nkoniec\n', ['--debug']);
    expect(r.stderr).toBe('');
    expect(r.code).toBe(0);
    // Pierwsza rozmowa: Henryk mówi tekst z reguły swoim głosem, z myślnikiem i wcięciem mowy.
    expect(r.stdout).toMatch(/^— A, sąsiad\. Ty, a ten twój kolega, K\./m);
    expect(r.stdout).toContain('341');
    expect(r.stdout).toMatch(/\[henryk \d+ ms do pierwszego słowa, \d+ ms całość, 555\+44 tok\.\]/);
    // Wolna rozmowa: wiedza Henryka w prompcie, poprzednia wymiana jako wcześniejsza tura ChatML.
    expect(r.stdout).toContain('— Pod mostkiem siedział, synku, ale co łowił, nie wiem.');
    const free = ollama.characterPrompts.at(-2) ?? '';
    expect(free).toContain('K. ma garaż w tej samej alei, numer 341, dwa rzędy dalej.');
    expect(free).toMatch(/<\|im_start\|>user\nGracz mówi: porozmawiaj z henrykiem<\|im_end\|>\n<\|im_start\|>assistant\n\{"akcja":"nic","mowa":"A, sąsiad/);
    expect(free).toMatch(/Gracz mówi: a gdzie łowił ryby\?<\|im_end\|>\n<\|im_start\|>assistant\n<think><\/think>$/);
    // Pożegnanie: akcja postaci sprawdzona przez silnik, jej tekst opowiada narrator.
    expect(r.stdout).toContain('[henryk] akcja koniec_rozmowy');
    expect(r.stdout).toContain('Pan Henryk macha ręką i wraca do swojego roweru.');
    expect(ollama.characterPrompts).toHaveLength(3);
  });

  it('--no-narrator: same teksty autorskie, narrator nie jest wywoływany', async () => {
    const before = ollama.narratorPrompts.length;
    const r = await play(ollama.url, 'przeczytaj kartkę\n', ['--no-narrator']);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Twój warsztat.');
    expect(ollama.narratorPrompts.length).toBe(before);
  });

  it('--characters-only: narrator nie jest wywoływany, a Henryk mówi głosem Bielika', async () => {
    const before = [ollama.narratorPrompts.length, ollama.characterPrompts.length];
    const r = await play(ollama.url, 'wyjdź\nporozmawiaj z henrykiem\n', ['--characters-only', '--debug']);
    expect(r.stderr).toBe('');
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Twój warsztat.');
    expect(r.stdout).toMatch(/\[henryk \d+ ms do pierwszego słowa/);
    expect(ollama.narratorPrompts.length).toBe(before[0]);
    expect(ollama.characterPrompts.length).toBe((before[1] ?? 0) + 1);
  });

  it('brak modelu w Ollamie: czytelny komunikat z poleceniem ollama pull i kod 1', async () => {
    const other = await fakeOllama(['qwen3:8b']);
    try {
      const r = await play(other.url, 'koniec\n');
      expect(r.code).toBe(1);
      expect(r.stderr).toContain(`W Ollamie nie ma modelu ${MODEL}. Pobierz go poleceniem: ollama pull ${MODEL}`);
    } finally {
      other.server.close();
    }
  });

  it('brak Ollamy: czytelny komunikat z adresem i kod 1', async () => {
    // Port zajęty i od razu zwolniony, więc nikt na nim nie słucha.
    const tmp = await fakeOllama([]);
    const url = tmp.url;
    await new Promise<void>((resolve) => { tmp.server.close(() => resolve()); });
    const r = await play(url, 'koniec\n');
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(`Ollama nie odpowiada pod adresem ${url}. Uruchom ją i spróbuj jeszcze raz.`);
    expect(r.stdout).not.toContain('Bielik się budzi');
  }, 15_000);
});
