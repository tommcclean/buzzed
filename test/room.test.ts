import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, begin, cleanSettings, hold, ring, tidyCode, type Live, type Table } from '../lib/room.ts';
import { look } from '../lib/look.ts';
import { cleanQuiz, matches, type Question, type Quiz } from '../lib/quiz.ts';

const q = (over: Partial<Question>): Question => ({ id: 'secret-id', category: 'A', type: 'choice', text: 'T', answer: 'right', wrong: ['x', 'y', 'z'], points: 20, seconds: 10, ...over });
function table(...questions: Question[]): Table { const quiz: Quiz = { id: 'z', title: 'Z', categories: [{ name: 'A', colour: '#0f3d2e' }], questions }; return { quiz, questions, settings: { answer: 10, wait: 5, penalty: 'none' }, players: ['ann', 'bob', 'cat'] }; }
const open = (t: Table): Live => ring(begin(t.quiz, t.players, 0, t), t, 3500);

test('each clock runs once and hands over to the next', () => {
  const t = table(q({}), q({ id: '2' }));
  let r = open(t);
  assert.deepEqual([r.game.phase, r.timer!.what, r.timer!.at], ['open', 'clock', 13500]);
  r = act(r, { do: 'buzz', id: 'ann' }, t, 6500);
  assert.deepEqual([r.timer!.what, r.timer!.at, r.game.left], ['late', 16500, 7]);
  assert.equal(ring(r, t, 16499), r);
  r = ring(r, t, 16500);
  assert.deepEqual([r.game.out, r.timer!.what, r.timer!.at], [['ann'], 'clock', 23500]);
  r = act(act(r, { do: 'buzz', id: 'bob' }, t, 17000), { do: 'pick', option: 'right' }, t, 18000);
  assert.equal(r.timer!.what, 'judge');
  r = ring(r, t, 19200);
  assert.deepEqual([r.game.winner, r.timer!.what, r.timer!.at], ['bob', 'next', 24200]);
  assert.equal(ring(r, t, 24200).game.k, 1);
});
test('fixing a score does not restart the clock, and the menu stops it', () => {
  const t = table(q({}));
  let r = act(open(t), { do: 'score', id: 'ann', by: 5 }, t, 5500);
  assert.equal(r.timer!.at, 13500);
  r = hold(r, true, t, 6500);
  assert.equal(r.timer, null);
  assert.equal(hold(r, false, t, 60000).timer!.at, 67000);
});
test('tapping half an order does not stop the clock', () => {
  const t = table(q({ type: 'order', answer: 'a\nb\nc' }));
  let r = act(act(open(t), { do: 'buzz', id: 'ann' }, t, 4000), { do: 'pick', option: 'a' }, t, 5000);
  assert.deepEqual([r.timer!.what, r.timer!.at], ['late', 14000]);
  r = ring(r, t, 14000);
  assert.deepEqual([r.game.out, r.game.sequence], [['ann'], []]);
});
test('typed answers: right ones score by themselves, the host judges the rest', () => {
  const t = table(q({ type: 'open', answer: 'The Beatles' }));
  const said = (text: string) => act(act(open(t), { do: 'buzz', id: 'ann' }, t, 4000), { do: 'said', text }, t, 5000);
  assert.equal(ring(said('beatels'), t, 6200).game.winner, null);
  assert.equal(ring(said('beatles'), t, 6200).game.winner, 'ann');
  const wait = said('Fab Four');
  assert.equal(wait.timer, null);
  assert.equal(act(wait, { do: 'say', right: true }, t, 9000).game.winner, 'ann');
});
test('Closest Number shows the answer once everyone has guessed, or time runs out', () => {
  const t = table(q({ type: 'closest', answer: '100' }));
  let r = open(t);
  for (const [id, value] of [['ann', 90], ['bob', 120]] as const) r = act(r, { do: 'guess', id, value }, t, 5000);
  assert.equal(ring(r, t, 13500).game.winner, 'ann');
  r = act(r, { do: 'guess', id: 'cat', value: 101 }, t, 6000);
  assert.equal(ring(r, t, 7200).game.winner, 'cat');
});
test('nothing sent to a phone gives an answer away', () => {
  for (const x of [q({}), q({ type: 'open', answer: 'zebra' }), q({ type: 'clues', text: 'one\ntwo\nthree', answer: 'zebra' }), q({ type: 'closest', answer: '4321' }), q({ type: 'truefalse', answer: 'False', wrong: [] })]) {
    const t = table(x), r = act(open(t), { do: 'guess', id: 'ann', value: 777 }, t, 4000), out = look(r.game, t.questions, t.quiz, true), sent = JSON.stringify(out);
    assert.equal(out.view!.right, null);
    for (const leak of ['secret-id', 'zebra', '4321', '777', 'three', '"wrong"', '"answer"']) assert.ok(!sent.includes(leak), `${x.type} leaks ${leak}`);
    assert.equal(look(begin(t.quiz, t.players, 0, t).game, t.questions, t.quiz, true).view!.text, '');
  }
});
test('answers can have small typos, but numbers must be exact', () => {
  for (const [a, b] of [['elizabeth 1', 'Elizabeth 1'], ['Beyonce', 'Beyoncé'], ['mistletow', 'Mistletoe'], ['ac dc', 'AC/DC'], ['Phantom of the opera', 'The Phantom of the Opera']]) assert.ok(matches(a, b), a);
  for (const [a, b] of [['1965', '1966'], ['cat', 'bat'], ['', 'x'], ['Mars', 'Venus']]) assert.ok(!matches(a, b), a);
});
test('codes and anything sent in are tidied', () => {
  assert.equal(tidyCode(' bc-d 2o3f '), 'BCD23');
  assert.deepEqual(cleanSettings({ answer: 1e9, wait: 'x', penalty: 'yes' }), { answer: 60, wait: 5, penalty: 'none' });
  assert.equal(cleanQuiz({ id: '../x', questions: [], categories: [] }), null);
  const c = cleanQuiz({ id: 'a', title: 'T', evil: 1, categories: [{ name: 'A', colour: 'url(x)' }], questions: [{ ...q({}), type: '__proto__' }, { ...q({}), extra: 1, points: -5 }] })!;
  assert.deepEqual([c.questions.length, c.questions[0].points, 'extra' in c.questions[0], c.categories[0].colour], [1, 0, false, '#0f3d2e']);
});
