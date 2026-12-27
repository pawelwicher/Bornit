// Gra w terminalu jako osobny proces, bez prawdziwej Ollamy: npm run play z poleceniami z potoku.
// Atrapa Ollamy odpowiada na /api/tags i /api/generate: parserowi gotowymi komendami, a postaci
// strumieniem JSON-a { akcja, mowa }. Sprawdzamy całą drogę: sprawdzenie modelu, rozgrzewanie,
// prompty w ChatML, silnik, postacie ze strażnikiem, pamięć rozmowy i to, co widzi gracz.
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
  'wyjdź z garażu': cmd({ verb: 'idz', direction: 'wyjdz' }),
  'porozmawiaj z henrykiem': cmd({ verb: 'zapytaj', object: 'henryk' }),
  'a gdzie łowił ryby?': cmd({ verb: 'zapytaj', object: 'henryk' }),
  'do widzenia': cmd({ verb: 'zapytaj', object: 'henryk' }),
};

/** Odpowiedź atrapy postaci w wolnej rozmowie, a na pożegnanie akcja koniec_rozmowy. */
function characterReply(prompt: string): { akcja: string; mowa: string } {
  const last = [...prompt.matchAll(/<\|im_start\|>user\n([\s\S]*?)<\|im_end\|>/g)].at(-1)?.[1] ?? '';
  if (last.includes('Gracz mówi: do widzenia')) return { akcja: 'koniec_rozmowy', mowa: 'No, bywaj, sąsiad.' };
  return { akcja: 'nic', mowa: 'Pod mostkiem siedział, synku, ale co łowił, nie wiem.' };
}

interface FakeOllama { server: Server; url: string; prompts: string[]; characterPrompts: string[] }

function fakeOllama(models: string[]): Promise<FakeOllama> {
  const prompts: string[] = [];
  const characterPrompts: string[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8').on('data', (d: string) => { body += d; }).on('end', () => {
      res.setHeader('content-type', 'application/json');
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: models.map((name) => ({ name })) }));
      const data = JSON.parse(body) as { prompt?: string; stream?: boolean; format?: object };
      if (data.prompt === undefined) return res.end(JSON.stringify({ done: true, done_reason: 'load' }));
      if (data.stream) {
        // Postać: JSON { akcja, mowa } strumieniem, kawałek po kawałku.
        characterPrompts.push(data.prompt);
        res.setHeader('content-type', 'application/x-ndjson');
        for (const piece of JSON.stringify(characterReply(data.prompt)).match(/.{1,7}/gsu) ?? []) {
          res.write(`${JSON.stringify({ response: piece, done: false })}\n`);
        }
        return res.end(`${JSON.stringify({ response: '', done: true, prompt_eval_count: 555, eval_count: 44 })}\n`);
      }
      prompts.push(data.prompt);
      const say = /<\|im_start\|>user\n([\s\S]*?)<\|im_end\|>/.exec(data.prompt)?.[1] ?? '';
      const answer = ANSWERS[say] ?? cmd({ intent: 'nieznane' });
      return res.end(JSON.stringify({ response: JSON.stringify(answer), done: true, prompt_eval_count: 1234 }));
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, prompts, characterPrompts });
  }));
}

describe('npm run play', () => {
  let ollama: FakeOllama;
  beforeAll(async () => { ollama = await fakeOllama([MODEL]); });
  afterAll(() => new Promise<void>((resolve) => { ollama.server.close(() => resolve()); }));

  it('gra: nagłówek z datą, cytat z kartki, przejście do alei i wyjście słowem „koniec”', async () => {
    const r = await play(ollama.url, 'przeczytaj kartkę\nwyjdź z garażu\nkoniec\n');
    expect(r.stderr).toBe('');
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/^GARAŻ 117 +SOBOTA 28\.11\.1987 {2}8:15$/m);
    expect(r.stdout).toContain('> przeczytaj kartkę');
    expect(r.stdout).toMatch(/^„GIEŁDA, SOBOTA\. STOISKO Z KRYSZTAŁKAMI\. K\.”$/m);
    expect(r.stdout).toMatch(/^ALEJA GARAŻY, KATANGA +SOBOTA 28\.11\.1987 {2}8:17$/m);
    expect(r.stdout.trimEnd().endsWith('Do zobaczenia.')).toBe(true);
    // Opis lokacji to tekst autorski, jednym akapitem.
    expect(r.stdout).toContain('Twój warsztat. Na stole telewizor, komputer i magnetofon, obok szklanka');
    expect(ollama.characterPrompts).toEqual([]);
    // „Przeczytaj kartkę” rozumie szybki parser. „Wyjdź z garażu” idzie do Bielika jako osobna wiadomość
    // w ChatML, a „koniec” nie idzie wcale.
    expect(ollama.prompts.some((p) => p.includes('user\nprzeczytaj kartkę'))).toBe(false);
    expect(ollama.prompts.at(-1)).toMatch(/<\|im_start\|>user\nwyjdź z garażu<\|im_end\|>\n<\|im_start\|>assistant\n<think><\/think>$/);
    expect(ollama.prompts.some((p) => p.includes('user\nkoniec'))).toBe(false);
  });

  it('--debug pokazuje, który parser zrozumiał polecenie, odpowiedź Bielika, czas, tokeny i komendę po sprawdzeniu przez silnik', async () => {
    const r = await play(ollama.url, 'przeczytaj kartkę\nwyjdź z garażu\n', ['--debug']);
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/\[parser szybki, bez Bielika\]\n\[silnik\] akcja przeczytaj object=kartka_od_k/);
    expect(r.stdout).toMatch(/\[parser \d+ ms, 1234 tok\.\] \{"intent":"akcja","verb":"idz"/);
    expect(r.stdout).toContain('[silnik] akcja idz direction=wyjdz');
  });

  it('rozmowa z panem Henrykiem: kwestia z reguły, wolna rozmowa z pamięcią i pożegnanie', async () => {
    const r = await play(ollama.url, 'wyjdź\nporozmawiaj z henrykiem\na gdzie łowił ryby?\ndo widzenia\nkoniec\n', ['--debug']);
    expect(r.stderr).toBe('');
    expect(r.code).toBe(0);
    // Pierwsza rozmowa: kwestia z reguły pada dosłownie, bez Bielika, z myślnikiem i wcięciem mowy.
    expect(r.stdout).toMatch(/^— A, sąsiad\. Ty, a ten twój kolega, K\./m);
    expect(r.stdout).toContain('341');
    expect(r.stdout).toMatch(/\[henryk \d+ ms do pierwszego słowa, \d+ ms całość, 555\+44 tok\.\]/);
    // Wolna rozmowa: wiedza Henryka w prompcie, poprzednia wymiana jako wcześniejsza tura ChatML.
    expect(r.stdout).toContain('— Pod mostkiem siedział, synku, ale co łowił, nie wiem.');
    const free = ollama.characterPrompts.at(-2) ?? '';
    expect(free).toContain('K. ma garaż w tej samej alei, numer 341, dwa rzędy dalej.');
    expect(free).toMatch(/<\|im_start\|>user\nGracz mówi: porozmawiaj z henrykiem<\|im_end\|>\n<\|im_start\|>assistant\n\{"akcja":"nic","mowa":"A, sąsiad/);
    expect(free).toMatch(/Gracz mówi: a gdzie łowił ryby\?<\|im_end\|>\n<\|im_start\|>assistant\n<think><\/think>$/);
    // Pożegnanie: akcja postaci sprawdzona przez silnik, a jej skutek pada tekstem autorskim.
    expect(r.stdout).toContain('[henryk] akcja koniec_rozmowy');
    expect(r.stdout).toContain('Pan Henryk macha ręką i wraca do swojego roweru.');
    expect(ollama.characterPrompts).toHaveLength(2);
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
