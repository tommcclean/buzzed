'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { OWN, SOUNDS, play, record, wake } from '../lib/sounds.ts';
import { shrinkPhoto } from '../lib/hooks.ts';
import { useStored } from '../lib/store.ts';
import { Avatar, CRITTERS, Critter } from './Face.tsx';
import { Camera, Studio } from './Studio.tsx';

/** Your name, face and buzzer. Used everywhere somebody says who they are, and remembered in this browser. */
export function Profile({ title, note, button, done, extra }: { title: string; note?: string; button: string; done: () => void; extra?: ReactNode }) {
  const [me, set] = useStored('buzzer'), latest = useRef(me);
  const [rec, setRec] = useState<'' | 'asking' | 'on'>(''), [error, setError] = useState(''), stop = useRef<(() => void) | null>(null);
  const [camera, setCamera] = useState(false), [edit, setEdit] = useState<string | null>(null), [asked, setAsked] = useState(false), input = useRef<HTMLInputElement>(null);
  latest.current = me;
  useEffect(() => () => stop.current?.(), []);
  useEffect(() => { if (me.avatar === undefined) set({ ...latest.current, avatar: Math.floor(Math.random() * CRITTERS.length) }); }, [me.avatar]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (over: Partial<typeof me>) => set({ ...latest.current, ...over });
  const pick = (sound: string) => { put({ sound }); void play(sound, me.pitch, me.recording); };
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
        if (put({ recording: src, sound: OWN })) void play(OWN, latest.current.pitch, src);
      });
      setRec('on');
    } catch { setRec(''); setError('Buzzed needs the microphone for that. Allow it in your browser\u2019s settings for this site.'); }
  };
  const file = async (f?: File) => { if (f) try { setEdit(await shrinkPhoto(f)); } catch { setError('That photo couldn\u2019t be opened. Try a different one.'); } };
  const canSnap = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const go = () => { if (!me.name.trim()) { setAsked(true); input.current?.focus(); return; } void wake(); done(); };
  return <div className="pf"><form className="pfa" onSubmit={e => { e.preventDefault(); go(); }}>
    <div><h1 className="s">{title}</h1>{note && <p className="pfn">{note}</p>}</div>
    <div className="pfm"><Avatar player={me} /><div className="g"><label htmlFor="nm">Your name</label><input ref={input} id="nm" className="f" value={me.name} maxLength={16} autoComplete="given-name" aria-invalid={asked && !me.name.trim()} onChange={e => put({ name: e.target.value })} />
      {asked && !me.name.trim() && <p className="fixme" role="alert">Add your name first.</p>}</div></div>
    <div className="bar">{canSnap && <button type="button" className="b wht" onClick={() => setCamera(true)}>Take a Photo</button>}
      <label className="b line">{canSnap ? 'Upload' : 'Add a Photo'}<input type="file" accept="image/*" className="sr" onChange={e => { void file(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {me.photo && <><button type="button" className="b line" onClick={() => setEdit(me.photo!)}>Effects</button><button type="button" className="b line" onClick={() => put({ photo: undefined })}>Remove</button></>}</div>
    {error && <p className="fixme" role="alert">{error}</p>}
    <div><h2>Or be one of these</h2><div className="crits">{CRITTERS.map(([name], n) => <button type="button" key={name} aria-label={name} aria-pressed={!me.photo && me.avatar === n} onClick={() => put({ avatar: n, photo: undefined })}><Critter n={n} /></button>)}</div></div>
    <div className="bar pfgo">{extra}<button className="b red g">{button}</button></div></form>
    <section className="pfb"><h2>Your buzzer noise</h2><div className="sg">{SOUNDS.map(s => <button key={s} aria-pressed={me.sound === s} onClick={() => pick(s)}>{s}</button>)}
      <button className={'rec' + (rec === 'on' ? ' live' : '')} aria-pressed={me.sound === OWN} onClick={mic}>{rec === 'on' ? 'Tap to Stop' : rec ? 'Allow the Mic' : me.recording ? 'Record Again' : 'Record Your Own'}</button>
      {me.recording && <button className="mine" aria-pressed={me.sound === OWN} onClick={() => pick(OWN)}>{OWN}</button>}</div>
      <label htmlFor="pi" className="ends"><span>Low</span><span>Pitch</span><span>High</span></label><input id="pi" type="range" min="0" max="10" value={me.pitch} onChange={e => put({ pitch: Number(e.target.value) })} onPointerUp={() => void play(me.sound, latest.current.pitch, me.recording)} /></section>
    {camera && <Camera close={() => setCamera(false)} taken={src => { setCamera(false); setEdit(src); }} failed={() => { setCamera(false); setError('The camera didn\u2019t start. Allow it for this site, or upload a photo instead.'); }} />}
    {edit && <Studio src={edit} close={() => setEdit(null)} save={photo => { put({ photo }); setEdit(null); }} />}
  </div>;
}
