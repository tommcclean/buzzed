// Sets up the Cloudflare Pages project around a deploy. Safe to run every time.
//   node scripts/pages.mjs create   makes the project if it is missing
//   node scripts/pages.mjs keep     adds the live version's styles and scripts to the build, for pages opened just before the update
//   node scripts/pages.mjs attach   adds the custom domain if it is missing, and says which DNS record it needs
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const PROJECT = 'buzzed-tommcclean', DOMAIN = 'buzzed.tommcclean.me';
const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, GITHUB_STEP_SUMMARY: summary } = process.env;
const base = `${process.env.CLOUDFLARE_API_BASE_URL ?? 'https://api.cloudflare.com/client/v4'}/accounts/${account}/pages/projects`;

async function api(path, body) {
  const r = await fetch(base + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d.result;
  if (r.status === 404 && !body) return null;
  const why = (d.errors ?? []).map(e => `${e.message} [${e.code}]`).join(', ') || r.statusText;
  const hint = r.status === 401 || r.status === 403 ? ' The token needs the Account, Cloudflare Pages, Edit permission.' : '';
  console.error(`::error::Cloudflare refused (${r.status}): ${why}.${hint}`);
  process.exit(1);
}

if (process.argv[2] === 'create') {
  if (!await api(`/${PROJECT}`)) { await api('', { name: PROJECT, production_branch: 'main' }); console.log(`Created the Pages project ${PROJECT}`); }
} else if (process.argv[2] === 'keep') {
  // Best effort: a first deploy has nothing to keep, and a failure here should never stop an update.
  try {
    const site = `https://${PROJECT}.pages.dev`, sw = await (await fetch(site + '/sw.js')).text();
    const files = JSON.parse(sw.match(/const FILES = (\[.*?\]);/)[1]).filter(f => /^\/_next\/static\/[\w./~-]+$/.test(f) && !f.includes('..') && !existsSync('out' + f));
    for (const f of files) {
      const r = await fetch(site + f);
      if (!r.ok) continue;
      mkdirSync(dirname('out' + f), { recursive: true }); writeFileSync('out' + f, Buffer.from(await r.arrayBuffer()));
    }
    console.log(`Kept ${files.length} files from the live version`);
  } catch (e) { console.log(`::warning::Couldn't keep the live version's files: ${e.message}`); }
} else if (process.argv[2] === 'attach') {
  const domain = await api(`/${PROJECT}/domains/${DOMAIN}`) ?? await api(`/${PROJECT}/domains`, { name: DOMAIN });
  const { subdomain } = await api(`/${PROJECT}`);
  const text = domain.status === 'active' ? `Live at https://${DOMAIN}`
    : `${DOMAIN} is attached and its status is ${domain.status}. It needs this DNS record: CNAME, host buzzed, value ${subdomain}`;
  console.log(`::notice::${text}`);
  if (summary) appendFileSync(summary, text + '\n');
} else { console.error('Use create, keep or attach'); process.exit(1); }
