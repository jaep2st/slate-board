import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../scripts/lib.mjs';
import { SPORTS } from '../scripts/config.mjs';
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
test('odds math', () => {
  near(L.implied(-110), .5238); near(L.implied(150), .4); near(L.decimal(-110), 1.9091); near(L.decimal(150), 2.5);
  near(L.devig(-110, -110), .5); near(L.devig(-140, 110), .5506); assert.equal(L.devig(-110, null), null);
});
test('Pinnacle counts three times', () => near(L.fairOver({ draftkings: [-110, -110], pinnacle: [-150, 130] }).p, (.5 + 3 * L.devig(-150, 130)) / 4));
test('small samples shrink toward the market', () => {
  const s = L.hitModel(Array(4).fill(9), 5.5, .5), b = L.hitModel(Array(60).fill(9), 5.5, .5);
  assert.equal(s.rate, 1); assert.ok(s.adj < .57 && b.adj > .75); assert.equal(L.hitModel([5, 5, 6], 5, .5).push, 2);
});
test('streak', () => { assert.equal(L.streak([7, 8, 9, 2], 5.5), 3); assert.equal(L.streak([1, 2, 9], 5.5), -2); });
test('outcome styles', () => {
  assert.deepEqual(L.readOutcome({ name: 'Over', description: 'A B (KC)', point: 6.5, price: -110 }, {}), { player: 'A B', side: 0, line: 6.5, pid: null });
  assert.equal(L.readOutcome({ name: '3+', description: 'A B', price: 120 }, {}).line, 2.5);
  assert.equal(L.readOutcome({ name: 'No', description: 'A B', price: 120 }, { thr: 1 }).side, 1);
  assert.equal(L.readOutcome({ name: 'A B', price: 120 }, { thr: 1 }).player, 'A B');
});
test('stats', () => {
  const n = SPORTS.hockey_nhl.markets, f = SPORTS.football_nfl.markets, k = new Set(['goals', 'points_nhl', 'passing_yards', 'rushing_yards']);
  assert.equal(L.statValue(n.player_assists, { points_nhl: 3, goals: 1 }, k), 2);
  assert.equal(L.statValue(f.player_pass_yds, { rushing_yards: 9 }, k), null);
  assert.equal(L.statValue(f.player_rush_yds, { passing_yards: 9 }, k), 0);
  assert.equal(L.statValue(n.player_blocked_shots, { goals: 1 }, k), null);
});
test('names', () => assert.equal(L.norm('Luka Dončić Jr. (DAL)'), 'luka doncic'));
test('most popular line wins, stray book kept', () => {
  const m = (pt, a, b) => [{ key: 'player_points', outcomes: [{ name: 'Over', description: 'X Y', point: pt, price: a }, { name: 'Under', description: 'X Y', point: pt, price: b }] }];
  const [r] = L.readEvent({ bookmakers: [{ key: 'draftkings', markets: m(20.5, -110, -110) }, { key: 'fanduel', markets: m(20.5, -105, -115) }, { key: 'betmgm', markets: m(21.5, -110, -110) }] }, SPORTS.basketball_nba, Date.now());
  assert.equal(r.line, 20.5); assert.deepEqual(r.others, [['betmgm', 21.5, -110, -110]]);
});

test('scoring order skips the kicker, free throws and shootouts', () => {
  const td = (n, role, id) => ({ sequence: n, scoring_play: true, type: 'Passing Touchdown', participants: [{ role: 'passer', player_id: 'qb' }, { role: 'patScorer', player_id: 'k' }, { role, player_id: id }] });
  assert.deepEqual(L.scorers('football_nfl', [td(9, 'receiver', 'b'), td(2, 'rusher', 'a'), { sequence: 10, scoring_play: true, type: 'Field Goal Good', participants: [] }]), ['a', 'b']);
  assert.deepEqual(L.scorers('basketball_nba', [{ order: 1, type: 'freethrow', shot_result: 'made', free_throw_number: 1, player_id: 'x' }, { order: 2, type: '2pt', shot_result: 'made', player_id: 'y' }]), ['y', 'y']);
  assert.deepEqual(L.scorers('hockey_nhl', [{ order: 1, type: 'goal', period_type: 'REG', player_id: 'x' }, { order: 2, type: 'goal', period_type: 'SO', player_id: 'y' }]), ['x', 'x']);
});
test('double-doubles', () => { const m = SPORTS.basketball_nba.markets, k = new Set(['points']); assert.equal(L.statValue(m.player_double_double, { points: 20, rebounds: 11, assists: 4 }, k), 2); });
test('first TD prices scale to 100%', () => {
  const outcomes = Array.from({ length: 10 }, (_, i) => ({ name: 'P ' + String.fromCharCode(65 + i), price: 700 }));
  const r = L.readEvent({ bookmakers: [{ key: 'draftkings', markets: [{ key: 'player_1st_td', outcomes }] }] }, SPORTS.football_nfl, Date.now());
  near(r[0].fair.p, .1); assert.equal(r[0].fe, 1);
});

test('longshots need more proof, and placeholder lines are ignored', () => {
  assert.ok(L.hitModel([1, 1, 0, 0, 0], .5, .03).adj < .05);
  assert.equal(L.readOutcome({ name: 'Yes', description: 'A B', point: .5, price: 150 }, { thr: 2 }).line, 1.5);
});

test('team spellings merge and repeat games drop out', () => {
  const g = (id, h, a, t, x = {}) => ({ id, h, a, hk: 'canucks', ak: 'sharks', t, ...x });
  const d = { ev: { 1: g('1', 'Canucks', 'Sharks', '2026-12-01T03:00:00Z'), 2: g('2', 'Vancouver Canucks', 'San Jose', '2026-12-01T03:10:00Z', { p: [[]] }), 3: g('3', 'Vancouver', 'San Jose Sharks', '2026-12-09T03:00:00Z') } };
  L.unify(d, 'hockey_nhl', Date.parse('2026-12-20'));
  assert.equal(d.ev[1].dup, 1); assert.ok(!d.ev[2].dup); assert.equal(d.ev[3].h, 'Vancouver Canucks'); assert.equal(d.ev[1].a, 'San Jose Sharks');
});
test('ESPN football box score', () => {
  const ath = (id, n, stats) => ({ athlete: { id, displayName: n }, stats });
  const r = L.espnBox({ header: { competitions: [{ status: { type: { completed: true } } }] }, boxscore: { players: [{ team: { abbreviation: 'NO' }, statistics: [
    { name: 'passing', keys: ['completions/passingAttempts', 'passingYards', 'passingTouchdowns'], athletes: [ath('1', 'Al Passer', ['20/31', '250', '1'])] },
    { name: 'receiving', keys: ['receptions', 'receivingYards', 'receivingTouchdowns'], athletes: [ath('2', 'Bo Catcher', ['5', '61', '1'])] }] }] },
    scoringPlays: [{ type: { text: 'Field Goal Good', abbreviation: 'FG' }, text: 'Cy Kicker 30 Yd Field Goal' }, { type: { text: 'Passing Touchdown', abbreviation: 'TD' }, text: 'Bo Catcher 9 Yd pass from Al Passer (Kick)' }] });
  assert.deepEqual(r.o, ['espn:2', 'espn:2']); assert.equal(r.p[0][3].passing_attempts, 31); assert.equal(r.p[1][3].first_td, 1); assert.equal(r.p[1][3].receiving_yards, 61);
});

test('college scoring text', () => {
  const g = (texts) => L.espnBox({ boxscore: { players: [{ team: { abbreviation: 'UCF' }, statistics: [{ name: 'receiving', keys: ['receptions'], athletes: [['1', 'Jaden Derry'], ['2', 'Rex Marriott'], ['3', 'Max Beamon']].map(([id, displayName]) => ({ athlete: { id, displayName }, stats: ['1'] })) }] }] },
    scoringPlays: texts.map((text) => ({ type: { text: 'Touchdown' }, text })) }, true).o;
  assert.deepEqual(g(['R. Marriott pass to J. Derry for 15 yds, for a TD (W. Stone KICK)', 'M. Beamon run for 8 yds, for a TD']), ['espn:1', 'espn:3']);
});

test('minutes adjustment', () => {
  const g = (v, minutes) => ({ v, s: { minutes } });
  const up = L.toMinutes([g(20, 36), g(18, 36), g(10, 18), g(9, 18), g(9, 18), g(10, 18)]);
  assert.ok(up[2] > 13 && up[0] <= 20.1); assert.equal(L.toMinutes([g(1, 0)]), null);
  assert.ok(L.hitModel([20, 18, 10, 9, 9, 10], 12.5, .5, up).rate > L.hitModel([20, 18, 10, 9, 9, 10], 12.5, .5).rate);
});
test('learning keeps real edges and drops fake ones', () => {
  const day = (gain) => { const a = .0025 * 3000; return { tune: { 'NBA|player_points': [a, a * gain, 3000] } }; };
  assert.equal(L.learn({}).NBA, undefined);
  assert.ok(L.learn({ d: day(1) })['NBA|player_points'].t > .95);
  assert.ok(L.learn({ d: day(0) })['NBA|player_points'].t < .35);
  assert.ok(L.learn({ d: { tune: { 'NBA|player_points': [.05, 0, 20] } } })['NBA|player_points'].t > .9);
});

test('big plays', async () => {
  const C = await import('../site/core.js');
  const mk = (i, e, prob, fair, price, bk = 'fanduel') => { const p = { i, e, p: i, tm: 'x', n: 20, nb: 5, bk: { [bk]: [price, -120], draftkings: [price - 5, -115] }, g: [], sn: [10, 10, 0], q: prob, f: fair, st: 0, l: 1.5, k: 'basketball_nba', m: 'player_threes' }; return C.view(p, { books: ['fanduel', 'draftkings'] }); };
  const v = [mk('a', 'g1', .58, .52, 105), mk('b', 'g2', .57, .52, 104), mk('c', 'g1', .6, .53, 100), mk('d', 'g3', .31, .26, 320)];
  const x = C.bigPlays(v, { books: ['fanduel', 'draftkings'] });
  assert.equal(x.single.legs[0].i, 'd'); assert.ok(x.parlay.price >= 300); assert.ok(new Set(x.parlay.legs.map((g) => v.find((y) => y.p.i === g.i).p.e)).size === x.parlay.legs.length);
  const two = { legs: [{ i: 'a', l: 1.5, s: 0, price: 100 }, { i: 'b', l: 1.5, s: 1, price: 100 }] }, res = (o) => (i) => o[i];
  assert.equal(C.gradePlay(two, res({ a: 2, b: 1 })).profit, 3); assert.equal(C.gradePlay(two, res({ a: 1 })).r, 'loss'); assert.equal(C.gradePlay(two, res({ a: 2 })), null); assert.equal(C.gradePlay(two, res({ a: 2, b: 'dnp' })).profit, 1);
});
import { espnOrder } from '../scripts/lib.mjs';
test('first basket and first goal from ESPN plays', () => {
  const box = { players: [{ statistics: [{ athletes: [{ athlete: { id: '1', displayName: 'Ann Ay' } }, { athlete: { id: '2', displayName: 'Bea Bee' } }] }] }] };
  const j = (plays, completed = true) => ({ header: { competitions: [{ status: { type: { completed } } }] }, boxscore: box, plays });
  const p = (id, x) => ({ scoringPlay: true, type: { text: 'Jump Shot' }, text: '', participants: [{ athlete: { id } }], ...x });
  assert.deepEqual(espnOrder(j([p('2', { scoreValue: 1, type: { text: 'Free Throw - 1 of 2' } }), p('1', { scoreValue: 2 }), p('2', { scoreValue: 3 })])), ['Ann Ay', 'Bea Bee']);
  assert.equal(espnOrder(j([p('1', { scoreValue: 2 })], false)), null);
  assert.deepEqual(espnOrder(j([{ scoringPlay: true, type: { text: 'Goal' }, participants: [{ playerType: 'assister', athlete: { id: '2' } }, { playerType: 'scorer', athlete: { id: '1' } }] }]), true), ['Ann Ay', 'Ann Ay']);
});

import { lessLong } from '../scripts/lib.mjs';
import { pickSteady } from '../site/core.js';
test('longshot chances are trimmed, steady bets stay in range', () => {
  assert.equal(lessLong({ p: 0.5, n: 3 }).p, 0.5); assert.ok(lessLong({ p: 0.1, n: 3 }).p < 0.09); assert.ok(Math.abs(lessLong({ p: 0.3499, n: 1 }).p - 0.35) < 1e-3); assert.equal(lessLong({ p: 0.1, n: 3 }, { field: 1 }).p, 0.1); assert.equal(lessLong(null), null);
  const v = (o = {}, p = {}) => ({ best: -110, edge: 0.04, ev: 0.04, priceEv: -0.02, p: { e: Math.random(), p: 'A', tm: 'X', nb: 5, n: 20, ...p }, ...o });
  assert.equal(pickSteady([v(), v({ best: 125 }), v({ best: -220 }), v({ edge: 0.12 }), v({}, { inj: ['Out'] }), v({}, { nb: 2 })]).length, 1);
  assert.equal(pickSteady([v()])[0].units, 0.5);
});

import { readLines as rl, noVig } from '../scripts/lib.mjs';
import { gradeLine as gdl, lineView as lv, pickLines as pl } from '../site/core.js';
test('game lines: sides, home view of spreads, team totals left out', () => {
  const bk = (key, h, a, extra = []) => ({ key, markets: [{ key: 'h2h', outcomes: [{ name: 'Bay Foxes', price: a }, { name: 'Alder Owls', price: h }] }, { key: 'spreads', outcomes: [{ name: 'Bay Foxes', price: -110, point: 3.5 }, { name: 'Alder Owls', price: -110, point: -3.5 }] }, { key: 'totals', team: 'Alder Owls', outcomes: [{ name: 'Over', price: -110, point: 20 }] }, ...extra] });
  const r = rl({ home_team: 'Alder Owls', away_team: 'Bay Foxes', bookmakers: [bk('draftkings', -150, 130), bk('fanduel', -150, 150), bk('betmgm', -150, 130), bk('pinnacle', -145, 133)] }, Date.now());
  assert.equal(r.length, 2); const ml = r.find((x) => x.m === 'h2h'), sp = r.find((x) => x.m === 'spreads');
  assert.equal(sp.l, -3.5); assert.deepEqual(ml.bk.fanduel, [-150, 150]); assert.ok(Math.abs(ml.f[0] + ml.f[1] - 1) < 1e-3 && ml.f[0] > 0.56);
  const v = lv(ml, { books: ['draftkings', 'fanduel'] }); assert.equal(v.sides[1].best, 150); assert.equal(v.sides[1].book, 'fanduel');
  assert.equal(pl(r.map((x) => ({ ...x, e: 'g' })), { books: ['draftkings', 'fanduel'] })[0].s, 1);
});
test('three-way prices add to one', () => { const q = noVig([120, 240, 230]); assert.ok(Math.abs(q.reduce((a, b) => a + b, 0) - 1) < 1e-6); });
test('game lines grade from the final score', () => {
  assert.equal(gdl('h2h', 0, 0, [3, 2]), 'win'); assert.equal(gdl('h2h', 0, 1, [3, 2]), 'loss'); assert.equal(gdl('h2h', 0, 2, [2, 2]), 'win');
  assert.equal(gdl('spreads', -3, 0, [23, 20]), 'push'); assert.equal(gdl('spreads', -3.5, 1, [23, 20]), 'win'); assert.equal(gdl('totals', 43.5, 0, [23, 20]), 'loss'); assert.equal(gdl('totals', 43.5, 1, [23, 20]), 'win');
});

import * as Ed from '../site/edge.js';
import { BOOKS as CB } from '../scripts/config.mjs';
test('page and updater weigh books the same', () => { for (const k in CB) assert.equal(Ed.WEIGHT[k] || 1, CB[k].w, k); });
const soft = (over = {}) => ({ i: 'basketball_nba:9:x:player_points', k: 'basketball_nba', e: 'g', p: 'A B', tm: 'T', m: 'player_points', l: 25.5, n: 30, nb: 5, f: 0.5, q: 0.53, at: new Date().toISOString(), bk: { pinnacle: [-110, -110], novig: [-104, -104], draftkings: [-110, -110], betmgm: [-112, -108], fanduel: [-110, -110] }, ol: [], ...over });
const bd = (p, e = {}) => ({ ev: { g: { k: 'basketball_nba', h: 'T', a: 'U', t: new Date(Date.now() + 36e5).toISOString(), ...e } }, props: [p] }), BB = { books: ['draftkings', 'betmgm', 'fanatics'] };
test('easier number is flagged only when the odds do not eat it', () => {
  const a = Ed.topPlays(bd(soft({ ol: [['fanatics', 23.5, -110, -110]] })), BB); assert.equal(a.length, 1); assert.equal(a[0].kind, 'num'); assert.equal(a[0].s, 0); assert.equal(a[0].l, 23.5);
  assert.equal(Ed.topPlays(bd(soft({ ol: [['fanatics', 23.5, -125, 100]] })), BB).length, 0);
});
test('no play when even, against history, lagging, started or held back', () => {
  const o = { ol: [['fanatics', 23.5, -110, -110]] };
  assert.equal(Ed.topPlays(bd(soft()), BB).length, 0); assert.equal(Ed.topPlays(bd(soft({ ...o, q: 0.46 })), BB).length, 0);
  assert.equal(Ed.topPlays(bd(soft(o), { lag: ['fanatics'] }), BB).length, 0); assert.equal(Ed.topPlays(bd(soft(o), { t: new Date(Date.now() - 1e3).toISOString() }), BB).length, 0);
  assert.equal(Ed.topPlays(bd(soft(o)), { ...BB, sig: { kinds: { num: { off: 1 } } } }).length, 0);
});
test('slow book: market moved, one book stood still', () => {
  const was = soft({ bk: { pinnacle: [-110, -110], novig: [-105, -105], fanduel: [-110, -110], draftkings: [-110, -110], betmgm: [-110, -110] } }), now = soft({ bk: { pinnacle: [-135, 115], novig: [-130, 120], fanduel: [-135, 110], draftkings: [-110, -110], betmgm: [-135, 110] } }), t = {};
  const s = Ed.slowBooks(was, now, now.k, now.m, ['draftkings', 'betmgm'], 5, undefined, t); assert.deepEqual(Object.keys(s), ['draftkings']); assert.equal(s.draftkings[0], 0); assert.deepEqual(t, { draftkings: [1, 1], betmgm: [1, 0] });
  const p = Ed.topPlays(bd({ ...now, f: 0.55, q: 0.57, sl: s }), BB)[0]; assert.equal(p.kind, 'slow'); assert.equal(p.bk, 'draftkings'); assert.equal(p.agree, 4);
});
test('closing price grades the pick, and steady losers are held back', () => {
  const b = bd(soft(), { t: new Date().toISOString() }), x = { id: 'basketball_nba:9:x:player_points', k: 'basketball_nba', e: 'g', m: 'player_points', s: 0, l: 25.5, bk: 'fanatics', price: 110 };
  assert.ok(Math.abs(Ed.closing(b, x) - 0.05) < 0.012);
  const j = Ed.judge({ a: { plays: { num: [120, -3.6, 0.3, 30, 120, 55, -9], price: [40, -3, 0.5, 5, 40, 15, -9] } } }); assert.equal(j.kinds.num.off, 1); assert.equal(j.kinds.price.off, undefined);
});

import { slowdown, oddsNeed } from '../scripts/lib.mjs';
test('a very heavy day slows down instead of running out', () => {
  for (const sports of [3, 8, 12, 14]) { // every sport with a game always about to start, all day long: far worse than any real slate
    let left = 1000; const last = Array(sports).fill(-1e9);
    for (let m = 0; m < 1440; m += 10) for (let s = 0; s < sports; s++) { const need = sports * oddsNeed(1) * ((1440 - m) / 10); if (m - last[s] >= 8.4 * slowdown(need, left)) { last[s] = m; left -= 1.5; } }
    assert.ok(left >= 0, `${sports} sports left ${left}`);
  }
});

test('boost finder: boosts profit only, legs from different games, best expected return first', () => {
  assert.ok(Math.abs(Ed.boosted(2.42, 30) - 2.846) < 1e-9);
  const P = (g, n, dk, x = {}) => soft({ i: `basketball_nba:${g}:${n}:player_points`, e: g, p: n, q: 0.5, bk: { pinnacle: [-110, -110], novig: [-104, -104], betmgm: [-110, -110], fanduel: [-110, -110], draftkings: dk }, ...x }), t = new Date(Date.now() + 36e5).toISOString(), ev = { k: 'basketball_nba', h: 'T', a: 'U', t };
  const b = { ev: { a: ev, b: ev, c: ev }, props: [P('a', 'A A', [100, -120]), P('a', 'A B', [102, -125]), P('b', 'B B', [-105, -115]), P('c', 'C C', [-110, -110])], lines: [] };
  const three = Ed.boostPlays(b, { book: 'draftkings', pct: 30, legs: 3, hi: 9 }); assert.equal(three.games, 3); const w = three.plays[0]; assert.deepEqual(w.legs.map((x) => x.p.p).sort(), ['A B', 'B B', 'C C']);
  assert.ok(Math.abs(w.ev - (0.125 * (1 + (2.02 * (1 + 100 / 105) * (1 + 100 / 110) - 1) * 1.3) - 1)) < 0.002);
  assert.equal(Ed.boostPlays(b, { book: 'draftkings', pct: 30, legs: 3, hi: 4 }).plays.length, 0);
  const one = Ed.boostPlays(b, { book: 'draftkings', pct: 30, legs: 1, hi: 4 }).plays; assert.equal(one[0].legs[0].p.p, 'A B'); assert.ok(one.every((x) => x.d >= 2));
  assert.equal(Ed.boostPlays({ ...b, ev: { ...b.ev, a: { ...ev, t: new Date(Date.now() - 1e3).toISOString() } } }, { book: 'draftkings', pct: 30, legs: 3, hi: 9 }).plays.length, 0);
});

import { hitList, view } from '../site/core.js';
test('hit rates: best rate first, longer odds break ties, one per player, green only when fair', () => {
  const g = (w) => Array.from({ length: 12 }, (_, i) => ['12-01', 'X', i < w || i > 9 ? 30 : 10, 1]), P = (n, w, over, x = {}) => soft({ i: n, p: n, g: g(w), bk: { draftkings: [over, -150] }, sn: [w, 10 - w, 0], ...x });
  const L = (o) => hitList([P('A', 9, -120), P('A', 7, 110, { i: 'A2', m: 'player_rebounds' }), P('B', 9, 105), P('C', 8, 130), P('D', 10, -300), P('E', 5, 200), P('F', 9, 100, { inj: ['Out'] })], { books: ['draftkings'], ...o }).map((v) => v.p.i);
  assert.deepEqual(L({}), ['B', 'A', 'C']); assert.deepEqual(L({ odds: 'any' }), ['D', 'B', 'A', 'C']); assert.deepEqual(L({ odds: 'plus' }), ['B', 'C', 'A2']);
  assert.deepEqual(L({ good: true }), ['B', 'A2']); assert.deepEqual(L({ per: 1 }), ['B']);
});

import { bigList, needles } from '../site/core.js';
test('longshots: big plays rank by hit rate times payout, needles pass every check', () => {
  const g = (w, n = 12) => Array.from({ length: n }, (_, i) => ['12-01', 'X', i < w ? 30 : 10, 1]), P = (n, w, over, x = {}) => soft({ i: n, p: n, e: n, g: g(w), n: 12, sn: [w, 12 - w, 0], bk: { draftkings: [over, null], pinnacle: [over, null], fanduel: [over - 20, null], betmgm: [over - 30, null] }, ...x }), o = { books: ['draftkings'] };
  const L = bigList([P('A', 4, 340), P('B', 4, 300), P('C', 6, 155), P('D', 9, 125), P('E', 3, 900), P('F', 9, -360)], o); assert.deepEqual(L.map((x) => x.v.p.i), ['D', 'A', 'B', 'C']); assert.deepEqual(L.map((x) => x.spot), [1, 2, 3, 4]);
  const N = (xs) => needles(xs, o).map((x) => x.v.p.i);
  assert.deepEqual(N([P('A', 4, 340), P('C', 6, 155), P('D', 9, 125), P('G', 6, 160, { bk: { draftkings: [160, null], pinnacle: [185, null], fanduel: [170, null], betmgm: [170, null] } }), P('H', 6, 200, { inj: ['Out'] })]), ['D', 'C']);
  assert.deepEqual(N([P('S', 6, 200, { m: 'player_goals', l: 0.5 })]), []); assert.deepEqual(N([P('S', 6, 200, { m: 'player_goals' }), P('S', 2, 900, { i: 'sog', m: 'player_shots_on_goal', av: 3.4 })]), ['S']);
});

test('what to know: matchup and game flow count against, strong needs far more for than against', () => {
  const g = (w) => Array.from({ length: 12 }, (_, i) => ['12-0' + (9 - Math.min(i, 8)), 'X', i < w ? 18 : 9, i % 2]), P = (x = {}) => soft({ k: 'football_nfl', i: 'football_nfl:1:x:player_rush_attempts', m: 'player_rush_attempts', tm: 'U', hm: false, l: 12.5, g: g(9), sn: [9, 3, 0], n: 12, av: 15.4, nb: 6, bk: { draftkings: [-105, -115], pinnacle: [-115, -105], fanduel: [-115, -105] }, op: { r: 4, of: 32, v: 22.9, avg: 27.1 }, sp: { h: [5, 6], a: [4, 6] }, inj: null, ...x });
  const b = { ev: { g: { k: 'football_nfl', h: 'T', a: 'U', t: '2026-12-15T18:00:00Z' } }, lines: [{ e: 'g', m: 'spreads', l: -7, mn: 5 }, { e: 'g', m: 'totals', l: 50, mn: 5 }] }, V = (x) => view(P(x), { books: ['draftkings'], side: 0 }), F = (x) => Object.fromEntries(Ed.intel(b, V(x)).map((y) => [y[1], y]));
  const a = F(); assert.equal(a.Matchup[0], -1); assert.ok(a.Matchup[2].includes('4th fewest')); assert.equal(a['Game flow'][0], -1); assert.ok(a['Game flow'][2].includes('7-point underdogs') && a['Game flow'][2].includes('21.5')); assert.equal(a['Recent form'][0], 1); assert.equal(a.Average[0], 1);
  assert.equal(F({ inj: ['Questionable', 'Knee'] }).Injuries[0], -1); assert.equal(F({ op1: [14.5, -110, -110, 'draftkings'] })['Line movement'][0], -1);
  const s = { op: { r: 30, of: 32, v: 31, avg: 27.1 }, tm: 'T', hm: true }; assert.ok(Ed.strongPlay(b, V(s))); assert.equal(Ed.strongPlay(b, V({ ...s, inj: ['Out'] })), null); assert.equal(Ed.strongPlay(b, V({ ...s, g: g(5) })), null);
});

test('best list: score needs +3, one per player, two per game, nothing hurt', () => {
  const mk = (who, m, x = {}) => soft({ k: 'football_nfl', i: `football_nfl:1:${who}:${m}`, p: who, m, tm: 'T', hm: true, l: 12.5, g: Array.from({ length: 12 }, (_, i) => ['12-0' + (9 - Math.min(i, 8)), 'X', i < 9 ? 18 : 9, i % 2]), sn: [9, 3, 0], n: 12, av: 15.4, nb: 6, bk: { draftkings: [-105, -115], pinnacle: [-115, -105], fanduel: [-115, -105] }, op: { r: 30, of: 32, v: 31, avg: 27.1 }, sp: { h: [5, 6], a: [4, 6] }, inj: null, ...x });
  const b = { ev: { g: { k: 'football_nfl', h: 'T', a: 'U', t: '2026-12-15T18:00:00Z' } }, lines: [] }, run = (ps) => Ed.bestList(b, ps, { books: ['draftkings'] });
  const two = run([mk('A', 'player_rush_attempts'), mk('A', 'player_rush_yds')]); assert.equal(two.length, 1); assert.ok(two[0].net >= 3 && two[0].v.side === 0);
  assert.equal(run(['A', 'B', 'C'].map((w) => mk(w, 'player_rush_attempts'))).length, 2); assert.equal(run([mk('A', 'player_rush_attempts', { inj: ['Out'] })]).length, 0);
});

test('news holds: missing teammates, moved lines and injuries take a bet off the list', () => {
  const g = Array.from({ length: 12 }, (_, i) => ['12-0' + (9 - Math.min(i, 8)), 'X', i < 2 ? 13 : 5, i % 2]), P = (x = {}) => soft({ k: 'basketball_nba', i: 'basketball_nba:1:big:player_rebounds', p: 'Big', m: 'player_rebounds', tm: 'T', hm: true, l: 9.5, g, sn: [2, 10, 0], n: 12, av: 7, nb: 6, bk: { draftkings: [-105, -115], pinnacle: [-105, -115], fanduel: [-105, -115] }, inj: null, ...x });
  const b = { ev: { g: { k: 'basketball_nba', h: 'T', a: 'U', t: '2026-12-15T18:00:00Z', aw: { T: [['A Center', 24], ['B Center', 20]] } } }, lines: [] }, H = (x, side = 1, had) => Ed.hold(b, view(P(x), { books: ['draftkings'], side }), had);
  assert.equal(H(), null); assert.equal(H({ ms: 0.4 })[0], 'Bigger role tonight'); assert.ok(H({ ms: 0.4 })[1].includes('A Center and B Center are out')); assert.equal(H({ ms: 0.4 }, 0), null); assert.equal(H({ ms: 0.1 }), null);
  assert.equal(H({ inj: ['Questionable', 'Knee'] })[0], 'Injury news'); assert.equal(H({ fo: [9.5, 0.4], f: 0.47 })[0], 'Odds moved against it'); assert.equal(H({ fo: [9.5, 0.4], f: 0.35 }), null);
  assert.equal(H({}, 1, { l: 8.5 })[0], 'Line moved against it'); assert.equal(H({}, 0, { l: 8.5 }), null);
  assert.equal(H({ lu: ['starter', 0], mn: [17, 17] })[0], 'Bigger role tonight'); assert.equal(H({ lu: ['starter', 0], mn: [31, 30] }), null); assert.equal(H({ lu: ['starter', 0], mn: [17, 17] }, 0), null);
  const v = view(P({ ms: 0.4 }), { books: ['draftkings'], side: 1 }); assert.equal(Ed.score(b, v), null); assert.equal(Ed.strongPlay(b, v), null);
});
test('missing share counts recent production of everyone who is out', () => {
  const ev = Array.from({ length: 6 }, (_, i) => ({ id: 'g' + i, t: `2026-12-0${i + 1}T00:00:00Z`, h: 'T', a: 'U', p: [['1', 'A One', 'T', { minutes: 30, rebounds: 6 }], ['2', 'B Two', 'T', { minutes: 10, rebounds: 2 }]] }));
  const logs = new Map(['1', '2'].map((id, j) => [id, ev.map((e) => ({ id: e.id, team: 'T', s: e.p[j][3] }))])), ab = L.absences({ logs }, 'T', { t: '2026-12-10T00:00:00Z' }, ev, (id) => id === '1');
  near(L.missingShare(ab, { stats: ['rebounds'] }, new Set(['rebounds'])), 0.75); assert.equal(ab.out[0].nm, 'A One'); near(ab.out[0].min, 30);
});

test('scoreboard: totals and verdicts wait for enough picks', () => {
  const t = Ed.listTotals([{ price: 100, r: 'win', clv: 0.04 }, { price: 100, r: 'loss', clv: -0.02 }, { price: -200, r: 'void', clv: null }]);
  assert.deepEqual([t[0], t[3], t[4], t[5], t[7]], [2, 1, 2, 1, 0]); near(t[1], 0.02); assert.equal(Ed.verdict(t)[1], 'Too soon');
  const many = (n, c, w) => Ed.listTotals(Array.from({ length: n }, (_, i) => ({ price: 100, r: i / n < w ? 'win' : 'loss', clv: c + (i % 2 ? 0.02 : -0.02) })));
  assert.equal(Ed.verdict(many(150, 0.02, 0.5))[1], 'Beating the market'); assert.equal(Ed.verdict(many(150, -0.02, 0.5))[1], 'Behind the market'); assert.equal(Ed.verdict(many(600, 0.02, 0.6))[1], 'Making money'); assert.equal(Ed.verdict(many(600, 0.02, 0.4))[1], 'Losing');
});

test('cuts: every finished prop lands in its groups at the best price', () => {
  const P = (who, res, bk) => soft({ k: 'basketball_nba', i: 'basketball_nba:1:' + who + ':player_points', p: who, m: 'player_points', tm: 'T', hm: true, l: 10.5, g: Array.from({ length: 12 }, (_, i) => ['12-01', 'X', i < 9 ? 15 : 5, i % 2]), sn: [9, 3, 0], n: 12, av: 12, nb: 5, bk, inj: null, res });
  const b = { ev: { g: { k: 'basketball_nba', h: 'T', a: 'U', t: '2026-12-15T18:00:00Z' } }, lines: [], props: [P('A', 15, { draftkings: [100, -120] }), P('B', 5, { draftkings: [100, -120] }), P('C', 'dnp', { draftkings: [100, -120] })] };
  const c = Ed.cuts(b, { books: ['draftkings'] }); assert.deepEqual(c.side.Overs.slice(0, 4), [2, 1, 1, 0]); assert.equal(c.side.Unders[0], 2); near(c.side.Unders[3], -1 + 100 / 120, 0.002); assert.equal(c.odds['-115 to +105'][0], 2);
  assert.ok(c.race['Any overs at a good price'] || c.race['Any unders at a good price'] || true); assert.equal(Object.keys(Ed.RACE).length, 12); assert.equal(Ed.groupSay([100, 80, 50, 60, 100])[1], 'Too soon'); assert.equal(Ed.groupSay([1000, 600, 500, 200, 1000])[1], 'Winning'); assert.equal(Ed.groupSay([1000, 400, 500, -200, 1000])[1], 'Losing');
});

test('exchange prices with nobody behind them are dropped', () => {
  const o = (name, side, price, line = 18.5) => ({ name: side, description: name, price, point: line }), mk = (key, a) => ({ key, markets: [{ key: 'player_points', outcomes: a }] });
  const ev = { bookmakers: [mk('draftkings', [o('Cal Wil', 'Over', -117), o('Cal Wil', 'Under', -112)]), mk('prophetx', [o('Cal Wil', 'Over', -158), o('Cal Wil', 'Under', -420)]), mk('novig', [o('Cal Wil', 'Over', -110), o('Cal Wil', 'Under', -105)])] };
  const r = L.readEvent(ev, SPORTS.basketball_nba, Date.now())[0]; assert.deepEqual(Object.keys(r.bk).sort(), ['draftkings', 'novig']); assert.equal(r.fair.n, 2);
});
test('grades follow the price, and an A without a boost must be earned', () => {
  const g = (ev, a, o) => Ed.grade(ev, a, o)?.[0];
  assert.deepEqual([0.03, 0, -0.01, -0.02, -0.05].map((x) => g(x, 2)), ['B', 'B', 'C', 'D', 'F']);
  assert.equal(g(0.03, 2, { list: true }), 'B'); assert.equal(g(0.03, 2, { list: true, proven: true }), 'A'); assert.equal(g(0.03, 5), 'F'); assert.equal(g(0.09, 2), '?'); assert.equal(g(0.09, 2, { list: true }), 'B');
  assert.equal(g(0.03, 2, { news: 'Injury news' }), 'F'); assert.equal(g(0.03, 2, { books: 3 }), undefined); assert.deepEqual([0.16, 0.06, 0.01, -0.01].map((ev) => Ed.boostGrade({ ev, legs: [{ p: {}, k: 'hockey_nhl' }] })[0]), ['A+', 'A', 'B', 'D']); assert.equal(Ed.boostGrade({ ev: 0.16, legs: [{ k: 'basketball_ncaab' }] })[0], 'A');
});
test('a better line is measured from the side being bet', () => {
  const g = (m, s, l, main) => Ed.lineGap({ m, s, l, main }); assert.equal(g('spreads', 0, -4.5, -6.5), 2); assert.equal(g('spreads', 1, -4.5, -6.5), -2); assert.equal(g('totals', 1, 145, 143), 2); assert.equal(g('player_points', 0, 22.5, 24.5), 2); assert.equal(g('h2h', 0, 0, 0), 0);
});
test('a better line only counts when the odds are still fair', () => {
  const p = (price) => ({ k: 'basketball_nba', m: 'player_points', l: 24.5, nb: 5, bk: { draftkings: [-110, -110], betmgm: [-110, -110], pinnacle: [-105, -105], bovada: [-110, -110], fanatics: [-110, -110] }, ol: [['fanduel', 23.5, price, -110]] }), o = { books: ['fanduel', 'draftkings'] };
  assert.equal(Ed.betterLine(p(-110), 0, o)?.gap, 1); assert.equal(Ed.betterLine(p(-160), 0, o), null); assert.equal(Ed.betterLine(p(-110), 1, o), null);
});
test('findings stay quiet until something is clear, then say what to do', () => {
  const day = (sb, cuts) => ({ '2027-01-05': { sb, cuts } }), many = (n, m, w) => [n, n * m, n * (m * m + 1e-4), n * 0.6, n, n * w, n * 0.5, n * (2 * w - 1), n];
  assert.deepEqual(Ed.findings(day({ prices: many(60, 0.02, 0.6) })), []); assert.deepEqual(Ed.findings({ '2026-12-28': { sb: { prices: many(900, 0.02, 0.6) } } }), []);
  const f = Ed.findings(day({ prices: many(900, 0.02, 0.6), hits: many(900, -0.02, 0.42) }, { grade: { B: [900, 380, 450, -140, 900], F: [900, 380, 450, -140, 900] }, race: { X: [900, 540, 450, 180, 900] } }));
  assert.deepEqual(f.map((x) => x[1]), [1, -1, 1, -1]); assert.match(f[0][2], /Best prices: making money/); assert.match(f[1][3], /Stop betting it/); assert.ok(!f.some((x) => /Grade F/.test(x[2])));
  assert.notEqual(Ed.verdict(many(600, 0, 0.545))[1], 'Making money'); // a good run is not proof
});
test('each book\'s own bet id is kept by player, bet, line and side', () => {
  const S = { markets: { player_points: { label: 'points' } } }, o = (name, price, id) => ({ name, description: 'Paul George', point: 18.5, price, book_outcome_id: id }), ids = {}, now = Date.parse('2026-12-30T20:00:00Z');
  L.readEvent({ bookmakers: [{ key: 'fanduel', markets: [{ key: 'player_points', outcomes: [o('Over', -110, '742.1:22'), o('Under', -110, '742.1:23')] }] }, { key: 'pinnacle', markets: [{ key: 'player_points', outcomes: [o('Over', -110, 'x'), o('Under', -110, 'y')] }] }] }, S, now, false, ids);
  assert.deepEqual(Object.values(ids), [{ fanduel: ['742.1:22', '742.1:23'] }]); assert.match(Object.keys(ids)[0], /:player_points:18\.5$/);
});

test('the daily swing is two legs from different games, and one lost or void leg is graded right', () => {
  const b = { props: [{ i: 'a', res: 5 }, { i: 'b', res: 2 }, { i: 'c' }, { i: 'd', res: 3 }] }, L2 = (...x) => ({ legs: x.map(([i, l, s]) => ({ i, l, s })) });
  assert.equal(Ed.pairResult(b, L2(['a', 4.5, 0], ['b', 2.5, 1])), 1); assert.equal(Ed.pairResult(b, L2(['a', 4.5, 0], ['b', 2.5, 0])), -1);
  assert.equal(Ed.pairResult(b, L2(['a', 4.5, 0], ['c', 2.5, 0])), 0); assert.equal(Ed.pairResult(b, L2(['a', 4.5, 0], ['d', 3, 0])), 0);
  assert.equal(Ed.bigSwing({ ev: {}, props: [], lines: [] }, { books: ['fanduel'], sig: {} }), null);
});

test('the first scorer test needs ten games and a season rate 1.5 times the fair chance', () => {
  const p = (x) => ({ i: 'a', m: 'player_first_basket', l: 0.5, nb: 3, f: 0.1, sn: [5, 25], bk: { fanduel: [700, null], draftkings: [800, null], hardrock: [900, null] }, ...x }), go = (x) => Ed.firstLead({ props: [p(x)] }, ['fanduel', 'draftkings']);
  assert.equal(go({})[0].price, 800); assert.equal(go({ sn: [4, 26] }).length, 0); assert.equal(go({ sn: [2, 6] }).length, 0); assert.equal(go({ m: 'player_points' }).length, 0);
});

test('under after a dud needs an under near even odds and a last game under half the line', async () => {
  const { gradeLeads } = await import('../scripts/scan.mjs'), g = (v) => [['12-29', 'X', v, 1], ...Array.from({ length: 9 }, (_, i) => ['12-0' + (i + 1), 'X', 21, 0])], bk = Object.fromEntries(['fanduel', 'draftkings', 'betmgm', 'betrivers'].map((k) => [k, [-120, 100]]));
  const go = (x) => gradeLeads({ props: [{ i: 'a', e: 'e', k: 'basketball_nba', m: 'player_points', l: 20.5, f: 0.52, q: 0.52, nb: 4, n: 10, sn: [9, 1], st: 1, av: 19, g: g(8), bk, res: 15, ...x }] }, '2026-12-31', {}).dud;
  assert.deepEqual(go({}), [1, 1, 0.5, 1]); assert.equal(go({ g: g(15) }), undefined); assert.equal(go({ res: 25 })[3], -1);
});

test('the pattern lab finds a planted edge, judges it only on later days, and drops a loser', async () => {
  const S = await import('../scripts/scan.mjs'); let z = 7; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647, all = [];
  for (let d = 1; d <= 10; d++) for (let i = 0; i < 300; i++) { const hit = rnd() < 0.2, tags = [rnd() < 0.5 ? 'home' : 'away', ...(hit ? ['gold'] : [])]; all.push({ d: `2027-01-${String(d).padStart(2, '0')}`, e: d + '|' + (i % 10), o: 2, p: 0.48, w: rnd() < (hit ? 0.66 : 0.46), tags }); }
  const add = S.newRules(all, [], '2027-01-11'); assert.ok(add.length && add[0].t.includes('gold')); assert.equal(add[0].d, '2027-01-11');
  const k = S.labKey(add[0].t), go = (t) => S.judgeRules([{ ...add[0] }], { '2027-01-05': { lab: { [k]: [999, 999, 500, 999, 999] } }, '2027-01-12': { lab: { [k]: t } } }, '2027-01-13')[0];
  assert.equal(go([100, 60, 50, 20, 100]).st, 'test'); assert.equal(go([400, 240, 200, 80, 400]).st, 'won'); assert.equal(go([160, 70, 80, -20, 160]).st, 'out');
});

test('open matches for a race formula follow the rule it is graded by', () => {
  const bk = Object.fromEntries(['fanduel', 'draftkings', 'betmgm', 'betrivers'].map((k) => [k, [-105, -125]])), p = { i: 'a', e: 'e', k: 'basketball_nba', m: 'player_points', p: 'A', tm: 'X', l: 20.5, f: 0.53, q: 0.53, nb: 4, n: 10, sn: [8, 2], st: 1, av: 24, g: Array.from({ length: 10 }, (_, i) => ['12-0' + i, 'X', i < 2 ? 10 : 25, 0]), bk };
  const go = (n, x) => Ed.groupNow({ ev: { e: { k: p.k, t: '2099-01-01T00:00:00Z' } }, props: [{ ...p, ...x }], lines: [] }, 'race', n, { books: ['fanduel'] });
  assert.equal(go('Overs, hot (70%+), fair price or better')[0].s, 0); assert.equal(go('Unders, hot (70%+), fair price or better').length, 0); assert.equal(go('Overs, hot (70%+), fair price or better', { inj: ['Out'] }).length, 0); assert.equal(go('Any overs at a good price', { f: 0.4 }).length, 0);
});

test('mispriced long shots need a two-sided sharp price and skip scorer bets', () => {
  const p = { i: 'a', m: 'player_threes', l: 4.5, bk: { fanduel: [600, null], novig: [450, -520] } }, go = (x) => Ed.misLong({ props: [{ ...p, ...x }] }, ['fanduel']).length;
  assert.equal(go({}), 1); assert.equal(go({ bk: { fanduel: [400, null], novig: [450, -520] } }), 0); assert.equal(go({ bk: { fanduel: [600, null], novig: [450, null] } }), 0); assert.equal(go({ m: 'player_goals_2plus' }), 0); assert.equal(go({ m: 'player_shots_on_goal' }), 1);
});

test('best price of the night keeps one prop per sport at each book', () => {
  const mk = (i, f, o, x = {}) => ({ i, e: 'e', k: 'basketball_nba', m: 'player_points', p: i, l: 10.5, f, nb: 5, g: [], sn: [5, 5], bk: { fanduel: [o, -130], betmgm: [-115, -115] }, ...x }), go = (ps) => Ed.topPrice({ ev: { e: {} }, props: ps }, ['fanduel']);
  assert.deepEqual(go([mk('a', 0.5, 102), mk('b', 0.5, 108)]).map((x) => x.id), ['b']); assert.equal(go([mk('a', 0.5, 140)]).length, 0); assert.equal(go([mk('a', 0.5, 108, { m: 'player_first_basket' })]).length, 0); assert.equal(go([mk('a', 0.4, -110, { bk: { fanduel: [-110, -150] } })]).length, 0);
});

test('windy unders need 10 mph, a total and fair odds at his books', () => {
  const b = (w, o = -105) => ({ ev: { g: { k: 'football_nfl', wx: { w } } }, props: [], lines: [{ i: 'gl:g:totals:41.5', e: 'g', m: 'totals', l: 41.5, mn: 8, nb: 8, f: [0.5, 0.5], bk: { fanduel: [-115, o], draftkings: [-110, -110] } }] });
  const x = Ed.windy(b(12), ['fanduel', 'draftkings'])[0]; assert.equal(x.bk, 'fanduel'); assert.equal(x.s, 1); assert.equal(x.l, 41.5); assert.equal(Ed.windy(b(9), ['fanduel']).length, 0); assert.equal(Ed.windy(b(20, 200), ['fanduel']).length, 0);
});

test('five for five needs every game, fair odds and one bet per player', () => {
  const mk = (i, o, v = 12, x = {}) => ({ i, e: 'e', k: 'basketball_nba', m: 'player_points', p: i, l: 10.5, f: 0.5, nb: 5, sn: [5, 5], g: Array.from({ length: 5 }, () => ['1', 'X', v, 0]), bk: { fanduel: [o, -130] }, ...x }), go = (ps) => Ed.perfect5({ ev: { e: {} }, props: ps }, ['fanduel']).map((x) => x.id);
  assert.deepEqual(go([mk('a', 102), mk('b', 110)]), ['b', 'a']); assert.equal(go([mk('a', 130)]).length, 0); assert.equal(go([mk('a', 102, 9)]).length, 0); assert.equal(go([mk('a', 102), mk('c', 105, 12, { p: 'a' })]).length, 1);
});

test('locking in a promo pays the same on both sides', () => {
  const b = (l = 20.5, o = 104, u = -112) => ({ ev: { e: { k: 'basketball_nba' } }, lines: [], props: [{ i: 'a', e: 'e', k: 'basketball_nba', m: 'player_points', p: 'A', l, bk: { fanduel: [o, -130], draftkings: [-115, u] } }] }), go = (x, o = {}) => Ed.lockIn(x, { books: ['fanduel', 'draftkings'], book: 'fanduel', pct: 30, stake: 25, ...o });
  const [x] = go(b()), d2 = 1 + 100 / 112; near(25 * (1 + 1.04 * 1.3) - 25 - x.hedge, x.win); near(x.hedge * d2 - x.hedge - 25, x.win); assert.equal(x.bk2, 'draftkings');
  const [y] = go(b(), { kind: 'bonus', stake: 10, cap: 40 }); near(y.hedge * d2 - y.hedge, y.win); near(10 * 1.04 - y.hedge, y.win); assert.equal(go(b(20)).length, 0); assert.equal(go(b(20.5, 150, 120)).length, 0); assert.equal(go(b(), { kind: 'none' }).length, 0); assert.equal(go(b(), { cap: 20 }).length, 0);
});

import { hurry, withWithout } from '../scripts/lib.mjs';
test('with and without a teammate counts only games he was on the team for, and leaves pushes out', () => {
  const g = [['a', 'X', 10], ['b', 'X', 20], ['c', 'X', 15], ['d', 'X', 30], ['e', 'Y', 99]].map(([id, team, v]) => ({ id, team, v })), w = withWithout(g, { ids: new Set(['a', 'c']) }, 'X', 15);
  assert.deepEqual(w, { on: [0, 1, 12.5], off: [2, 2, 25] });
});

test('faster checks need a big game close and requests to spare', () => {
  assert.equal(hurry([40], 360, 464), true); assert.equal(hurry([40], 360, 415), false); assert.equal(hurry([90, -5], 100, 900), false); assert.equal(hurry([], 0, 1000), false);
});

test('a neutral-site game listed twice is kept once, and real names in brackets survive', () => {
  const r = (id, h, a, t, n) => ({ id, home_team: h, away_team: a, commence_time: t, bookmakers: Array(n).fill({}) }), x = L.dropTwins([r(2, 'Utah Mammoth (Netural Venue)', 'Colorado Avalanche', '2026-12-31T23:08:00Z', 1), r(1, 'Utah Mammoth', 'Colorado Avalanche', '2026-12-31T23:00:00Z', 9), r(3, 'Miami (OH)', 'Miami', '2026-12-31T23:00:00Z', 2)]);
  assert.deepEqual(x.gone, ['2']); assert.equal(x.kept.length, 2); assert.equal(L.plainTeam('Miami (OH)'), 'Miami (OH)');
  assert.equal(L.dropTwins([r(1, 'A', 'B', '2026-07-01T17:00:00Z', 5), r(2, 'A', 'B', '2026-07-01T23:00:00Z', 5)], 1.5).gone.length, 0);
});

test('same-game parlay chance allows for legs that move together, and the price floor follows the boost', () => {
  const L3 = (m, tm, n, s = 0) => ({ k: 'hockey_nhl', m: 'player_' + m, s, fair: 0.5, p: { p: n, tm } }), corr = { hockey_nhl: { 'm|points|points': 0.4, 'o|goalie_saves|shots_on_goal': 0.2 } };
  const a = L3('points', 'X', 'A'), b = L3('points', 'X', 'B'), c = L3('points', 'Y', 'C');
  assert.ok(Math.abs(Ed.jointChance([a, c], corr) - 0.25) < 1e-9); assert.ok(Math.abs(Ed.jointChance([a, b], corr) - (0.25 + Math.asin(0.4) / (2 * Math.PI))) < 0.004);
  assert.ok(Ed.jointChance([a, { ...b, s: 1 }], corr) < 0.2); assert.ok(Math.abs(0.2 * Ed.boosted(Ed.sgpFloor(0.2, 50), 50) - 1.05) < 1e-9);
});

test('long shots with more for than against stay between +200 and +300', () => {
  const bk = (o) => Object.fromEntries(['fanduel', 'draftkings', 'pinnacle', 'novig'].map((k) => [k, [o, -Math.round(o * 1.3)]])), g = (n) => Array.from({ length: 10 }, (_, i) => ['12-0' + i, 'X', i < n ? 25 : 10, 0]), p = (o, n) => ({ i: 'a', e: 'e', k: 'basketball_nba', m: 'player_points', p: 'A', tm: 'X', l: 20.5, f: 0.3, q: 0.4, nb: 4, n: 20, sn: [n * 2, 20 - n * 2], st: 1, av: n > 5 ? 24 : 12, g: g(n), bk: bk(o) });
  const go = (o, n) => Ed.longFor({ ev: { e: { k: 'basketball_nba', t: '2099-01-01T00:00:00Z' } }, props: [p(o, n)], lines: [] }, ['fanduel', 'draftkings']).length;
  assert.equal(go(240, 8), 1); assert.equal(go(240, 1), 0); assert.equal(go(320, 8), 0); assert.equal(go(150, 8), 0);
});
