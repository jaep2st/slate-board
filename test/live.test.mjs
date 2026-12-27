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
