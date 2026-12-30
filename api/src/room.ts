import { DurableObject } from 'cloudflare:workers';
import type { Action } from '../../lib/game.ts';
import { wait } from '../../lib/limit.ts';
import { look } from '../../lib/look.ts';
import { running, type Quiz } from '../../lib/quiz.ts';
import { FEWEST, MOST, act, begin, cleanSettings, hold, ring, type Live, type Settings } from '../../lib/room.ts';
import { random, type Env } from './http.ts';

const MINUTE = 60_000, CHECK = 30_000, SILENT = 35_000, QUIET = 60 * MINUTE, EMPTY = 15 * MINUTE, AFTER = 10 * MINUTE, LONGEST = 8 * 60 * MINUTE;
const COLOURS = ['#f2b632', '#d6303a', '#1d5fa8', '#8a4a22', '#2a7358', '#6a3d9a', '#b03a70', '#0d6b7a', '#5b6320', '#4a4f55'];

type Person = { id: string; owner: string; name: string; colour: string; avatar: number; photo: string | null; sound: string; pitch: number; ready: boolean; since: number | null; left: boolean };
type Meta = { code: string; host: string; hostSince: number | null; folder: string; born: number; busy: number; phase: 'lobby' | 'play'; settings: Settings; buzzes: number; buzzer: string | null; closeAt: number; /** Paused on purpose, so it stays paused if the host leaves. */ keep?: boolean };
type Seat = { as: 'host' | 'player'; id: string; away: boolean; from: number; count: number; times: number[]; born?: number };

/** One game. It sleeps between messages, so a quiet room costs nothing, and deletes everything it holds when it closes. */
export class Room extends DurableObject<Env> {
  private meta: Meta | null = null;
  private people: Person[] = [];
  private live: Live | null = null;
  private quiz: Quiz | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const s = await ctx.storage.get<any>(['meta', 'people', 'live', 'quiz']);
      this.meta = s.get('meta') ?? null; this.people = s.get('people') ?? []; this.live = s.get('live') ?? null; this.quiz = s.get('quiz') ?? null;
    });
  }

  async open(code: string, host: string, quiz: Quiz, settings: Settings): Promise<boolean> {
    if (this.meta) return false;
    const now = Date.now();
    this.quiz = quiz;
    this.meta = { code, host, hostSince: now, folder: random(16), born: now, busy: now, phase: 'lobby', settings, buzzes: 0, buzzer: null, closeAt: now + EMPTY };
    await this.ctx.storage.put('quiz', quiz);
    await this.save();
    return true;
  }

  /** What somebody holding the code may know: whether they are in it, and once it has started, whose places are free to come back to. */
  peek(owner: string) {
    if (!this.meta) return null;
    const p = this.people.find(p => p.owner === owner), started = this.meta.phase === 'play';
    return {
      title: this.quiz!.title, started, over: this.live?.game.phase === 'over', host: owner === this.meta.host, you: p?.id ?? null, left: p?.left ?? false,
      seats: started && !p ? this.people.filter(p => !this.here(p.id)).map(({ id, name, avatar, photo, sound, pitch }) => ({ id, name, avatar, photo, sound, pitch })) : [],
    };
  }
  private here(id: string) { return this.ctx.getWebSockets(id).some(w => w.readyState === WebSocket.OPEN && !this.silent(w)); }
  /** Takes a place back, from this browser or another one, as long as nobody is using it. */
  private async back(owner: string, id: string): Promise<{ id?: string; error?: string; status?: number }> {
    const p = this.people.find(p => p.id === id), mine = this.people.find(p => p.owner === owner);
    if (!p || (mine && mine !== p)) return { error: 'That place isn\u2019t free.', status: 409 };
    if (p !== mine) {
      if (this.here(id)) return { error: `${p.name} is still playing on another screen.`, status: 409 };
      p.owner = owner;
      for (const s of this.ctx.getWebSockets(id)) bye(s, 4000, 'Opened somewhere else');
    }
    p.left = false;
    await this.changed();
    return { id };
  }

  async join(owner: string, x: any): Promise<{ id?: string; error?: string; status?: number }> {
    if (!this.meta) return { error: 'There\u2019s no game with that code.', status: 404 };
    if (typeof x?.seat === 'string') return this.back(owner, x.seat);
    const face = this.face(x);
    if (!face.name) return { error: 'Add your name first.' };
    let p = this.people.find(p => p.owner === owner);
    if (!p) {
      if (this.meta.phase !== 'lobby') return { error: 'That game has already started.', status: 409 };
      if (this.people.length >= MOST) return { error: `That game is full. ${MOST} players is the most.`, status: 409 };
      p = { id: random(6), owner, colour: COLOURS.find(c => !this.people.some(p => p.colour === c)) ?? COLOURS[0], photo: null, ready: false, since: Date.now(), left: false, ...face };
      this.people.push(p);
    } else Object.assign(p, face, { left: false });
    if (x?.photo === false && p.photo) { await this.env.PHOTOS.delete(p.photo); p.photo = null; }
    p.name = this.different(p);
    await this.changed();
    return { id: p.id };
  }

  async photo(owner: string, bytes: Uint8Array): Promise<{ error?: string; status?: number }> {
    const p = this.people.find(p => p.owner === owner), folder = this.meta?.folder;
    if (!p || !folder) return { error: 'Join the game first.', status: 403 };
    const key = `${folder}/${random(16)}.jpg`, old = p.photo;
    await this.env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: 'image/jpeg' } });
    if (!this.meta) { await this.env.PHOTOS.delete(key); return { error: 'That game has ended.', status: 404 }; }
    p.photo = key;
    if (old) await this.env.PHOTOS.delete(old);
    await this.changed();
    return {};
  }

  async fetch(req: Request): Promise<Response> {
    const owner = req.headers.get('X-Owner')!, as = req.headers.get('X-As') === 'host' ? 'host' : 'player';
    const p = this.people.find(p => p.owner === owner && !p.left), ok = this.meta && (as === 'host' ? owner === this.meta.host : p);
    const { 0: client, 1: server } = new WebSocketPair();
    if (!ok) {
      // Said over the socket, because a page can't read why a connection was refused.
      server.accept(); server.close(this.meta ? 4003 : 4004, this.meta ? 'Join first' : 'No game');
      return new Response(null, { status: 101, webSocket: client });
    }
    const mine = as === 'host' ? 'host' : p!.id, already = this.ctx.getWebSockets(mine);
    if (already.length >= 3) bye(already[0], 4000, 'Opened somewhere else');
    this.ctx.acceptWebSocket(server, [mine]);
    server.serializeAttachment({ as, id: mine, away: false, from: Date.now(), count: 0, times: [], born: Date.now() } satisfies Seat);
    this.presence(mine);
    await this.changed();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const seat = ws.deserializeAttachment() as Seat, now = Date.now();
    if (now - seat.from > 10_000) { seat.from = now; seat.count = 0; }
    seat.count++;
    ws.serializeAttachment(seat);
    if (typeof raw !== 'string' || raw.length > 2000 || seat.count > 60) return ws.close(1008, 'Too much');
    let m: any;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || !this.meta) return;
    if (m.t === 'away') { seat.away = m.on === true; ws.serializeAttachment(seat); this.presence(seat.id); return this.changed(); }
    this.tick(now);
    if (seat.as === 'host') await this.fromHost(m, now); else await this.fromPlayer(m, seat, ws, now);
  }

  private async fromHost(m: any, now: number) {
    const meta = this.meta!;
    if (m.t === 'end') return this.shut('ended');
    if (m.t === 'kick') { const id = String(m.id); if (meta.phase === 'lobby') this.remove(id, 'Removed'); }
    else if (m.t === 'settings') meta.settings = cleanSettings(m.settings);
    else if (m.t === 'start') {
      const here = this.people.filter(p => !p.left);
      if (meta.phase !== 'lobby' || here.length < FEWEST || !here.every(p => p.ready)) return;
      this.people = here; meta.phase = 'play';
      this.live = begin(this.quiz!, here.map(p => p.id), now, this.table());
    } else if (this.live && m.t === 'hold') { meta.keep = m.on === true && m.keep === true; this.live = hold(this.live, m.on === true, this.table(), now); }
    else if (this.live && m.t === 'act' && (m.k === undefined || m.k === this.live.game.k)) { const a = hostAction(m.a); if (a) this.live = act(this.live, a, this.table(), now); }
    else return;
    await this.changed();
  }

  private async fromPlayer(m: any, seat: Seat, ws: WebSocket, now: number) {
    const p = this.people.find(p => p.id === seat.id);
    if (!p) return;
    if (m.t === 'leave') { if (this.meta!.phase === 'lobby') this.remove(p.id, 'Left'); else { p.left = true; p.since = now; for (const s of this.ctx.getWebSockets(p.id)) bye(s, 4001, 'Left'); } return this.changed(); }
    if (m.t === 'ready' && this.meta!.phase === 'lobby') { p.ready = m.on === true; return this.changed(); }
    const g = this.live?.game;
    if (!this.live || !g || this.live.held || (m.k !== undefined && m.k !== g.k)) return;
    // Everything below only ever acts as this player, and answers only count on their turn.
    let a: Action | null = null;
    if (m.t === 'buzz') {
      if (wait(seat.times, now)) return;
      seat.times = [...seat.times, now].slice(-3); ws.serializeAttachment(seat);
      if (g.who) return; // Somebody was quicker.
      a = { do: 'buzz', id: p.id };
    } else if (m.t === 'guess' && Number.isFinite(m.value)) a = { do: 'guess', id: p.id, value: m.value };
    else if (g.who !== p.id) return;
    else if (m.t === 'pick' && typeof m.option === 'string') a = { do: 'pick', option: m.option };
    else if (m.t === 'said' && typeof m.text === 'string') a = { do: 'said', text: m.text.slice(0, 60) };
    else if (m.t === 'pass' && g.out.length === this.people.length - 1) a = { do: 'pass' };
    if (!a) return;
    const next = act(this.live, a, this.table(), now);
    if (next === this.live) return;
    this.live = next;
    if (m.t === 'buzz') { this.meta!.buzzes++; this.meta!.buzzer = p.id; }
    await this.changed();
  }

  async webSocketClose(ws: WebSocket) {
    try { ws.close(1000, 'Bye'); } catch { /* already finished closing */ }
    await this.gone(ws);
  }
  async webSocketError(ws: WebSocket) { await this.gone(ws); }
  private async gone(ws: WebSocket) {
    const seat = ws.deserializeAttachment() as Seat | null;
    if (!seat || !this.meta) return;
    this.presence(seat.id, ws);
    await this.changed();
  }

  async alarm() {
    if (!this.meta) return;
    const now = Date.now();
    if (now >= this.meta.closeAt) return this.shut('closed');
    const before = JSON.stringify([this.people.map(p => p.since === null), this.meta.hostSince === null, this.live?.timer]);
    for (const id of ['host', ...this.people.map(p => p.id)]) this.presence(id);
    this.tick(now);
    if (before === JSON.stringify([this.people.map(p => p.since === null), this.meta.hostSince === null, this.live?.timer])) await this.save();
    else await this.changed(false);
  }

  private tick(now: number) { if (this.live) this.live = ring(this.live, this.table(), now); }
  private table() { return { quiz: this.quiz!, questions: running(this.quiz!), settings: this.meta!.settings, players: this.people.filter(p => !p.left).map(p => p.id) }; }

  /** When somebody stopped looking: null while any of their screens is open and in front. */
  private presence(id: string, closing?: WebSocket) {
    const open = this.ctx.getWebSockets(id).filter(w => w !== closing && w.readyState === WebSocket.OPEN && !this.silent(w)), here = open.some(w => !(w.deserializeAttachment() as Seat).away);
    const p = this.people.find(p => p.id === id), was = id === 'host' ? this.meta!.hostSince : p?.since, since = here ? null : was ?? Date.now();
    if (id === 'host') {
      this.meta!.hostSince = since;
      // An open menu holds the quiz too. If the host drops out with it open, the quiz carries on rather than waiting for a close that never comes.
      if (!open.length && this.live?.held && !this.meta!.keep) this.live = hold(this.live, false, this.table(), Date.now());
    } else if (p) p.since = since;
  }
  /** A phone that loses its signal doesn't say goodbye. Every screen pings every few seconds, so a long silence means it has gone. */
  private silent(w: WebSocket) {
    const pinged = this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? 0;
    return Date.now() - Math.max(pinged, (w.deserializeAttachment() as Seat).born ?? 0) > SILENT;
  }
  private remove(id: string, why: string) {
    const p = this.people.find(p => p.id === id);
    if (!p) return;
    this.people = this.people.filter(x => x !== p);
    for (const s of this.ctx.getWebSockets(id)) bye(s, 4001, why);
    if (p.photo) this.ctx.waitUntil(this.env.PHOTOS.delete(p.photo));
  }
  private face(x: any) {
    const n = (v: unknown, most: number) => (Number.isInteger(v) ? Math.min(most, Math.max(0, v as number)) : 0);
    return { name: typeof x?.name === 'string' ? x.name.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 16) : '', avatar: n(x?.avatar, 99), sound: typeof x?.sound === 'string' ? x.sound.replace(/[^\w ]/g, '').slice(0, 20) : 'Bell', pitch: n(x?.pitch, 10) };
  }
  /** Two Sams become Sam and Sam 2. */
  private different(p: Person) {
    const taken = this.people.filter(x => x !== p).map(x => x.name.toLowerCase());
    if (!taken.includes(p.name.toLowerCase())) return p.name;
    for (let n = 2; ; n++) { const name = `${p.name.slice(0, 13)} ${n}`; if (!taken.includes(name.toLowerCase())) return name; }
  }

  private async save() {
    const m = this.meta!;
    await this.ctx.storage.put({ meta: m, people: this.people, live: this.live });
    const watched = this.ctx.getWebSockets().some(w => w.readyState === WebSocket.OPEN);
    await this.ctx.storage.setAlarm(Math.min(this.live?.timer?.at ?? Infinity, m.closeAt, watched ? Date.now() + CHECK : Infinity));
  }
  /** Saves, then tells every screen. */
  private async changed(busy = true) {
    const m = this.meta;
    if (!m) return;
    const now = Date.now();
    this.tick(now);
    const over = this.live?.game.phase === 'over';
    if (busy) m.busy = now;
    const anyone = this.ctx.getWebSockets().some(w => w.readyState === WebSocket.OPEN);
    m.closeAt = Math.min(m.born + LONGEST, over ? Math.min(m.closeAt, now + AFTER) : m.busy + (anyone ? QUIET : EMPTY));
    await this.save();
    const seen = this.live && look(this.live.game, this.table().questions, this.quiz!, true), t = this.live?.timer;
    const state = {
      t: 'state', now, code: m.code, title: this.quiz!.title, phase: m.phase, settings: m.settings, host: m.hostSince, buzzes: m.buzzes, buzzer: m.buzzer,
      players: this.people.map(({ owner: _, ...p }) => p), game: seen, timer: t && { what: t.what, at: t.at }, held: this.live?.held ?? false,
    };
    for (const w of this.ctx.getWebSockets()) {
      const s = w.deserializeAttachment() as Seat | null;
      if (s && w.readyState === WebSocket.OPEN) try { w.send(JSON.stringify({ ...state, you: s.id })); } catch { /* it has just gone */ }
    }
  }
  private async shut(why: 'ended' | 'closed') {
    const photos = this.people.map(p => p.photo).filter(p => p !== null);
    this.meta = null; this.people = []; this.live = null; this.quiz = null;
    for (const w of this.ctx.getWebSockets()) bye(w, 4004, why);
    if (photos.length) await this.env.PHOTOS.delete(photos).catch(e => console.error('photos left for the daily clear-out', e));
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}

/** Says why before hanging up, because a phone on a poor connection can be slow to notice a close. */
function bye(ws: WebSocket, code: number, why: string) {
  try { ws.send(JSON.stringify({ t: 'bye', code })); ws.close(code, why); } catch { /* already closed */ }
}

/** The host can do anything a host can do in the room, and nothing else. */
function hostAction(a: any): Action | null {
  const id = String(a?.id ?? '');
  switch (a?.do) {
    case 'go': case 'unbuzz': case 'show': case 'clue': case 'pass': case 'pause': case 'next': case 'undo': return { do: a.do };
    case 'buzz': return { do: 'buzz', id };
    case 'pick': return typeof a.option === 'string' ? { do: 'pick', option: a.option } : null;
    case 'say': return { do: 'say', right: a.right === true };
    case 'guess': return Number.isFinite(a.value) ? { do: 'guess', id, value: a.value } : null;
    case 'score': return Number.isFinite(a.by) && Math.abs(a.by) <= 1000 ? { do: 'score', id, by: a.by } : null;
    default: return null;
  }
}
