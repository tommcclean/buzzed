// Fun things to do to a photo. Everything happens on this device.
export const COLOURS = ['Normal', 'Mono', 'Old Film', 'Pop Art', 'Neon', 'Alien'] as const;
export const SHAPES = ['Normal', 'Big Nose', 'Pinch', 'Swirl', 'Mirror', 'Wobble'] as const;
export const STICKERS = ['\u{1F451}', '\u{1F3A9}', '\u{1F973}', '\u{1F60E}', '\u{1F978}', '\u{1F48B}', '\u{1F525}', '\u2B50', '\u{1F496}', '\u{1F389}', '\u{1F47B}', '\u{1F355}'];
export type Sticker = { id: string; what: string; x: number; y: number; size: number; turn: number };
export const SIZE = 320;

function bend(src: ImageData, shape: (typeof SHAPES)[number]): ImageData {
  if (shape === 'Normal') return src;
  const n = src.width, out = new ImageData(n, n), from = new Uint32Array(src.data.buffer), to = new Uint32Array(out.data.buffer), mid = n / 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let u = (x - mid) / mid, v = (y - mid) / mid;
    const r = Math.hypot(u, v);
    if (shape === 'Mirror') u = -Math.abs(u);
    else if (shape === 'Wobble') { u += .07 * Math.sin(v * 14); v += .04 * Math.sin(u * 12); }
    else if (r < 1) {
      if (shape === 'Swirl') { const a = 2.4 * (1 - r) ** 2, c = Math.cos(a), s = Math.sin(a); [u, v] = [u * c - v * s, u * s + v * c]; }
      else { const k = shape === 'Big Nose' ? r ** .9 * .45 + r * r * .55 : r ** .62; if (r) { u *= k / r; v *= k / r; } }
    }
    const a = Math.min(n - 1, Math.max(0, Math.round(u * mid + mid))), b = Math.min(n - 1, Math.max(0, Math.round(v * mid + mid)));
    to[y * n + x] = from[b * n + a];
  }
  return out;
}

const mix = (stops: number[][], t: number) => { const i = Math.min(stops.length - 2, Math.floor(t * (stops.length - 1))), f = t * (stops.length - 1) - i; return stops[i].map((c, k) => c + (stops[i + 1][k] - c) * f); };
const RAMPS: Partial<Record<(typeof COLOURS)[number], number[][]>> = {
  'Mono': [[8, 10, 9], [255, 255, 255]], 'Old Film': [[40, 22, 10], [190, 140, 88], [255, 240, 208]],
  'Neon': [[24, 8, 70], [214, 48, 150], [255, 214, 80], [255, 255, 240]], 'Alien': [[4, 32, 30], [40, 160, 90], [214, 255, 150]],
};
function tint(d: ImageData, colour: (typeof COLOURS)[number]) {
  const p = d.data, ramp = RAMPS[colour];
  if (!ramp && colour !== 'Pop Art') return;
  const pop = [[15, 61, 46], [214, 48, 58], [242, 182, 50], [255, 246, 220]];
  for (let i = 0; i < p.length; i += 4) {
    const l = Math.min(1, Math.max(0, ((p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255 - .5) * 1.15 + .5));
    const c = ramp ? mix(ramp, l) : pop[Math.min(3, Math.floor(l * 4))];
    p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2];
  }
}

/** Draws a finished picture: shape, then colour, then stickers. */
export function paint(canvas: HTMLCanvasElement, photo: CanvasImageSource, shape: (typeof SHAPES)[number], colour: (typeof COLOURS)[number], stickers: Sticker[], chosen?: string) {
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(photo, 0, 0, SIZE, SIZE);
  if (shape !== 'Normal' || colour !== 'Normal') { const d = bend(c.getImageData(0, 0, SIZE, SIZE), shape); tint(d, colour); c.putImageData(d, 0, 0); }
  for (const s of stickers) {
    c.save(); c.translate(s.x, s.y); c.rotate(s.turn);
    c.font = `${s.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000';
    c.fillText(s.what, 0, s.size * .06);
    if (s.id === chosen) { c.setLineDash([7, 5]); c.lineWidth = 3; c.strokeStyle = '#fff'; c.beginPath(); c.arc(0, 0, s.size * .68, 0, 7); c.stroke(); }
    c.restore();
  }
}
