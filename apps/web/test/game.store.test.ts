import { describe, expect, it } from 'vitest';
import type { GameSnapshot, ServerEvent, View } from '@bornit/protocol';
import { ApiError, type GameServer } from '../src/app/game.api';
import { GameStore, STORAGE_KEY, type KeyValueStorage } from '../src/app/game.store';
import { logEnd } from '../src/app/log';
import { WEB_UI_KEYS, type UiTexts } from '../src/app/ui-keys';

// Teksty interfejsu to tu ich klucze, żeby w dzienniku było widać, który komunikat padł.
const UI = Object.fromEntries(WEB_UI_KEYS.map((k) => [k, k])) as unknown as UiTexts;

const view = (name: string): View => ({
  location: { id: name, name }, time: '1987-11-28T08:15', clock: 'SOBOTA 28.11.1987  8:15', heat: null, scene: null,
  ambient: null, ended: false,
});

/** Serwer gry w pamięci. `restart()` gubi sesje jak prawdziwy serwer po ponownym starcie. */
class FakeServer implements GameServer {
  readonly calls: string[] = [];
  down = false;
  /** Strumień tury urywa się przed końcem. */
  breakTurn = false;
  /** Tura czeka na `release()`. */
  hold: Promise<void> | null = null;
  /** Gra się skończyła („odbierz” to ostatnie polecenie). */
  over = false;
  private sessions = new Set<string>();
  private count = 0;

  restart(): void {
    this.sessions.clear();
  }

  async *newGame(): AsyncGenerator<ServerEvent> {
    this.calls.push('nowa gra');
    if (this.down) throw new ApiError(0, 'TypeError: Failed to fetch');
    const session = `s${++this.count}`;
    this.sessions.add(session);
    yield { type: 'start', session };
    yield { type: 'turn', view: view('Garaż 117'), moved: true, sounds: [], shake: false };
    yield { type: 'text', block: 0, kind: 'description', text: 'Twój warsztat.' };
    yield { type: 'end' };
  }

  async *turn(session: string, input: string): AsyncGenerator<ServerEvent> {
    this.calls.push(`${session}: ${input}`);
    if (this.down) throw new ApiError(0, 'TypeError: Failed to fetch');
    if (!this.sessions.has(session)) throw new ApiError(404, 'Nie ma takiej gry.');
    if (input === 'odbierz') this.over = true;
    const sounds = input === 'zadzwoń' ? ['wybieranie', 'modem'] : input === 'wstrząs' ? ['wstrzas'] : [];
    yield { type: 'turn', view: { ...view('Aleja'), ended: this.over }, moved: input !== 'zadzwoń', sounds, shake: input === 'wstrząs' };
    if (this.hold) await this.hold;
    if (input === 'śpij') yield { type: 'text', block: 0, kind: 'card', text: 'Piątek, 4 grudnia 1987\n\nBarbórka' };
    yield { type: 'text', block: 1, kind: 'description', text: `Po „${input}”.` };
    if (input === 'odbierz') {
      yield { type: 'text', block: 2, kind: 'card', text: 'Wolny BORNIT\n\nTelefony.' };
      yield { type: 'text', block: 3, kind: 'card', text: 'Pamięci ofiar\n\nDedykacja.' };
    }
    if (this.breakTurn) return;
    yield { type: 'end' };
  }

  async snapshot(session: string): Promise<GameSnapshot> {
    this.calls.push(`widok ${session}`);
    if (this.down) throw new ApiError(0);
    if (!this.sessions.has(session)) throw new ApiError(404, 'Nie ma takiej gry.');
    return { session, view: view('Aleja') };
  }
}

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const texts = (store: GameStore) => store.log().paragraphs.map((p) => p.text);

describe('stan gry w przeglądarce', () => {
  it('nowa gra: wskazówka, opis, widok i zapis sesji', async () => {
    const server = new FakeServer();
    const storage = memoryStorage();
    const store = new GameStore({ server, ui: UI, storage });
    await store.start();
    expect(texts(store)).toEqual(['t.ui.wskazowka_ekran', 'Twój warsztat.']);
    expect(store.view()?.location.name).toBe('Garaż 117');
    expect(JSON.parse(storage.data.get(STORAGE_KEY) ?? '{}').session).toBe('s1');
  });

  it('„Nowa gra” z ekranu tytułowego zaczyna od początku, choćby był zapis', async () => {
    const server = new FakeServer();
    const storage = memoryStorage();
    const first = new GameStore({ server, ui: UI, storage });
    expect(first.hasSave).toBe(false);
    await first.startNew();
    expect(texts(first)).toEqual(['t.ui.wskazowka_ekran', 'Twój warsztat.']);
    await first.send('wyjdź');
    const second = new GameStore({ server, ui: UI, storage });
    expect(second.hasSave).toBe(true);
    await second.startNew();
    expect(texts(second)).toEqual(['t.ui.wskazowka_ekran', 'Twój warsztat.']);
    expect(second.view()?.location.name).toBe('Garaż 117');
    expect(JSON.parse(storage.data.get(STORAGE_KEY) ?? '{}').session).toBe('s2');
  });

  it('polecenie: echo, odpowiedź, historia; w trakcie tury następne czeka', async () => {
    const server = new FakeServer();
    const store = new GameStore({ server, ui: UI, storage: null });
    await store.start();
    let release = () => {};
    server.hold = new Promise((r) => (release = r));
    const turn = store.send('  wyjdź z garażu ');
    expect(store.busy()).toBe(true);
    expect(await store.send('rozejrzyj się')).toBe(false);
    release();
    expect(await turn).toBe(true);
    expect(store.busy()).toBe(false);
    expect(texts(store).slice(-2)).toEqual(['> wyjdź z garażu', 'Po „wyjdź z garażu”.']);
    expect(store.view()?.location.name).toBe('Aleja');
    expect(store.history.entries).toEqual(['wyjdź z garażu']);
    expect(server.calls).toEqual(['nowa gra', 's1: wyjdź z garażu']);
  });

  it('odświeżenie strony wraca do gry: dziennik z localStorage, widok z serwera', async () => {
    const server = new FakeServer();
    const storage = memoryStorage();
    const first = new GameStore({ server, ui: UI, storage });
    await first.start();
    await first.send('wyjdź');
    const second = new GameStore({ server, ui: UI, storage });
    expect(texts(second)).toEqual(texts(first));
    await second.start();
    expect(server.calls.slice(-1)).toEqual(['widok s1']);
    expect(second.view()?.location.name).toBe('Aleja');
    expect(second.history.entries).toEqual(['wyjdź']);
  });

  it('plansza po turze zostaje po odświeżeniu, a znika przy następnym poleceniu', async () => {
    const server = new FakeServer();
    const storage = memoryStorage();
    const first = new GameStore({ server, ui: UI, storage });
    await first.start();
    expect(first.card()).toBeNull();
    await first.send('śpij');
    expect(first.card()?.lines).toEqual(['Piątek, 4 grudnia 1987', 'Barbórka']);
    const second = new GameStore({ server, ui: UI, storage });
    await second.start();
    expect(second.card()).toEqual(first.card());
    let release = () => {};
    server.hold = new Promise((r) => (release = r));
    const turn = second.send('wyjdź');
    // Polecenie już jest w dzienniku, a serwer jeszcze nie odpowiedział: planszy już nie ma.
    expect(second.card()).toBeNull();
    release();
    await turn;
    expect(second.card()).toBeNull();
  });

  it('serwer nie zna gry (zapis z innej wersji): komunikat i nowa gra, przy wejściu i w trakcie', async () => {
    const server = new FakeServer();
    const storage = memoryStorage();
    await new GameStore({ server, ui: UI, storage }).start();
    server.restart();
    const store = new GameStore({ server, ui: UI, storage });
    await store.start();
    expect(texts(store).slice(-2)).toEqual(['t.ui.gra_od_nowa', 'Twój warsztat.']);
    server.restart();
    await store.send('wyjdź');
    expect(texts(store).slice(-3)).toEqual(['> wyjdź', 't.ui.gra_od_nowa', 'Twój warsztat.']);
    expect(server.calls.slice(-3)).toEqual(['nowa gra', 's2: wyjdź', 'nowa gra']);
  });

  it('serwer nie działa: komunikat; pierwsze polecenie po jego starcie zaczyna grę', async () => {
    const server = new FakeServer();
    server.down = true;
    const store = new GameStore({ server, ui: UI, storage: null });
    await store.start();
    expect(texts(store)).toEqual(['t.ui.wskazowka_ekran', 't.ui.serwer_nie_odpowiada']);
    expect(store.log().paragraphs.at(-1)?.tone).toBe('error');
    server.down = false;
    await store.send('rozejrzyj się');
    expect(texts(store).slice(-2)).toEqual(['> rozejrzyj się', 'Twój warsztat.']);
    expect(server.calls).toEqual(['nowa gra', 'nowa gra']);
  });

  it('urwana tura: tekst, który doszedł, zostaje, a pod nim komunikat', async () => {
    const server = new FakeServer();
    const store = new GameStore({ server, ui: UI, storage: null });
    await store.start();
    server.breakTurn = true;
    await store.send('wyjdź');
    expect(texts(store).slice(-2)).toEqual(['Po „wyjdź”.', 't.ui.serwer_nie_odpowiada']);
  });

  it('zepsuty zapis w localStorage: zwyczajnie nowa gra', async () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, '{"version":1,"session":"s9","log":{"paragraphs":"nie"},"history":[]}');
    const store = new GameStore({ server: new FakeServer(), ui: UI, storage });
    await store.start();
    expect(texts(store)).toEqual(['t.ui.wskazowka_ekran', 'Twój warsztat.']);
  });

  it('wstrząs: licznik rośnie tylko przy turze z tąpnięciem', async () => {
    const store = new GameStore({ server: new FakeServer(), ui: UI, storage: null });
    await store.start();
    await store.send('wyjdź');
    expect(store.shakes()).toBe(0);
    await store.send('wstrząs');
    expect(store.shakes()).toBe(1);
  });

  it('dźwięki: tylko z tur, które je mają, każda tura z nowym numerem; po odświeżeniu nic nie gra', async () => {
    const storage = memoryStorage();
    const store = new GameStore({ server: new FakeServer(), ui: UI, storage });
    await store.start();
    await store.send('rozejrzyj się');
    expect(store.cue()).toEqual({ seq: 0, sounds: [], moved: false });
    await store.send('zadzwoń');
    expect(store.cue()).toEqual({ seq: 1, sounds: ['wybieranie', 'modem'], moved: false });
    await store.send('wyjdź');
    expect(store.cue().seq).toBe(1);
    await store.send('wstrząs');
    expect(store.cue()).toEqual({ seq: 2, sounds: ['wstrzas'], moved: true });
    const reloaded = new GameStore({ server: new FakeServer(), ui: UI, storage });
    expect(reloaded.cue().seq).toBe(0);
  });

  it('koniec gry: plansze, wskazówka, a „nowa gra” zaczyna od początku z czystym ekranem', async () => {
    const server = new FakeServer();
    const storage = memoryStorage();
    const store = new GameStore({ server, ui: { ...UI, 't.ui.slowa_nowej_gry': 'nowa gra, od nowa' }, storage });
    await store.start();
    // Przed końcem „nowa gra” to zwykłe polecenie dla gry.
    await store.send('nowa gra');
    expect(server.calls.at(-1)).toBe('s1: nowa gra');
    await store.send('odbierz');
    expect(store.ended()).toBe(true);
    expect(texts(store).slice(-5)).toEqual(['Wolny BORNIT', 'Telefony.', 'Pamięci ofiar', 'Dedykacja.', 't.ui.nowa_gra']);
    // Inne polecenie idzie do serwera, a wskazówka pada znowu.
    await store.send('rozejrzyj się');
    expect(server.calls.at(-1)).toBe('s1: rozejrzyj się');
    expect(texts(store).at(-1)).toBe('t.ui.nowa_gra');
    const end = logEnd(store.log().paragraphs);
    await store.send('Od nowa.');
    expect(store.ended()).toBe(false);
    expect(texts(store)).toEqual(['t.ui.wskazowka_ekran', 'Twój warsztat.']);
    // Maszyna do pisania stoi na końcu starej gry: nowa liczy pozycje dalej, więc maszyna ją napisze.
    expect(store.log().paragraphs.map((p) => p.start)).toEqual([end, end + 't.ui.wskazowka_ekran'.length]);
    expect(server.calls.at(-1)).toBe('nowa gra');
    expect(JSON.parse(storage.data.get(STORAGE_KEY) ?? '{}').session).toBe('s2');
  });
});
