// Runs after `next build`. Lists every file for offline use, and allows only the inline scripts Next put in each page.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const files = readdirSync('out', { recursive: true, withFileTypes: true }).filter(f => f.isFile())
  .map(f => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').replace(/^out\//, '')).sort();
const address = f => '/' + f.replace(/(^|\/)index\.html$/, '$1');

const skip = /^(_headers|sw\.js|social\.png|404|_not-found)|\.map$/;
const offline = files.filter(f => !skip.test(f)), sum = createHash('sha256');
for (const f of offline) sum.update(f).update(readFileSync('out/' + f));
writeFileSync('out/sw.js', readFileSync('scripts/sw.js', 'utf8')
  .replace('__CACHE__', 'buzzed-' + sum.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(offline.map(address))));

const policy = scripts => "default-src 'none'; script-src 'self'" + scripts + "; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; "
  + "media-src 'self' data: blob:; manifest-src 'self'; connect-src 'self' wss://buzzed.tommcclean.me; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const rules = [`/*
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Strict-Transport-Security: max-age=31536000
  Permissions-Policy: microphone=(self), camera=(self), geolocation=()`, `/_next/static/*
  Cache-Control: public, max-age=31536000, immutable`];
for (const f of files.filter(f => f.endsWith('.html') && !f.startsWith('_not-found') && !f.startsWith('404/'))) {
  const inline = [...readFileSync('out/' + f, 'utf8').matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(Boolean);
  const csp = policy([...new Set(inline)].map(s => ` 'sha256-${createHash('sha256').update(s).digest('base64')}'`).join(''));
  if (csp.length > 1900) throw new Error(`${f}: its security policy is too long for Cloudflare (${csp.length} characters)`);
  rules.push(`${f === '404.html' ? '/404' : address(f)}\n  Content-Security-Policy: ${csp}`);
}
writeFileSync('out/_headers', rules.join('\n\n') + '\n');
console.log(`Ready: ${offline.length} files saved for offline use`);
