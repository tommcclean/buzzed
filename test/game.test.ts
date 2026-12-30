import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, start, standings, type Action, type Game } from '../lib/game.ts';
import { options, type Question } from '../lib/quiz.ts';

const q = (over: Partial<Question>): Question => ({ id: 'q', category: 'A', type: 'choice', text: 'T', answer: 'right', wrong: ['x', 'y', 'z'], points: 20, seconds: 10, ...over });
const run = (qs: Question[], ...as: Action[]) => as.reduce<Game>((g, a) => play(g, a, qs), start(qs, ['ann', 'bob', 'cat', 'dee']));
const buzz = (id: string): Action => ({ do: 'buzz', id }), pick = (option: string): Action[] => [{ do: 'pick', option }, { do: 'judge' }];
const go: Action = { do: 'go' };

test('a right answer scores the question\'s own points', () => {
  const g = run([q({})], go, buzz('ann'), ...pick('right'));
  assert.equal(g.phase, 'done'); assert.equal(g.winner, 'ann'); assert.equal(g.scores.ann, 20);
});
test('a wrong answer freezes that player out and lets the others in', () => {
  const g = run([q({})], go, buzz('ann'), ...pick('x'));
  assert.deepEqual([g.phase, g.out, g.bad, g.who], ['open', ['ann'], ['x'], null]);
  assert.equal(play(g, buzz('ann'), [q({})]).who, null);
  assert.equal(play(g, buzz('bob'), [q({})]).who, 'bob');
});
test('three wrong still leaves the last player in, who can pass', () => {
  const g = run([q({})], go, buzz('ann'), ...pick('x'), buzz('bob'), ...pick('y'), buzz('cat'), ...pick('z'));
  assert.equal(g.phase, 'open'); assert.equal(g.shown, false);
  const p = play(g, { do: 'pass' }, [q({})]);
  assert.deepEqual([p.phase, p.winner, p.shown], ['done', null, true]);
});
test('everyone wrong ends the question', () => {
  const qs = [q({ type: 'open' })], no: Action = { do: 'say', right: false };
  const g = run(qs, go, buzz('ann'), no, buzz('bob'), no, buzz('cat'), no, buzz('dee'), no);
  assert.deepEqual([g.phase, g.winner, g.scores.dee], ['done', null, 0]);
});
test('a wrong true or false still leaves it open for the next to buzz', () => {
  const qs = [q({ type: 'truefalse', answer: 'TRUE', wrong: [] })], g = run(qs, go, buzz('ann'), ...pick('False'));
  assert.deepEqual([g.phase, g.out, g.bad, g.shown], ['open', ['ann'], ['False'], false]);
  const next = [buzz('bob'), ...pick('True')].reduce((s, a) => play(s, a, qs), g);
  assert.deepEqual([next.phase, next.winner, next.scores.bob], ['done', 'bob', 20]);
  assert.equal(run([q({ type: 'truefalse', answer: 'true', wrong: [] })], go, buzz('ann'), ...pick('True')).winner, 'ann');
});
test('the clock waits while someone answers, gives the rest a fair go, then ends the question', () => {
  const qs = [q({ seconds: 3 })], tick: Action = { do: 'tick' };
  let g = run(qs, go, tick, buzz('ann'), tick, tick, tick);
  assert.equal(g.left, 2);
  g = pick('x').reduce((s, a) => play(s, a, qs), g);
  assert.equal(g.left, 5);
  for (let i = 0; i < 5; i++) g = play(g, tick, qs);
  assert.deepEqual([g.phase, g.winner], ['done', null]);
});
test('no countdown means no time limit', () => {
  const g = run([q({ seconds: 0 })], go, { do: 'tick' }, { do: 'tick' });
  assert.equal(g.phase, 'open');
});
test('closest number: put in the guesses, then the nearest wins, and level guesses both score', () => {
  const qs = [q({ type: 'closest', answer: '334', seconds: 1 })], guess = (id: string, value: number): Action => ({ do: 'guess', id, value });
  let g = run(qs, go, buzz('ann'), { do: 'show' }, { do: 'tick' });
  assert.deepEqual([g.phase, g.who, g.shown], ['open', null, false]);
  g = run(qs, go, guess('ann', 300), guess('bob', 999), guess('bob', 340), { do: 'show' });
  assert.deepEqual([g.phase, g.winner, g.scores.ann, g.scores.bob], ['done', 'bob', 0, 20]);
  g = run(qs, go, guess('ann', 324), guess('bob', 344), guess('cat', 1), { do: 'show' });
  assert.deepEqual([g.scores.ann, g.scores.bob, g.scores.cat], [20, 20, 0]);
});
test('the last player left is picked without buzzing', () => {
  const g = run([q({})], go, buzz('ann'), ...pick('x'), buzz('bob'), ...pick('y'));
  assert.equal(g.who, null);
  const last = [buzz('cat'), { do: 'late' } as Action].reduce((s, a) => play(s, a, [q({})]), g);
  assert.deepEqual([last.phase, last.who], ['open', 'dee']);
});
test('losing half the points is optional, only for wrong answers, and can be undone', () => {
  const qs = [q({})], on = (...as: Action[]) => as.reduce<Game>((g, a) => play(g, a, qs, { penalty: true }), start(qs, ['ann', 'bob']));
  let g = on(go, buzz('ann'), ...pick('x'));
  assert.equal(g.scores.ann, -10);
  assert.equal(play(g, { do: 'late' }, qs, { penalty: true }).scores.bob, 0);
  g = [...pick('y')].reduce((s, a) => play(s, a, qs, { penalty: true }), g);
  assert.deepEqual([g.phase, g.scores.ann, g.scores.bob], ['done', -10, -10]);
  assert.equal(run(qs, go, buzz('ann'), ...pick('x')).scores.ann, 0);
});
test('put in order is judged from the taps, and a tap can be taken back', () => {
  const qs = [q({ type: 'order', answer: 'one\ntwo\nthree' })];
  assert.notDeepEqual(options(qs[0]), ['one', 'two', 'three']);
  const tap = (option: string): Action => ({ do: 'pick', option });
  let g = run(qs, go, buzz('ann'), tap('two'), tap('two'), tap('one'), tap('two'), tap('three'), { do: 'judge' });
  assert.equal(g.winner, 'ann');
  g = run(qs, go, buzz('ann'), tap('two'), tap('one'), tap('three'), { do: 'judge' });
  assert.deepEqual([g.out, g.sequence, g.bad], [['ann'], [], []]);
});
test('a wrong answer once the answer is on screen ends the question', () => {
  const g = run([q({ type: 'open' })], go, buzz('ann'), { do: 'show' }, { do: 'say', right: false });
  assert.equal(g.phase, 'done');
});
test('too slow to answer freezes that player out, but an answer already given still counts', () => {
  const qs = [q({})], late: Action = { do: 'late' };
  const g = run(qs, go, buzz('ann'), late);
  assert.deepEqual([g.phase, g.who, g.out, g.bad], ['open', null, ['ann'], []]);
  assert.equal(play(g, { do: 'undo' }, qs).who, 'ann');
  assert.equal(play(g, late, qs), g);
  assert.equal(run(qs, go, buzz('ann'), { do: 'pick', option: 'right' }, late, { do: 'judge' }).winner, 'ann');
  assert.equal(run([q({ type: 'open' })], go, buzz('ann'), { do: 'show' }, late).phase, 'open');
});
test('undo takes back a mistake, score included', () => {
  const qs = [q({})];
  let g = run(qs, go, buzz('ann'), ...pick('right'));
  g = play(play(g, { do: 'undo' }, qs), { do: 'undo' }, qs);
  assert.deepEqual([g.phase, g.who, g.scores.ann], ['open', null, 0]);
});
test('each new category gets an introduction, and the quiz ends', () => {
  const qs = [q({}), q({ id: '2' }), q({ id: '3', category: 'B' })];
  let g = run(qs, go, { do: 'pass' }, { do: 'next' });
  assert.equal(g.phase, 'open');
  g = [{ do: 'pass' }, { do: 'next' }].reduce((s, a) => play(s, a as Action, qs), g);
  assert.equal(g.phase, 'intro');
  g = [go, { do: 'pass' }, { do: 'next' }].reduce((s, a) => play(s, a as Action, qs), g);
  assert.equal(g.phase, 'over');
});
test('players level on points share a place', () => {
  assert.deepEqual(standings({ a: 10, b: 30, c: 30, d: 0 }).map(s => [s.id, s.place]), [['b', 1], ['c', 1], ['a', 3], ['d', 4]]);
});

test('each penalty changes the scores the way it says, and old saved settings still work', () => {
  const qs = [q({ points: 20 })], after = (penalty: unknown, ann = 30) => {
    let g = start(qs, ['ann', 'bob', 'cat']);
    for (const a of [{ do: 'go' }, { do: 'score', id: 'ann', by: ann }, { do: 'buzz', id: 'ann' }, { do: 'pick', option: 'x' }, { do: 'judge' }] as Action[]) g = play(g, a, qs, { penalty });
    assert.deepEqual(g.out, ['ann']);
    return [g.scores.ann, g.scores.bob, g.scores.cat];
  };
  assert.deepEqual(['none', 'half', 'full', 'double', 'gift', 'halve', 'reset'].map(p => after(p)), [[30, 0, 0], [20, 0, 0], [10, 0, 0], [-10, 0, 0], [30, 10, 10], [15, 0, 0], [0, 0, 0]]);
  assert.deepEqual([after('halve', -7), after('reset', -7)], [[-7, 0, 0], [-7, 0, 0]]);
  assert.deepEqual([after(true), after(false), after('toString')], [[20, 0, 0], [30, 0, 0], [30, 0, 0]]);
});
