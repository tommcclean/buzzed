'use client';
import { useEffect, useState } from 'react';

// Twelve drawn faces, mixed from a few parts. The order is saved in people's profiles, so only add to the end.
type Part = [name: string, skin: string, dark: string, ears: 'point' | 'round' | 'long' | 'horn' | 'bug' | 'tuft', eyes: 'two' | 'one' | 'three' | 'sleepy' | 'specs', mouth: 'smile' | 'teeth' | 'tongue' | 'beak' | 'oh'];
export const CRITTERS: Part[] = [
  ['Fox', '#f08a3c', '#a8501a', 'point', 'two', 'smile'], ['Bear', '#a8693a', '#6d3f1d', 'round', 'two', 'tongue'], ['Bunny', '#f3d3dc', '#d68aa0', 'long', 'two', 'teeth'],
  ['Goblin', '#6fbf5e', '#3b7d31', 'point', 'specs', 'teeth'], ['Cyclops', '#7c5cc4', '#4d3490', 'horn', 'one', 'smile'], ['Bug', '#f2b632', '#a87708', 'bug', 'two', 'oh'],
  ['Alien', '#58c7b8', '#22877a', 'bug', 'three', 'smile'], ['Chick', '#ffd95a', '#d49b12', 'tuft', 'two', 'beak'], ['Devil', '#e04a50', '#93222a', 'horn', 'two', 'teeth'],
  ['Panda', '#f7f5ee', '#2a2d2b', 'round', 'sleepy', 'smile'], ['Monster', '#4b8fdc', '#22579b', 'tuft', 'three', 'teeth'], ['Professor', '#e9b58d', '#8d5b38', 'tuft', 'specs', 'tongue'],
];

export function Critter({ n }: { n: number }) {
  const [, skin, dark, ears, eyes, mouth] = CRITTERS[n % CRITTERS.length], ink = '#0b2a20';
  const eye = (x: number, r = 8) => <g key={x}><circle cx={x} cy="50" r={r} fill="#fff" /><circle cx={x + 1} cy="51" r={r * .5} fill={ink} /></g>;
  return <svg viewBox="0 0 100 100" aria-hidden="true">
    {ears === 'point' && <path d="M18 48 14 10l30 18zM82 48l4-38-30 18z" fill={dark} />}
    {ears === 'round' && <g fill={dark}><circle cx="24" cy="27" r="14" /><circle cx="76" cy="27" r="14" /></g>}
    {ears === 'long' && <g fill={skin} stroke={dark} strokeWidth="4"><ellipse cx="36" cy="20" rx="9" ry="24" /><ellipse cx="64" cy="20" rx="9" ry="24" /></g>}
    {ears === 'horn' && <path d="M24 34C14 26 14 16 20 8c4 10 10 14 20 18zM76 34c10-8 10-18 4-26-4 10-10 14-20 18z" fill="#fff3cf" />}
    {ears === 'bug' && <g stroke={dark} strokeWidth="4" fill={dark}><path d="M38 28 30 10M62 28l8-18" fill="none" /><circle cx="29" cy="9" r="5" /><circle cx="71" cy="9" r="5" /></g>}
    {ears === 'tuft' && <path d="M36 30c-2-12 4-18 8-22 0 6 2 8 6 10 2-6 6-10 14-10-4 6-2 14 0 22z" fill={dark} />}
    <path d="M50 22c24 0 36 16 36 38S72 96 50 96 14 82 14 60s12-38 36-38z" fill={skin} />
    <g fill={dark} opacity=".28"><circle cx="25" cy="66" r="7" /><circle cx="75" cy="66" r="7" /></g>
    {eyes === 'one' ? <g><circle cx="50" cy="48" r="15" fill="#fff" /><circle cx="51" cy="50" r="7" fill={ink} /></g>
      : eyes === 'three' ? [eye(30, 7), eye(50, 9), eye(70, 7)]
        : eyes === 'sleepy' ? <g><ellipse cx="34" cy="51" rx="12" ry="13" fill={dark} /><ellipse cx="66" cy="51" rx="12" ry="13" fill={dark} /><path d="M28 52q6 6 12 0M60 52q6 6 12 0" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" /></g>
          : <g>{eye(35)}{eye(65)}{eyes === 'specs' && <g fill="none" stroke={ink} strokeWidth="3.5"><circle cx="35" cy="50" r="13" /><circle cx="65" cy="50" r="13" /><path d="M48 50h4" /></g>}</g>}
    {mouth === 'smile' && <path d="M36 72q14 13 28 0" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" />}
    {mouth === 'teeth' && <g><path d="M34 71h32c0 11-7 15-16 15s-16-4-16-15z" fill={ink} /><path d="M40 71h8v7h-8zM52 71h8v7h-8z" fill="#fff" /></g>}
    {mouth === 'tongue' && <g><path d="M35 71h30c0 11-6 15-15 15s-15-4-15-15z" fill={ink} /><ellipse cx="50" cy="83" rx="8" ry="4.5" fill="#ff7a88" /></g>}
    {mouth === 'beak' && <path d="M39 67h22L50 82z" fill="#f08a3c" stroke="#b85c17" strokeWidth="2.5" strokeLinejoin="round" />}
    {mouth === 'oh' && <ellipse cx="50" cy="76" rx="7" ry="8" fill={ink} />}
  </svg>;
}

export type Status = 'here' | 'away' | 'left';
export const STATUS: Record<Status, string> = { here: 'Online', away: 'Away', left: 'Left' };
/** Green for the first minute after leaving the tab, then orange, then red once they have been gone five minutes. */
export function statusOf(p: { since: number | null; left?: boolean }, now: number): Status {
  if (p.left) return 'left';
  const gone = p.since === null ? 0 : now - p.since;
  return gone >= 300_000 ? 'left' : gone >= 60_000 ? 'away' : 'here';
}
/** The time, a few times a minute. */
export function useNow(every = 5000) {
  const [now, set] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => set(Date.now()), every); return () => clearInterval(t); }, [every]);
  return now;
}

export function Avatar({ player, frozen, status }: { player: { name: string; photo?: string | null; avatar?: number }; frozen?: boolean; status?: Status }) {
  const face = player.photo || player.avatar === undefined ? '' : ' drawn';
  return <span className={'face' + face + (frozen ? ' frozen' : '') + (status ? ' st ' + status : '')} style={{ background: player.photo ? undefined : '#cfe6d6' }}>
    {player.photo ? <img src={player.photo} alt="" draggable={false} /> : player.avatar !== undefined ? <Critter n={player.avatar} />
      : <svg viewBox="0 0 100 100" aria-hidden="true"><text x="50" y="50" dy=".36em" textAnchor="middle">{[...player.name.trim()][0]?.toUpperCase() ?? '?'}</text></svg>}
    {status && <span className="sr">{STATUS[status]}</span>}
  </span>;
}
