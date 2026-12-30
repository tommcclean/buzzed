export type Env = {
  ROOMS: DurableObjectNamespace<import('./room.ts').Room>; DB: D1Database; PHOTOS: R2Bucket; AI?: Ai; SLOW?: RateLimit; FAST?: RateLimit;
};
export class Refuse extends Error { constructor(readonly status: number, message: string) { super(message); } }

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

/** Reads a body without trusting how long it says it is. */
export async function body(req: Request, most: number): Promise<Uint8Array> {
  if (Number(req.headers.get('Content-Length') ?? 0) > most) throw new Refuse(413, 'That\u2019s too big.');
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of req.body ?? []) {
    size += part.length;
    if (size > most) throw new Refuse(413, 'That\u2019s too big.');
    parts.push(part);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}
export async function bodyJson(req: Request, most: number): Promise<any> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) throw new Refuse(415, 'That isn\u2019t JSON.');
  try { return JSON.parse(new TextDecoder().decode(await body(req, most))); } catch (e) { if (e instanceof Refuse) throw e; throw new Refuse(400, 'That isn\u2019t JSON.'); }
}

export const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
export const random = (bytes: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
