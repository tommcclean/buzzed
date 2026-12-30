'use client';
import { useEffect, useLayoutEffect, useRef, useState, type DependencyList, type RefObject } from 'react';

/** Stops the screen sleeping while `on`. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null, gone = false;
    const ask = () => {
      if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(l => { if (gone) l.release(); else lock = l; }, () => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => {}); };
  }, [on]);
}

/** Counts whole seconds down while `on`, then calls `done`. Starts again whenever `key` changes. */
export function useCountdown(on: boolean, from: number, key: unknown, done: () => void, each?: (left: number) => void): number {
  const [left, setLeft] = useState(from), latest = useRef({ done, each });
  latest.current = { done, each };
  useEffect(() => {
    if (!on || !from) return;
    let n = from;
    const t = setInterval(() => {
      n--;
      if (n > 0) { setLeft(n); latest.current.each?.(n); } else { clearInterval(t); latest.current.done(); }
    }, 1000);
    return () => { clearInterval(t); setLeft(from); };
  }, [on, from, key]);
  return left;
}

// Uses layout positions, which ignore transforms. Anything flying in would otherwise look like it doesn't fit.
function fits(box: HTMLElement): boolean {
  const pad = getComputedStyle(box), right = box.clientWidth - parseFloat(pad.paddingRight), bottom = box.clientHeight - parseFloat(pad.paddingBottom);
  for (const el of box.querySelectorAll<HTMLElement>('*')) {
    if (!(el instanceof HTMLElement) || el.closest('.confetti')) continue;
    let x = el.offsetWidth, y = el.offsetHeight;
    for (let at: HTMLElement | null = el; at && at !== box; at = at.offsetParent as HTMLElement | null) { x += at.offsetLeft; y += at.offsetTop; }
    if (x > right + 2.5 || y > bottom + 2.5) return false;
  }
  return true;
}

/** Shrinks the text inside a box, through --fit, until everything fits. */
export function useFit<T extends HTMLElement>(deps: DependencyList): RefObject<T | null> {
  const ref = useRef<T>(null);
  const [, again] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = 0, height = 0;
    const fit = () => {
      width = el.clientWidth; height = el.clientHeight;
      for (let f = 1; f >= .4; f -= .04) {
        el.style.setProperty('--fit', String(f));
        if (fits(el)) break;
      }
    };
    fit();
    const watch = new ResizeObserver(() => { if (el.clientWidth !== width || el.clientHeight !== height) fit(); });
    watch.observe(el);
    return () => watch.disconnect();
  });
  useEffect(() => { document.fonts?.ready.then(() => again(1)); }, []);
  void deps;
  return ref;
}

/** A square photo, small enough to keep in the browser. */
export async function shrinkPhoto(file: File, size = 320): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas');
    c.width = c.height = size;
    // Faces sit above the middle of a portrait photo, so crop a little high.
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) * .35, side, side, 0, 0, size, size);
    return c.toDataURL('image/jpeg', .82);
  } finally { URL.revokeObjectURL(url); }
}

export function download(name: string, text: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const fileName = (title: string) => (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'quiz') + '.csv';
