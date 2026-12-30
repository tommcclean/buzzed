import { COLOURS, TYPES, newId, nextColour, type Question, type QuestionType, type Quiz } from './quiz.ts';

const COLUMNS = ['category', 'type', 'question', 'answer', 'wrong answers', 'points', 'seconds', 'colour'];

/** Splits CSV text into rows. Copes with quotes, new lines inside quotes, and files that use ; or tabs. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const head = src.split(/\r?\n/).find(l => l.trim() && !l.trim().replace(/^"/, '').startsWith('#')) ?? '';
  const sep = [',', ';', '\t'].map(s => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); rows.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { cell = ''; quoted = true; }
    else if (c === sep) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) endRow();
  return rows;
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
const ALIASES: Record<string, string> = {
  category: 'category', round: 'category', topic: 'category', type: 'type', questiontype: 'type', question: 'question', text: 'question',
  answer: 'answer', rightanswer: 'answer', correctanswer: 'answer', correct: 'answer', wronganswers: 'wrong answers', wronganswer: 'wrong answers',
  wrong: 'wrong answers', options: 'wrong answers', points: 'points', score: 'points', seconds: 'seconds', time: 'seconds', timer: 'seconds',
  countdown: 'seconds', colour: 'colour', color: 'colour',
};
const TYPE_NAMES: Record<string, QuestionType> = {
  ...Object.fromEntries(Object.entries(TYPES).flatMap(([k, v]) => [[k, k], [key(v), k]])),
  multiple: 'choice', multichoice: 'choice', mc: 'choice', tf: 'truefalse', trueorfalse: 'truefalse', openended: 'open', text: 'open',
  number: 'closest', nearest: 'closest', ordering: 'order', sequence: 'order', oddoneout: 'odd', whoami: 'clues',
} as Record<string, QuestionType>;

const list = (s: string) => s.split('|').map(x => x.trim()).filter(Boolean);
function whole(s: string, missing: number, max: number) {
  const n = Number.parseInt(s, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : missing;
}

export type Imported = { quiz: Quiz; rows: Record<string, number>; error?: string };

/** Reads a quiz. Rows with something missing still come in, so they can be fixed on screen. */
export function quizFromCsv(text: string, title: string, id = newId()): Imported {
  const quiz: Quiz = { id, title, categories: [], questions: [] }, rows: Record<string, number> = {};
  const all = parseCsv(text).map((cells, i) => ({ cells, row: i + 1 }))
    .filter(({ cells }) => cells.some(Boolean) && !cells[0].startsWith('#'));
  if (!all.length) return { quiz, rows, error: 'That file is empty.' };

  let columns = COLUMNS;
  const named = all[0].cells.map(c => ALIASES[key(c)] ?? '');
  if (named.includes('question') && named.includes('answer')) { columns = named; all.shift(); }
  else if (all[0].cells.length < 4) return { quiz, rows, error: 'That doesn\u2019t look like a quiz. The first row should name the columns: ' + COLUMNS.slice(0, 7).join(', ') + '.' };

  for (const { cells, row } of all) {
    const get = (name: string) => cells[columns.indexOf(name)] ?? '';
    const wrong = list(get('wrong answers')), answer = get('answer'), category = get('category') || 'General';
    const type: QuestionType = TYPE_NAMES[key(get('type'))] ?? (wrong.length ? 'choice' : /^(true|false)$/i.test(answer) ? 'truefalse' : 'open');
    const q: Question = {
      id: newId() + row, category, type,
      text: type === 'clues' ? list(get('question')).join('\n') : get('question'),
      answer: type === 'order' ? list(answer).join('\n') : answer,
      wrong: type === 'choice' || type === 'odd' ? wrong.filter(w => w.toLowerCase() !== answer.toLowerCase()) : [],
      points: whole(get('points'), 10, 1000), seconds: whole(get('seconds'), 30, 600),
    };
    const known = quiz.categories.find(c => c.name.toLowerCase() === category.toLowerCase()), colour = get('colour').toLowerCase();
    if (known) q.category = known.name;
    else quiz.categories.push({ name: category, colour: COLOURS.includes(colour) ? colour : nextColour(quiz.categories) });
    quiz.questions.push(q);
    rows[q.id] = row;
  }
  return quiz.questions.length ? { quiz, rows } : { quiz, rows, error: 'That file has column names but no questions.' };
}

const quote = (s: string) => (/[",;\t\r\n|]|^\s|\s$|^#/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);

export function quizToCsv(quiz: Quiz): string {
  const out = quiz.categories.flatMap(c => quiz.questions.filter(q => q.category === c.name).map(q => [
    q.category, TYPES[q.type], q.type === 'clues' ? q.text.split('\n').join(' | ') : q.text,
    q.type === 'order' ? q.answer.split('\n').join(' | ') : q.answer, q.wrong.filter(w => w.trim()).join(' | '), String(q.points), String(q.seconds), c.colour,
  ]));
  return '\uFEFF' + [COLUMNS, ...out].map(r => r.map(quote).join(',')).join('\r\n') + '\r\n';
}

export const SAMPLE = '\uFEFF' + [
  '# Lines that start with # are ignored. Change the rows below or add your own then import the file.',
  '# Types: Multiple Choice / True or False / Open Answer / Closest Number / Put in Order / Odd One Out / Three Clues',
  '# Put | between wrong answers and between things to put in order and between clues. Seconds is the countdown. 0 means no countdown.',
  'category,type,question,answer,wrong answers,points,seconds',
  'Geography,Multiple Choice,Which is the longest river in the UK?,Severn,Thames | Trent | Mersey,10,30',
  'Geography,True or False,Iceland has no railways,True,,10,15',
  'Geography,Open Answer,What is the capital of Portugal?,Lisbon,,10,20',
  'Numbers,Closest Number,How many steps climb to the belfry of Big Ben?,334,,20,30',
  'Numbers,Put in Order,Smallest to largest,Mouse | Cat | Horse | Elephant,,20,40',
  'Food,Odd One Out,Which of these is not a pasta?,Risotto,Penne | Rigatoni | Farfalle,10,20',
  'Food,Three Clues,I am a fruit | I am full of vitamin C | My colour is also my name,Orange,,30,60',
].join('\r\n') + '\r\n';

export function aiPrompt(themes: string, count: number): string {
  return `Write a quiz for a group of friends and family in the UK, as CSV I can import.

Categories: ${themes.trim() || 'pick four that work well together'}
Questions: ${count} in total, shared evenly between the categories, with a mix of types and difficulty.

Start with exactly this header row:
category,type,question,answer,wrong answers,points,seconds

Rules:
- type is one of: Multiple Choice, True or False, Open Answer, Closest Number, Put in Order, Odd One Out, Three Clues.
- Mostly use Multiple Choice, True or False, Put in Order and Odd One Out, so the host can play without knowing the answers.
- Multiple Choice and Odd One Out: put exactly three wrong answers in "wrong answers", separated by |.
- True or False: write the question as a statement. The answer is True or False.
- Closest Number: the answer is digits only.
- Put in Order: the question says which order, such as oldest first. The answer lists three to five things in the right order, separated by |.
- Three Clues: put three clues in "question", separated by |, hardest first.
- Leave "wrong answers" empty for every other type.
- points is 10 for easy, 20 for medium and 30 for hard. seconds is between 15 and 60.
- Keep questions under 100 characters and answers under 30. No pictures.
- Put double quotes around any value that contains a comma.
- Only use facts you are sure of. Check each answer before you write it.

Reply with only the CSV, in one code block.`;
}

/** AI replies often wrap the CSV in a code block, with chat around it. */
export function unwrap(text: string): string {
  return text.match(/```[^\n]*\n([\s\S]*?)```/)?.[1] ?? text;
}
