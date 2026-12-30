// The rules of play, with no screen or clock in them.
import { hasOptions, lines, matches, rightAnswer, options, toNumber, type Question } from './quiz.ts';

export type Snapshot = {
  k: number;
  phase: 'intro' | 'open' | 'done' | 'over';
  /** Who is answering now. */
  who: string | null;
  /** The answer they gave, shown for a moment before it is judged. */
  picked: string | null;
  /** Online: an answer typed on a phone. The host judges it unless it matches. */
  said: string | null;
  /** Put in Order: what has been tapped so far. */
  sequence: string[];
  /** Players frozen out of this question. */
  out: string[];
  /** Wrong answers already given. */
  bad: string[];
  winner: string | null;
  /** Closest Number: what each player guessed. */
  guesses: Record<string, number>;
  /** The answer is on screen. */
  shown: boolean;
  clue: number;
  left: number;
  paused: boolean;
  scores: Record<string, number>;
};
export type Game = Snapshot & { past: Snapshot[] };

export type Action =
  | { do: 'go' } | { do: 'buzz'; id: string } | { do: 'unbuzz' } | { do: 'pick'; option: string } | { do: 'judge' } | { do: 'say'; right: boolean } | { do: 'late' } | { do: 'said'; text: string } | { do: 'guess'; id: string; value: number }
  | { do: 'show' } | { do: 'clue' } | { do: 'pass' } | { do: 'tick' } | { do: 'pause' } | { do: 'next' } | { do: 'undo' }
  | { do: 'score'; id: string; by: number };

const fresh = (k: number, questions: Question[], scores: Record<string, number>): Snapshot => ({
  k, phase: k >= questions.length ? 'over' : k === 0 || questions[k].category !== questions[k - 1].category ? 'intro' : 'open',
  who: null, picked: null, said: null, sequence: [], out: [], bad: [], winner: null, guesses: {}, shown: false, clue: 1, left: questions[k]?.seconds ?? 0, paused: false, scores,
});

export function start(questions: Question[], players: string[]): Game {
  return { ...fresh(0, questions, Object.fromEntries(players.map(p => [p, 0]))), past: [] };
}

/** What a wrong answer does to the scores, in the order the host sees them. */
export const PENALTIES = { none: 'Costs nothing', half: 'Loses half the question\u2019s points', full: 'Loses all the question\u2019s points', double: 'Loses double the points', gift: 'Everyone else gets half the points', halve: 'Halves their score', reset: 'Back to zero' };
export type Penalty = keyof typeof PENALTIES;
/** It used to be on or off, and browsers still have that saved. */
export const penaltyOf = (x: unknown): Penalty => (x === true ? 'half' : typeof x === 'string' && Object.hasOwn(PENALTIES, x) ? x as Penalty : 'none');
/** The scores after a wrong answer. Halving and resetting never lift a score that is below zero. */
function punish(scores: Record<string, number>, id: string, points: number, p: Penalty): Record<string, number> {
  const half = Math.round(points / 2), now = scores[id];
  if (p === 'gift') return Object.fromEntries(Object.entries(scores).map(([who, n]) => [who, who === id ? n : n + half]));
  const next = p === 'half' ? now - half : p === 'full' ? now - points : p === 'double' ? now - points * 2 : p === 'halve' ? Math.floor(Math.max(now, 0) / 2) : p === 'reset' ? Math.min(now, 0) : now;
  return { ...scores, [id]: now < 0 && p === 'halve' ? now : next };
}

/** What the host can switch on before the quiz. */
export type Rules = { penalty?: unknown };

const HISTORY = 30, QUIET = new Set(['tick', 'judge', 'go', 'pause']);

export function play(g: Game, a: Action, questions: Question[], rules: Rules = {}): Game {
  if (a.do === 'undo') {
    const [last, ...past] = g.past;
    return last ? { ...last, past } : g;
  }
  const { past, ...now } = g, after = step(now, a, questions, rules);
  if (after === now) return g;
  return { ...after, past: QUIET.has(a.do) ? past : [now, ...past].slice(0, HISTORY) };
}

/** Closest Number: whoever guessed nearest. More than one when they are level. */
export function nearest(g: Snapshot, q: Question): string[] {
  const off = Object.entries(g.guesses ?? {}).map(([id, n]) => ({ id, by: Math.abs(n - toNumber(q.answer)) })), best = Math.min(...off.map(x => x.by));
  return off.filter(x => x.by === best).map(x => x.id);
}
/** Everyone else is frozen out, so this player was picked without buzzing. */
export const lastOne = (g: Pick<Snapshot, 'who' | 'out' | 'scores'>) => !!g.who && g.out.length > 0 && g.out.length === Object.keys(g.scores).length - 1;
/** Somebody has buzzed and hasn't answered yet. Once the answer is on screen the host is only judging it. */
export const answering = (g: Omit<Snapshot, 'guesses'>) => g.phase === 'open' && !!g.who && !g.picked && !g.said && !g.sequence.length && !g.shown;

function step(g: Snapshot, a: Action, questions: Question[], rules: Rules): Snapshot {
  const q = questions[g.k];
  if (a.do === 'score') return { ...g, scores: { ...g.scores, [a.id]: (g.scores[a.id] ?? 0) + a.by } };
  if (!q) return g;
  const open = g.phase === 'open', end = (winner: string | null): Snapshot => ({
    ...g, phase: 'done', who: null, picked: null, said: null, winner, shown: true, paused: false,
    scores: winner ? { ...g.scores, [winner]: (g.scores[winner] ?? 0) + q.points } : g.scores,
  });
  // Only a wrong answer costs points. Running out of time just freezes the player out.
  const wrong = (penalty = penaltyOf(rules.penalty)): Snapshot => {
    const out = [...g.out, g.who!], scores = punish(g.scores, g.who!, q.points, penalty), next = { ...g, out, scores, bad: g.picked && q.type !== 'order' ? [...g.bad, g.picked] : g.bad };
    // Nobody is left, or the answer is already on screen.
    if (out.length >= Object.keys(g.scores).length || g.shown) return { ...end(null), out, scores, bad: next.bad };
    const left = Object.keys(scores).filter(id => !out.includes(id));
    return { ...next, who: left.length === 1 ? left[0] : null, picked: null, said: null, sequence: [], left: q.seconds ? Math.max(g.left, 5) : 0 };
  };

  switch (a.do) {
    case 'go': return g.phase === 'intro' ? { ...g, phase: 'open' } : g;
    case 'buzz':
      if (!open || g.picked || g.out.includes(a.id) || g.who === a.id || !(a.id in g.scores)) return g;
      if (q.type === 'closest') return g; // Nobody buzzes: everyone guesses.
      return { ...g, who: a.id, said: null, sequence: [], paused: false };
    case 'unbuzz': return open && g.who ? { ...g, who: null, picked: null, said: null, sequence: [] } : g;
    case 'pick': {
      if (!open || !g.who || g.picked || !options(q).includes(a.option)) return g;
      if (q.type !== 'order') return g.bad.includes(a.option) ? g : { ...g, picked: a.option };
      const at = g.sequence.indexOf(a.option);
      const sequence = at >= 0 ? g.sequence.slice(0, at) : [...g.sequence, a.option];
      return { ...g, sequence, picked: sequence.length === lines(q.answer).length ? sequence.join('\n') : null };
    }
    case 'said': return open && g.who && !g.said && !g.shown && (q.type === 'open' || q.type === 'clues') && a.text.trim() ? { ...g, said: a.text.trim() } : g;
    case 'judge': {
      if (open && g.who && g.said) return matches(g.said, q.answer) ? end(g.who) : g;
      if (!open || !g.who || !g.picked) return g;
      const right = q.type === 'order' ? lines(q.answer).join('\n') : rightAnswer(q);
      return g.picked === right ? end(g.who) : wrong();
    }
    case 'say': return open && g.who && !hasOptions(q.type) && q.type !== 'truefalse' && q.type !== 'order' ? (a.right ? end(g.who) : wrong()) : g;
    // Too slow to answer. A finished answer still counts.
    case 'late': return open && g.who && !g.picked && !g.said && !g.shown ? wrong('none') : g;
    case 'guess': return open && q.type === 'closest' && a.id in g.scores && Number.isFinite(a.value) ? { ...g, guesses: { ...g.guesses, [a.id]: a.value } } : g;
    case 'show':
      if (open && q.type === 'closest') {
        const won = nearest(g, q);
        return won.length ? { ...end(won[0]), scores: Object.fromEntries(Object.entries(g.scores).map(([id, n]) => [id, won.includes(id) ? n + q.points : n])) } : g;
      }
      return open && !g.shown ? { ...g, shown: true } : g;
    case 'clue': return open && q.type === 'clues' && g.clue < lines(q.text).length ? { ...g, clue: g.clue + 1 } : g;
    case 'pass': return open ? end(null) : g;
    case 'pause': return open && !g.who ? { ...g, paused: !g.paused } : g;
    case 'tick': {
      if (!open || g.who || g.paused || g.shown || !q.seconds || g.left <= 0) return g;
      const left = g.left - 1;
      return left > 0 || q.type === 'closest' ? { ...g, left } : { ...end(null), left: 0 };
    }
    case 'next': return g.phase === 'done' ? fresh(g.k + 1, questions, g.scores) : g;
    default: return g;
  }
}

/** Highest first. Players level on points share a place. */
export function standings(scores: Record<string, number>): { id: string; score: number; place: number }[] {
  const all = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return all.map(([id, score]) => ({ id, score, place: all.findIndex(x => x[1] === score) + 1 }));
}
