// Pretend PropLine server with made-up teams and players. For testing only; never published.
import http from 'node:http';
const NOW = Date.parse(process.env.FAKE_NOW), D = 864e5;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.283 * rnd());
const words = 'Harbor Summit Prairie Canyon Lakeside Ironwood Redwood Coastal Granite Meadow Juniper Copper'.split(' ');
const first = 'Andre Miles Theo Jalen Marcus Owen Dante Eli Cole Rico Isaac Trey'.split(' '), last = 'Vance Holloway Pruitt Okafor Lindgren Mercer Quill Abara Tolbert Reyes Novak Sandoval'.split(' ');
const cfg = {
  basketball_nba: { nick: 'Owls', base: { minutes: 30, points: 18, rebounds: 6, assists: 5, threes: 2, steals: 1, blocks: .6, turnovers: 2 }, mk: { player_points: 'points', player_rebounds: 'rebounds', player_assists: 'assists', player_threes: 'threes' } },
  football_nfl: { nick: 'Badgers', base: { rushing_yards: 40, receiving_yards: 45, receptions: 4, rushing_attempts: 9, anytime_td: .5, rushing_tds: .3, receiving_tds: .3 }, mk: { player_rush_yds: 'rushing_yards', player_reception_yds: 'receiving_yards', player_receptions: 'receptions', player_anytime_td: 'anytime_td', player_2plus_td: 'rushing_tds', player_1st_td: 'first', player_last_td: 'last' }, gap: 7 },
  hockey_nhl: { nick: 'Foxes', base: { goals: .4, points_nhl: .9, shots_on_goal: 2.6, blocked_shots: 1.2 }, mk: { player_shots_on_goal: 'shots_on_goal', player_points_1plus: 'points_nhl' } },
};
const world = {}; let id = 1000;
for (const [k, c] of Object.entries(cfg)) {
  const teams = words.map((w, i) => ({ n: `${w} ${c.nick}`, ab: w.slice(0, 3).toUpperCase(), pl: [0, 1, 2, 3].map((j) => ({ n: `${first[(i + j * 3) % 12]} ${last[(i * 5 + j) % 12]}`, id: `${k.slice(-3)}:${i}${j}`, mu: .6 + rnd() * .9 })) }));
  const ev = [];
  for (let r = 24; r >= -1; r--) for (let g = 0; g < 6; g++) {
    const a = teams[(g + r + 24) % 12], h = teams[(g + r + 30) % 12];
    const t = Math.floor(NOW / D) * D - r * D * (c.gap || 2) + D + (g % 2 ? 0 : 2.5 * 36e5); // evening ET
    ev.push({ id: String(id++), t, h, a, box: [h, a].flatMap((T) => T.pl.flatMap((p) => Object.entries(c.base).map(([s, m]) => ({ player_name: p.n, player_id: p.id, team_abbr: T.ab, stat_type: s, stat_value: Math.max(0, Math.round(m * p.mu + gauss() * Math.sqrt(m * p.mu) * (m > 10 ? 1.6 : 1))) })))) });
  }
  world[k] = { c, ev };
}
const gameLines = (e, bk, bi) => (bk === 'prizepicks' ? [] : [
  { key: 'h2h', outcomes: [{ name: e.h.n, price: bi === 1 ? 135 : 118 }, { name: e.a.n, price: -135 }] },
  { key: 'spreads', line_type: 'main', outcomes: [{ name: e.h.n, price: -110, point: bi === 2 ? 3 : 2.5 }, { name: e.a.n, price: -110, point: bi === 2 ? -3 : -2.5 }] },
  { key: 'totals', line_type: 'main', outcomes: [{ name: 'Over', price: bi ? -110 : 107, point: 44.5 }, { name: 'Under', price: -110, point: 44.5 }] },
  { key: 'totals', team: e.h.n, line_type: 'main', outcomes: [{ name: 'Over', price: -110, point: 20.5 }, { name: 'Under', price: -110, point: 20.5 }] },
]);
let used = 0;
const am = (p) => { p = Math.min(.95, Math.max(.05, p)); return Math.round(p >= .5 ? -100 * p / (1 - p) : 100 * (1 - p) / p); };
http.createServer((q, r) => {
  if (q.method === 'POST') { let t = ''; q.on('data', (c) => (t += c)).on('end', () => { console.log('ALERT', t); r.end('{}'); }); return; }
  const u = new URL(q.url, 'http://x'), m = u.pathname.split('/').slice(3), now = Date.parse(process.env.FAKE_NOW) + (+(process.env.SHIFT || 0));
  const send = (o, c = 200) => { used++; r.writeHead(c, { 'content-type': 'application/json', 'X-Daily-Remaining': 1000 - used }); r.end(JSON.stringify(o)); };
  if (q.headers['x-api-key'] !== 'test') return send({}, 401);
  const w = world[m[0]]; if (!w) return send([]);
  const head = (e) => ({ id: e.id, commence_time: new Date(e.t).toISOString(), home_team: e.h.n, away_team: e.a.n });
  if (m[1] === 'ids') return send(w.ev.map(head));
  if (m[1] === 'lineups') { const up = w.ev.filter((e) => e.t > now); return send({ games: up.map((e) => ({ event_id: +e.id, game_date: '2026-12-26', teams: [[e.a, false], [e.h, true]].map(([T, home]) => ({ team: T.n, home, players: T.pl.map((p, i) => ({ player_name: p.n, player_id: p.id, role: i === 0 && home ? 'inactive' : i < 3 ? 'starter' : 'bench', status: 'confirmed' })) })) })) }); }
  if (m[1] === 'injuries') return send({ players: [{ player_name: w.ev[0].h.pl[0].n, player_id: w.ev[0].h.pl[0].id, status: 'Questionable', body_part: 'Ankle' }] });
  if (m[3] === 'stats') { const e = w.ev.find((x) => x.id === m[2]); return send({ ...head(e), status: e.t < now - 2 * 36e5 ? 'final' : 'upcoming', stats: e.t < now ? e.box : [] }); }
  if (m[3] === 'plays') { const e = w.ev.find((x) => x.id === m[2]), P = [...e.h.pl, ...e.a.pl], a = P[+e.id % 8].id, z = P[(+e.id * 3) % 8].id, foot = m[0].startsWith('foot');
    return send({ final: e.t < now, plays: [a, P[5].id, z].map((x, i) => (foot ? { sequence: i, scoring_play: true, type: 'Rushing Touchdown', participants: [{ role: 'patScorer', player_id: 'no' }, { role: 'rusher', player_id: x }] } : { order: i, type: m[0].startsWith('hock') ? 'goal' : '2pt', shot_result: 'made', period_type: 'REGULAR', player_id: x })) }); }
  if (m[1] === 'odds') return send(w.ev.filter((e) => e.t > now - 36e5 && e.t < now + 2 * D).map((e) => ({ ...head(e), bookmakers: ['draftkings', 'fanduel', 'betmgm', 'pinnacle', 'prizepicks'].map((bk, bi) => ({ key: bk, markets: gameLines(e, bk, bi).concat(Object.entries(w.c.mk).map(([key, s]) => ({ key, outcomes: [e.h, e.a].flatMap((T) => T.pl.flatMap((p, pi) => {
    if (s === 'first' || s === 'last') return bi > 2 ? [] : [{ name: p.n, player_id: p.id, price: [600, 700, 800, 900][pi] + bi * 150 }];
    const yes = key.includes('td') || key.includes('1plus'), mu = w.c.base[s] * p.mu, line = Math.max(.5, Math.floor(mu) + .5) + (bk === 'betmgm' && pi === 1 && !yes ? 1 : 0);
    const po = yes ? 1 - Math.exp(-mu) : .5 + ((pi * 7 + bi * 3) % 5 - 2) * .025;
    const b = { description: p.n, player_id: p.id, ...(yes ? {} : { point: line }) };
    const out = [{ ...b, name: yes ? 'Yes' : 'Over', price: am(po * 1.045) }];
    if (!(yes && bk === 'betmgm') && !key.includes('2plus')) out.push({ ...b, name: yes ? 'No' : 'Under', price: am((1 - po) * 1.045) });
    if (bi < 2 && !yes) for (const a of [1.6, 2.2]) out.push({ ...b, point: undefined, name: Math.ceil(line * a) + 1 + '+', line_type: 'milestone', price: a > 2 ? 900 : 320 });
    return out; })) }))) })) })));
  send({}, 404);
}).listen(+(process.env.PORT || 8099));
