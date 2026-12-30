import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wait } from '../lib/limit.ts';

test('three buzzes in five seconds are fine, a fourth has to wait', () => {
  assert.equal(wait([], 0), 0);
  assert.equal(wait([0, 1000], 1500), 0);
  assert.equal(wait([0, 1000, 2000], 2000), 3000);
  assert.equal(wait([0, 1000, 2000], 4999), 1);
  assert.equal(wait([0, 1000, 2000], 5000), 0);
});
test('the five seconds roll, so a burst straight after a wait is still limited', () => {
  assert.equal(wait([0, 1000, 2000, 5000], 5000), 1000);
  assert.equal(wait([0, 4000, 8000], 8000), 0);
});
