// What a screen may show of a question. Online, this is all that ever leaves the server, so answers can't be read off a phone.
import { nearest, type Game, type Snapshot } from './game.ts';
import { lines, options, rightAnswer, type Question, type QuestionType, type Quiz } from './quiz.ts';

export type View = {
  total: number; category: string; colour: string; inCategory: number; type: QuestionType; text: string;
  clues: string[] | null; moreClues: boolean; points: number; seconds: number; options: string[];
  /** Null until it is shown. */
  right: string | null; order: string[] | null; winners: string[];
};
/** A guess is null while it is still secret. */
export type Shown = Omit<Snapshot, 'guesses'> & { guesses: Record<string, number | null>; steps: number };

export function look(g: Game, questions: Question[], quiz: Quiz, secret = false): { view: View | null; g: Shown } {
  const { past, ...now } = g, q = questions[g.k], done = g.phase === 'done';
  const guesses = secret && !done ? Object.fromEntries(Object.keys(g.guesses ?? {}).map(id => [id, null])) : g.guesses ?? {};
  const shown: Shown = { ...now, guesses, steps: past.length };
  if (!q) return { view: null, g: shown };
  const clues = q.type === 'clues' ? lines(q.text) : null, open = done || g.shown, hide = secret && g.phase === 'intro';
  return {
    g: shown,
    view: {
      total: questions.length, category: q.category, colour: quiz.categories.find(c => c.name === q.category)?.colour ?? '#0f3d2e',
      inCategory: questions.filter(x => x.category === q.category).length, type: q.type, text: clues || hide ? '' : q.text,
      clues: clues && !hide ? clues.slice(0, done ? undefined : g.clue) : clues && [], moreClues: !!clues && g.clue < clues.length,
      points: q.points, seconds: q.seconds, options: hide ? [] : options(q),
      right: open ? rightAnswer(q) : null, order: done && q.type === 'order' ? lines(q.answer) : null,
      winners: done && g.winner ? (q.type === 'closest' ? nearest(g, q) : [g.winner]) : [],
    },
  };
}
