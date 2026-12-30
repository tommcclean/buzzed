// An online game: the same rules as lib/game.ts, with its clocks. No network in here.
import { penaltyOf, play, start, type Action, type Game, type Penalty } from './game.ts';
import { matches, running, type Question, type Quiz } from './quiz.ts';

export type Settings = { answer: number; wait: number; penalty: Penalty };
export type Timer = { what: 'go' | 'judge' | 'late' | 'next' | 'clock' | 'show'; at: number; key: string } | null;
export type Live = { game: Game; timer: Timer; held: boolean };
export type Table = { quiz: Quiz; questions: Question[]; settings: Settings; players: string[] };

export const CODE = 'BCDFGHJKMNPQRSTVWXYZ23456789', CODE_LENGTH = 5, MOST = 10, FEWEST = 2;
/** Turns what somebody typed into a room code. */
export const tidyCode = (s: string) => [...s.toUpperCase()].filter(c => CODE.includes(c)).join('').slice(0, CODE_LENGTH);

export function cleanSettings(x: unknown): Settings {
  const s = (x ?? {}) as Partial<Settings>, n = (v: unknown, missing: number, most: number) => (Number.isFinite(v) ? Math.min(most, Math.max(0, Math.round(v as number))) : missing);
  return { answer: n(s.answer, 10, 60), wait: n(s.wait, 5, 60), penalty: penaltyOf(s.penalty) };
}

export function begin(quiz: Quiz, players: string[], now: number, table: Table): Live {
  const live: Live = { game: start(running(quiz), players), timer: null, held: false };
  return { ...live, timer: plan(live, table, now) };
}

/** Which clock should be running. The same clock keeps its time; a new one starts afresh. */
function plan({ game: g, timer: old, held }: Live, { questions, settings, players }: Table, now: number): Timer {
  const q = questions[g.k];
  if (!q || held) return null;
  const set = (what: NonNullable<Timer>['what'], ms: number, key: string): Timer => (old && old.what === what && old.key === key ? old : { what, at: now + ms, key });
  if (g.phase === 'intro') return set('go', 3500, `${g.k}`);
  if (g.phase === 'done') return g.winner && settings.wait && g.k + 1 < questions.length ? set('next', settings.wait * 1000, `${g.k}`) : null;
  if (g.phase !== 'open') return null;
  if (g.picked || (g.said && matches(g.said, q.answer))) return set('judge', 1200, `${g.k} ${g.who}`);
  if (g.who) return settings.answer && !g.said && !g.shown ? set('late', settings.answer * 1000, `${g.k} ${g.who} ${g.clue}`) : null;
  if (q.type === 'closest' && players.every(p => p in g.guesses)) return set('show', 1200, `${g.k}`);
  return q.seconds && !g.paused && !g.shown && g.left > 0 ? set('clock', g.left * 1000, `${g.k}`) : null;
}

const settle = (live: Live, now: number): Live => (live.timer?.what === 'clock'
  ? { ...live, game: { ...live.game, left: Math.max(1, Math.ceil((live.timer.at - now) / 1000)) } } : live);

export function act(live: Live, a: Action, table: Table, now: number): Live {
  const s = settle(live, now), game = play(s.game, a, table.questions, { penalty: table.settings.penalty });
  if (game === s.game) return live;
  const next = { ...live, game };
  return { ...next, timer: plan(next, table, now) };
}
/** Stops the clocks while the host has the menu open. */
export function hold(live: Live, held: boolean, table: Table, now: number): Live {
  if (live.held === held) return live;
  const next = { ...settle(live, now), held };
  return { ...next, timer: plan(next, table, now) };
}
/** Runs whatever clock has finished. */
export function ring(live: Live, table: Table, now: number): Live {
  const t = live.timer;
  if (!t || now < t.at) return live;
  const idle = { ...live, timer: null };
  if (t.what === 'clock') {
    const g = act({ ...idle, game: { ...live.game, left: 1 } }, { do: 'tick' }, table, now);
    // Closest Number: time is up, so the answer comes out if anybody guessed.
    return g.game.phase === 'open' && Object.keys(g.game.guesses).length ? act(g, { do: 'show' }, table, now) : g;
  }
  return act(idle, { do: t.what }, table, now);
}
