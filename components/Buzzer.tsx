'use client';
import { useEffect, useRef, useState } from 'react';
import { awake, decode, play, wake } from '../lib/sounds.ts';
import { useReady, useStored, type Buzzer as Saved } from '../lib/store.ts';
import { useWakeLock } from '../lib/hooks.ts';
import { LIMIT, WINDOW, wait } from '../lib/limit.ts';
import { Bell } from './Bell.tsx';
import { Profile } from './Profile.tsx';

export default function Buzzer() {
  const ready = useReady(), [me] = useStored('buzzer'), [setup, setSetup] = useState<boolean | null>(null);
  // Decided once, so typing the first letter of a name doesn't end the setup.
  useEffect(() => { if (ready && setup === null) setSetup(!me.name.trim()); }, [ready, setup, me.name]);
  if (!ready || setup === null) return <main className="bz" />;
  return setup ? <main><Profile title="Pick Your Noise" button={'I\u2019m Ready'} done={() => setSetup(false)} /></main> : <Ring me={me} change={() => setSetup(true)} />;
}

// Kept outside the page, so changing the sound doesn't reset the limit.
let times: number[] = [];

/** The big bell. `off` stops it buzzing, and `over` is shown on top. */
export function BuzzButton({ me, off = false, pressed, over }: { me: Saved; off?: boolean; pressed?: () => void; over?: React.ReactNode }) {
  const [hits, setHits] = useState(0), [left, setLeft] = useState(() => wait(times, performance.now())), [tries, setTries] = useState(0), waiting = useRef(false);
  const locked = left > 0;
  useEffect(() => { if (me.recording && awake()) void wake().then(c => decode(c, me.recording!)); }, [me.recording]);
  useEffect(() => {
    if (!locked) return;
    const t = setInterval(() => setLeft(wait(times, performance.now())), 100);
    return () => clearInterval(t);
  }, [locked]);
  /** Counts a press, or refuses it if there have been too many. */
  const press = () => {
    if (off) return false;
    const now = performance.now();
    if (wait(times, now)) { setLeft(wait(times, now)); setTries(n => n + 1); return false; }
    times = [...times, now].slice(-LIMIT);
    setLeft(wait(times, now)); setTries(0); setHits(h => h + 1); pressed?.();
    return true;
  };
  const buzz = () => { void play(me.sound, me.pitch, me.recording); };
  return <>
    {/* Sound starts on touch, not release, so the fastest finger wins. Phones only wake the speaker on release, so the very first press may wait for that. */}
    <button className={'bell' + (locked || off ? ' cold' : '')} aria-label="Buzz" aria-disabled={locked || off} onContextMenu={e => e.preventDefault()}
      onPointerDown={e => { if (e.button || !press()) return; if (awake()) buzz(); else waiting.current = true; }}
      onClick={e => { if (waiting.current || (e.detail === 0 && press())) { waiting.current = false; buzz(); } }}>
      <Bell hits={hits} />
      {over ?? (locked && <span key={'t' + tries} className={'cool' + (tries ? ' no' : '')} aria-hidden="true"><b className="s">Too Many Buzzes!</b><span>Only {LIMIT} every {WINDOW / 1000} seconds</span><b className="s cd">{Math.ceil(left / 1000)}</b></span>)}</button>
    <p className="sr" role="status">{locked && !off ? `Too many buzzes. Only ${LIMIT} every ${WINDOW / 1000} seconds. Wait a moment.` : ''}</p></>;
}

function Ring({ me, change }: { me: Saved; change: () => void }) {
  useWakeLock(true);
  return <main className="bz"><div className="wood" />
    <div className="bzh"><h1 className="s">{me.name || 'My Buzzer'}</h1><p>Ring for attention</p></div>
    <BuzzButton me={me} />
    <div className="bzf"><button className="b wht" onClick={change}>Sound: {me.sound}. Change It</button><p>Volume up, silent mode off</p></div>
  </main>;
}
