// Checks the finished site in out/, after a build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const list: string[] = JSON.parse(readFileSync('out/sw.js', 'utf8').match(/const FILES = (\[.*\]);/)![1]);
const headers = readFileSync('out/_headers', 'utf8');

test('every page, quiz, font and icon works offline', () => {
  for (const f of ['/', '/quizzes/', '/import/', '/edit/', '/play/', '/buzzer/', '/manifest.webmanifest', '/icon-192.png', '/quizzes/pub-classics.csv']) assert.ok(list.includes(f), f);
  assert.ok(list.some(f => f.endsWith('.woff2')) && list.some(f => f.endsWith('.css')));
  for (const f of list) assert.ok(existsSync('out' + (f.endsWith('/') ? f + 'index.html' : f)), f);
});
test('each page allows exactly its own inline scripts', () => {
  for (const page of ['', 'quizzes/', 'play/', 'buzzer/']) {
    const csp = headers.split('\n').at(headers.split('\n').indexOf('/' + page) + 1)!;
    assert.match(csp, /Content-Security-Policy/);
    for (const [, body] of readFileSync(`out/${page}index.html`, 'utf8').matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g))
      if (body) assert.ok(csp.includes(createHash('sha256').update(body).digest('base64')), page);
  }
});
test('every address in the manifest and share card exists', () => {
  const m = JSON.parse(readFileSync('out/manifest.webmanifest', 'utf8'));
  for (const i of m.icons) assert.ok(existsSync('out' + i.src), i.src);
  assert.ok(existsSync('out/social.png') && existsSync('out/icon-180.png'));
});
