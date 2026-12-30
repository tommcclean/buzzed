'use client';
import { useEffect, useRef, useState } from 'react';
import { COLOURS, SHAPES, SIZE, STICKERS, paint, type Sticker } from '../lib/effects.ts';
import { newId } from '../lib/quiz.ts';
import { Modal } from './ui.tsx';

/** Takes a picture with the camera in front of you. */
export function Camera({ taken, close, failed }: { taken: (src: string) => void; close: () => void; failed: () => void }) {
  const video = useRef<HTMLVideoElement>(null), [on, setOn] = useState(false), fail = useRef(failed);
  useEffect(() => {
    let stream: MediaStream | null = null, gone = false;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } } }).then(s => {
      if (gone) return s.getTracks().forEach(t => t.stop());
      stream = s; video.current!.srcObject = s; void video.current!.play().then(() => setOn(true), () => {});
    }, () => { if (!gone) fail.current(); });
    return () => { gone = true; stream?.getTracks().forEach(t => t.stop()); };
  }, []);
  const snap = () => {
    const v = video.current!, side = Math.min(v.videoWidth, v.videoHeight), c = document.createElement('canvas'), x = c.getContext('2d')!;
    c.width = c.height = SIZE;
    // Flipped, so it matches the mirror people see while posing.
    x.translate(SIZE, 0); x.scale(-1, 1); x.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    taken(c.toDataURL('image/jpeg', .92));
  };
  return <Modal title="Say Cheese" close={close}><div className="lens"><video ref={video} playsInline muted />{!on && <p>Allow the camera to start</p>}</div>
    <button className="b red" disabled={!on} onClick={snap}>Take the Photo</button></Modal>;
}

export function Studio({ src, save, close }: { src: string; save: (src: string) => void; close: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [shape, setShape] = useState<(typeof SHAPES)[number]>('Normal'), [colour, setColour] = useState<(typeof COLOURS)[number]>('Normal');
  const [stickers, setStickers] = useState<Sticker[]>([]), [chosen, setChosen] = useState<string>(), drag = useRef<{ dx: number; dy: number } | null>(null);
  useEffect(() => { const i = new Image(); i.onload = () => setPhoto(i); i.src = src; }, [src]);
  useEffect(() => { if (photo && canvas.current) paint(canvas.current, photo, shape, colour, stickers, chosen); }, [photo, shape, colour, stickers, chosen]);
  const pick = stickers.find(s => s.id === chosen), change = (over: Partial<Sticker>) => setStickers(all => all.map(s => (s.id === chosen ? { ...s, ...over } : s)));
  const at = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * SIZE, y: (e.clientY - r.top) / r.height * SIZE }; };
  const add = (what: string) => { const s = { id: newId(), what, x: SIZE / 2 + (stickers.length % 3 - 1) * 30, y: SIZE * .3 + (stickers.length % 4) * 30, size: 90, turn: 0 }; setStickers([...stickers, s].slice(-12)); setChosen(s.id); };
  const done = () => { if (photo) { paint(canvas.current!, photo, shape, colour, stickers); save(canvas.current!.toDataURL('image/jpeg', .85)); } };
  const chips = <T extends string>(label: string, all: readonly T[], value: T, set: (v: T) => void) => <div role="group" aria-label={label}><h3>{label}</h3><div className="chips">{all.map(x => <button key={x} className="b pick" aria-pressed={x === value} onClick={() => set(x)}>{x}</button>)}</div></div>;
  return <Modal title="Make It Silly" close={close} wide><div className="studio">
    <div><canvas ref={canvas} width={SIZE} height={SIZE} aria-label="Your photo. Drag a sticker to move it."
      onPointerDown={e => { const p = at(e), hit = [...stickers].reverse().find(s => Math.hypot(p.x - s.x, p.y - s.y) < s.size * .6); setChosen(hit?.id); if (hit) { drag.current = { dx: hit.x - p.x, dy: hit.y - p.y }; e.currentTarget.setPointerCapture(e.pointerId); } }}
      onPointerMove={e => { if (drag.current) { const p = at(e); change({ x: p.x + drag.current.dx, y: p.y + drag.current.dy }); } }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
      <div className="chips tools">{pick ? <><button className="b soft" onClick={() => change({ size: Math.max(36, pick.size * .8) })}>Smaller</button><button className="b soft" onClick={() => change({ size: Math.min(260, pick.size * 1.25) })}>Bigger</button><button className="b soft" onClick={() => change({ turn: pick.turn + .35 })}>Turn</button><button className="b soft del" onClick={() => { setStickers(stickers.filter(s => s !== pick)); setChosen(undefined); }}>Remove</button></> : <p className="hint">Add a sticker, then drag it into place.</p>}</div></div>
    <div className="stack">
      {chips('Shape', SHAPES, shape, setShape)}{chips('Colour', COLOURS, colour, setColour)}
      <div role="group" aria-label="Stickers"><h3>Stickers</h3><div className="chips emoji">{STICKERS.map(s => <button key={s} aria-label={`Add ${s}`} onClick={() => add(s)}>{s}</button>)}</div></div>
      <button className="b red" disabled={!photo} onClick={done}>Use This Photo</button></div></div></Modal>;
}
