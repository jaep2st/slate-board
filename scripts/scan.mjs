// A wide search for patterns, with a luck check. Patterns are found on one set of games and judged on games they never saw.
import { view, dec } from '../site/core.js';
import { betterLine } from '../site/edge.js';
import { DEFAULT_BOOKS } from './config.mjs';

const day = (d) => Date.parse(d + 'T12:00:00Z') / 864e5, SHARP = ['pinnacle', 'novig', 'prophetx'];
/** One side of one prop as a bet, with every fact known before the game as a tag. */
export function bets(b, d, steps) {
  const out = [];
  for (const p of b.props) {
    if (typeof p.res !== 'number' || p.res === p.l || p.nb < 4 || p.alt || p.fe || p.lv || p.off || p.inj || !(p.n >= 8) || !/basketball_nba|hockey_nhl/.test(p.k)) continue;
    for (const s of [0, 1]) {
      const v = view(p, { books: DEFAULT_BOOKS, side: s }); if (v.best == null || v.priceEv == null || v.priceEv > 0.07) continue; const o = dec(v.best); if (o < 1.4 || o > 4) continue;
      const T = [], t = (c, n) => { if (c) T.push(n); }, sg = s ? -1 : 1, g = p.g || [], r10 = v.l10[1] >= 8 ? v.l10[0] / v.l10[1] : null, r5 = v.l5[1] >= 4 ? v.l5[0] / v.l5[1] : null, sr = v.season[1] >= 10 ? v.season[0] / v.season[1] : null, av = p.av, x = v.priceEv;
      T.push(p.k === 'hockey_nhl' ? 'NHL' : 'NBA', 'stat:' + p.m.replace('player_', ''), s ? 'under' : 'over', 'book:' + v.book);
      t(o < 1.7, 'odds under -143'); t(o >= 1.7 && o < 1.95, 'odds -143 to -106'); t(o >= 1.95 && o < 2.25, 'odds -105 to +124'); t(o >= 2.25, 'odds +125 and up');
      t(x >= 0, 'good price'); t(x >= -0.02, 'fair price or better'); t(x < -0.05, '5%+ overpriced');
      if (r10 != null) { t(r10 >= 0.7, 'hit 70%+ of last 10'); t(r10 <= 0.3, 'hit 30% or less of last 10'); } if (r5 != null) { t(r5 >= 0.8, 'hit 80%+ of last 5'); t(r5 <= 0.2, 'hit 20% or less of last 5'); }
      if (sr != null) { t(sr >= 0.6, 'season rate 60%+'); t(sr <= 0.4, 'season rate 40% or less'); if (r5 != null) { t(sr >= 0.55 && r5 <= 0.4, 'good season, cold now'); t(sr <= 0.45 && r5 >= 0.6, 'poor season, hot now'); } }
      if (av != null) { const c = (sg * (av - p.l)) / Math.max(1, p.l); t(c >= 0.12, 'average well past the line'); t(c <= -0.12, 'average well short of the line'); }
      t(p.hm === true, 'home'); t(p.hm === false, 'away');
      if (p.op) { const q = p.op.r / p.op.of, easy = s ? 1 - q : q; t(easy >= 0.7, 'easy opponent'); t(easy <= 0.3, 'tough opponent'); }
      if (p.mn) { const m = p.mn[0] / p.mn[1]; t(m >= 1.08, 'minutes rising'); t(m <= 0.92, 'minutes falling'); t(p.mn[1] >= 32, '32+ minutes'); t(p.mn[1] < 24, 'under 24 minutes'); }
      if (p.ms != null) { t(p.ms >= 0.15, 'teammates missing 15%+'); t(p.ms === 0, 'full team'); }
      if (g[0]?.[0]) { const y = d.slice(0, 4), a = day(`${y}-${g[0][0]}`), rest = Math.round(day(d) - a); t(rest === 1, 'played yesterday'); t(rest >= 3 && rest < 12, '3+ days off'); const last = sg * (g[0][2] - p.l); t(last > 0.5 * p.l, 'last game far past'); t(last < -0.5 * p.l, 'last game far short'); }
      if (g.length >= 8) { const xs = g.slice(0, 10).map((z) => z[2]), m = xs.reduce((q, z) => q + z, 0) / xs.length, sd = Math.sqrt(xs.reduce((q, z) => q + (z - m) ** 2, 0) / xs.length) / Math.max(1, m); t(sd < 0.35, 'steady player'); t(sd > 0.7, 'streaky player'); }
      const sh = SHARP.map((k) => p.bk[k]).filter((z) => z?.[0] != null && z?.[1] != null).map((z) => { const a = 1 / dec(z[0]), c = 1 / dec(z[1]); return (s ? c : a) / (a + c); }); if (sh.length) { const e = (sh.reduce((q, z) => q + z, 0) / sh.length) * o - 1; t(e >= 0, 'sharp books say good'); t(e < -0.04, 'sharp books say bad'); }
      { const im = Object.values(p.bk).filter((z) => z?.[s] != null).map((z) => 1 / dec(z[s])); if (im.length >= 4) t(Math.max(...im) - Math.min(...im) >= 0.06, 'books disagree'); }
      t(p.ol?.length >= 2, 'several books use another line'); t(!!betterLine(p, s, { books: DEFAULT_BOOKS, steps }), 'easier line somewhere');
      if (p.k === 'basketball_nba') { t(p.m === 'player_points' && p.l >= 22, 'star line'); t(p.m === 'player_points' && p.l < 11, 'role player line'); }
      const wd = new Date(d + 'T12:00:00Z').getUTCDay(); t(wd === 0 || wd === 6, 'weekend');
      out.push({ d, e: p.e, o, p: s ? 1 - p.f : p.f, w: p.res > p.l === !s, tags: T });
    }
  }
  return out;
}
const stat = (xs, win) => { const G = new Map(); let n = 0, u = 0, wn = 0; for (const x of xs) { const w = win(x), y = w ? x.o - 1 : -1; n++; u += y; wn += +w; const g = G.get(x.e) || [0, 0]; g[0]++; g[1] += y; G.set(x.e, g); } const m = n ? u / n : 0; let q = 0; for (const g of G.values()) q += (g[1] - m * g[0]) ** 2; const se = n ? Math.sqrt(q) / n : 9; return { n, wn, m, se, z: m / (se || 9), games: G.size }; };
/** Try every mix of up to three tags on the first set, and return the ones that looked good there. */
export function search(all, win, { min = 150, z = 2, max = 3 } = {}) {
  const ix = new Map(); all.forEach((x, i) => x.tags.forEach((t) => { if (!ix.has(t)) ix.set(t, []); ix.get(t).push(i); })); const N = all.length, u = new Float64Array(N); all.forEach((x, i) => { u[i] = win(x) ? x.o - 1 : -1; });
  const tags = [...ix].filter(([, a]) => a.length >= min).map(([t, a]) => { const m = new Uint8Array(N); for (const i of a) m[i] = 1; return [t, a, m]; }); const found = []; let tried = 0;
  const look = (names, a) => { tried++; let s = 0, q = 0; for (const i of a) { s += u[i]; q += u[i] * u[i]; } const m = s / a.length, se = Math.sqrt(q / a.length - m * m) / Math.sqrt(a.length); if (m > 0.02 && m / se >= z) { const r = stat(a.map((i) => all[i]), win); if (r.z >= z) found.push({ names, a, ...r }); } };
  const go = (from, names, a) => { for (let j = from; j < tags.length; j++) { const [t, b, m] = tags[j], c = a ? a.filter((i) => m[i]) : b; if (c.length < min || (a && c.length > 0.95 * a.length)) continue; look([...names, t], c); if (names.length + 1 < max) go(j + 1, [...names, t], c); } };
  go(0, [], null); found.sort((x, y) => y.z - x.z); const keep = []; // near copies of the same bets count once
  for (const f of found) { const S = new Set(f.a); if (!keep.some((k) => { let c = 0; for (const i of k.a) if (S.has(i)) c++; return c > 0.5 * Math.min(k.a.length, f.a.length); })) keep.push(f); }
  return { found, keep, tried };
}
export const pick = (all, names) => all.filter((x) => names.every((n) => x.tags.includes(n)));
const line = (r) => `${r.wn}/${r.n} ${(r.m * 100).toFixed(1)}% +-${(r.se * 100).toFixed(1)}`;
export function scan(first, second, fresh, log, sims = 30) {
  const real = (x) => x.w, J = (f, set, win) => stat(pick(set, f.names), win), pass = (r) => r.n >= 40 && r.m > 0 && r.z >= 1;
  for (const [nm, A, B] of [['forward', first, second], ['backward', second, first]]) {
    const R = search(A, real), ok = R.keep.map((f) => ({ f, b: J(f, B, real), c: J(f, fresh, real) }));
    log(`SCAN ${nm}: ${A.length} bets searched, ${R.tried} mixes tried, ${R.found.length} looked good, ${R.keep.length} different ones, ${ok.filter((x) => pass(x.b)).length} passed on the other half`);
    const all = stat(ok.flatMap((x) => pick(B, x.f.names)), real); log(`SCAN ${nm} all finds together on the other half: ${line(all)}`);
    for (const x of ok.slice(0, 40)) log(`SCAN ${nm} ${pass(x.b) ? 'PASS' : 'fail'} [${x.f.names.join(' + ')}] found ${line(x.f)} | other half ${line(x.b)} | Dec 26-30 ${line(x.c)}`);
    let kept = 0, good = 0, best = []; for (let s = 0; s < sims; s++) { const luck = new Map(), w = (x) => { if (!luck.has(x)) luck.set(x, Math.random() < x.p); return luck.get(x); }; const Q = search(A, w), k = Q.keep.filter((f) => pass(J(f, B, w))).length; kept += Q.keep.length; good += k; best.push(k); }
    log(`SCAN ${nm} luck check, ${sims} fake seasons with no real edge: ${(kept / sims).toFixed(1)} looked good, ${(good / sims).toFixed(1)} passed, most ${Math.max(...best)}`);
  }
  const P = search([...first, ...second], real, { min: 250, z: 2.5 }); log(`SCAN everything: ${P.keep.length} different mixes at 2.5 times the noise on all ${first.length + second.length}`);
  for (const f of P.keep.slice(0, 25)) log(`SCAN both [${f.names.join(' + ')}] ${line(f)} | half 1 ${line(J(f, first, real))} | half 2 ${line(J(f, second, real))} | Dec 26-30 ${line(J(f, fresh, real))}`);
}
/** The search's three survivors, fixed on Dec 31 before the games that judge them. Do not change them. */
export const LEADS = { dud: ['last game far past', 'under', 'odds -105 to +124'], cold: ['good season, cold now', 'home', 'minutes rising'], easy: ['season rate 60%+', 'easy opponent', 'minutes rising'] };
export function gradeLeads(b, d, steps) {
  const all = bets(b, d, steps), o = {}; for (const [k, names] of Object.entries(LEADS)) { const xs = pick(all, names); if (xs.length) o[k] = xs.reduce((t, x) => [t[0] + 1, t[1] + +x.w, t[2] + 1 / x.o, t[3] + (x.w ? x.o - 1 : -1)], [0, 0, 0, 0]).map((x) => Math.round(x * 1e3) / 1e3); }
  return o;
}
