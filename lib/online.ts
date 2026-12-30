'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Action } from './game.ts';
import type { Shown, View } from './look.ts';
import type { Quiz } from './quiz.ts';
import type { Settings, Timer } from './room.ts';
import { read, useStored, write } from './store.ts';

export class Problem extends Error { constructor(message: string, readonly status = 0) { super(message); } }
/** Calls the server. Throws a message that is fine to show. */
export async function api<T = Record<string, never>>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch('/api/' + path, { method, body: body instanceof Blob ? body : body === undefined ? undefined : JSON.stringify(body), headers: body === undefined || body instanceof Blob ? {} : { 'Content-Type': 'application/json' } });
  } catch { throw new Problem('Can\u2019t reach Buzzed. Check your connection and try again.'); }
  const d = await r.json().catch(() => null) as (T & { error?: string }) | null;
  if (!r.ok || !d) throw new Problem(d?.error ?? 'Online games aren\u2019t available right now.', r.status);
  return d;
}

export type Server = { ai: boolean };
let me: Promise<Server | null> | null = null;
/** Gets this browser its ID, once per visit. Null when there is no server, and everything then stays on this device. */
export const signIn = () => (me ??= api<Server>('me').catch(() => { me = null; return null; }));
/** Undefined until it is known. */
export function useServer(): Server | null | undefined {
  const [s, set] = useState<Server | null | undefined>(undefined);
  useEffect(() => { void signIn().then(set); }, []);
  return s;
}

/** Keeps a copy of this browser's quizzes on the server, and brings back any the browser has lost. */
export function useSync() {
  const [quizzes] = useStored('quizzes'), ready = useRef(false);
  const push = useCallback(async () => {
    const all = read('quizzes');
    for (const q of all) {
      if (read('synced')[q.id] === (q.updated ?? 1)) continue;
      const kept = { ...q, updated: q.updated ?? 1 };
      await api(`quizzes/${q.id}`, 'PUT', kept);
      write('synced', { ...read('synced'), [q.id]: kept.updated });
    }
    for (const id of Object.keys(read('synced'))) if (!read('quizzes').some(q => q.id === id)) {
      await api(`quizzes/${id}`, 'DELETE');
      const { [id]: _, ...rest } = read('synced');
      write('synced', rest);
    }
  }, []);
  useEffect(() => {
    void (async () => {
      if (!await signIn()) return;
      const { quizzes: theirs } = await api<{ quizzes: Quiz[] }>('quizzes'), mine = read('quizzes'), synced = read('synced');
      const lost = theirs.filter(t => !mine.some(m => m.id === t.id) && !(t.id in synced));
      const next = mine.map(m => { const t = theirs.find(t => t.id === m.id); return t && (t.updated ?? 0) > (m.updated ?? 0) ? t : m; });
      if (lost.length || next.some((q, i) => q !== mine[i])) write('quizzes', [...next, ...lost]);
      ready.current = true;
      await push();
    })().catch(() => { /* tried again on the next change or visit */ });
  }, [push]);
  useEffect(() => {
    if (!ready.current) return;
    const t = setTimeout(() => { void push().catch(() => {}); }, 1500);
    return () => clearTimeout(t);
  }, [quizzes, push]);
}

export type Guest = { id: string; name: string; colour: string; avatar: number; photo: string | null; sound: string; pitch: number; ready: boolean; since: number | null; left: boolean };
export type RoomState = {
  t: 'state';  now: number; code: string; title: string; phase: 'lobby' | 'play'; settings: Settings; host: number | null; buzzes: number; buzzer: string | null; you: string;
  players: Guest[]; game: { view: View | null; g: Shown } | null; timer: { what: NonNullable<Timer>['what']; at: number } | null; held: boolean;
};
/** A room seen from outside. `seats` are the places nobody is using, once it has started. */
export type Peek = { title: string; started: boolean; over: boolean; host: boolean; you: string | null; left: boolean; seats: { id: string; name: string; avatar: number; photo: string | null; sound: string; pitch: number }[] };
export const peek = (code: string) => api<Peek>(`rooms/${code}`);
export type Ended = 'gone' | 'removed' | 'join' | 'elsewhere';

/** A live connection to a room. It reconnects by itself, straight away when the page comes back or the network does. */
export function useRoom(code: string | null, as: 'host' | 'player') {
  const [state, setState] = useState<RoomState | null>(null), [live, setLive] = useState(false), [ended, setEnded] = useState<Ended | null>(null);
  const socket = useRef<WebSocket | null>(null), ahead = useRef(0);
  useEffect(() => {
    if (!code) return;
    setState(null); setEnded(null);
    let stop = false, tries = 0, retry: ReturnType<typeof setTimeout> | undefined, heard = Date.now();
    const away = () => { if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify({ t: 'away', on: document.visibilityState !== 'visible' })); };
    const connect = () => {
      clearTimeout(retry);
      if (stop || (socket.current && socket.current.readyState <= WebSocket.OPEN)) return;
      const ws = socket.current = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/rooms/${code}/live?as=${as}`);
      ws.onopen = () => { tries = 0; heard = Date.now(); if (document.visibilityState !== 'visible') away(); };
      ws.onmessage = e => {
        heard = Date.now();
        if (e.data === 'pong') return;
        const s = JSON.parse(e.data) as RoomState | { t: 'bye'; code: number };
        if (s.t === 'bye') { closed(s.code); ws.close(); return; }
        ahead.current = s.now - Date.now();
        // Photos come from the server under names that change whenever the picture does.
        setState({ ...s, players: s.players.map(p => ({ ...p, photo: p.photo && `/api/photos/${p.photo}` })) }); setLive(true);
      };
      const closed = (code: number) => {
        if (socket.current !== ws) return;
        socket.current = null; setLive(false);
        if (stop) return;
        const why = ({ 4000: 'elsewhere', 4001: 'removed', 4003: 'join', 4004: 'gone' } as Record<number, Ended>)[code];
        if (why) { stop = true; setEnded(why); return; }
        retry = setTimeout(connect, Math.min(5000, 300 * 2 ** tries++));
      };
      ws.onclose = e => closed(e.code);
    };
    const beat = setInterval(() => {
      const ws = socket.current;
      if (ws?.readyState !== WebSocket.OPEN) return;
      // Nothing back for a while means the connection has died without saying so.
      if (Date.now() - heard > 12_000) { socket.current = null; setLive(false); ws.onclose = null; ws.close(); connect(); } else ws.send('ping');
    }, 4000);
    const back = () => { away(); if (document.visibilityState === 'visible') { tries = 0; const ws = socket.current; if (ws?.readyState === WebSocket.OPEN) ws.send('ping'); else connect(); } };
    void signIn().then(connect);
    document.addEventListener('visibilitychange', back); addEventListener('online', back); addEventListener('pageshow', back);
    return () => {
      stop = true; clearTimeout(retry); clearInterval(beat);
      document.removeEventListener('visibilitychange', back); removeEventListener('online', back); removeEventListener('pageshow', back);
      socket.current?.close(); socket.current = null;
    };
  }, [code, as]);
  const send = useCallback((m: Record<string, unknown>) => { if (socket.current?.readyState === WebSocket.OPEN) { socket.current.send(JSON.stringify(m)); return true; } return false; }, []);
  const k = state?.game?.g.k;
  // Says which question it is for, so a tap that lands just after the quiz has moved on does nothing.
  const act = useCallback((a: Action) => { send({ t: 'act', a, k }); }, [send, k]);
  return { state, live, ended, send, act, ahead };
}

/** Seconds left on the room's clock, by the server's time. */
export function useLeft(timer: RoomState['timer'], ahead: { current: number }): number {
  const [now, set] = useState(() => Date.now());
  useEffect(() => { if (!timer) return; set(Date.now()); const t = setInterval(() => set(Date.now()), 100); return () => clearInterval(t); }, [timer?.at, timer?.what]); // eslint-disable-line react-hooks/exhaustive-deps
  return timer ? Math.max(0, Math.ceil((timer.at - now - ahead.current) / 1000)) : 0;
}
