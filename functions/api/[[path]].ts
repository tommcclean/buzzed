// The website's only server code: passes /api on to the buzzed-api Worker (api/), which is private.
export const onRequest: PagesFunction<{ API?: Fetcher }> = ({ request, env }) =>
  env.API?.fetch(request) ?? Response.json({ error: 'Online games aren\u2019t set up yet.' }, { status: 503 });
