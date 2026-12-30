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
export type Quiz = { id: string; title: string; categories: Category[]; questions: Question[]; /** When it last changed. */ updated?: number };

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

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an) /, '');
/** Whether a typed answer is close enough: small typos are fine, numbers have to be exact. */
export function matches(said: string, answer: string): boolean {
  const a = plain(said), b = plain(answer);
  if (!a || !b) return said.trim().toLowerCase() === answer.trim().toLowerCase();
  if (a === b || a.replaceAll(' ', '') === b.replaceAll(' ', '')) return true;
  if (/\d/.test(a + b)) return false;
  const slack = b.length >= 10 ? 2 : b.length >= 5 ? 1 : 0;
  if (Math.abs(a.length - b.length) > slack) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= slack;
}

const text = (x: unknown, most: number) => (typeof x === 'string' ? x.slice(0, most) : '');
/** Rebuilds a quiz from something untrusted, keeping only what a quiz can hold. Null when it isn't one. */
export function cleanQuiz(x: unknown): Quiz | null {
  const q = x as Partial<Quiz> | null;
  if (!q || typeof q !== 'object' || !Array.isArray(q.questions) || !Array.isArray(q.categories)) return null;
  const id = text(q.id, 40), whole = (n: unknown, most: number) => Math.min(most, Math.max(0, Math.round(Number(n)) || 0));
  if (!/^[\w-]{1,40}$/.test(id)) return null;
  const categories = q.categories.slice(0, 40).map(c => ({ name: text(c?.name, 60), colour: /^#[0-9a-f]{6}$/i.test(text(c?.colour, 7)) ? c.colour : COLOURS[0] })).filter(c => c.name);
  const questions = q.questions.slice(0, 300).filter(x => x && typeof x === 'object' && Object.hasOwn(TYPES, text(x.type, 20))).map((x): Question => ({
    id: text(x.id, 40), category: text(x.category, 60), type: x.type, text: text(x.text, 600), answer: text(x.answer, 400),
    wrong: Array.isArray(x.wrong) ? x.wrong.slice(0, 8).map(w => text(w, 120)) : [], points: whole(x.points, 1000), seconds: whole(x.seconds, 600),
  }));
  return { id, title: text(q.title, 80) || 'My Quiz', categories, questions, updated: whole(q.updated, 1e14) };
}
