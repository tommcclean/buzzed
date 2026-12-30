// Not part of the checks: ten players with bad connections play whole quizzes against a local server. node test/live/soak.ts [games]
import { readFileSync } from 'node:fs';
import { quizFromCsv } from '../../lib/csv.ts';
import { SAMPLES } from '../../lib/samples.ts';
import { rightAnswer, running } from '../../lib/quiz.ts';
const SITE = process.env.SITE ?? 'http://localhost:8796', sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), rnd = (n: number) => Math.floor(Math.random() * n);
const lag: number[] = [], problems: string[] = [];
class P {
  cookie = ''; s: any; ws: any; id = ''; raw = ''; name: string; as: string; code: string; dead = false; last = ''; drops = 0; buzzedAt = 0;
  constructor(name: string, as: string, code = '') { this.name = name; this.as = as; this.code = code; }
  async me() { this.cookie = (await fetch(SITE + '/api/me')).headers.get('Set-Cookie')!.split(';')[0]; return this; }
  call(p: string, b: unknown) { return fetch(SITE + '/api/' + p, { method: 'POST', headers: { Cookie: this.cookie, Origin: SITE, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json() as any); }
  connect() { return new Promise<void>(ok => {
    const ws = this.ws = new (WebSocket as any)(`${SITE.replace('http', 'ws')}/api/rooms/${this.code}/live?as=${this.as}`, { headers: { Cookie: this.cookie, Origin: SITE } });
    ws.onmessage = (e: any) => { if (ws !== this.ws || e.data === 'pong') return; const m = JSON.parse(e.data); if (m.t === 'bye') { this.dead = m.code === 4004; if (!this.dead) problems.push(`${this.name} thrown out ${m.code}`); return; } this.raw = e.data; this.s = m; const g = this.s.game?.g; if (this.buzzedAt && g?.who) { lag.push(performance.now() - this.buzzedAt); this.buzzedAt = 0; } this.check(); ok(); };
    ws.onclose = (e: any) => { if (ws !== this.ws) return; if (e.code === 4004 || this.dead) this.dead = true; else if (e.code >= 4000) problems.push(`${this.name} thrown out: ${e.code} ${e.reason}`); else { if (e.code === 1008) this.busy++; void sleep(50 + rnd(200)).then(() => this.connect()); } ok(); };
  }); }
  sent = 0; busy = 0;
  /** At most five a second, like a very keen person. More than that and the server hangs up. */
  send(m: unknown) { const now = Date.now(); if (now - this.sent < 200 && !(m as any).t.match(/hold|ready|end|start/)) return; this.sent = now; if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  /** Like a phone losing signal: the old connection is forgotten, not waited for. */
  drop() { if (this.ws.readyState !== 1) return; this.drops++; this.buzzedAt = 0; const old = this.ws; this.ws = { readyState: 3 }; old.close(); void sleep(50 + rnd(400)).then(() => this.connect()); }
  check() {
    const v = this.s.game?.view, g = this.s.game?.g;
    if (!v || !g) return;
    if (v.right === null) for (const k of ['"wrong":', '"answer":"']) if (this.raw.includes(k)) problems.push('leak ' + k);
    if (g.phase === 'open' && !g.shown && v.right !== null) problems.push('answer sent early');
    if (g.who && g.out.includes(g.who)) problems.push('a frozen player is answering');
    if (new Set(g.out).size !== g.out.length) problems.push('frozen twice');
  }
}
async function game(n: number) {
  const sample = SAMPLES[n % SAMPLES.length], { quiz } = quizFromCsv(readFileSync(`public/quizzes/${sample.slug}.csv`, 'utf8'), sample.title, sample.slug), qs = running(quiz);
  const host = await new P('host', 'host').me();
  host.code = (await host.call('rooms', { quiz, settings: { answer: 1, wait: 1, penalty: n % 2 === 0 } })).code;
  await host.connect();
  const ps = await Promise.all(Array.from({ length: 2 + n % 9 }, (_, i) => new P('p' + i, 'player', host.code).me()));
  await Promise.all(ps.map(async p => { p.id = (await p.call(`rooms/${host.code}/join`, { name: 'Sam', avatar: 1, sound: 'Honk' })).id; await p.connect(); p.send({ t: 'ready', on: true }); }));
  for (let i = 0; i < 100 && !host.s.players.every((p: any) => p.ready); i++) await sleep(20);
  host.send({ t: 'start' });
  let k = -1, since = Date.now(), seen = '';
  while (host.s.game?.g.phase !== 'over') {
    await sleep(15 + rnd(30));
    const g = host.s.game?.g; if (!g) continue;
    const now = JSON.stringify([g.k, g.phase, g.who, g.out.length, Object.keys(g.guesses).length]);
    if (now !== seen) { seen = now; since = Date.now(); } else if (Date.now() - since > 45_000) { problems.push(`stuck at ${now} in ${sample.slug}`); break; }
    if (g.k !== k) k = g.k;
    const q = qs[g.k];
    if (rnd(30) === 0) ps[rnd(ps.length)].drop();
    if (rnd(120) === 0) host.drop();
    if (g.phase === 'done') { if (rnd(8) === 0) host.send({ t: 'act', a: { do: 'next' }, k: g.k }); continue; }
    if (g.phase !== 'open') continue;
    if (rnd(60) === 0) { host.send({ t: 'hold', on: true }); await sleep(30); host.send({ t: 'hold', on: false }); }
    if (rnd(90) === 0) host.send({ t: 'act', a: { do: 'undo' }, k: g.k });
    if (g.said) { host.send({ t: 'act', a: { do: 'say', right: rnd(2) === 0 }, k: g.k }); continue; }
    if (q.type === 'closest') { const p = ps[rnd(ps.length)]; p.send({ t: 'guess', value: rnd(500), k: g.k }); continue; }
    if (!g.who) { if (rnd(4) === 0) for (const p of [...ps].sort(() => Math.random() - .5).slice(0, 4)) { p.buzzedAt = performance.now(); p.send({ t: 'buzz', k: p.s.game.g.k }); } continue; }
    const p = ps.find(p => p.id === g.who); if (!p || rnd(3)) continue;
    if (q.type === 'open' || q.type === 'clues') p.send({ t: 'said', text: rnd(2) ? rightAnswer(q) : 'no idea', k: g.k });
    else { const o = host.s.game.view.options; p.send({ t: 'pick', option: o[rnd(o.length)], k: g.k }); }
  }
  await sleep(1500);
  const want = JSON.stringify(host.s.game?.g.scores);
  for (const p of ps) if (JSON.stringify(p.s.game?.g.scores) !== want) problems.push(`${sample.slug}: ${p.name} has different scores, host socket ${host.ws.readyState}, theirs ${p.ws.readyState}, hung up on ${host.busy}/${p.busy}, phases ${host.s.game?.g.phase}/${p.s.game?.g.phase}, behind ${host.s.now - p.s.now}ms`);
  while (host.ws.readyState !== 1) await sleep(20);
  host.send({ t: 'end' }); await sleep(1500);
  for (const p of ps) if (!p.dead) problems.push(`${sample.slug}: ${p.name} was not told the room closed, host told ${host.dead}, hung up on ${host.busy}/${p.busy}, socket ${p.ws.readyState}`);
  return [host, ...ps].reduce((a, p) => a + p.drops, 0);
}
if (process.argv.includes('ai')) {
  const p = await new P('ai', 'player').me(), at = Date.now(), r = await p.call('ai', { about: '90s music and British food', count: 10 });
  console.log(r.quiz ? `AI wrote ${r.quiz.questions.length} questions in ${Math.round((Date.now() - at) / 1000)}s:\n` + r.quiz.questions.map((q: any) => `  ${q.type}: ${q.text.replaceAll('\n', ' / ')} = ${q.answer.replaceAll('\n', ', ')}${q.wrong.length ? ` (not ${q.wrong.join(', ')})` : ''}`).join('\n') : `AI failed: ${r.error}`);
  if (!r.quiz) problems.push('AI failed');
}
const games = Number(process.argv[2] ?? 12), t = Date.now();
const drops = await Promise.all(Array.from({ length: games }, (_, i) => game(i).catch(e => { problems.push(String(e)); return 0; })));
lag.sort((a, b) => a - b);
console.log(`${games} games, ${drops.reduce((a, b) => a + b, 0)} dropouts, ${Math.round((Date.now() - t) / 1000)}s. Buzz to screen: median ${lag[lag.length >> 1]?.toFixed(0)}ms, 99% ${lag[Math.floor(lag.length * .99)]?.toFixed(0)}ms (${lag.length} buzzes)`);
console.log(problems.length ? [...new Set(problems)].slice(0, 25).join('\n') : 'No problems');
process.exit(problems.length ? 1 : 0);
