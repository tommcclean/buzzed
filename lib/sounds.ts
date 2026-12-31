'use client';

export const SOUNDS = ['Honk', 'Penguin', 'Duck', 'Air Horn', 'Bell', 'Party Blower', 'Raspberry', 'Fanfare'] as const;
export const OWN = 'My Recording';

let ctx: AudioContext | null = null, out: AudioNode | null = null;
let own: { src: string; buffer: AudioBuffer } | null = null;

/** Call from a tap: phones only allow sound after one. */
export async function wake(): Promise<AudioContext> {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    const squash = ctx.createDynamicsCompressor(), gain = ctx.createGain();
    squash.threshold.value = -18; squash.ratio.value = 8; gain.gain.value = 1.8;
    squash.connect(gain).connect(ctx.destination);
    out = squash;
  }
  forSpeaker();
  if (ctx.state !== 'running') await ctx.resume().catch(() => {});
  if (awake()) woken.forEach(f => f());
  return ctx;
}
const woken = new Set<() => void>();
/** Runs each time sound is allowed. */
export const onWake = (f: () => void) => { woken.add(f); };
/** The sound output, once it is allowed. */
export const running = () => (ctx?.state === 'running' ? ctx : null);
export const awake = () => ctx?.state === 'running';

// On iPhones this plays through the silent switch, like a video would. Older phones ignore it.
function forSpeaker() {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) try { session.type = 'playback'; } catch { /* not supported */ }
}

type Note = [at: number, hz: number, length: number, wave: OscillatorType, volume: number, slideTo?: number];
const NOTES: Record<string, Note[]> = {
  Honk: [[0, 311, .22, 'sawtooth', .5], [0, 392, .22, 'sawtooth', .4], [.28, 311, .4, 'sawtooth', .5], [.28, 392, .4, 'sawtooth', .4]],
  Penguin: [[0, 520, .16, 'square', .35, 640], [.2, 640, .42, 'square', .35, 430]],
  Duck: [[0, 420, .14, 'sawtooth', .5, 240], [.2, 420, .14, 'sawtooth', .5, 240], [.4, 400, .2, 'sawtooth', .5, 200]],
  'Air Horn': [[0, 466, .9, 'sawtooth', .3], [0, 587, .9, 'sawtooth', .3], [0, 698, .9, 'sawtooth', .3]],
  Bell: [[0, 1568, 1, 'sine', .7], [0, 2350, .6, 'sine', .3], [0, 4180, .25, 'sine', .15]],
  'Party Blower': [[0, 300, .5, 'sawtooth', .45, 760], [.5, 760, .25, 'sawtooth', .4, 320]],
  Raspberry: Array.from({ length: 14 }, (_, i): Note => [i * .045, 95 - i * 2, .035, 'sawtooth', .8]),
  Fanfare: [[0, 523, .11, 'square', .3], [.14, 523, .11, 'square', .3], [.28, 523, .11, 'square', .3], [.42, 698, .5, 'square', .3]],
  right: [[0, 659, .12, 'triangle', .5], [.12, 784, .12, 'triangle', .5], [.24, 1047, .4, 'triangle', .5]],
  wrong: [[0, 196, .2, 'square', .25, 170], [.22, 147, .4, 'square', .25, 110]],
  tick: [[0, 1200, .04, 'square', .12]],
};

/** Plays straight away. Pitch runs from 0 to 10, with 5 as normal. */
export async function play(name: string, pitch = 5, recording?: string) {
  const c = ctx?.state === 'running' ? ctx : await wake();
  if (!out) return;
  const speed = 2 ** ((pitch - 5) / 6);
  if (name === OWN) {
    if (!recording) return;
    const buffer = await decode(c, recording);
    if (!buffer) return;
    const node = new AudioBufferSourceNode(c, { buffer, playbackRate: speed });
    node.connect(out); node.start();
    return;
  }
  const t = c.currentTime;
  for (const [at, hz, length, wave, volume, slide] of NOTES[name] ?? []) {
    const o = new OscillatorNode(c, { type: wave, frequency: hz * speed }), g = new GainNode(c, { gain: 0 }), s = t + at;
    if (slide) { o.frequency.setValueAtTime(hz * speed, s); o.frequency.exponentialRampToValueAtTime(slide * speed, s + length); }
    g.gain.setValueAtTime(.0001, s);
    g.gain.exponentialRampToValueAtTime(volume, s + .008);
    if (name !== 'Bell') g.gain.setValueAtTime(volume, s + length * .7);
    g.gain.exponentialRampToValueAtTime(.0001, s + length);
    o.connect(g).connect(out); o.start(s); o.stop(s + length + .02);
  }
}

/** Gets a recording ready, so the first buzz isn't late. */
export async function decode(c: AudioContext, src: string): Promise<AudioBuffer | null> {
  if (own?.src === src) return own.buffer;
  try {
    const bytes = Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), x => x.charCodeAt(0));
    own = { src, buffer: trim(c, await c.decodeAudioData(bytes.buffer)) };
    return own.buffer;
  } catch { return null; }
}

// Cuts the silence before the noise and brings quiet recordings up to full volume.
function trim(c: AudioContext, b: AudioBuffer): AudioBuffer {
  const d = b.getChannelData(0);
  let peak = 0;
  for (const x of d) peak = Math.max(peak, Math.abs(x));
  if (peak < .005) return b;
  let from = d.findIndex(x => Math.abs(x) > peak * .12);
  from = Math.max(0, from - Math.round(b.sampleRate * .01));
  const cut = c.createBuffer(1, d.length - from, b.sampleRate), to = cut.getChannelData(0);
  for (let i = from; i < d.length; i++) to[i - from] = d[i] * (.95 / peak);
  return cut;
}

export const LONGEST = 3;
/** Records from the microphone. Returns a way to stop; `done` gets the sound as a data URL. */
export async function record(done: (src: string | null) => void): Promise<() => void> {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) try { session.type = 'play-and-record'; } catch { /* not supported */ }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  const r = new MediaRecorder(stream, { audioBitsPerSecond: 64000 }), parts: Blob[] = [];
  const stop = () => { if (r.state !== 'inactive') r.stop(); };
  const timer = setTimeout(stop, LONGEST * 1000);
  r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  r.onstop = () => {
    clearTimeout(timer);
    stream.getTracks().forEach(t => t.stop());
    forSpeaker();
    const f = new FileReader();
    f.onload = () => done(parts.length ? String(f.result) : null);
    f.onerror = () => done(null);
    f.readAsDataURL(new Blob(parts, { type: r.mimeType }));
  };
  r.start();
  return stop;
}
