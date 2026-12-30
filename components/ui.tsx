'use client';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Player } from '../lib/store.ts';
import { onFull } from '../lib/store.ts';

export function Avatar({ player, frozen }: { player: Pick<Player, 'name' | 'colour' | 'photo'>; frozen?: boolean }) {
  return <span className={'face' + (frozen ? ' frozen' : '')} style={{ background: player.photo ? undefined : '#cfe6d6' }}>
    {player.photo ? <img src={player.photo} alt="" /> : <svg viewBox="0 0 100 100" aria-hidden="true"><text x="50" y="50" dy=".36em" textAnchor="middle">{[...player.name.trim()][0]?.toUpperCase() ?? '?'}</text></svg>}
  </span>;
}

/** The longest word in a name, for CSS to size it so words never break. */
export const widest = (name: string) => ({ '--c': Math.max(4, ...name.split(/\s+/).map(w => w.length)) }) as CSSProperties;

export function Confetti() {
  const colours = ['#f2b632', '#d6303a', '#fff', '#1d5fa8'];
  return <div className="confetti" aria-hidden="true">{Array.from({ length: 44 }, (_, i) =>
    <i key={i} style={{ left: `${(i * 37) % 100}%`, width: 9 + (i % 3) * 5, height: 18 - (i % 4) * 3, background: colours[i % 4], animationDuration: `${1.8 + (i % 5) * .35}s`, animationDelay: `${(i % 9) * .07}s` }} />)}</div>;
}

/** A centred pop-up. Escape, the backdrop and Close all close it. */
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); d.querySelector<HTMLElement>('[data-focus]')?.focus(); } return () => d?.close(); }, []);
  return <dialog ref={ref} className="modal" aria-label={title} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === ref.current) close(); }}>
    <div className="modal-in"><div className="bar tight"><h2 className="s g">{title}</h2><button className="b soft" onClick={close}>Close</button></div>{children}</div>
  </dialog>;
}

export function Toast({ message, undo, done }: { message: string; undo?: () => void; done: () => void }) {
  useEffect(() => { const t = setTimeout(done, 6000); return () => clearTimeout(t); }, [message, done]);
  return <div className="toast" role="status"><span>{message}</span>{undo && <button className="b gold" onClick={() => { undo(); done(); }}>Undo</button>}</div>;
}

/** Shows when the browser has no room left to save. Also makes the app work offline. */
export function Everywhere() {
  const [message, set] = useState('');
  useEffect(() => onFull(set), []);
  useEffect(() => { if (process.env.NODE_ENV === 'production') navigator.serviceWorker?.register('/sw.js').catch(() => {}); }, []);
  return message ? <Toast message={message} done={() => set('')} /> : null;
}
