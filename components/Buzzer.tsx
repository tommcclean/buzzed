'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { OWN, SOUNDS, awake, decode, play, record, wake } from '../lib/sounds.ts';
import { useReady, useStored } from '../lib/store.ts';
import { useWakeLock } from '../lib/hooks.ts';
import { LIMIT, WINDOW, wait } from '../lib/limit.ts';

export default function Buzzer() {
  const ready = useReady(), [buzzer, setBuzzer] = useStored('buzzer'), [setup, setSetup] = useState<boolean | null>(null);
  if (!ready) return <main className="bz" />;
  return setup ?? !buzzer.name.trim() ? <Noise buzzer={buzzer} set={setBuzzer} done={() => setSetup(false)} begin={() => setSetup(true)} /> : <Ring buzzer={buzzer} change={() => setSetup(true)} />;
}

type Saved = ReturnType<typeof useStored<'buzzer'>>[0];

// Kept outside the page, so changing the sound doesn't reset the limit.
let times: number[] = [];

function Ring({ buzzer, change }: { buzzer: Saved; change: () => void }) {
  const [hits, setHits] = useState(0), [left, setLeft] = useState(() => wait(times, performance.now())), [tries, setTries] = useState(0), waiting = useRef(false);
  const locked = left > 0;
  useWakeLock(true);
  useEffect(() => { if (buzzer.recording && awake()) void wake().then(c => decode(c, buzzer.recording!)); }, [buzzer.recording]);
  useEffect(() => {
    if (!locked) return;
    const t = setInterval(() => setLeft(wait(times, performance.now())), 100);
    return () => clearInterval(t);
  }, [locked]);
  /** Counts a press, or refuses it if there have been too many. */
  const press = () => {
    const now = performance.now();
    if (wait(times, now)) { setLeft(wait(times, now)); setTries(n => n + 1); return false; }
    times = [...times, now].slice(-LIMIT);
    setLeft(wait(times, now)); setTries(0); setHits(h => h + 1);
    return true;
  };
  const buzz = () => { void play(buzzer.sound, buzzer.pitch, buzzer.recording); };
  return <main className="bz"><div className="wood" />
    <div className="bzh"><h1 className="s">{buzzer.name || 'My Buzzer'}</h1><p>Ring for attention</p></div>
    {/* Sound starts on touch, not release, so the fastest finger wins. Phones only wake the speaker on release, so the very first press may wait for that. */}
    <button className={'bell' + (locked ? ' cold' : '')} aria-label="Buzz" aria-disabled={locked} onContextMenu={e => e.preventDefault()}
      onPointerDown={e => { if (e.button || !press()) return; if (awake()) buzz(); else waiting.current = true; }}
      onClick={e => { if (waiting.current || (e.detail === 0 && press())) { waiting.current = false; buzz(); } }}>
      {hits > 0 && <span key={hits} className="ring" />}
      <svg key={'b' + hits} className={hits ? 'hit' : ''} viewBox="0 0 360 360" aria-hidden="true"><ellipse cx="184" cy="326" rx="168" ry="24" fill="#5c2f13" /><path d="M22 296h316v14a22 22 0 0 1-22 22H44a22 22 0 0 1-22-22z" fill="#1a1c1b" />
        <g className="knob"><rect x="164" y="66" width="32" height="46" fill="#c98a16" /><ellipse cx="180" cy="58" rx="46" ry="24" fill="#d6303a" /></g>
        <path d="M36 290C36 176 96 104 180 104s144 72 144 186z" fill="#f2b632" /><path d="M180 104c84 0 144 72 144 186h-58c0-104-24-172-86-186z" fill="#c98a16" /><path d="M70 262c4-62 32-104 74-122" fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" /><rect x="26" y="280" width="308" height="20" rx="10" fill="#f7cf73" /></svg>
      {locked && <span key={'t' + tries} className={'cool' + (tries ? ' no' : '')} aria-hidden="true"><b className="s">Too Many Buzzes!</b><span>Only {LIMIT} every {WINDOW / 1000} seconds</span><b className="s cd">{Math.ceil(left / 1000)}</b></span>}</button>
    <p className="sr" role="status">{locked ? `Too many buzzes. Only ${LIMIT} every ${WINDOW / 1000} seconds. Wait a moment.` : ''}</p>
    <div className="bzf"><button className="b wht" onClick={change}>Sound: {buzzer.sound}. Change It</button><p>Volume up, silent mode off</p></div>
  </main>;
}

function Noise({ buzzer, set, done, begin }: { buzzer: Saved; set: (b: Saved) => boolean; done: () => void; begin: () => void }) {
  const [rec, setRec] = useState<'' | 'asking' | 'on'>(''), [error, setError] = useState(''), stop = useRef<(() => void) | null>(null);
  const latest = useRef(buzzer);
  latest.current = buzzer;
  useEffect(() => { begin(); return () => stop.current?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (sound: string) => { set({ ...buzzer, sound }); void play(sound, buzzer.pitch, buzzer.recording); };
  const mic = async () => {
    if (rec === 'on') return stop.current?.();
    if (rec) return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return setError('This browser can\u2019t record. Pick a noise instead.');
    setRec('asking');
    try {
      await wake();
      stop.current = await record(src => {
        setRec(''); stop.current = null;
        if (!src) return setError('That didn\u2019t record. Try again.');
        const next = { ...latest.current, recording: src, sound: OWN };
        if (set(next)) void play(OWN, next.pitch, src);
      });
      setRec('on');
    } catch { setRec(''); setError('Buzzed needs the microphone for that. Allow it in your browser\u2019s settings for this site.'); }
  };
  return <main className="sn"><div className="col"><div className="bar tight"><h1 className="s g">Pick Your Noise</h1><Link className="b line" href="/">Home</Link></div>
    <div><label htmlFor="nm">Your name</label><input id="nm" className="f" value={buzzer.name} maxLength={16} autoComplete="given-name" onChange={e => set({ ...buzzer, name: e.target.value })} /></div>
    <div><label htmlFor="pi" className="ends"><span>Pitch</span><span>Low to high</span></label><input id="pi" type="range" min="0" max="10" value={buzzer.pitch} onChange={e => set({ ...buzzer, pitch: Number(e.target.value) })} onPointerUp={() => void play(buzzer.sound, latest.current.pitch, buzzer.recording)} /></div>
    {error && <p className="fixme" role="alert">{error}</p>}
    <div className="two"><button className="b line" onClick={() => void play(buzzer.sound, buzzer.pitch, buzzer.recording)}>Play It</button><button className="b red" onClick={() => { void wake(); done(); }}>I&rsquo;m Ready</button></div></div>
    <div className="sg">{SOUNDS.map(s => <button key={s} aria-pressed={buzzer.sound === s} onClick={() => pick(s)}>{s}</button>)}
      <button className={'rec' + (rec === 'on' ? ' live' : '')} aria-pressed={buzzer.sound === OWN} onClick={mic}>{rec === 'on' ? 'Tap to Stop' : rec ? 'Allow the Mic' : buzzer.recording ? 'Record Again' : 'Record Your Own'}</button>
      {buzzer.recording && <button className="mine" aria-pressed={buzzer.sound === OWN} onClick={() => pick(OWN)}>{OWN}</button>}</div></main>;
}
