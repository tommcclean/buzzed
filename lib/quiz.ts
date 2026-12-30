// What a quiz is made of, and the rules every question must meet before it can be played.

export const TYPES = {
  choice: 'Multiple Choice',
  truefalse: 'True or False',
  open: 'Open Answer',
  closest: 'Closest Number',
  order: 'Put in Order',
  odd: 'Odd One Out',
  clues: 'Three Clues',
} as const;
export type QuestionType = keyof typeof TYPES;

export type Question = {
  id: string;
  category: string;
  type: QuestionType;
  /** For clues, one clue per line. */
  text: string;
  /** For order, the items in the right order, one per line. */
  answer: string;
  wrong: string[];
  points: number;
  /** 0 means no countdown. */
  seconds: number;
};
export type Category = { name: string; colour: string };
export type Quiz = { id: string; title: string; categories: Category[]; questions: Question[] };

/** Category grounds. White text passes 4.5:1 on all of them. */
export const COLOURS = ['#0f3d2e', '#5c1b3a', '#23306e', '#7a3412', '#0d4a5a', '#4a2a6b', '#6b1f1f', '#3d4a12'];

export const newId = () => Math.random().toString(36).slice(2, 10);
export const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean);
export const hasOptions = (t: QuestionType) => t === 'choice' || t === 'odd';

export function blankQuestion(category: string): Question {
  return { id: newId(), category, type: 'choice', text: '', answer: '', wrong: [], points: 10, seconds: 30 };
}

export function nextColour(used: Category[]) {
  return COLOURS.find(c => !used.some(u => u.colour === c)) ?? COLOURS[used.length % COLOURS.length];
}

/** Why a question can't be played yet, or null when it is ready. */
export function problem(q: Question): string | null {
  if (!q.text.trim()) return 'It has no question';
  if (!q.answer.trim()) return 'It has no right answer';
  if (hasOptions(q.type)) {
    const wrong = q.wrong.filter(w => w.trim());
    if (!wrong.length) return 'It needs at least one wrong answer';
    const all = [q.answer, ...wrong].map(x => x.trim().toLowerCase());
    if (new Set(all).size !== all.length) return 'Two of its answers are the same';
  }
  if (q.type === 'truefalse' && !/^(true|false)$/i.test(q.answer.trim())) return 'Its answer must be True or False';
  if (q.type === 'closest' && !Number.isFinite(toNumber(q.answer))) return 'Its answer must be a number';
  if (q.type === 'order' && lines(q.answer).length < 2) return 'It needs at least two things to put in order';
  if (q.type === 'order' && new Set(lines(q.answer)).size !== lines(q.answer).length) return 'Two of its items are the same';
  if (q.type === 'clues' && lines(q.text).length < 2) return 'It needs at least two clues';
  return null;
}
export const toNumber = (s: string) => (/\d/.test(s) ? Number(s.replace(/[^\d.-]/g, '')) : NaN);

/** Questions in the order they are asked: category by category. Unfinished ones are left out. */
export function running(quiz: Quiz): Question[] {
  return quiz.categories.flatMap(c => quiz.questions.filter(q => q.category === c.name && !problem(q)));
}

// The same question always shuffles the same way, so a refresh mid-question doesn't move the answers.
function shuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9;
    const j = (h >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** What is shown to tap: the answers, or the things to put in order. Empty when the answer is said out loud. */
export function options(q: Question): string[] {
  if (q.type === 'truefalse') return ['True', 'False'];
  if (hasOptions(q.type)) return shuffle([q.answer.trim(), ...q.wrong.map(w => w.trim()).filter(Boolean)], q.id + q.text);
  if (q.type === 'order') {
    const right = lines(q.answer), mixed = shuffle(right, q.id + q.text);
    return mixed.every((x, i) => x === right[i]) ? [...right.slice(1), right[0]] : mixed;
  }
  return [];
}
export function rightAnswer(q: Question): string {
  if (q.type === 'truefalse') return /^true$/i.test(q.answer.trim()) ? 'True' : 'False';
  return q.type === 'order' ? lines(q.answer).join(', ') : q.answer.trim();
}
