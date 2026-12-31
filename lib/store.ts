'use client';
import { useCallback, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import type { Quiz } from './quiz.ts';
import type { Game, Penalty } from './game.ts';
import { quizFromCsv } from './csv.ts';
import { SAMPLES } from './samples.ts';
import { MUSIC, type Music } from './music.ts';

// Everything Buzzed keeps is in this browser's localStorage. Nothing is sent anywhere.
export type Player = { id: string; name: string; colour: string; photo?: string; avatar?: number; playing: boolean };
/** Who this browser belongs to. */
export type Buzzer = { name: string; sound: string; pitch: number; recording?: string; photo?: string; avatar?: number };
export type SavedGame = { quiz: Quiz; players: Player[]; game: Game; paused?: boolean };
type Shape = { quizzes: Quiz[]; players: Player[]; buzzer: Buzzer; game: SavedGame | null; quiet: boolean; /** Background music on the big screen. */ music: Music; /** Seconds before moving on after a right answer. 0 waits for a tap. */ wait: number; /** Seconds a player has to answer once they are tapped. 0 is no limit. */ answer: number; /** What a wrong answer costs. Older browsers have true or false: read it with penaltyOf. */ penalty: Penalty | boolean; toured: boolean; /** Which version of each quiz the server has. */ synced: Record<string, number>; /** The online game this browser is hosting. */ room: { code: string; title: string } | null; /** The online game this browser is playing in. */ seat: string | null };

const DEFAULTS: Shape = { quizzes: [], players: [], buzzer: { name: '', sound: 'Bell', pitch: 5 }, game: null, quiet: false, music: MUSIC, wait: 5, answer: 10, penalty: 'none', toured: false, synced: {}, room: null, seat: null };
const cache = new Map<string, { raw: string | null; value: unknown }>();
const listeners = new Set<() => void>();
const full = new Set<(message: string) => void>();

export function read<K extends keyof Shape>(key: K): Shape[K] {
  let raw: string | null = null;
  try { raw = localStorage.getItem('buzzed.' + key); } catch { return (cache.get(key)?.value as Shape[K]) ?? DEFAULTS[key]; }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as Shape[K];
  let value: unknown = DEFAULTS[key];
  try { if (raw) value = JSON.parse(raw); } catch { /* unreadable: start again */ }
  cache.set(key, { raw, value });
  return value as Shape[K];
}

export function write<K extends keyof Shape>(key: K, value: Shape[K]): boolean {
  const raw = JSON.stringify(value);
  try { localStorage.setItem('buzzed.' + key, raw); } catch {
    full.forEach(f => f('This browser is out of space, so that was not saved. Remove a photo or an old quiz and try again.'));
    return false;
  }
  cache.set(key, { raw, value });
  listeners.forEach(l => l());
  return true;
}
export const onFull = (f: (message: string) => void) => { full.add(f); return () => { full.delete(f); }; };

function subscribe(l: () => void) {
  listeners.add(l);
  addEventListener('storage', l);
  return () => { listeners.delete(l); removeEventListener('storage', l); };
}

export function useStored<K extends keyof Shape>(key: K): [Shape[K], (v: Shape[K]) => boolean] {
  const value = useSyncExternalStore(subscribe, () => read(key), () => DEFAULTS[key]);
  return [value, useCallback((v: Shape[K]) => write(key, v), [key])];
}

/** False while the page is still the prebuilt HTML, so saved things don't flash as missing. */
export const useReady = () => useSyncExternalStore(() => () => {}, () => true, () => false);

/** A value from the address. The page needs a Suspense boundary around it. */
export const useQuery = (name: string) => useSearchParams().get(name);

export function saveQuiz(changed: Quiz) {
  const quiz = { ...changed, updated: Date.now() };
  const all = read('quizzes');
  return write('quizzes', all.some(q => q.id === quiz.id) ? all.map(q => (q.id === quiz.id ? quiz : q)) : [quiz, ...all]);
}

/** One of the user's quizzes, or a built-in one. */
export async function loadQuiz(id: string): Promise<Quiz | null> {
  const sample = SAMPLES.find(s => s.slug === id);
  if (!sample) return read('quizzes').find(q => q.id === id) ?? null;
  const r = await fetch(`/quizzes/${id}.csv`);
  return r.ok ? quizFromCsv(await r.text(), sample.title, id).quiz : null;
}
