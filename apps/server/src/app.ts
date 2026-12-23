// Serwer gry: Fastify z silnikiem i warstwą LLM. Przeglądarka dostaje tylko to, co gracz widzi
// na ekranie (@bornit/protocol): nigdy stan gry, dane świata, odpowiedź parsera ani decyzje strażnika.
// Tura płynie jako NDJSON, zdanie po zdaniu, tak jak w grze w terminalu.
import { Readable } from 'node:stream';
import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify';
import {
  createInitialState, currentAmbient, currentScene, formatClock, heatDisplay, sceneName, uiList, uiText, type TextKey, type TurnResult,
  type World,
} from '@bornit/engine';
import { describeEvent, describeResult, playTurn, type GameLlm } from '@bornit/llm';
import {
  MAX_INPUT, type ErrorResponse, type GameSnapshot, type ServerEvent, type TurnRequest, type View,
} from '@bornit/protocol';
import { TurnTrace, type PlaytestLog } from './playtest.ts';
import { KEEP_SAVES, SAVE_FORMAT, usableSave, type SaveStore } from './saves.ts';
import { Sessions, type Session } from './sessions.ts';

export interface AppDeps {
  world: World;
  llm: GameLlm;
  /** Grafiki lokacji: ścieżka z danych świata (np. `scenes/rynek_zmierzch.png`) → PNG. Bez wpisu grafiki jeszcze nie ma. */
  scenes: ReadonlyMap<string, Uint8Array>;
  /** Log tur dla autora (konsola serwera). */
  log?: (line: string) => void;
  /** Do logu także odpowiedź parsera, decyzje strażnika, czasy i tokeny (jak play-cli --debug). */
  debug?: boolean;
  /** Ile gier naraz trzyma serwer w pamięci. */
  maxSessions?: number;
  /** Zapis gier na dysk po każdej turze. Bez niego gry żyją tylko w pamięci (testy). */
  saves?: SaveStore;
  /** Testy z ludźmi: każda tura do logu (npm run dev:playtest). Bez niego nic nie jest zapisywane. */
  playtest?: PlaytestLog;
}

const ID = '^[0-9a-f-]{36}$';

export function buildApp(deps: AppDeps): FastifyInstance {
  const { world, llm, scenes } = deps;
  const log = deps.log ?? (() => {});
  const saves = deps.saves ?? null;
  const playtest = deps.playtest ?? null;
  /** Stan początkowy: kontekst w logu testów to różnice względem niego. */
  const initial = createInitialState(world);
  const sessions = new Sessions(deps.maxSessions ?? 20, saves && (async (id) => {
    const saved = await saves.load(id);
    if (saved && !usableSave(world, saved)) {
      log(`[${id.slice(0, 8)}] zapis z innej wersji gry, nie wczytuję`);
      return null;
    }
    if (saved) log(`[${id.slice(0, 8)}] gra wczytana z dysku`);
    return saved;
  }));
  const days = uiList(world, 't.ui.dni_tygodnia');
  const app = Fastify({ logger: false });

  const fail = (reply: FastifyReply, code: number, key: TextKey) =>
    reply.code(code).send({ error: uiText(world, key) } satisfies ErrorResponse);

  app.setErrorHandler((error: { validation?: unknown; statusCode?: number }, _req, reply) => {
    if (error.validation) return fail(reply, 400, 't.ui.zle_polecenie');
    log(`błąd: ${String(error)}`);
    return fail(reply, error.statusCode && error.statusCode < 500 ? error.statusCode : 500, 't.ui.blad_serwera');
  });
  app.setNotFoundHandler((_req, reply) => fail(reply, 404, 't.ui.brak_gry'));

  /** Nazwa grafiki → ścieżka (`rynek_zmierzch` → `scenes/rynek_zmierzch.png`). */
  const sceneByName = new Map<string, string>();
  for (const path of scenes.keys()) {
    const name = sceneName(path);
    if (name) sceneByName.set(name, path);
  }

  /** Widok dla gracza. Grafika w widoku trafia na listę widzianych, więc serwer może ją potem wydać. */
  const view = (s: Session): View => {
    const loc = world.locations[s.state.location];
    const path = currentScene(world, s.state);
    const name = path && scenes.has(path) ? sceneName(path) : null;
    if (path && name) s.seenScenes.add(path);
    return {
      location: { id: s.state.location, name: loc?.name ?? s.state.location },
      time: s.state.time,
      clock: formatClock(s.state.time, days),
      heat: heatDisplay(world, s.state),
      scene: name ? `/api/games/${s.id}/scenes/${name}` : null,
      ambient: currentAmbient(world, s.state),
      ended: s.state.ended !== null,
    };
  };

  const line = (ev: ServerEvent) => `${JSON.stringify(ev)}\n`;

  /** Zapis po turze. Błąd dysku nie przerywa gry: trafia tylko do logu. */
  const persist = async (s: Session) => {
    if (!saves) return;
    try {
      await saves.store({
        format: SAVE_FORMAT, id: s.id, savedAt: new Date().toISOString(), state: s.state, seenScenes: [...s.seenScenes],
      });
    } catch (e) {
      log(`[${s.id.slice(0, 8)}] nie udało się zapisać gry: ${String(e)}`);
    }
  };

  /** Wiersz logu testów z ludźmi. Błąd dysku nie przerywa gry: trafia tylko do logu serwera. */
  const record = async (s: Session, trace: TurnTrace | null, end: { aborted: boolean; error?: string }) => {
    if (!playtest || !trace) return;
    try {
      await playtest.record(trace.finish(end));
    } catch (e) {
      log(`[${s.id.slice(0, 8)}] nie udało się zapisać tury do logu testów: ${String(e)}`);
    }
  };

  /** Jedna tura jako wiersze NDJSON. `signal`: gracz zamknął kartę, więc Bielik przestaje pisać. */
  async function* turn(session: Session, input: string | null, signal: AbortSignal): AsyncGenerator<string> {
    const t0 = performance.now();
    const tag = `[${session.id.slice(0, 8)}]`;
    log(`${tag} > ${input ?? '(nowa gra)'}`);
    const trace = playtest ? new TurnTrace(world, initial, session.id, input, session.state) : null;
    const it = playTurn(world, session.state, input, llm, signal);
    let result: TurnResult | null = null;
    let error: string | undefined;
    try {
      for (let next = await it.next(); ; next = await it.next()) {
        if (next.done) {
          session.state = next.value;
          break;
        }
        const ev = next.value;
        if (ev.type === 'result') {
          // Silnik już zdecydował: stan zostaje, nawet gdy opowieść się urwie. Pamięć rozmowy dochodzi na końcu.
          result = ev.result;
          session.state = result.state;
          trace?.onResult(result);
          if (deps.debug) for (const l of describeResult(result)) log(`${tag} ${l}`);
          yield line({ type: 'turn', view: view(session), moved: result.moved, sounds: result.sounds, shake: result.shake });
        } else {
          trace?.onEvent(ev);
          if (ev.type === 'text') {
            yield line({ type: 'text', block: ev.block, kind: ev.kind, text: ev.text, ...(ev.speaker ? { speaker: ev.speaker } : {}) });
          } else if (deps.debug) {
            const l = describeEvent(ev);
            if (l) log(`${tag} ${l}`);
          }
        }
      }
      const parse = result?.parse;
      if (parse && !parse.ok && parse.reason !== 'invalid') {
        yield line({ type: 'notice', text: uiText(world, parse.reason === 'timeout' ? 't.ui.parser_za_wolno' : 't.ui.parser_bez_ollamy') });
      }
      yield line({ type: 'end' });
      log(`${tag} ${signal.aborted ? 'tura przerwana' : 'koniec tury'} po ${Math.round(performance.now() - t0)} ms`);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      log(`${tag} błąd: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
      yield line({ type: 'error', text: uiText(world, 't.ui.blad_serwera') });
    } finally {
      try {
        await it.return(session.state);
      } finally {
        await record(session, trace, { aborted: signal.aborted, ...(error !== undefined ? { error } : {}) });
        await persist(session);
      }
    }
  }

  /**
   * Odpowiedź NDJSON z turą. Na czas tury gra jest zajęta (`busy`), a blokadę zakłada i zdejmuje
   * właśnie ta funkcja. Gdy gracz zamknie kartę, zanim strumień ruszy (np. w czasie wczytywania gry
   * z dysku), Fastify niszczy strumień, a generator tury w ogóle nie startuje, więc jego `finally`
   * nie zdjęłoby blokady. Sygnał przerywa turę, gdy gracz zamknie kartę przed jej końcem.
   */
  const stream = (reply: FastifyReply, session: Session, lines: (signal: AbortSignal) => AsyncIterable<string>) => {
    const abort = new AbortController();
    let phase: 'waiting' | 'running' | 'gone' = 'waiting';
    session.busy = true;
    const onClose = () => {
      if (!reply.raw.writableEnded) abort.abort();
      if (phase !== 'waiting') return;
      phase = 'gone';
      session.busy = false;
    };
    // Połączenie mogło się zamknąć jeszcze przed odpowiedzią: wtedy zdarzenia `close` już nie będzie.
    if (reply.raw.destroyed) onClose();
    else reply.raw.on('close', onClose);
    async function* guarded(): AsyncGenerator<string> {
      if (phase === 'gone') return;
      phase = 'running';
      try {
        yield* lines(abort.signal);
      } finally {
        session.busy = false;
      }
    }
    return reply.type('application/x-ndjson; charset=utf-8').header('cache-control', 'no-store')
      .send(Readable.from(guarded()));
  };

  // Nowa gra: id sesji, potem opis pierwszej lokacji.
  app.post('/api/games', async (_req, reply) => {
    const session = sessions.create(createInitialState(world));
    log(`[${session.id.slice(0, 8)}] nowa gra (sesji: ${sessions.size})`);
    void saves?.prune(KEEP_SAVES).catch((e: unknown) => log(`nie udało się usunąć starych zapisów: ${String(e)}`));
    return stream(reply, session, async function* (signal) {
      yield line({ type: 'start', session: session.id });
      yield* turn(session, null, signal);
    });
  });

  app.post<{ Params: { id: string }; Body: TurnRequest }>('/api/games/:id/turns', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'string', pattern: ID } } },
      body: {
        type: 'object',
        required: ['input'],
        additionalProperties: false,
        properties: { input: { type: 'string', minLength: 1, maxLength: MAX_INPUT } },
      },
    },
  }, async (req, reply) => {
    const session = await sessions.get(req.params.id);
    if (!session) return fail(reply, 404, 't.ui.brak_gry');
    const input = req.body.input.trim();
    if (!input) return fail(reply, 400, 't.ui.zle_polecenie');
    if (session.busy) return fail(reply, 409, 't.ui.zajety');
    return stream(reply, session, (signal) => turn(session, input, signal));
  });

  app.get<{ Params: { id: string } }>('/api/games/:id', async (req, reply) => {
    const session = await sessions.get(req.params.id);
    if (!session) return fail(reply, 404, 't.ui.brak_gry');
    return { session: session.id, view: view(session) } satisfies GameSnapshot;
  });

  // Grafika tylko taka, którą gracz już widział: adresem nie da się podejrzeć dalszej części gry
  // ani innego wariantu tego samego miejsca (np. parku z tajniakiem, zanim tajniak tam przyjdzie).
  app.get<{ Params: { id: string; name: string } }>('/api/games/:id/scenes/:name', async (req, reply) => {
    const session = await sessions.get(req.params.id);
    const path = sceneByName.get(req.params.name);
    const png = path && session?.seenScenes.has(path) ? scenes.get(path) : undefined;
    if (!png) return fail(reply, 404, 't.ui.brak_grafiki');
    return reply.type('image/png').header('cache-control', 'no-cache').send(Buffer.from(png));
  });

  return app;
}
