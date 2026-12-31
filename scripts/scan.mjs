// A wide search for patterns, with a luck check. Patterns are found on one set of games and judged on games they never saw.
import { view, dec } from '../site/core.js';
import { tagBet, LEADS, intel } from '../site/edge.js';
import { DEFAULT_BOOKS } from './config.mjs';

const TWO = /basketball_nba|hockey_nhl/;
/** One side of every finished prop, with its facts. */
export function bets(b, d, steps, re = TWO) {
  const out = []; for (const p of b.props) { if (typeof p.res !== 'number' || p.res === p.l) continue; for (const s of [0, 1]) { const x = tagBet(p, s, d, { books: DEFAULT_BOOKS, steps, re }); if (x) out.push({ d, e: p.e, o: x.o, p: s ? 1 - p.f : p.f, w: p.res > p.l === !s, tags: x.tags }); } } return out;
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
export function gradeLeads(b, d, steps) {
  const all = bets(b, d, steps), o = {}; for (const [k, names] of Object.entries(LEADS)) { const xs = pick(all, names); if (xs.length) o[k] = xs.reduce((t, x) => [t[0] + 1, t[1] + +x.w, t[2] + 1 / x.o, t[3] + (x.w ? x.o - 1 : -1)], [0, 0, 0, 0]).map((x) => Math.round(x * 1e3) / 1e3); }
  return o;
}
const sum4 = (xs) => xs.reduce((t, x) => [t[0] + 1, t[1] + +x.w, t[2] + 1 / x.o, t[3] + (x.w ? x.o - 1 : -1), t[4] + (x.w ? (x.o - 1) ** 2 : 1)], [0, 0, 0, 0, 0]).map((x) => Math.round(x * 1e3) / 1e3);
export const labKey = (names) => names.join(' + ');
/** Once a week: look for up to three new patterns that held up in both the older and the newer half of the saved days. They are judged only on days from now on. */
export function newRules(all, rules, today, room = 12) {
  const ds = [...new Set(all.map((x) => x.d))].sort(), mid = ds[ds.length >> 1], A = all.filter((x) => x.d < mid), B = all.filter((x) => x.d >= mid), real = (x) => x.w, on = rules.filter((r) => r.st !== 'out'), out = [];
  if (ds.length < 7) return out; const near = (n) => { const S = new Set(pick(all, n)); return [...Object.values(LEADS), ...[...on, ...out].map((r) => r.t)].some((t) => { const q = pick(all, t); return q.filter((x) => S.has(x)).length > 0.5 * Math.min(q.length, S.size); }); };
  for (const f of search(all, real, { min: Math.max(150, Math.round(all.length / 100)), z: 2.5 }).keep) { if (on.length + out.length >= room || out.length >= 3) break; const [a, b] = [A, B].map((x) => stat(pick(x, f.names), real)); if (a.n < 50 || b.n < 50 || a.z < 1 || b.z < 1 || rules.some((r) => labKey(r.t) === labKey(f.names)) || near(f.names)) continue;
    out.push({ t: f.names, d: today, st: 'test', was: [f.n, Math.round(f.m * 1e3) / 1e3] }); }
  return out;
}
export function gradeLab(b, d, steps, rules) { const on = rules.filter((r) => r.st !== 'out' && d >= r.d), o = {}; if (!on.length) return null; const all = bets(b, d, steps, /./); for (const r of on) { const xs = pick(all, r.t); if (xs.length) o[labKey(r.t)] = sum4(xs); } return o; }
/** Passed needs 300 new bets and three times the noise, since many rules are checked every day. Dropped means behind after 150, or going nowhere after 60 days. */
export function judgeRules(rules, report, today) {
  for (const r of rules) { if (r.st === 'out') continue; const t = Object.entries(report).filter(([d]) => d >= r.d).map(([, x]) => x.lab?.[labKey(r.t)]).filter(Boolean).reduce((a, x) => a.map((v, i) => v + x[i]), [0, 0, 0, 0, 0]), [n, , , p, q] = t, m = n ? p / n : 0, se = n ? Math.sqrt(Math.max(1e-9, q / n - m * m) / n) : 9, age = (Date.parse(today) - Date.parse(r.d)) / 864e5;
    r.n = t.slice(0, 4); const st = (n >= 150 && m < 0) || (age > 60 && m < se) ? 'out' : n >= 300 && m > 3 * se ? 'won' : r.st === 'won' && m > se ? 'won' : 'test'; if (st !== r.st) { r.st = st; r.on = today; } }
  return rules;
}
/** Long shots split by facts for and against. Fixed on Dec 31 from Dec 26 to 30, before it was run on the past games. */
export function longFacts(b, put) {
  for (const p of b.props) { if (typeof p.res !== 'number' || p.res === p.l || p.off || p.lv || b.ev[p.e]?.late === 'live') continue;
    for (const s of [0, 1]) { const v = view(p, { books: DEFAULT_BOOKS, side: s }); if (v.best == null) continue; const o = dec(v.best); if (o < 3 || (s && /first|1st|last|_td|scorer|double/.test(p.m))) continue;
      let f; try { f = intel(b, { ...v, p: { ...p, res: null } }); } catch { continue; } const net = f.reduce((a, x) => a + Math.sign(x[0]), 0), u = p.res > p.l === !s ? o - 1 : -1, sc = /first|1st|last|_td|goal/.test(p.m) && !/shots_on|saves/.test(p.m), band = o < 4 ? '+200 to +300' : o < 6 ? '+300 to +500' : 'longer';
      put('all long shots', p.e, u); put(net > 0 ? 'more for' : net === 0 ? 'even' : 'more against', p.e, u); put(`${net > 0 ? 'more for' : 'not more for'}, ${band}`, p.e, u); if (net > 0) { put(`more for, ${sc ? 'scorers' : 'player stats'}`, p.e, u); if (o < 4) put(`more for, +200 to +300, ${sc ? 'scorers' : 'player stats'}`, p.e, u); if (net >= 2) put('2+ more for', p.e, u); if (v.priceEv != null) put(`more for, ${v.priceEv >= 0 ? 'good price' : v.priceEv >= -0.05 ? 'close to fair' : '5%+ overpriced'}`, p.e, u); } } }
}
export function longSay(T, log) { for (const [k, t] of Object.entries(T).sort()) { const v = Object.values(t), n = v.reduce((a, x) => a + x[0], 0), m = v.reduce((a, x) => a + x[1], 0) / n; log(`LONG ${k.padEnd(48)} ${v.reduce((a, x) => a + x[2], 0)}/${n} ${(m * 100).toFixed(1)}% +-${((100 * Math.sqrt(v.reduce((a, x) => a + (x[1] - m * x[0]) ** 2, 0))) / n).toFixed(1)}`); } }
