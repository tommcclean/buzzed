'use client';
import { useEffect, useRef } from 'react';
import { MATCH, NAMES, chosen, isTune, music, playing, tuneFor } from '../lib/music.ts';
import { wake } from '../lib/sounds.ts';
import { useStored } from '../lib/store.ts';

/** Plays the tune for this category until the screen goes away. */
export function useMusic(category: string | null, hush: boolean, soft: boolean) {
  const [m] = useStored('music'), name = category !== null && m.on && !hush ? playing(m, category) : null;
  useEffect(() => { music(name, m.volume, soft); }, [name, m.volume, soft]);
  useEffect(() => {
    // After a refresh the browser stays silent until the first tap.
    const tap = () => void wake();
    addEventListener('pointerdown', tap, { once: true }); addEventListener('keydown', tap, { once: true });
    return () => { removeEventListener('pointerdown', tap); removeEventListener('keydown', tap); music(null); };
  }, []);
}

/** With a category, it changes that one while its music plays. Without, it sets the whole quiz and plays a few seconds of what you pick. */
export function MusicSettings({ category }: { category?: string }) {
  const [m, set] = useStored('music'), sample = useRef<ReturnType<typeof setTimeout>>(undefined), setup = category === undefined;
  useEffect(() => () => { if (sample.current) { clearTimeout(sample.current); music(null); } }, []);
  const hear = (next: typeof m) => {
    if (!setup) return void wake();
    clearTimeout(sample.current);
    if (!next.on || !isTune(next.all)) return music(null);
    void wake(); music(next.all, next.volume); sample.current = setTimeout(() => music(null), 8000);
  };
  const change = (part: Partial<typeof m>) => { const next = { ...m, ...part }; set(next); hear(next); };
  return <section className="form mus"><div className="bar tight"><h3 className="g">Background Music</h3><button type="button" className="b soft" aria-pressed={m.on} onClick={() => change({ on: !m.on })}>{m.on ? 'Mute' : 'Turn On'}</button></div>
    {m.on && <><label htmlFor="mus">{setup ? 'What plays' : `Music for ${category}`}</label><select id="mus" className="f" value={setup ? (isTune(m.all) ? m.all : MATCH) : chosen(m, category)} onChange={e => change(setup ? { all: e.target.value, picks: {} } : { picks: { ...m.picks, [category]: e.target.value } })}>
      <option value={MATCH}>{setup ? 'Match each category' : `Match the category (${tuneFor(category)})`}</option>{NAMES.map(n => <option key={n}>{n}</option>)}</select>
      <label htmlFor="vol" className="ends"><span>Quiet</span><span>Volume</span><span>Loud</span></label><input id="vol" type="range" min="1" max="10" value={m.volume} onChange={e => change({ volume: Number(e.target.value) })} /></>}</section>;
}
