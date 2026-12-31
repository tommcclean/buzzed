'use client';
import { onWake, running } from './sounds.ts';

// Background music. Every tune is played live from the notes below, so there is nothing to download and it works offline.

type Air = 'woods' | 'sea' | 'crowd' | 'stars';
type Tune = {
  /** Words in a category's name that suit it. */ suits: RegExp; bpm: number; /** MIDI note the scale starts on. */ root: number; scale: readonly number[];
  /** One chord a bar, as steps of the scale. */ chords: readonly number[];
  /** One bar of 16 steps each. x is a hit. In the bass, r is the root, f the fifth and o the octave. */ kick?: string; snare?: string; hat?: string; bells?: string; bass?: string; keys?: string;
  /** Steps of the scale in hex, - holds and . rests. One bar each, going round. */ lead: readonly string[];
  wave?: { lead?: OscillatorType; keys?: OscillatorType; bass?: OscillatorType }; /** Long, soft chords. */ pad?: boolean; swing?: number; air?: Air;
};
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10];

// The first tune that suits a category wins, so the more particular ones come first.
export const TUNES = {
  'Sleigh Bells': { suits: /christmas|xmas|festive|winter|santa|snow/i, bpm: 116, root: 60, scale: MAJOR, chords: [0, 5, 3, 4], kick: 'x.......x.......', bells: 'x.x.x.x.x.x.x.x.', bass: 'r...f...r...f...', keys: '....x.......x...', lead: ['4-4-4---4-4-4---', '5-7-5-4-2-------', '3-3-5-3-2-2-4---', '1-1-2-1-4---....'] },
  Spooky: { suits: /halloween|spook|horror|ghost|myster|crime|murder|detective|guess/i, bpm: 104, root: 57, scale: MINOR, chords: [0, 0, 5, 4], kick: 'x.......x.......', hat: '....x.......x..x', bass: 'r.r...f.r.r...f.', keys: '..x.......x.....', lead: ['0.2.4...3.2.....', '0.2.4.7.6.4.....', '5.4.2...0.......', '1.4.6.8.7...4...'], wave: { lead: 'triangle', bass: 'triangle' }, swing: .3 },
  Seaside: { suits: /\bsea|beach|coast|ocean|holiday|island|summer|fish|sail|pirate/i, bpm: 96, root: 60, scale: MAJOR, chords: [0, 3, 0, 4], bass: 'r.....f.r.......', keys: '..x...x...x...x.', lead: ['4---2---4-5-4---', '7---5---4-------', '2---4---5-4-2---', '1-------........'], wave: { lead: 'sine' }, air: 'sea', swing: .15 },
  Woodland: { suits: /nature|animal|wildlife|garden|bird|plant|countryside|forest|\bpets?\b|\bdogs?\b|\bcats?\b/i, bpm: 76, root: 62, scale: MAJOR, chords: [0, 5, 3, 4], lead: ['4-------2-------', '5-----4-2-------', '7-------5-4-----', '4-------........'], pad: true, wave: { lead: 'sine' }, air: 'woods' },
  Space: { suits: /space|planet|astro|scien|universe|star wars|star trek/i, bpm: 84, root: 57, scale: DORIAN, chords: [0, 3, 0, 6], kick: 'x.........x.....', bass: 'r.......f.......', lead: ['0.4.7.9.7.4.7.b.', '0.3.7.a.7.3.7.5.', '0.4.7.9.7.4.7.b.', '1.3.6.8.6.3.6.8.'], pad: true, wave: { lead: 'sine' }, air: 'stars' },
  Stadium: { suits: /sport|football|soccer|olympic|rugby|cricket|tennis|athlet|racing|golf|premier league/i, bpm: 122, root: 57, scale: MINOR, chords: [0, 5, 2, 6], kick: 'x...x...x...x...', snare: '....x..x....x.xx', hat: '..x...x...x...x.', bass: 'r.r.r.r.r.r.r.r.', keys: 'x.....x...x.....', lead: ['7---7-9-b---9---', '9---9-7-5-------', '4---4-6-9---7---', '8-------6-------'], wave: { keys: 'sawtooth', lead: 'square' }, air: 'crowd' },
  'Royal March': { suits: /royal|king|queen|palace|prince|castle|histor|monarch/i, bpm: 108, root: 60, scale: MAJOR, chords: [0, 3, 4, 0], kick: 'x.......x.......', snare: '....x.xx....x.x.', bass: 'r...f...r...f...', keys: '....x.......x...', lead: ['0--04---7---4---', '5--57---a---7---', '8--88---6-5-4-1-', '7-------7-4-0---'], wave: { lead: 'sawtooth' } },
  'Big Screen': { suits: /film|movie|cinema|hollywood|oscar|bond/i, bpm: 92, root: 57, scale: MINOR, chords: [0, 5, 2, 6], kick: 'x.....x.x.......', snare: '............x...', bass: 'r.rrr.rrr.rrr.rr', lead: ['4-------7---4---', '5-------9---7---', '6---4---2---4---', '6-------8-------'], pad: true, wave: { lead: 'sawtooth', bass: 'triangle' } },
  'Game Show': { suits: /telly|\btv\b|televis|soap|celeb|famous|strictly|reality/i, bpm: 128, root: 60, scale: MAJOR, chords: [0, 5, 1, 4], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'r..r..f.r..r..o.', keys: '..x..x....x..x..', lead: ['4.4.7...4.2.0...', '5.5.7...5.4.2...', '3.3.5...3.1.3...', '4.4.6...8...6...'], swing: .15 },
  'Barn Dance': { suits: /\bcountry\b|west\b|farm|somerset|devon|cornwall|rural|folk/i, bpm: 120, root: 62, scale: MAJOR, chords: [0, 3, 0, 4], kick: 'x...x...x...x...', snare: '..x...x...x...x.', bass: 'r...f...r...f...', keys: '..x...x...x...x.', lead: ['7.6.7.4.2.4.7.4.', '5.7.9.7.5.3.5.7.', '7.6.7.4.2.1.0.2.', '1.2.3.4.6.8.7...'], wave: { lead: 'triangle' } },
  Newsroom: { suits: /news|politic|headline|current affairs|money|business/i, bpm: 118, root: 57, scale: MINOR, chords: [0, 0, 5, 6], kick: 'x...x...x...x...', hat: 'x.xxx.xxx.xxx.xx', bass: 'r.r.r.r.r.r.o.o.', keys: 'x..x..x.........', lead: ['7...7...7.4.7...', '9...9...7.......', '7...7...5.4.5...', '6...8...6.......'], wave: { lead: 'square' } },
  Globetrotter: { suits: /world|geograph|travel|countr|capital|europe|place|flags|landmark/i, bpm: 104, root: 57, scale: DORIAN, chords: [0, 3, 0, 6], kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'r..r..f.r..r..f.', keys: '..x...x...x...x.', lead: ['4.4.5.4.2...0...', '3.3.5.7.5...3...', '4.4.5.4.2.0.2...', '1...3...6...1...'], wave: { lead: 'triangle' } },
  Arcade: { suits: /game|tech|computer|internet|gadget|robot|maths|number/i, bpm: 138, root: 60, scale: MAJOR, chords: [0, 4, 5, 3], kick: 'x...x...x...x...', snare: '....x.......x...', bass: 'r.o.r.o.r.o.r.o.', lead: ['0.2.4.7.4.2.4...', '4.6.8.b.8.6.8...', '5.7.9.c.9.7.9...', '3.5.7.a.7.5.4.2.'], wave: { lead: 'square', bass: 'square' } },
  Disco: { suits: /music|song|\bpop\b|disco|\bhits?\b|band|eighties|nineties|noughties|\d0s|rock|sing|party|dance/i, bpm: 118, root: 57, scale: DORIAN, chords: [0, 3, 0, 4], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'r.o.r.o.r.o.r.o.', keys: '...x..x....x..x.', lead: ['7...7.6.4...2...', '5...5.4.3.......', '7...7.6.4...2.4.', '6...4...1.......'], wave: { bass: 'sawtooth', keys: 'sawtooth' } },
  Cafe: { suits: /food|drink|kitchen|cook|bak|eat|wine|beer|book|literat|art\b|word|language/i, bpm: 112, root: 60, scale: MAJOR, chords: [0, 5, 1, 4], kick: 'x.....x.x.....x.', snare: '...x..x....x....', hat: 'x.x.x.x.x.x.x.x.', bass: 'r.....f.f.....r.', keys: 'x..x..x...x.x...', lead: ['4-----5-4---2---', '2-----4-0-------', '1---3---5---7-5-', '6---4-----------'], wave: { lead: 'sine' } },
} satisfies Record<string, Tune>;
export type TuneName = keyof typeof TUNES;
export const NAMES = (Object.keys(TUNES) as TuneName[]).sort();
/** For categories that suit nothing in particular. */
const ANY: TuneName[] = ['Game Show', 'Cafe', 'Disco', 'Arcade', 'Globetrotter'];
export const MATCH = 'match';
export const isTune = (x: unknown): x is TuneName => typeof x === 'string' && Object.hasOwn(TUNES, x);

/** The tune that suits a category. The same name always gets the same one. */
export function tuneFor(category: string): TuneName {
  return (Object.keys(TUNES) as TuneName[]).find(n => TUNES[n].suits.test(category)) ?? ANY[[...category].reduce((n, x) => (n * 31 + x.codePointAt(0)!) % 9973, 7) % ANY.length];
}

/** What the host chose. `picks` holds the tunes set for one category while playing. */
export type Music = { on: boolean; /** 0 to 10. */ volume: number; all: string; picks: Record<string, string> };
export const MUSIC: Music = { on: true, volume: 5, all: MATCH, picks: {} };
export const chosen = (m: Music, category: string) => { const x = m.picks[category] ?? m.all; return isTune(x) ? x : MATCH; };
export const playing = (m: Music, category: string): TuneName => { const x = chosen(m, category); return x === MATCH ? tuneFor(category) : x; };

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const step = (t: Tune, n: number) => t.root + t.scale[n % 7] + 12 * Math.floor(n / 7);
const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(c: BaseAudioContext) {
  let b = noises.get(c);
  if (!b) { b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noises.set(c, b); }
  return b;
}

type Shape = { wave?: OscillatorType; to?: number; attack?: number; cut?: number };
function note(c: BaseAudioContext, out: AudioNode, at: number, freq: number, length: number, volume: number, { wave = 'triangle', to, attack = .008, cut }: Shape = {}) {
  const o = new OscillatorNode(c, { type: wave, frequency: freq }), g = new GainNode(c, { gain: 0 }), end = at + Math.max(length, attack * 2);
  if (to) { o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(to, end); }
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(volume, at + attack); g.gain.exponentialRampToValueAtTime(.0001, end);
  if (cut) o.connect(new BiquadFilterNode(c, { type: 'lowpass', frequency: cut })).connect(g); else o.connect(g);
  g.connect(out); o.start(at); o.stop(end + .02);
}
function hiss(c: BaseAudioContext, out: AudioNode, at: number, length: number, volume: number, type: BiquadFilterType, frequency: number, attack = .002) {
  const s = new AudioBufferSourceNode(c, { buffer: noise(c), loop: true }), g = new GainNode(c, { gain: 0 });
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(volume, at + attack); g.gain.exponentialRampToValueAtTime(.0001, at + length);
  s.connect(new BiquadFilterNode(c, { type, frequency, Q: .7 })).connect(g).connect(out); s.start(at, Math.random()); s.stop(at + length + .02);
}

const between = (a: number, b: number) => a + Math.random() * (b - a);
function air(kind: Air, c: BaseAudioContext, out: AudioNode, at: number, length: number, n: number) {
  if (kind === 'woods') {
    hiss(c, out, at, length * 1.4, .05, 'lowpass', 500, length * .6); // breeze
    hiss(c, out, at, length * 1.2, .02, 'bandpass', 2400, length * .3); // a stream
    for (let i = 0; i < 2; i++) { // birds, each with its own little phrase
      let t = at + between(0, length * .7); const high = between(2300, 4200), many = 2 + Math.floor(Math.random() * 4), up = Math.random() < .5;
      for (let k = 0; k < many; k++) { note(c, out, t, high, .08, .06, { wave: 'sine', to: high * (up ? 1.25 : .8) }); t += between(.09, .16); }
    }
    if (n % 4 === 2) { note(c, out, at + .2, 659, .22, .06, { wave: 'sine' }); note(c, out, at + .6, 523, .4, .06, { wave: 'sine' }); } // a cuckoo
  } else if (kind === 'sea') {
    hiss(c, out, at, length * 1.5, n % 2 ? .06 : .16, 'lowpass', 900, length * .7);
    if (n % 3 === 1) { let t = at + between(0, length * .4); for (let k = 0; k < 3; k++) { note(c, out, t, 1150, .28, .035, { to: 780, cut: 2500 }); t += .34; } } // a gull
  } else if (kind === 'crowd') hiss(c, out, at, length * 1.5, n % 4 === 3 ? .09 : .045, 'bandpass', 900, length * .7);
  else for (let i = 0; i < 2; i++) note(c, out, at + between(0, length), between(1400, 3200), .5, .025, { wave: 'sine' });
}

/** Plays one bar and says how long it lasts. */
export function bar(c: BaseAudioContext, out: AudioNode, name: TuneName, n: number, at: number): number {
  const t: Tune = TUNES[name], beat = 15 / t.bpm, length = beat * 16, chord = t.chords[n % t.chords.length], w = t.wave ?? {};
  const when = (i: number) => at + (i + (i % 4 === 2 ? (t.swing ?? 0) : 0)) * beat, hits = (p: string | undefined, f: (at: number, x: string) => void) => p && [...p].forEach((x, i) => { if (x !== '.') f(when(i), x); });
  hits(t.kick, s => note(c, out, s, 130, .16, .55, { wave: 'sine', to: 42, attack: .003 }));
  hits(t.snare, s => hiss(c, out, s, .13, .22, 'bandpass', 1900));
  hits(t.hat, s => hiss(c, out, s, .045, .09, 'highpass', 7500));
  hits(t.bells, s => { hiss(c, out, s, .1, .07, 'highpass', 8500); note(c, out, s, 5200, .07, .018, { wave: 'sine' }); });
  const low = step(t, chord) - 24;
  hits(t.bass, (s, x) => note(c, out, s, hz(low + (x === 'f' ? 7 : x === 'o' ? 12 : 0)), beat * 1.8, .32, { wave: w.bass ?? 'triangle', cut: 700 }));
  const triad = [0, 2, 4].map(k => step(t, chord + k));
  hits(t.keys, s => triad.forEach(m => note(c, out, s, hz(m), beat * 1.6, .07, { wave: w.keys, cut: 2200 })));
  if (t.pad) triad.forEach(m => note(c, out, at, hz(m - 12), length * 1.3, .08, { attack: length * .4, cut: 1200 }));
  // Tunes sit out every other time round, so they don't get tiring.
  if (Math.floor(n / t.lead.length) % 3 !== 2) { const l = t.lead[n % t.lead.length]; [...l].forEach((x, i) => { if (x === '.' || x === '-') return; let held = 1; while (l[i + held] === '-') held++; note(c, out, when(i), hz(step(t, parseInt(x, 16))), beat * Math.max(1.6, held), w.lead === 'square' || w.lead === 'sawtooth' ? .07 : .14, { wave: w.lead, attack: .012, cut: 2600 }); }); }
  if (t.air) air(t.air, c, out, at, length, n);
  return length;
}

let want: { name: TuneName; level: number } | null = null, now: { name: TuneName; gain: GainNode; next: number; n: number } | null = null, clock: ReturnType<typeof setInterval> | undefined;
/** How loud each step of the slider is. The top is still under the buzzers. */
const loud = (volume: number) => (volume / 10) ** 1.6 * .9;

function fade(g: GainNode, c: BaseAudioContext, to: number, over: number) { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(to, c.currentTime, over / 3); }
function follow() {
  const c = running();
  if (!c) return;
  if (now && now.name !== want?.name) { const { gain } = now; fade(gain, c, 0, .7); setTimeout(() => gain.disconnect(), 1500); now = null; }
  if (!want) { clearInterval(clock); clock = undefined; return; }
  if (!now) { const gain = new GainNode(c, { gain: 0 }); gain.connect(c.destination); now = { name: want.name, gain, next: c.currentTime + .12, n: 0 }; }
  fade(now.gain, c, want.level, .5);
  fill(); clock ??= setInterval(fill, 250);
}
// Keeps a couple of seconds ready, because browsers slow timers down in the background.
function fill() {
  const c = running();
  if (!c || !now) return;
  if (now.next < c.currentTime) now.next = c.currentTime + .05;
  while (now.next < c.currentTime + 2) now.next += bar(c, now.gain, now.name, now.n++, now.next);
}
onWake(follow);

/** Changes what is playing. Starts by itself once the browser allows sound. */
export function music(name: TuneName | null, volume = 5, soft = false) {
  want = name && volume > 0 ? { name, level: loud(volume) * (soft ? .3 : 1) } : null;
  follow();
}
