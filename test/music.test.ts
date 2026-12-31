import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MATCH, MUSIC, NAMES, TUNES, playing, tuneFor } from '../lib/music.ts';

test('each category gets the tune that suits it', () => {
  const want = { Sport: 'Stadium', Music: 'Disco', 'World and History': 'Royal March', 'Film and Telly': 'Big Screen', 'Telly Favourites': 'Game Show', 'Home News': 'Newsroom', 'West Country': 'Barn Dance', 'Wild Guesses': 'Spooky', 'Science and Nature': 'Woodland', Geography: 'Globetrotter', 'Food and Drink': 'Cafe', Christmas: 'Sleigh Bells', 'At the Beach': 'Seaside', Space: 'Space', 'Video Games': 'Arcade' };
  for (const [category, name] of Object.entries(want)) assert.equal(tuneFor(category), name, category);
});
test('a category that suits nothing still gets a tune, and always the same one', () => {
  for (const x of ['', 'Odds and Ends', '🎉']) { assert.ok(NAMES.includes(tuneFor(x))); assert.equal(tuneFor(x), tuneFor(x)); }
});
test('a pick for one category beats the choice for the whole quiz', () => {
  const m = { ...MUSIC, all: 'Arcade', picks: { Sport: 'Cafe', Music: MATCH } };
  assert.equal(playing(m, 'Sport'), 'Cafe'); assert.equal(playing(m, 'Music'), 'Disco'); assert.equal(playing(m, 'Film'), 'Arcade');
  assert.equal(playing({ ...MUSIC, all: 'Gone' }, 'Sport'), 'Stadium');
});
test('every bar is sixteen steps', () => {
  for (const [name, t] of Object.entries(TUNES)) {
    const tune = t as Record<string, unknown>;
    for (const part of ['kick', 'snare', 'hat', 'bells', 'bass', 'keys']) if (tune[part]) assert.equal((tune[part] as string).length, 16, `${name} ${part}`);
    for (const l of t.lead) assert.match(l, /^[0-9a-f.-]{16}$/, name);
  }
});
