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
