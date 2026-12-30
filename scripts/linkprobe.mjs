/** Compare links built from PropLine's free book ids with The Odds API's own bet slip links. Prints links only, never keys or odds. */
const K = process.env.ODDS_API_KEY.trim(), P = process.env.PROPLINE_API_KEY.trim(), A = 'https://api.the-odds-api.com/v4', B = 'https://api.prop-line.com/v1', H = { headers: { 'X-API-Key': P } };
const say = (...x) => console.log('RESULT:', ...x.map((y) => String(y).replaceAll(K, 'KEY').replaceAll(P, 'KEY'))), J = async (u, h) => { const r = await fetch(u, h); return { b: await r.json().catch(() => null), left: r.headers.get('x-requests-remaining'), s: r.status }; };
const nm = (s) => String(s || '').toLowerCase().replace(/[^a-z ]/g, '').trim();
for (const [sp, mk] of [['basketball_nba', 'player_points'], ['icehockey_nhl', 'player_assists']]) {
  const ev = (await J(`${A}/sports/${sp}/events?apiKey=${K}`)).b.filter((e) => Date.parse(e.commence_time) > Date.now() + 36e5), sp2 = sp === 'icehockey_nhl' ? 'hockey_nhl' : sp;
  const bulk = await J(`${B}/sports/${sp2}/odds?markets=${mk},spreads&includeLinks=true&includeBookIds=true`, H), pl = Array.isArray(bulk.b) ? bulk.b : bulk.b?.events || bulk.b?.data || []; say(sp, 'bulk', bulk.s, pl.length);
  const e = ev.find((x) => pl.some((y) => nm(y.home_team) === nm(x.home_team))); if (!e) { say('no shared game'); continue; } const q = pl.find((y) => nm(y.home_team) === nm(e.home_team));
  const o = await J(`${A}/sports/${sp}/events/${e.id}/odds?apiKey=${K}&bookmakers=fanduel,draftkings,betmgm,betrivers&markets=${mk}&oddsFormat=american&includeLinks=true`); say(e.away_team, 'at', e.home_team, 'left', o.left);
  for (const b of o.b.bookmakers) { const pb = q.bookmakers.find((x) => x.key === b.key); let n = 0; say('--', b.key, 'propline event', pb?.link, pb?.book_event_id);
    for (const x of b.markets[0].outcomes) { const y = pb?.markets.filter((m) => m.key === mk).flatMap((m) => m.outcomes).find((z) => nm(z.description) === nm(x.description) && z.point === x.point && nm(z.name) === nm(x.name)); if (!y || n++ >= 3) continue; say(x.name, x.description, x.point, '| official', x.link, '| free id', y.book_outcome_id); } }
  const cov = {}; for (const g of pl) for (const b of g.bookmakers) if (['fanduel', 'draftkings', 'betmgm', 'betrivers'].includes(b.key)) for (const m of b.markets) for (const z of m.outcomes) { const c = (cov[b.key + ' ' + m.key] ??= [0, 0]); c[0]++; c[1] += !!z.book_outcome_id; } say('coverage', JSON.stringify(cov));
}
