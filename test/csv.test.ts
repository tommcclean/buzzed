import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SAMPLE, parseCsv, quizFromCsv, quizToCsv, unwrap } from '../lib/csv.ts';
import { TYPES, options, problem, rightAnswer, running } from '../lib/quiz.ts';
import { SAMPLES, THEMES } from '../lib/samples.ts';

test('quotes, commas and new lines inside a cell survive', () => {
  assert.deepEqual(parseCsv('a,"b, ""c""\nd",e\r\nf,,g'), [['a', 'b, "c"\nd', 'e'], ['f', '', 'g']]);
});
test('the sample file has every type and nothing to fix', () => {
  const { quiz, error } = quizFromCsv(SAMPLE, 'Sample');
  assert.equal(error, undefined);
  assert.deepEqual(new Set(quiz.questions.map(q => q.type)), new Set(Object.keys(TYPES)));
  assert.deepEqual(quiz.questions.map(problem), quiz.questions.map(() => null));
});
test('export then import gives the same quiz', () => {
  const { quiz } = quizFromCsv(SAMPLE, 'Sample');
  quiz.questions[0].text = 'Commas, "quotes" and; semicolons?';
  const strip = (x: typeof quiz) => ({ c: x.categories, q: x.questions.map(({ id: _, ...q }) => q) });
  assert.deepEqual(strip(quizFromCsv(quizToCsv(quiz), 'Sample').quiz), strip(quiz));
});
test('columns can be in any order, and Excel\'s semicolons work', () => {
  const { quiz } = quizFromCsv('Answer;Question;Round\nParis;Capital of France?;Places', 'x');
  assert.deepEqual([quiz.questions[0].answer, quiz.questions[0].category, quiz.questions[0].type, quiz.questions[0].points], ['Paris', 'Places', 'open', 10]);
});
test('a row with something missing still comes in, with the reason and its row', () => {
  const { quiz, rows } = quizFromCsv('category,type,question,answer,wrong answers\nSport,Multiple Choice,Who won?,,A|B', 'x');
  assert.equal(problem(quiz.questions[0]), 'It has no right answer');
  assert.equal(rows[quiz.questions[0].id], 2);
  assert.equal(running(quiz).length, 0);
});
test('something that is not a quiz says so', () => {
  assert.match(quizFromCsv('hello there', 'x').error!, /doesn.t look like a quiz/);
  assert.match(quizFromCsv('', 'x').error!, /empty/);
});
test('CSV is found inside an AI reply', () => {
  assert.equal(unwrap('Here you go!\n```csv\na,b\n```\nEnjoy'), 'a,b\n');
});
test('every built-in quiz is listed, complete and playable', () => {
  assert.deepEqual(readdirSync('public/quizzes').sort(), SAMPLES.map(s => `${s.slug}.csv`).sort());
  for (const t of THEMES) assert.ok(SAMPLES.some(s => s.theme === t.id), t.id);
  for (const s of SAMPLES) {
    assert.ok(THEMES.some(t => t.id === s.theme), s.slug);
    const { quiz, error } = quizFromCsv(readFileSync(`public/quizzes/${s.slug}.csv`, 'utf8'), s.title);
    assert.equal(error, undefined);
    for (const q of quiz.questions) {
      assert.equal(problem(q), null, `${s.slug}: ${q.text}`);
      assert.ok(q.text.length <= 130, `${s.slug}: too long for the TV: ${q.text}`);
      if (q.type === 'choice' || q.type === 'odd') { assert.equal(options(q).length, 4, q.text); assert.ok(options(q).includes(rightAnswer(q))); }
      if (q.type === 'clues') assert.equal(q.text.split('\n').length, 3, q.text);
    }
    assert.ok(quiz.questions.length >= 12 && quiz.categories.length >= 3, s.slug);
    assert.equal(new Set(quiz.questions.map(q => q.text + q.answer)).size, quiz.questions.length);
  }
});
