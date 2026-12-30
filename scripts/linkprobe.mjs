/** One small look at the sportsbook links both feeds return. Prints link shapes only, never keys or odds. */
const K = process.env.ODDS_API_KEY.trim(), P = process.env.PROPLINE_API_KEY.trim(), A = 'https://api.the-odds-api.com/v4';
const say = (...x) => console.log('RESULT:', ...x.map((y) => String(y).replaceAll(K, 'KEY').replaceAll(P, 'KEY')));
let left; const get = async (u) => { const r = await fetch(u); left = r.headers.get('x-requests-remaining') ?? left; return { s: r.status, b: await r.json().catch(() => null) }; };
for (const [sp, m] of [['basketball_nba', 'player_assists,spreads'], ['icehockey_nhl', 'player_assists']]) {
  const ev = (await get(`${A}/sports/${sp}/events?apiKey=${K}`)).b.filter((e) => Date.parse(e.commence_time) > Date.now() + 18e5).sort((a, b) => (a.commence_time < b.commence_time ? -1 : 1)); say(sp, 'events', ev.length, 'left', left);
  const e = ev[0]; if (!e) continue; const r = await get(`${A}/sports/${sp}/events/${e.id}/odds?apiKey=${K}&bookmakers=fanduel,draftkings,betmgm,betrivers&markets=${m}&oddsFormat=american&includeLinks=true&includeSids=true`); say(e.away_team, 'at', e.home_team, r.s, 'left', left);
  for (const b of r.b?.bookmakers || []) { say('--', b.key, 'event', b.link, b.sid); for (const k of b.markets) { const o = k.outcomes.filter((x) => x.link); say(k.key, 'outcomes', k.outcomes.length, 'with link', o.length, 'market link', k.link); for (const x of o.slice(0, 2)) say('  ', x.name, x.description || '', x.point, x.link); } }
}
const H = { headers: { 'X-API-Key': P } }, B = 'https://api.prop-line.com/v1';
const pe = await (await fetch(`${B}/sports/basketball_nba/events`, H)).json(); const pl = (pe.events || pe).filter?.((e) => Date.parse(e.commence_time) > Date.now()) || []; say('propline events', pl.length);
if (pl[0]) for (const q of ['include_links=true&include_book_ids=true', 'includeLinks=true&includeBookIds=true']) { const r = await (await fetch(`${B}/sports/basketball_nba/events/${pl[0].id}/odds?markets=player_assists&${q}`, H)).json(); for (const b of r.bookmakers || []) if (b.link || b.book_event_id) say(q.slice(0, 14), b.key, b.link, b.app_link, b.book_event_id, JSON.stringify(b.markets?.[0]?.outcomes?.[0]?.book_outcome_id)); }
