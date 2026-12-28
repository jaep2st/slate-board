import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../site/live.js';
const base = { sport: 'basketball_nba', market: 'player_points', mu: 24, left: 0.5, line: 24.5, now: 12 };
test('live chance moves the right way', () => {
  const c = V.chance(base); assert.ok(c.over > 0.35 && c.over < 0.6, c.over);
  assert.ok(V.chance({ ...base, now: 18 }).over > c.over); assert.ok(V.chance({ ...base, left: 0.25 }).over < c.over);
  assert.ok(V.chance({ ...base, left: 0.25, now: 18, lead: 28 }).over < V.chance({ ...base, left: 0.25, now: 18, lead: 3 }).over / 1.5);
  assert.equal(V.chance({ ...base, now: 25 }).over, 1); assert.equal(V.chance({ ...base, left: 0 }).over, 0);
});
test('pregame line gives back its own chance', () => { for (const [f, l] of [['pts', 24.5], ['recyd', 61.5], ['rec', 4.5], ['passyd', 240.5]]) { const mu = V.meanFrom(f, l, 0.55); const m = { pts: ['basketball_nba', 'player_points'], recyd: ['football_nfl', 'player_reception_yds'], rec: ['football_nfl', 'player_receptions'], passyd: ['football_nfl', 'player_pass_yds'] }[f]; assert.ok(Math.abs(V.chance({ sport: m[0], market: m[1], mu, now: 0, left: 1, line: l }).over - 0.55) < 0.01); } });
test('price and push', () => {
  assert.ok(Math.abs(V.price(0.55, 0, -110).ev - 0.05) < 0.001); assert.equal(V.price(0.5, 0, 100).need, 110); assert.equal(V.price(0.7, 0, 100).need, -200);
  const c = V.chance({ ...base, line: 24 }); assert.ok(c.push > 0.02 && Math.abs(c.over + c.under + c.push - 1) < 1e-9);
});
import { tdLeft, chance } from '../site/live.js';
test('touchdowns left: clock, score and touches', () => {
  assert.equal(tdLeft(0.6, 1), 0.6); assert.equal(tdLeft(0.6, 0), 0);
  let last = 0; for (let l = 0.05; l <= 1; l += 0.05) { const m = tdLeft(0.6, l, { role: 'catch', lead: -7 }); assert.ok(m > last * 0.98); last = Math.max(last, m); }
  const at = (role, lead, x = {}) => tdLeft(0.6, 0.4, { role, lead, ...x });
  assert.ok(at('catch', -14) > at('catch', 0) && at('catch', 14) < at('catch', 0)); assert.ok(at('run', -14) < at('run', 0)); assert.equal(at('run', 14), at('run', 0));
  assert.ok(at('run', 0, { touches: 14, usual: 12 }) > at('run', 0, { touches: 1, usual: 12 }));
  const c = chance({ sport: 'football_nfl', market: 'player_anytime_td', mu: 0.6, now: 0, left: 0.4, line: 0.5 }); assert.ok(c.over > 0.2 && c.over < 0.25 && Math.abs(c.over + c.under - 1) < 1e-9);
  assert.equal(chance({ sport: 'football_nfl', market: 'player_anytime_td', mu: 0.6, now: 0, left: 0, line: 0.5 }).over, 0);
});

test('live record: rules, one per player, and grading', () => {
  const pl = (p, m, x = {}) => ({ p: { k: 'basketball_nba', e: 'g', p, m, l: 20.5, f: 0.5, q: 0.54, n: 30, nb: 6, hm: 1, i: p + m, ...x }, side: 0, edge: 0.04 });
  const g = { state: 'in', left: 0.5, home: { s: 50 }, away: { s: 48 } }, who = (pts) => ({ s: { pts, min: 18 }, home: true, starter: true });
  const box = { game: g, players: new Map([['a b', who(11)], ['c d', who(9)], ['e f', { ...who(9), gone: 'Ejected' }]]) }, now = (p, l = p.l) => V.nowOf(p, l, g, box, () => []);
  const xs = [...V.bestLive([pl('E F', 'player_points'), pl('A B', 'player_points'), pl('A B', 'player_points'), pl('C D', 'player_points')], now)];
  assert.deepEqual(xs.map((x) => x.v.p.p), ['A B', 'C D']); assert.ok(now(xs[0].v.p, xs[0].line).c.over >= 0.55 && now(xs[0].v.p, xs[0].line + 1).c.over < 0.55);
  assert.ok(V.bestRule(pl('A B', 'player_points')) && !V.bestRule({ ...pl('A B', 'player_points'), edge: 0.09 }) && !V.bestRule(pl('A B', 'player_points', { inj: ['Out'] })));
  const t = V.tallyLive([{ k: 'basketball_nba', c: 0.56, r: 'win' }, { k: 'basketball_nba', c: 0.55, r: 'loss' }, { k: 'football_nfl', odds: 200, c: 0.35, r: 'win' }, { k: 'basketball_nba', c: 0.6, r: 'push' }]);
  assert.deepEqual(t.basketball_nba.slice(0, 2), [2, 1]); assert.ok(Math.abs(t.basketball_nba[3] + 1 / 11) < 1e-9); assert.equal(t.td[3], 2);
});

test('hockey: clock, team names, stats and chances', () => {
  const team = (h, d, l, a, s) => ({ homeAway: h, team: { id: h, displayName: d, location: l, abbreviation: a }, score: String(s) });
  const st = (period, displayClock) => ({ period, displayClock, type: { state: 'in' } }), comp = { competitors: [team('home', 'Minnesota Wild', 'Minnesota', 'MIN', 2), team('away', 'Vegas Golden Knights', 'Vegas', 'VGK', 1)] };
  const g = V.gameState('hockey_nhl', comp, st(2, '10:00')); assert.equal(g.left, 0.5); assert.ok(V.gameState('hockey_nhl', comp, st(4, '5:00')).left <= 0.06); assert.equal(V.gameState('basketball_ncaab', comp, st(1, '10:00')).left, 0.75);
  assert.ok(V.sameGame(g, { k: 'hockey_nhl', h: 'Minnesota', a: 'Golden Knights' })); assert.ok(!V.sameGame(g, { k: 'hockey_nhl', h: 'Edmonton', a: 'Golden Knights' }));
  const cf = V.gameState('football_ncaaf', { competitors: [team('home', 'Virginia Tech Hokies', 'Virginia Tech', 'VT', 0), team('away', 'Army Black Knights', 'Army', 'ARMY', 0)] }, st(1, '1:00')); assert.ok(V.sameGame(cf, { k: 'football_ncaaf', h: 'Virginia Tech Hokies', a: 'Army' })); assert.ok(!V.sameGame(cf, { k: 'football_ncaaf', h: 'Texas Tech Red Raiders', a: 'UCF Knights' }));
  const box = V.readSummary('hockey_nhl', { header: { competitions: [{ ...comp, status: st(2, '10:00') }] }, boxscore: { players: [{ team: { id: 'home' }, statistics: [{ name: 'forwards', keys: ['timeOnIce', 'goals', 'assists', 'shotsTotal', 'blockedShots'], athletes: [{ athlete: { id: 1, displayName: 'Matthew Boldy' }, stats: ['11:05', '0', '1', '2', '0'] }] }, { name: 'goalies', keys: ['saves', 'timeOnIce'], athletes: [{ athlete: { id: 2, displayName: 'Filip Gustavsson' }, stats: ['6', '35:07'] }] }] }] } });
  const p = (n, m, l, x = {}) => ({ k: 'hockey_nhl', e: 'g', p: n, m, l, f: 0.5, q: 0.5, ...x }), now = (q, l = q.l) => V.nowOf(q, l, g, box, () => []);
  const s = now(p('Matt Boldy', 'player_shots_on_goal', 2.5)); assert.equal(s.cur, 2); assert.ok(s.c.over > 0.6 && s.c.over < 0.85, s.c.over);
  assert.equal(now(p('Filip Gustavsson', 'goalie_saves', 24.5)).cur, 6); const gl = now(p('Matt Boldy', 'player_goals', 0.5, { q: 0.3 })); assert.ok(gl.td && gl.c.over > 0.14 && gl.c.over < 0.18, gl.c.over);
  assert.equal(now(p('Matt Boldy', 'player_points', 0.5)).c.over, 1);
});
