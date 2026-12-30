// Creates the database and photo store if they are missing, deploys the buzzed-api Worker, and connects the site to it. Safe to run every time.
// If it can't, the site is deployed without online games rather than not at all.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env, SITE = 'https://buzzed.tommcclean.me';
const base = `${process.env.CLOUDFLARE_API_BASE_URL ?? 'https://api.cloudflare.com/client/v4'}/accounts/${account}`;

async function api(what, path, body) {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d.result;
  if (r.status === 404 && !body) return null;
  throw new Error(`${what}: ${(d.errors ?? []).map(e => `${e.message} [${e.code}]`).join(', ') || r.statusText}`);
}
const connect = () => {
  const site = readFileSync('wrangler.jsonc', 'utf8');
  if (!site.includes('"services"')) writeFileSync('wrangler.jsonc', site.replace(/\s*}\s*$/, ',\n  "services": [{ "binding": "API", "service": "buzzed-api" }]\n}\n'));
};

try {
  const found = await api('D1', '/d1/database?name=buzzed&per_page=100');
  const db = found?.find(d => d.name === 'buzzed') ?? await api('D1', '/d1/database', { name: 'buzzed', primary_location_hint: 'weur' });
  await api('R2', '/r2/buckets/buzzed-photos') ?? await api('R2', '/r2/buckets', { name: 'buzzed-photos', locationHint: 'weur' });
  writeFileSync('api/wrangler.deploy.jsonc', readFileSync('api/wrangler.jsonc', 'utf8').replace('00000000-0000-0000-0000-000000000000', db.uuid));
  const wrangler = (...a) => execFileSync('npx', ['wrangler', ...a, '-c', 'api/wrangler.deploy.jsonc'], { stdio: 'inherit' });
  wrangler('d1', 'migrations', 'apply', 'buzzed', '--remote');
  wrangler('deploy');
  connect();
  console.log('::notice::Online games are deployed');
} catch (e) {
  // An earlier version may still be running. Leave the site connected to it.
  const running = await fetch(SITE + '/api/me').then(r => r.ok && r.headers.get('Content-Type')?.includes('json'), () => false);
  if (running) connect();
  console.log(`::warning::Online games were not ${running ? 'updated' : 'deployed'}. ${e.message}. The token needs Workers Scripts, D1 and Workers R2 Storage (all Edit), and R2 has to be turned on in the dashboard.`);
  process.exitCode = 1;
}
