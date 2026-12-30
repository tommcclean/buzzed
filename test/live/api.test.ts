// Runs the real Worker locally, with a real room, database and photo store, and plays a game on it.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PORT = 8795, SITE = `http://localhost:${PORT}`, bin = resolve('node_modules/.bin/wrangler');
let server: ChildProcess;
before(async () => {
  // Without the AI binding, which only exists on Cloudflare.
  const dir = mkdtempSync(join(tmpdir(), 'buzzed-')), config = join(resolve('api'), 'wrangler.test.jsonc');
  const text = readFileSync('api/wrangler.jsonc', 'utf8').replace(/^\s*"ai":.*$/m, '').replace('src/index.ts', '../test/live/worker.ts');
  writeFileSync(config, text);
  const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
  execFileSync(bin, ['d1', 'migrations', 'apply', 'buzzed', '--local', '-c', config, '--persist-to', dir], { env, stdio: 'pipe' });
  server = spawn(bin, ['dev', '-c', config, '--port', String(PORT), '--persist-to', dir, '--test-scheduled'], { env, stdio: 'pipe', detached: true });
  for (let i = 0; i < 120; i++) { if (await fetch(SITE + '/api/none').then(() => true, () => false)) return; await new Promise(r => setTimeout(r, 500)); }
  throw new Error('The Worker did not start');
});
after(() => { try { process.kill(-server.pid!); } catch { /* already gone */ } });

const quiz = { id: 'q1', title: 'Test', categories: [{ name: 'A', colour: '#0f3d2e' }], questions: [
  { id: 'a', category: 'A', type: 'choice', text: 'One?', answer: 'Zebra', wrong: ['Cat', 'Dog', 'Emu'], points: 20, seconds: 0 },
  { id: 'b', category: 'A', type: 'closest', text: 'Two?', answer: '4321', wrong: [], points: 10, seconds: 0 }] };
class Person {
  cookie = ''; state: any; ws!: WebSocket; closed: number | null = null; raw = '';
  static async make() { const p = new Person(), r = await fetch(SITE + '/api/me'); p.cookie = r.headers.get('Set-Cookie')!.split(';')[0]; return p; }
  call(path: string, method = 'GET', body?: unknown, extra: Record<string, string> = {}) {
    return fetch(SITE + '/api/' + path, { method, headers: { Cookie: this.cookie, Origin: SITE, ...(body && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}), ...extra }, body: body instanceof Uint8Array ? body as BodyInit : body ? JSON.stringify(body) : undefined });
  }
  async live(code: string, as: string) {
    this.ws = new (WebSocket as any)(`${SITE.replace('http', 'ws')}/api/rooms/${code}/live?as=${as}`, { headers: { Cookie: this.cookie, Origin: SITE } });
    this.ws.onmessage = e => { const m = JSON.parse(String(e.data)); if (m.t === 'bye') { this.closed = m.code; return; } this.raw = String(e.data); this.state = m; };
    this.ws.onclose = e => { this.closed = e.code; };
    await new Promise(r => { this.ws.onopen = r; });
  }
  send(m: unknown) { this.ws.send(JSON.stringify(m)); }
  async until(f: (s: any) => unknown, what: string, ms = 8000) { for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 20))) if (this.state && f(this.state)) return this.state; assert.fail('Never happened: ' + what); }
}

test('a whole online game, from joining to closing', async () => {
  const [host, ann, bob, eve] = await Promise.all([Person.make(), Person.make(), Person.make(), Person.make()]);
  const { code } = await (await host.call('rooms', 'POST', { quiz, settings: { answer: 3, wait: 1, penalty: true } })).json() as any;
  assert.match(code, /^[B-Z2-9]{5}$/);
  await host.live(code, 'host');
  assert.equal((await ann.call(`rooms/${code}/join`, 'POST', { name: 'Sam', avatar: 3, sound: 'Honk' })).status, 200);
  assert.equal((await bob.call(`rooms/${code}/join`, 'POST', { name: 'Sam', avatar: 4 })).status, 200);
  await ann.live(code, 'player'); await bob.live(code, 'player');
  const lobby = await host.until(s => s.players.length === 2 && s.players.every((p: any) => p.since === null), 'both online');
  assert.deepEqual(lobby.players.map((p: any) => p.name), ['Sam', 'Sam 2']);
  assert.ok(!host.raw.includes('owner') && !host.raw.includes(host.cookie.split('=')[1]));

  // Somebody else can't take the host's seat, watch without joining, or start early.
  await eve.live(code, 'host'); await new Promise(r => setTimeout(r, 200)); assert.equal(eve.closed, 4003);
  ann.send({ t: 'start' }); host.send({ t: 'start' }); ann.send({ t: 'ready', on: true });
  await host.until(s => s.players[0].ready, 'one ready'); assert.equal(host.state.phase, 'lobby');
  bob.send({ t: 'ready', on: true }); await host.until(s => s.players.every((p: any) => p.ready), 'both ready');

  // Photos: only real ones, only from players, and everyone sees them.
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  assert.equal((await ann.call(`rooms/${code}/photo`, 'PUT', new TextEncoder().encode('<svg onload=x>'))).status, 415);
  assert.equal((await eve.call(`rooms/${code}/photo`, 'PUT', jpg)).status, 403);
  assert.equal((await ann.call(`rooms/${code}/photo`, 'PUT', new Uint8Array(200_000).fill(255))).status, 413);
  assert.equal((await ann.call(`rooms/${code}/photo`, 'PUT', jpg)).status, 200);
  const { players: [{ id: annId, photo }, { id: bobId }] } = await bob.until(s => s.players[0].photo, 'the photo');
  assert.equal((await fetch(`${SITE}/api/photos/${photo}`)).headers.get('Content-Type'), 'image/jpeg');

  host.send({ t: 'start' }); await ann.until(s => s.phase === 'play', 'start');
  assert.ok(!ann.raw.includes('One?') && !ann.raw.includes('Zebra'));
  assert.equal(((await (await eve.call(`rooms/${code}/join`, 'POST', { name: 'Eve' })).json()) as any).error, 'That game has already started.');
  await ann.until(s => s.game.g.phase === 'open', 'the question');
  // Nobody answers without buzzing, and a player can't use the host's controls.
  bob.send({ t: 'pick', option: 'Zebra' }); bob.send({ t: 'act', a: { do: 'score', id: bobId, by: 500 } });
  ann.send({ t: 'buzz' }); await bob.until(s => s.game.g.who === annId, 'Ann picked by her buzz');
  assert.equal(bob.state.timer.what, 'late'); assert.equal(bob.state.game.g.scores[bobId], 0); assert.equal(bob.state.game.view.right, null);
  bob.send({ t: 'pick', option: 'Zebra' }); ann.send({ t: 'pick', option: 'Cat' });
  // Wrong costs half. Bob is the last one left, so it is his turn without buzzing, and running out of time ends it.
  await bob.until(s => s.game.g.who === bobId, 'Bob picked as the last player'); assert.equal(bob.state.game.g.scores[annId], -10);
  await bob.until(s => s.game.g.phase === 'done', 'time running out'); assert.equal(bob.state.game.view.right, 'Zebra'); assert.equal(bob.state.game.g.scores[bobId], 0);

  host.send({ t: 'act', a: { do: 'next' } }); await ann.until(s => s.game.g.k === 1 && s.game.g.phase === 'open', 'question two');
  // Paused: nothing moves and nobody can buzz, until the host carries on.
  host.send({ t: 'hold', on: true }); await ann.until(s => s.held && !s.timer, 'the pause'); host.send({ t: 'hold', on: false }); await ann.until(s => !s.held, 'carrying on');
  ann.send({ t: 'guess', value: 4000 }); await bob.until(s => annId in s.game.g.guesses, 'a guess');
  assert.equal(bob.state.game.g.guesses[annId], null); assert.ok(!bob.raw.includes('4000') && !bob.raw.includes('4321'));

  // A host who drops out with the menu open doesn't leave the quiz paused.
  host.send({ t: 'hold', on: true }); await ann.until(s => s.held, 'the pause'); host.ws.close();
  await ann.until(s => !s.held, 'carrying on'); await host.live(code, 'host');
  // Paused on purpose, it waits.
  host.send({ t: 'hold', on: true, keep: true }); await ann.until(s => s.held, 'the pause'); host.ws.close(); await ann.until(s => s.host, 'the host leaving'); assert.equal(ann.state.held, true);
  await host.live(code, 'host'); host.send({ t: 'hold', on: false }); await ann.until(s => !s.held, 'carrying on');
  // A tap meant for the last question does nothing to this one.
  host.send({ t: 'act', a: { do: 'pass' }, k: 0 });
  // Dropping out and coming back keeps your place.
  bob.ws.close(); await ann.until(s => s.players[1].since, 'Bob away');
  await bob.live(code, 'player'); await ann.until(s => s.players[1].since === null, 'Bob back');
  bob.send({ t: 'away', on: true }); await ann.until(s => s.players[1].since, 'Bob on another tab'); bob.send({ t: 'away', on: false });
  // Closed the tab: this browser is known. In a different browser, only a place nobody is using can be taken back.
  const look = async (p: Person) => (await p.call(`rooms/${code}`)).json() as any, bob2 = await Person.make();
  assert.equal((await look(bob)).you, bobId); assert.equal((await look(host)).host, true);
  assert.deepEqual((await look(bob2)).seats, []);
  assert.equal((await bob2.call(`rooms/${code}/join`, 'POST', { seat: bobId })).status, 409);
  bob.ws.close(); await ann.until(s => s.players[1].since, 'Bob closing the tab');
  assert.deepEqual((await look(bob2)).seats.map((s: any) => s.name), ['Sam 2']);
  assert.equal((await ann.call(`rooms/${code}/join`, 'POST', { seat: bobId })).status, 409);
  assert.equal((await bob2.call(`rooms/${code}/join`, 'POST', { seat: bobId })).status, 200);
  bob.cookie = bob2.cookie; await bob.live(code, 'player'); await ann.until(s => s.players[1].since === null, 'Bob back in another browser');
  // Leaving by choice can be undone too.
  bob.send({ t: 'leave' }); await ann.until(s => s.players[1].left, 'Bob leaving'); assert.equal((await look(bob)).left, true);
  assert.equal((await bob.call(`rooms/${code}/join`, 'POST', { seat: bobId })).status, 200); await bob.live(code, 'player'); await ann.until(s => !s.players[1].left && s.players[1].since === null, 'Bob back again');
  bob.send({ t: 'guess', value: 4320 }); await ann.until(s => s.game.g.phase === 'done', 'the answer');
  assert.deepEqual(ann.state.game.view.winners, [bobId]);
  host.send({ t: 'act', a: { do: 'next' } }); await ann.until(s => s.game.g.phase === 'over', 'the end');

  host.send({ t: 'end' }); await new Promise(r => setTimeout(r, 500));
  assert.deepEqual([ann.closed, bob.closed], [4004, 4004]);
  assert.equal((await fetch(`${SITE}/api/photos/${photo}`)).status, 404);
  assert.equal((await ann.call(`rooms/${code}/join`, 'POST', { name: 'Ann' })).status, 404); assert.equal((await ann.call(`rooms/${code}`)).status, 404);
});

test('quizzes are saved for one browser only, and other websites are kept out', async () => {
  const [me, other] = await Promise.all([Person.make(), Person.make()]);
  assert.match(me.cookie, /^__Host-buzzed=[\w-]{43}$/);
  assert.deepEqual(await (await me.call('quizzes/q1', 'PUT', { ...quiz, updated: 5 })).json(), { saved: true });
  assert.deepEqual(await (await me.call('quizzes/q1', 'PUT', { ...quiz, title: 'Older', updated: 4 })).json(), { saved: false });
  assert.equal(((await (await me.call('quizzes')).json()) as any).quizzes[0].title, 'Test');
  assert.deepEqual(await (await other.call('quizzes')).json(), { quizzes: [] });
  await other.call('quizzes/q1', 'DELETE'); assert.equal(((await (await me.call('quizzes')).json()) as any).quizzes.length, 1);
  assert.equal((await me.call('quizzes/q1', 'DELETE', undefined, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(`${SITE}/api/quizzes/q1`, { method: 'DELETE', headers: { Cookie: me.cookie } })).status, 403);
  assert.equal((await fetch(`${SITE}/api/quizzes`)).status, 401);
  assert.equal((await me.call('quizzes/q1', 'PUT', { ...quiz, title: 'x'.repeat(260_000) })).status, 413);
  await me.call('quizzes/q1', 'DELETE'); assert.deepEqual(await (await me.call('quizzes')).json(), { quizzes: [] });
});
test('AI writes a quiz that can be edited, and each person gets ten a day', async () => {
  const me = await Person.make(), ask = (about: string) => me.call('ai', 'POST', { about, count: 10 });
  assert.equal((await ask('')).status, 400);
  const { quiz } = await (await ask('pets')).json() as any;
  assert.deepEqual([quiz.title, quiz.questions.length, quiz.categories[0].name], ['Pets', 5, 'Pets']);
  assert.equal((await ask('nonsense')).status, 502);
  const rest = await Promise.all(Array.from({ length: 12 }, () => ask('pets')));
  assert.equal(rest.filter(r => r.status === 200).length, 8);
  assert.equal(rest.filter(r => r.status === 429).length, 4);
});
test('the daily clear-out runs, and starting lots of games at once is refused', async () => {
  assert.equal((await fetch(`${SITE}/__scheduled?cron=17+4+*+*+*`)).status, 200);
  const me = await Person.make(), tries = await Promise.all(Array.from({ length: 60 }, () => me.call('rooms', 'POST', { quiz })));
  assert.ok(tries.some(r => r.status === 429));
});
