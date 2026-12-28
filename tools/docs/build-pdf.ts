// Przewodnik techniczny w PDF: npm run docs:pdf
// docs/przewodnik.md → HTML → Chrome → docs/przewodnik.pdf
//
// Chrome nie zna numerów stron w chwili składania spisu treści, więc drukuje dwa razy: po pierwszym
// wydruku headings.py czyta z zakładek PDF-u, gdzie stoi który nagłówek, a drugi wydruk ma te numery w spisie.
//
// Wymaga Chrome (albo Edge) i Pythona z PyMuPDF: py -m pip install -r tools/docs/requirements.txt
// Inna przeglądarka: zmienna CHROME_PATH.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import hljs from 'highlight.js';
import { Marked } from 'marked';
import { markedHighlight } from 'marked-highlight';

const here = import.meta.dirname;
const docs = path.join(here, '..', '..', 'docs');
const source = path.join(docs, 'przewodnik.md');
const target = path.join(docs, 'przewodnik.pdf');

/** Numer strony każdego nagłówka, kluczem jest jego kotwica. */
type Pages = ReadonlyMap<string, number>;

class BuildError extends Error {}

/** Kotwica nagłówka, taka sama jak na GitHubie: małe litery, bez interpunkcji, spacje na „-”. */
function slug(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
}

/** Treść przewodnika jako HTML do druku. Rzuca BuildError, gdy odnośnik albo obrazek prowadzi donikąd. */
function render(markdown: string, pages: Pages): string {
  const anchors = new Set<string>();
  const problems: string[] = [];
  const local = (href: string) => {
    const file = path.join(docs, decodeURIComponent(href.split('#')[0] ?? ''));
    if (!existsSync(file)) problems.push(`brak pliku: ${href}`);
    return file;
  };

  const marked = new Marked(markedHighlight({
    langPrefix: 'hljs language-',
    highlight: (code, lang) => hljs.highlight(code, { language: hljs.getLanguage(lang) ? lang : 'plaintext' }).value,
  }));
  let title = '';
  marked.use({
    renderer: {
      heading({ tokens, depth, text }) {
        const id = slug(text);
        anchors.add(id);
        if (depth === 1) title = text;
        return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
      link({ href, tokens }) {
        const label = this.parser.parseInline(tokens);
        if (href.startsWith('#') || /^https?:/.test(href)) return `<a href="${href}">${label}</a>`;
        local(href);
        return label; // plik w repozytorium: w PDF-ie sam tekst, bo ścieżka nigdzie by nie prowadziła
      },
      image({ href, text }) {
        return `<img src="${pathToFileURL(local(href)).href}" alt="${text}">`;
      },
    },
  });

  const body = marked.parse(markdown, { async: false })
    // Spis treści sięga do następnego rozdziału. Każdy wiersz dostaje kropki i numer strony.
    .replace(/<h2 id="spis-treści">[\s\S]*?(?=<h2 )/, (toc) => `<nav class="toc">${
      toc.replace(/<a href="#([^"]+)">([\s\S]*?)<\/a>/g, (_, id: string, label: string) =>
        `<a href="#${id}"><span>${label}</span><i></i><b>${pages.get(decodeURIComponent(id)) ?? ''}</b></a>`)
    }</nav>`)
    // Obrazek i akapit kursywą zaraz pod nim to rysunek z podpisem.
    .replace(/<p>(<img[^>]*>)<\/p>\s*<p><em>([\s\S]*?)<\/em><\/p>/g, '<figure>$1<figcaption>$2</figcaption></figure>');

  for (const [, id = ''] of body.matchAll(/href="#([^"]+)"/g)) {
    if (!anchors.has(decodeURIComponent(id))) problems.push(`brak nagłówka: #${id}`);
  }
  if (problems.length > 0) throw new BuildError(`Złe odnośniki w ${source}:\n  ${problems.join('\n  ')}`);

  const small = `font: 8.5pt 'Segoe UI'; color: #55606B;`;
  const footer = `@page { size: A4; margin: 20mm 19mm;
    @bottom-left { content: '${title}'; ${small} } @bottom-right { content: counter(page); ${small} } }
    @page :first { @bottom-left { content: ''; } @bottom-right { content: ''; } }`;
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>${title}</title><style>${footer}\n${
    readFileSync(path.join(here, 'print.css'), 'utf8')}</style></head><body>${body}</body></html>`;
}

function findBrowser(): string {
  const custom = process.env['CHROME_PATH'];
  if (custom) {
    if (existsSync(custom)) return custom;
    throw new BuildError(`CHROME_PATH wskazuje plik, którego nie ma: ${custom}`);
  }
  const roots = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env['LOCALAPPDATA']];
  const apps = [['Google', 'Chrome', 'Application', 'chrome.exe'], ['Microsoft', 'Edge', 'Application', 'msedge.exe']];
  for (const app of apps) {
    for (const root of roots) {
      const file = root && path.join(root, ...app);
      if (file && existsSync(file)) return file;
    }
  }
  throw new BuildError('Nie znalazłem Chrome ani Edge. Podaj ścieżkę w zmiennej CHROME_PATH.');
}

function print(browser: string, html: string, pdf: string, profile: string): void {
  rmSync(pdf, { force: true });
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', `--user-data-dir=${profile}`, '--no-pdf-header-footer',
    '--generate-pdf-document-outline', `--print-to-pdf=${pdf}`, pathToFileURL(html).href,
  ], { stdio: 'ignore', timeout: 60_000 });
  if (!existsSync(pdf)) throw new BuildError('Przeglądarka nie zapisała PDF-u.');
}

function readPages(pdf: string): Pages {
  try {
    const out = execFileSync('py', [path.join(here, 'headings.py'), pdf], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return new Map((JSON.parse(out) as [string, number][]).map(([title, page]) => [slug(title), page]));
  } catch (e) {
    const detail = (e as { stderr?: string }).stderr || (e as Error).message;
    throw new BuildError(`headings.py nie zadziałał:\n${detail.trim()}\n`
      + 'Brakuje PyMuPDF? py -m pip install -r tools/docs/requirements.txt');
  }
}

function build(): void {
  const browser = findBrowser();
  const work = mkdtempSync(path.join(tmpdir(), 'bornit-pdf-'));
  try {
    const markdown = readFileSync(source, 'utf8');
    const html = path.join(work, 'druk.html');
    const pdf = path.join(work, 'druk.pdf');
    let pages: Pages = new Map();
    for (let pass = 1; pass <= 2; pass++) {
      writeFileSync(html, render(markdown, pages));
      print(browser, html, pdf, path.join(work, 'profil'));
      pages = readPages(pdf);
    }
    try {
      copyFileSync(pdf, target);
    } catch (e) {
      throw new BuildError(`Nie mogę zapisać ${target}. Zamknij program, w którym jest otwarty. (${(e as Error).message})`);
    }
    console.log(`Zapisany ${path.relative(process.cwd(), target)} (nagłówków: ${pages.size}).`);
  } finally {
    try {
      rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // Przeglądarka trzyma czasem profil chwilę dłużej. Został tylko katalog tymczasowy.
    }
  }
}

try {
  build();
} catch (e) {
  if (!(e instanceof BuildError)) throw e;
  console.error(e.message);
  process.exitCode = 1;
}
