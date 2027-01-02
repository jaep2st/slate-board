// Finds a book whose price or number is out of line with everyone else. Shared by the page and the updater.
import { dec, view, hitList, pickSteady, pickBest } from './core.js?v=9771b5d95db3';

export const Phi = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), p = 0.3989423 * Math.exp((-x * x) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
export const inv = (p) => { let a = -5, b = 5; for (let i = 0; i < 32; i++) { const m = (a + b) / 2; if (Phi(m) < p) a = m; else b = m; } return (a + b) / 2; };
/** How much each book counts toward the fair price. The first three are the sharp ones. */
export const WEIGHT = { pinnacle: 3, novig: 2, prophetx: 2, fanduel: 1.5 }, SHARP = ['pinnacle', 'novig', 'prophetx'];
const dv = (o, u) => { if (o == null || u == null) return null; const a = 1 / dec(o), b = 1 / dec(u), s = a + b; return s < 0.97 || s > 1.3 ? null : a / s; };

/* What one step in the line is worth, by stat. Fitted on 2,300 pairs of quotes from Dec 26 to 28; the updater keeps refitting it. */
const nba = { points_rebounds_assists: 0.28, points: 0.39, points_rebounds: 0.3, points_assists: 0.32, rebounds: 0.74, rebounds_assists: 0.64, assists: 0.82, threes: 0.9 }, nfl = { reception_yds: 0.07, rush_yds: 0.13, rush_reception_yds: 0.07, pass_yds: 0.09, pass_rush_yds: 0.04, pass_attempts: 0.42, pass_completions: 0.6, rush_attempts: 0.58, receptions: 0.6 };
export const STEP = Object.fromEntries([['basketball_nba', nba], ['basketball_wnba', nba], ['basketball_ncaab', nba], ['football_nfl', nfl], ['football_ncaaf', nfl], ['hockey_nhl', { shots_on_goal: 0.82 }]].flatMap(([k, o]) => Object.entries(o).map(([m, v]) => [`${k}|player_${m}`, v])));
STEP['hockey_nhl|goalie_saves'] = 0.39;
/** Standard deviation of the final margin and total, for moving between spreads or totals. */
const SPREAD = { football_nfl: [13, 13.5], football_ncaaf: [16, 16.5], basketball_nba: [12.5, 18], basketball_wnba: [11.5, 16], basketball_ncaab: [11, 16.5], hockey_nhl: [null, 2.4], baseball_mlb: [null, 4.4] };
const root = (l, L) => 2 * (Math.sqrt(L + 0.5) - Math.sqrt(l + 0.5));

/** Change in the over's z-score from line l to line L, or null when we can't say. */
export function shift(k, m, l, L, steps = STEP) {
  if (l === L) return 0;
  let z;
  if (m === 'spreads') { const s = SPREAD[k]?.[0]; if (!s) return null; z = (L - l) / s; }
  else if (m === 'totals') { const s = SPREAD[k]?.[1]; if (!s) return null; z = -(L - l) / s; }
  else { const s = steps[`${k}|${m}`]; if (!s) return null; z = -s * root(l, L); }
  return Math.abs(z) <= 0.4 ? z : null; // too far apart to compare fairly
}
/** Every two-way quote on a prop, as [book, line, over, under, z]. */
export const quotes = (p) => Object.entries(p.bk).map(([b, x]) => [b, p.l, x[0], x[1]]).concat(p.ol || []).filter((x) => x[2] != null || x[3] != null).map((x) => { const f = dv(x[2], x[3]); return [x[0], x[1], x[2], x[3], f == null ? null : inv(f)]; });
/** The rest of the market's chance of the over at line L, leaving one book out. */
export function market(q, k, m, L, skip, steps) {
  let z = 0, w = 0, n = 0, sz = 0, sw = 0; const seen = new Set();
  for (const [b, l, , , v] of [...q].sort((x, y) => Math.abs(x[1] - L) - Math.abs(y[1] - L))) {
    if (b === skip || v == null || seen.has(b)) continue; const d = shift(k, m, l, L, steps); if (d == null) continue;
    seen.add(b); const W = WEIGHT[b] || 1; z += (v + d) * W; w += W; n++; if (SHARP.includes(b)) { sz += (v + d) * W; sw += W; }
  }
  return n ? { p: Phi(z / w), n, sharp: sw ? Phi(sz / sw) : null } : null;
}
/** Refit what a step is worth from the quotes on the boards, starting from what was already known. */
export function fitSteps(props, old = STEP) {
  const S = {};
  for (const p of props) { if (p.off || p.lv || p.alt || p.fe || !p.ol?.length || p.f == null || p.nb < 3) continue;
    for (const [, l, o, u] of p.ol) { const f = dv(o, u); if (f == null || l < 0) continue; const x = root(p.l, l), y = inv(f) - inv(p.f), s = (S[`${p.k}|${p.m}`] ??= [0, 0, 0]); if (Math.abs(y) > 1) continue; s[0] += x * x; s[1] -= x * y; s[2]++; } }
  const out = { ...STEP, ...old };
  for (const [g, [a, b, n]] of Object.entries(S)) { if (!out[g] && n < 20) continue; const hold = out[g] ? 0.5 : 0, v = (b + hold * (out[g] || 0)) / (a + hold); if (v > 0) out[g] = Math.round(v * 1000) / 1000; }
  return out;
}
/**
 * Books that stood still while the rest of the market moved at least 2.5 points since the last check.
 * Returns { book: [side that gained, how far, when it was first seen] } and tallies who was slow.
 */
export function slowBooks(was, now, k, m, books, at, steps, tally) {
  const a = quotes(was), b = quotes(now), out = {};
  for (const bk of books) {
    const x = a.find((q) => q[0] === bk), y = b.find((q) => q[0] === bk); if (!x || !y) continue;
    const same = x[1] === y[1] && x[2] === y[2] && x[3] === y[3], p0 = market(a, k, m, y[1], bk, steps), p1 = market(b, k, m, y[1], bk, steps); if (!p0 || !p1 || p1.n < 3 || p0.n < 3) continue;
    const move = p1.p - p0.p, kept = was.sl?.[bk];
    if (Math.abs(move) >= 0.025) { if (tally) { const t = (tally[bk] ??= [0, 0]); t[0]++; if (same) t[1]++; } if (same) out[bk] = [move > 0 ? 0 : 1, Math.round(Math.abs(move) * 1000) / 1000, at]; }
    else if (same && kept && at - kept[2] < 3 * 36e5) out[bk] = kept;
  }
  return Object.keys(out).length ? out : null;
}

export const RULES = { ev: 0.02, max: 0.1, min: -180, long: 200, books: 4 };
export const KIND = { slow: 'Slow book', num: 'Better number', price: 'Better price', line: 'Game line' };
function best(q, k, m, books, steps, sl, lag, ok) {
  let top = null;
  for (const [bk, l, o, u] of q) {
    if (!books.includes(bk) || lag?.includes(bk)) continue;
    let r; for (const s of [0, 1]) { const a = s ? u : o; if (a == null || dec(a) < dec(RULES.min) || dec(a) > dec(RULES.long)) continue;
      r ??= market(q, k, m, l, bk, steps); if (!r || r.n < RULES.books) break;
      const fair = s ? 1 - r.p : r.p, ev = fair * dec(a) - 1; if (ev < RULES.ev || ev > RULES.max) continue; // far better than everyone is usually an old price
      const sharp = r.sharp == null ? null : (s ? 1 - r.sharp : r.sharp) * dec(a) - 1; if (sharp == null ? r.n < 5 : sharp <= 0) continue;
      const x = { bk, l, s, price: a, fair, ev, n: r.n, sharp, slow: sl?.[bk]?.[0] === s ? sl[bk] : null, score: ev / (dec(a) - 1) }; if (ok && !ok(x)) continue;
      if (!top || x.score > top.score) top = x; }
  }
  return top;
}
/**
 * The one list: player props and game lines together. A play needs a price at least 2% better than the rest of the market,
 * sharp books on the same side, and history that doesn't disagree. Kinds of play that keep losing to the closing price are held back.
 */
export function topPlays(b, { books, sig = {}, now = Date.now(), shadow = false } = {}) {
  const all = [], open = (id) => { const e = b.ev[id]; return e && !e.st && Date.parse(e.t) > now; }, fresh = (at) => now - Date.parse(at) < 2.5 * 36e5, push = (x, base) => { const held = !!sig.kinds?.[base.kind]?.off; if (!held || shadow) all.push({ ...x, ...base, held, units: 0.5 }); };
  for (const p of b.props) {
    if (p.off || p.lv || p.alt || p.fe || p.inj || p.to || !p.tm || p.lu?.[0] === 'bench' || p.n < 10 || p.q == null || p.f == null || p.nb + (p.ol?.length || 0) < 5 || !open(p.e) || !fresh(p.at)) continue;
    const q = quotes(p), x = best(q, p.k, p.m, books, sig.steps, p.sl, b.ev[p.e].lag, (y) => (y.s ? p.f - p.q : p.q - p.f) >= 0); if (!x) continue;
    push(x, { id: p.i, p, k: p.k, e: p.e, m: p.m, main: p.l, hist: Math.abs(p.q - p.f), at: p.at, kind: x.slow ? 'slow' : x.l !== p.l ? 'num' : 'price' });
  }
  const G = {}; for (const x of b.lines || []) if (open(x.e) && fresh(x.at) && !(x.m === 'h2h' && Object.values(x.bk).some((y) => y.length > 2))) (G[x.e + '|' + x.m] ??= []).push(x);
  for (const xs of Object.values(G)) {
    const e = b.ev[xs[0].e], m = xs[0].m, main = [...xs].sort((x, y) => y.mn - x.mn)[0], q = xs.flatMap((x) => quotes({ bk: x.bk, l: x.l })), sl = xs.reduce((o, x) => ({ ...o, ...x.sl }), {});
    // Football lands on some margins far more than others, so a worse spread than everyone else's is never called a bargain.
    const x = best(q, e.k, m, books, sig.steps, sl, e.lag, (y) => m !== 'spreads' || (y.s ? y.l <= main.l : y.l >= main.l)); if (!x) continue;
    push(x, { id: `gl:${xs[0].e}:${m}:${x.l}`, k: e.k, e: xs[0].e, m, main: main.l, hist: null, at: main.at, kind: x.slow ? 'slow' : 'line' });
  }
  const signals = (x) => 1 + (x.sharp > 0) + (x.hist > 0.01) + !!x.slow; for (const x of all) x.agree = signals(x);
  all.sort((x, y) => x.held - y.held || y.agree - x.agree || y.score - x.score);
  const who = new Set(), games = {}, out = []; // one per player, two per game
  for (const x of all) { const w = x.e + (x.p ? x.p.p : x.m); if (who.has(w) || (games[x.e] || 0) >= 2) continue; who.add(w); games[x.e] = (games[x.e] || 0) + 1; out.push(x); }
  return out;
}
/** How much easier this number is than the one most books use. Zero for moneylines or the same number, below zero when it is harder. */
export const lineGap = (x) => (x.m === 'h2h' || x.main == null ? 0 : (x.m === 'spreads') === !x.s ? x.l - x.main : x.main - x.l);
/**
 * The best lead from past games (Dec 30): one of his books has an easier number on a player prop than most, and the odds are still fair or better after allowing for it.
 * Definition fixed before the confirmation test on new games: 5+ books, 4+ others to compare, odds from -200 to +150, no more than 15% better than fair.
 */
export function betterLine(p, s, { books, steps = STEP } = {}) {
  if (p.fe || p.alt || p.off || p.lv || p.nb + (p.ol?.length || 0) < 5) return null; const q = quotes(p); let top = null;
  for (const [bk, l, o, u] of q) { const a = s ? u : o; if (!books.includes(bk) || a == null) continue; const d = dec(a), gap = lineGap({ m: p.m, s, l, main: p.l }); if (d < 1.5 || d > 2.5 || !(gap > 0)) continue;
    const r = market(q, p.k, p.m, l, bk, steps); if (!r || r.n < 4) continue; const ev = (s ? 1 - r.p : r.p) * d - 1; if (ev <= 0.15 && (!top || ev > top.ev)) top = { bk, l, s, price: a, ev, gap, fair: s ? 1 - r.p : r.p, n: r.n, sharp: r.sharp == null ? null : (s ? 1 - r.sharp : r.sharp) * d - 1 }; }
  return top && top.ev >= 0 ? top : null;
}
/** What a price pays with a profit boost on it. Only the profit is boosted, not the stake. */
export const boosted = (d, pct) => 1 + (d - 1) * (1 + pct / 100);
/**
 * Best bets for a profit boost at one book. Every leg is priced by the other books, and legs come from different games,
 * since a same-game parlay can't be priced fairly from single odds. Ranked by what should grow a bankroll fastest after the boost.
 */
const npdf = (z) => Math.exp((-z * z) / 2) / 2.5066282746;
/** Where a chance sits on the bell curve. */
function nq(p) { const q = Math.min(p, 1 - p), t = Math.sqrt(-2 * Math.log(q)), z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t ** 3); return p < 0.5 ? -z : z; }
/** How two legs in one game move together, from this season's box scores (site/corr.json). Above zero means they help each other. */
export function legCorr(x, y, corr) { const t = corr?.[x.k]; if (!t || x.k !== y.k) return 0; const m = (q) => q.m.replace('player_', ''), r = t[`${x.p.tm === y.p.tm ? 'm' : 'o'}|${[m(x), m(y)].sort().join('|')}`] || 0; return x.s === y.s ? r : -r; }
/** Chance that every leg of a same-game parlay wins, allowing for how the legs move together. */
export function jointChance(xs, corr) {
  let p = xs.reduce((a, x) => a * x.fair, 1);
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) { const r = legCorr(xs[i], xs[j], corr); if (!r) continue; const [a, c] = [xs[i].fair, xs[j].fair], [u, v] = [nq(a), nq(c)]; p *= Math.max(0.2, (a * c + npdf(u) * npdf(v) * (r + (r * r * u * v) / 2)) / (a * c)); }
  return Math.min(p, ...xs.map((x) => x.fair));
}
const SGPCUT = 0.94; // books keep a little more on same-game parlays; this only shapes the guess at what the slip will show
/** Worst odds, before the boost, at which a same-game parlay is still worth it. */
export const sgpFloor = (chance, pct) => 1 + (1.05 / chance - 1) / (1 + pct / 100);
export function boostPlays(b, { same = false, game = '', corr = null, book, pct, legs = 1, sport = 'all', lo = 2, hi = 6, sig = {}, now = Date.now() }) {
  const band = (d) => [1.5, 1.7, 1.9, 2.15, 2.5].filter((x) => d >= x).length; // so short and long legs both get a look
  const best = new Map(), add = (who, x) => { const o = best.get(who); if (!o || x.ev > o.ev) best.set(who, x); };
  const good = (e, at, k) => { const g = b.ev[e]; return g && !g.st && Date.parse(g.t) > now && now - Date.parse(at) < 2.5 * 36e5 && (sport === 'all' || sport === k) && (!game || game === e) && !g.lag?.includes(book); };
  const price = (q, k, m, each) => {
    for (const [bk, l, o, u] of q) { if (bk !== book) continue; const r = market(q, k, m, l, bk, sig.steps); if (!r || r.n < RULES.books) continue;
      for (const s of [0, 1]) { const a = s ? u : o, d = a == null ? 0 : dec(a); if (d < (same ? 4 / 3 : 1.25) || d > (legs === 1 ? hi : 3)) continue;
        const raw = s ? 1 - r.p : r.p, fair = raw < 0.35 ? raw * (raw / 0.35) ** 0.12 : raw, ev = fair * d - 1, sharp = r.sharp == null ? 0 // long shots have hit less often than the books' prices say
          : (s ? 1 - r.sharp : r.sharp) * d - 1; if (ev > RULES.max || ev < -0.07 || sharp < -0.07) continue;
        each({ bk, l, s, price: a, d, fair, ev, n: r.n }); } }
  };
  for (const p of b.props) {
    if (p.off || p.lv || p.alt || p.fe || p.inj || p.to || !p.tm || p.lu?.[0] === 'bench' || p.n < 10 || p.q == null || p.f == null || !p.bk[book] && !p.ol?.some((x) => x[0] === book) || !good(p.e, p.at, p.k)) continue;
    price(quotes(p), p.k, p.m, (x) => { if ((x.s ? p.f - p.q : p.q - p.f) > -0.03) add(p.e + p.p + (legs > 1 ? band(x.d) : ''), { ...x, id: p.i, p, k: p.k, e: p.e, m: p.m }); }); // past games may not lean clearly the other way
  }
  if (legs === 1) { const G = {}; for (const x of b.lines || []) if (x.bk[book] && good(x.e, x.at, b.ev[x.e]?.k) && !Object.values(x.bk).some((y) => y.length > 2)) (G[x.e + '|' + x.m] ??= []).push(x);
    for (const [g, xs] of Object.entries(G)) { const k = b.ev[xs[0].e].k, m = xs[0].m; for (const x of xs) price(quotes({ bk: x.bk, l: x.l }), k, m, (y) => add(g, { ...y, id: x.i, k, e: x.e, m })); } }
  const wrap = (xs) => { const d = xs.reduce((a, x) => a * x.d, 1), chance = xs.reduce((a, x) => a * x.fair, 1), pay = boosted(d, pct); return { legs: xs, bk: book, d, pay, chance, ev: chance * pay - 1, plain: chance * d - 1 }; };
  const L = [...best.values()].sort((x, y) => y.ev - x.ev), all = [], ok = (w) => w.d >= lo - 1e-9 && w.d <= hi + 1e-9;
  if (same) { const G = {}; for (const x of L) { const g = (G[x.e] ??= []); if (g.filter((y) => y.d < 2 === x.d < 2).length < 10) g.push(x); } // short and long legs both get a look
    const sgp = (xs) => { const ind = xs.reduce((a, x) => a * x.d, 1), one = xs.reduce((a, x) => a * x.fair, 1), chance = jointChance(xs, corr), d = Math.max(1.5, ind * (one / chance) * SGPCUT), pay = boosted(d, pct), floor = Math.max(lo, sgpFloor(chance, pct)); return { legs: xs, bk: book, same: 1, d, pay, chance, floor, ev: chance * pay - 1, plain: chance * d - 1 }; };
    for (const C of Object.values(G)) { const go = (i, xs) => { if (xs.length === legs) { if (xs.some((x, i) => xs.some((y, j) => j > i && legCorr(x, y, corr) < -0.03))) return; const w = sgp(xs); if (ok(w) && w.d >= w.floor) all.push(w); return; } for (let j = i; j < C.length; j++) if (!xs.some((x) => x.p.p === C[j].p.p)) go(j + 1, [...xs, C[j]]); }; go(0, []); } }
  else if (legs === 1) all.push(...L.map((x) => wrap([x])).filter(ok));
  else { // the best few legs of each length are plenty to choose from
    const per = {}, size = {}, C = L.filter((x) => { const w = band(x.d), g = x.e + w; if ((per[g] || 0) >= 2 || (size[w] || 0) >= (legs > 3 ? 6 : 10)) return false; per[g] = (per[g] || 0) + 1; size[w] = (size[w] || 0) + 1; return true; });
    const go = (i, xs, games) => { if (xs.length === legs) { const w = wrap(xs); if (ok(w)) all.push(w); return; } for (let j = i; j < C.length; j++) if (!games.includes(C[j].e)) go(j + 1, [...xs, C[j]], [...games, C[j].e]); };
    go(0, [], []);
  }
  const grow = (w) => (w.ev > 0 ? w.ev ** 2 / (w.pay - 1) : w.ev); // longer odds add a sliver of return but lose far more often
  all.sort((x, y) => grow(y) - grow(x)); const out = [], used = new Set();
  for (const w of all) { if (same && !game && used.has(w.legs[0].e)) continue; if (same) used.add(w.legs[0].e); if (w.legs.filter((x) => used.has(x.id)).length > (legs === 1 ? 0 : Math.floor(legs / 3))) continue; w.legs.forEach((x) => used.add(x.id)); out.push(w); if (out.length >= (legs === 1 ? 5 : 3)) break; }
  return { plays: out, games: new Set(L.map((x) => x.e)).size };
}
/* ---------- Pattern facts, shared by the search, the updater and the page ---------- */
const day = (d) => Date.parse(d + 'T12:00:00Z') / 864e5;
/** The first search's three survivors, fixed on Dec 31 before the games that judge them. Do not change them. */
export const LEADS = { dud: ['last game far past', 'under', 'odds -105 to +124'], cold: ['good season, cold now', 'home', 'minutes rising'], easy: ['season rate 60%+', 'easy opponent', 'minutes rising'] };
/** One side of a prop as a bet, with every fact known before the game as a tag. Null when it can't be judged fairly. */
export function tagBet(p, s, d, { books, steps, re = /./ }) {
  if (p.nb < 4 || p.alt || p.fe || p.lv || p.off || p.inj || !(p.n >= 8) || !re.test(p.k)) return null;
  const v = view(p, { books, side: s }); if (v.best == null || v.priceEv == null || v.priceEv > 0.07) return null; const o = dec(v.best); if (o < 1.4 || o > 4) return null;
  const T = [], t = (c, n) => { if (c) T.push(n); }, sg = s ? -1 : 1, g = p.g || [], r10 = v.l10[1] >= 8 ? v.l10[0] / v.l10[1] : null, r5 = v.l5[1] >= 4 ? v.l5[0] / v.l5[1] : null, sr = v.season[1] >= 10 ? v.season[0] / v.season[1] : null, av = p.av, x = v.priceEv;
  T.push(p.k.split('_').at(-1).toUpperCase(), 'stat:' + p.m.replace('player_', ''), s ? 'under' : 'over', 'book:' + v.book);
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
  t(p.ol?.length >= 2, 'several books use another line'); t(!!betterLine(p, s, { books: books, steps }), 'easier line somewhere');
  if (p.k === 'basketball_nba') { t(p.m === 'player_points' && p.l >= 22, 'star line'); t(p.m === 'player_points' && p.l < 11, 'role player line'); }
  const wd = new Date(d + 'T12:00:00Z').getUTCDay(); t(wd === 0 || wd === 6, 'weekend');
  return { v, o, tags: T };
}
/** Paper test, fixed Dec 31: player stats at +250 or longer where a sharp book with both sides posted says his book pays too much. Scorer bets are left out, since they lost even then. */
export function misLong(b, books) {
  return b.props.flatMap((p) => { if (p.off || p.lv || p.inj || /first|1st|last|_td|goal(?!_?s?_against)|double|scorer/.test(p.m) && !/shots_on_goal/.test(p.m)) return [];
    const o = books.filter((k) => p.bk[k]?.[0] != null).map((k) => [k, p.bk[k][0]]).sort((x, y) => dec(y[1]) - dec(x[1]))[0]; if (!o || dec(o[1]) < 3.5) return [];
    const f = SHARP.map((k) => p.bk[k]).filter((x) => x?.[0] != null && x[1] != null).map((x) => [1 / dec(x[0]), 1 / dec(x[1])]).filter(([a, c]) => a + c > 0.97 && a + c < 1.12).map(([a, c]) => a / (a + c)); if (!f.length) return [];
    const fair = f.reduce((a, x) => a + x, 0) / f.length, ev = fair * dec(o[1]) - 1; return ev >= 0 ? [{ id: p.i, p, bk: o[0], price: o[1], ev, fair }] : []; });
}
/**
 * Lock in a profit: put a promo on one side and cash on the other side at a second book, same player or game, same number, so both results pay the same.
 * kind 'boost' = profit boost in cash, 'bonus' = bonus bet (stake not returned), 'none' = no promo. Half-point lines only, so nothing can push. Prices that already beat each other by over 3% are treated as old.
 */
export function lockIn(b, { books, book, kind = 'boost', pct = 30, stake = 25, cap = 60, lo = 2, ok = () => true }) {
  const out = [], see = (base, l, q) => { for (const s of [0, 1]) for (const [b1, x] of q) { if (x[s] == null || (book && b1 !== book)) continue; const o = dec(x[s]); if (kind !== 'none' && o < lo) continue;
    let h = null; for (const [b2, y] of q) if (b2 !== b1 && y[1 - s] != null && (!h || dec(y[1 - s]) > h.u)) h = { b2, u: dec(y[1 - s]), price: y[1 - s] }; if (!h || 1 / o + 1 / h.u < 0.97) continue;
    const back = kind === 'bonus' ? stake * (o - 1) : stake * (kind === 'boost' ? 1 + (o - 1) * (1 + pct / 100) : o), hedge = back / h.u, win = back - hedge - (kind === 'bonus' ? 0 : stake); if (hedge > cap || win <= 0) continue;
    out.push({ ...base, l, s, bk: b1, price: x[s], bk2: h.b2, price2: h.price, hedge, win, pay: back }); } };
  for (const p of b.props) { if (p.alt || p.fe || p.off || p.lv || p.inj || p.l % 1 !== 0.5 || !ok(p.e, p.at)) continue; const q = books.filter((k) => p.bk[k]?.[0] != null || p.bk[k]?.[1] != null).map((k) => [k, p.bk[k]]); if (q.length > 1) see({ id: p.i, p, e: p.e, k: p.k, m: p.m }, p.l, q); }
  for (const x of b.lines || []) { if (!ok(x.e, x.at) || (x.m !== 'h2h' && Math.abs(x.l % 1) !== 0.5) || Object.values(x.bk).some((y) => y.length > 2) || (x.m === 'h2h' && /soccer|football/.test(b.ev[x.e]?.k))) continue; const q = books.filter((k) => x.bk[k]).map((k) => [k, x.bk[k]]); if (q.length > 1) see({ id: x.i, e: x.e, k: b.ev[x.e]?.k, m: x.m }, x.l, q); }
  const who = new Set(); return out.sort((a, c) => c.win - a.win).filter((x) => { const k = x.e + (x.p?.p || '') + x.m; return !who.has(k) && who.add(k); });
}
/** Player stats that hit in all of the last five games and still pay -115 to +119: the five longest odds in each of the NBA, NHL and NFL, one per player. Comes from testing SportsChatPlace's player list on past games. Fixed Jan 1, 2027. Do not change it. */
export function perfect5(b, books, skip = () => false) {
  return ['basketball_nba', 'hockey_nhl', 'football_nfl'].flatMap((k) => { const xs = [];
    for (const p of b.props) { if (p.k !== k || p.alt || p.off || p.lv || p.inj || b.ev[p.e]?.late === 'live' || skip(p)) continue; const g = (p.g || []).slice(0, 5); if (g.length < 5) continue;
      for (const s of p.fe ? [0] : [0, 1]) { if (!g.every((x) => (s ? x[2] < p.l : x[2] > p.l))) continue; const v = view(p, { books, side: s }); if (v.best == null) continue; const d = dec(v.best); if (d >= 1.87 && d < 2.2) xs.push({ id: p.i, p, s, bk: v.book, price: v.best, ev: d - 1 }); } }
    const who = new Set(); return xs.sort((x, y) => y.ev - x.ev).filter((x) => !who.has(x.p.p) && who.add(x.p.p)).slice(0, 5); });
}
/** NFL unders when 10 mph or more of wind is forecast at an outdoor stadium. Tested on every NFL game since 1999: 1,034 of 1,882, +6.4%. Fixed Jan 1, 2027. Uses the total most books post, at the best odds among his books. */
export function windy(b, books) {
  return Object.entries(b.ev).flatMap(([e, v]) => { if (v.k !== 'football_nfl' || !(v.wx?.w >= 10)) return []; const x = mainRow(b, e, 'totals'); if (!x) return [];
    const o = books.filter((k) => x.bk[k]?.[1] != null).map((k) => [k, x.bk[k][1]]).sort((p, q) => dec(q[1]) - dec(p[1]))[0]; if (!o || dec(o[1]) < 1.7 || dec(o[1]) > 2.2) return [];
    return [{ id: x.i, e, k: v.k, m: 'totals', s: 1, l: x.l, main: x.l, bk: o[0], price: o[1], fair: x.f?.[1] ?? null, n: x.nb || 0, sharp: null, ev: x.f?.[1] ? x.f[1] * dec(o[1]) - 1 : 0, w: v.wx.w }]; });
}
/** Test, fixed Dec 31 and judged from Jan 1: at each book, the one NBA and the one NHL player prop from -125 to +125 whose price is best against the fair chance. Only the kinds of props the past test covered. Do not change it. */
const TOPM = { basketball_nba: ['points', 'rebounds', 'assists', 'threes', 'points_rebounds_assists'], hockey_nhl: ['shots_on_goal', 'points', 'assists'] };
export function topPrice(b, books) {
  return Object.keys(TOPM).flatMap((k) => books.flatMap((bk) => { let top = null;
    for (const p of b.props) { if (p.k !== k || p.nb < 4 || p.alt || p.fe || p.off || p.lv || p.inj || b.ev[p.e]?.late === 'live' || !TOPM[k].includes(p.m.replace('player_', ''))) continue;
      for (const s of [0, 1]) { const v = view(p, { books: [bk], side: s }); if (v.best == null || v.priceEv == null || v.priceEv < 0 || v.priceEv > 0.1) continue; const d = dec(v.best); if (d >= 1.8 && d <= 2.25 && (!top || v.priceEv > top.ev)) top = { id: p.i, p, s, bk, price: v.best, ev: v.priceEv }; } }
    return top ? [top] : []; }));
}
/** Paper test, fixed Dec 31, judged from Jan 1: bets at +200 to just under +300 with more facts for them than against. */
export function longFor(b, books) {
  return b.props.flatMap((p) => { if (p.off || p.lv || p.inj || b.ev[p.e]?.late === 'live') return [];
    return [0, 1].flatMap((s) => { if (s && /first|1st|last|_td|scorer|double/.test(p.m)) return []; const v = view(p, { books, side: s }); if (v.best == null || dec(v.best) < 3 || dec(v.best) >= 4) return []; let f; try { f = intel(b, { ...v, p: { ...p, res: null } }); } catch { return []; }
      const good = f.filter((x) => x[0] > 0).length, bad = f.filter((x) => x[0] < 0).length; return good > bad ? [{ id: p.i, p, s, bk: v.book, price: v.best, good, bad, ev: (good - bad) / 100 }] : []; }); });
}
/** Paper test, fixed Dec 31: first basket, first goal and first touchdown bets on players who have scored first at least 1.5 times as often this season as the books' fair chance says. Found on Dec 26 to 30, so only later games count. */
export function firstLead(b, books) {
  return b.props.flatMap((p) => { if (!/first_basket|first_goal$|1st_td/.test(p.m) || p.off || !p.f) return []; const n = p.sn ? p.sn[0] + p.sn[1] : 0; if (n < 10 || p.sn[0] / n < 1.5 * p.f) return [];
    const o = books.filter((k) => p.bk[k]?.[0] != null).map((k) => [k, p.bk[k][0]]).sort((x, y) => dec(y[1]) - dec(x[1]))[0]; return o ? [{ id: p.i, p, bk: o[0], price: o[1] }] : []; });
}
/** One two-leg parlay a day at +400 to +2500, legs from different games, best of his books. Three and four legs went 3 for 58 and 0 for 50 on past nights, so two is the limit. */
export const bigSwing = (b, { books, ...o }) => bestPair(b, books, { ...o, pct: 0, lo: 5, hi: 26 });
/** The same idea with a 30% boost at +100 to +500, kept as a paper test beside the single boosts. */
export const boostPair = (b, { books, ...o }) => bestPair(b, books, { ...o, pct: 30, lo: 2, hi: 6 });
const bestPair = (b, books, o) => onePair({ ...b, props: b.props.filter((p) => TESTED.includes(p.k)) }, books, o) || onePair(b, books, o); // the sports the past test covered come first
const onePair = (b, books, o) => books.flatMap((book) => boostPlays(b, { ...o, book, legs: 2 }).plays.slice(0, 1)).filter((w) => w.ev > 0).sort((x, y) => y.ev - x.ev)[0] || null;
/** 1 won, -1 lost, 0 still open or can't be judged because a leg was void or pushed. One lost leg settles it. */
export function pairResult(b, w) {
  const by = b.all || b.props, o = w.legs.map((x) => { const r = by.find((p) => p.i === x.i)?.res; return typeof r !== 'number' || r === x.l ? 0 : r > x.l === !x.s ? 1 : -1; });
  return o.every((x) => x === 1) ? 1 : o.every(Boolean) ? -1 : 0;
}
/** Expected return of a price taken earlier, judged by the rest of the market's last prices before the game. Null when it can't be judged. */
export function closing(b, x, steps) {
  let q, k = x.k, t = Date.parse(b.ev[x.e]?.t);
  if (x.id.startsWith('gl:')) { const xs = (b.lines || []).filter((y) => y.e === x.e && y.m === x.m); if (!xs.length || t - Date.parse(xs[0].at) > 3 * 36e5) return null; q = xs.flatMap((y) => quotes({ bk: y.bk, l: y.l })); }
  else { const p = (b.all || b.props).find((y) => y.i === x.id); if (!p || p.off || p.lv || t - Date.parse(p.at) > 3 * 36e5) return null; q = quotes(p); }
  const r = market(q, k, x.m, x.l, x.bk, steps); return !r || r.n < 3 ? null : (x.s ? 1 - r.p : r.p) * dec(x.price) - 1;
}
/** Totals per kind of play: [plays judged at the close, sum, sum of squares, beat it, graded, won, profit]. */
export function tallyPlays(list) {
  const o = {}; for (const x of list) for (const g of [x.kind, 'book ' + x.bk]) { const t = (o[g] ??= [0, 0, 0, 0, 0, 0, 0]); if (x.clv != null) { t[0]++; t[1] += x.clv; t[2] += x.clv ** 2; if (x.clv > 0) t[3]++; } if (x.r === 'win' || x.r === 'loss') { t[4]++; t[5] += x.r === 'win' ? 1 : 0; t[6] += x.r === 'win' ? dec(x.price) - 1 : -1; } } return o;
}
/** Pick rules are frozen from this day, so every list's record from here on is a fair test. */
export const LOCKED = '2026-12-30';
/** The lists on the scoreboard. Each is judged on every pick it showed, at the price when it first showed. */
export const LISTS = { prices: 'Best prices', best: 'Best by stats', strong: 'Strong plays', both: 'On both lists', steady: 'Steady', value: 'Value', hits: 'Hit rates', needles: 'Needles', big: 'Big plays', lines: 'Game lines', card: 'Daily phone picks', live: 'Live calls', swing: 'Big swing', duo: 'Two-leg boosts', first: 'First scorer test', dud: 'Under after a dud', cold: 'Cold, but playing more', easy: 'Easy matchup, playing more', mis: 'Mispriced long shots', lf: 'Long shots, more for than against', top: 'Best price of the night', wind: 'Windy NFL unders', p5: 'Five for five, near even money' };
/** Totals for one list: [checked at the close, sum, sum of squares, beat it, graded, won, break-even wins, profit, profit squared]. */
export function listTotals(xs) {
  const t = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const x of xs) { if (x.clv != null) { t[0]++; t[1] += x.clv; t[2] += x.clv ** 2; if (x.clv > 0) t[3]++; } if (x.r === 'win' || x.r === 'loss') { const w = x.r === 'win', u = w ? dec(x.price) - 1 : -1; t[4]++; t[5] += +w; t[6] += 1 / dec(x.price); t[7] += u; t[8] += u * u; } } return t;
}
/**
 * The formula race. This list was fixed on Dec 29 and is judged only on games from Dec 30 on, when the books became his own four, so old luck can't pick the winner.
 * x: side (1 = under), ev = price against fair, net = score, l10 and season hit rates, d = decimal odds, match = opponent on his side.
 */
export const RACE = {
  'Unders, score 3+, fair price or better': (x) => x.side && x.net >= 3 && x.ev >= -0.01,
  'Overs, score 3+, fair price or better': (x) => !x.side && x.net >= 3 && x.ev >= -0.01,
  'Unders, hot (70%+), fair price or better': (x) => x.side && x.l10 >= 0.7 && x.ev >= -0.01,
  'Overs, hot (70%+), fair price or better': (x) => !x.side && x.l10 >= 0.7 && x.ev >= -0.01,
  'Any unders at a good price': (x) => x.side && x.ev >= 0,
  'Any overs at a good price': (x) => !x.side && x.ev >= 0,
  'Score 5+, any price': (x) => x.net >= 5,
  'Score 5+, fair price or better': (x) => x.net >= 5 && x.ev >= -0.01,
  'Hot now and all season, fair price or better': (x) => x.l10 >= 0.7 && x.season >= 0.6 && x.ev >= -0.01,
  'Hot, good matchup, fair price or better': (x) => x.l10 >= 0.7 && x.match && x.ev >= -0.01,
  'Hot at plus money, fair price or better': (x) => x.l10 >= 0.7 && x.d >= 2 && x.ev >= -0.01,
  'Price 2%+ better than fair': (x) => x.ev >= 0.02 && x.ev <= 0.1,
};
const raceFacts = (p, side, v, s) => { const pos = p.op ? p.op.r / p.op.of : null; return { side, ev: v.priceEv, net: s ? s.net : -99, l10: v.l10?.[1] >= 8 ? v.l10[0] / v.l10[1] : 0, season: v.season?.[1] >= 10 ? v.season[0] / v.season[1] : 0, d: dec(v.best), match: pos != null && (side ? pos <= 1 / 3 : pos >= 2 / 3) }; };
/**
 * Every finished prop, both sides, as if bet at the best last price before the game, sorted into groups to see what wins.
 * Betting everything loses the books' cut, so a group only matters if it beats zero. -200 to +150 unless the group is about odds.
 * Each group: [bets, won, break-even wins, profit, profit squared].
 */
export function cuts(b, o = {}) {
  const out = {}, put = (s, k, w, d) => { const t = ((out[s] ??= {})[k] ??= [0, 0, 0, 0, 0]), u = w ? d - 1 : -1; t[0]++; t[1] += +w; t[2] += 1 / d; t[3] += u; t[4] += u * u; };
  for (const p of b.props) { if (typeof p.res !== 'number' || p.res === p.l || p.lv || p.off || p.fe || b.ev[p.e]?.late === 'live') continue;
    groupsOf(b, p, o, (s, k, x) => { if (p.res !== x.l) put(s, k, p.res > x.l === !x.s, dec(x.price)); }); }
  for (const s in out) for (const k in out[s]) out[s][k] = out[s][k].map((x) => Math.round(x * 1e3) / 1e3); return out;
}
/** Every group one prop falls into, on both sides. Shared by the grading and the page, so a list of open bets always follows the rule it is graded by. */
function groupsOf(b, p, { books, name = (p) => p.m, skip = () => false }, put) {
  for (const side of [0, 1]) { const g = betterLine(p, side, { books }); if (g) put('lead', `${p.k === 'basketball_nba' ? 'NBA' : 'Other sports'}: better line at a good price`, g); }
  for (const side of skip(p) ? [0] : [0, 1]) {
    const v = view(p, { books, side }); if (v.best == null || v.priceEv > 0.15) continue; const d = dec(v.best), bet = { l: p.l, s: side, price: v.best, bk: v.book, ev: v.priceEv ?? -1 }, go = (s, k) => put(s, k, bet);
    const gr = grade(v.priceEv, d, { books: p.nb, news: hold(b, { ...v, p: { ...p, res: null } })?.[0] }); if (gr && gr[0] !== '?') go('grade', gr[0]);
    if (p.nb >= 3) go('odds', d < 1.5 ? 'Shorter than -200' : d < 1.667 ? '-200 to -150' : d < 1.87 ? '-150 to -115' : d <= 2.05 ? '-115 to +105' : d <= 2.5 ? '+105 to +150' : d <= 4 ? '+150 to +300' : d <= 11 ? '+300 to +1000' : 'Longer than +1000');
    if (d < 1.5 || d > 2.5 || p.nb < 4 || p.alt || v.priceEv == null) continue;
    const good = v.priceEv >= 0, over = v.priceEv <= -0.02, q = { ...p, res: null }, s = score(b, { ...v, p: q }), hit = v.l10?.[1] >= 8 ? v.l10[0] / v.l10[1] : null;
    go('price', good ? 'Good price' : over ? (v.priceEv <= -0.05 ? '5%+ overpriced' : '2-5% overpriced') : 'Fair price');
    go('side', side ? 'Unders' : 'Overs'); go('sport', p.k + '|' + side); go('type', p.k + '|' + name(p) + '|' + side);
    const x = raceFacts(p, side, v, s);
    for (const n in RACE) if (!p.inj && RACE[n](x)) go('race', n);
    if (hit != null) go('hit', hit >= 0.8 ? '80%+ of last 10' : hit >= 0.6 ? '60-70%' : hit >= 0.4 ? '40-50%' : 'Under 40%');
    if (s) go('score', s.net >= 5 ? 'Score +5 or better' : s.net >= 3 ? 'Score +3 or +4' : s.net >= 1 ? 'Score +1 or +2' : 'Score 0 or below');
    if (hit >= 0.7) go('mix', good ? 'Hot (70%+) and good price' : over ? 'Hot (70%+) but overpriced' : 'Hot (70%+) and fair price');
    if (s?.net >= 3) go('mix', good ? 'Score 3+ and good price' : over ? 'Score 3+ but overpriced' : 'Score 3+ and fair price');
  }
}
/** Bets in one group on a board, best price first. */
export function groupNow(b, sec, key, o) {
  const out = []; for (const p of b.props) { if (p.lv || p.off || p.fe) continue; groupsOf(b, p, o, (s, k, x) => { if (s === sec && k === key) out.push({ ...x, id: p.i, p, k: p.k, e: p.e, m: p.m, main: p.l, hist: p.q == null || p.f == null ? null : x.s ? p.f - p.q : p.q - p.f, kind: x.l !== p.l ? 'num' : 'price', units: 0.5 }); }); }
  return out.sort((x, y) => y.ev - x.ev);
}
/** Is a group really winning? Many groups are checked at once, so the bar is high. */
export function groupSay(t) {
  const [n, , , p, q] = t, m = p / n, se = Math.sqrt(Math.max(1e-9, q / n - m * m) / n); if (n < 300) return [0, 'Too soon'];
  return m - 2.5 * se > 0 ? [1, 'Winning'] : m + 2 * se < 0 ? [-1, 'Losing'] : [0, m > 0 ? 'Ahead so far' : 'Behind so far'];
}
/** Is a list working? The closing price answers first, results have the last word once there are enough. Returns [1, 0 or -1, word]. */
export function verdict(t) { // a dozen lists are checked every day, so a winner has to clear 2.5 times the noise, not 1.64
  const [n, s, q, , g, , , p, pq] = t, side = (k, sum, sq, min, up = 1.64, down = 1.64) => { if (k < min) return null; const m = sum / k, se = Math.sqrt(Math.max(1e-9, sq / k - m * m) / k); return m - up * se > 0 ? 1 : m + down * se < 0 ? -1 : 0; };
  const c = side(n, s, q, 100), r = side(g, p, pq, 500, 2.5, 2); if (c == null && r == null) return [0, 'Too soon'];
  if (r) return r > 0 && c !== -1 ? [1, 'Making money'] : [-1, r > 0 ? 'Mixed' : 'Losing']; return c > 0 ? [1, 'Beating the market'] : c < 0 ? [-1, 'Behind the market'] : [0, 'No clear edge'];
}
/**
 * What has become clear since the rules were locked: [key, 1 good or -1 bad, title, what to do]. Only firm answers are returned, so quiet means still waiting.
 */
export function findings(report, since = LOCKED) {
  const L = {}, G = {}, add = (o, k, t) => { if (t) { o[k] ??= t.map(() => 0); t.forEach((x, i) => (o[k][i] += x)); } }, out = [];
  for (const [d, r] of Object.entries(report)) { if (d < since) continue; for (const [k, t] of Object.entries(r.sb || {})) add(L, k, t); for (const s of ['race', 'grade', 'gap', 'lead']) for (const [k, t] of Object.entries(r.cuts?.[s] || {})) add(G, s + '|' + k, t); }
  for (const [d, r] of Object.entries(report)) if (d >= since) for (const [k, t] of Object.entries({ swing: r.swing, duo: r.duo, first: r.first, mis: r.mis, lf: r.lf, top: r.top, wind: r.wind, p5: r.p5, ...r.leads })) if (t?.[0]) { const [n, w, need, p] = t, l = n - w, win = w ? (p + l) / w : 0; add(L, k, [0, 0, 0, 0, n, w, need, p, w * win * win + l]); }
  const u = (x) => `${x > 0 ? '+' : ''}${x.toFixed(1)}u`;
  for (const [k, t] of Object.entries(L)) { if (!LISTS[k]) continue; const [w, say] = verdict(t), rec = `${t[5]}-${t[4] - t[5]}, ${u(t[7])}`;
    if (say === 'Making money') out.push([k + '+', 1, `${LISTS[k]}: making money`, `${rec} at 1 unit a bet. It passed the test, so slightly bigger bets are reasonable.`]);
    else if (say === 'Losing') out.push([k + '-', -1, `${LISTS[k]}: losing`, `${rec} at 1 unit a bet. Stop betting it.`]);
    else if (say === 'Beating the market') out.push([k + '^', 1, `${LISTS[k]}: beating the closing odds`, `An early good sign on ${t[0]} picks, not proof. Keep bets small.`]);
    else if (say === 'Behind the market') out.push([k + 'v', -1, `${LISTS[k]}: getting worse odds than the close`, `An early warning on ${t[0]} picks. Go easy on it.`]); }
  for (const [k, t] of Object.entries(G)) { const [s, n] = k.split('|'), [w] = groupSay(t); if (!w || (s === 'race' && w < 0) || (s === 'grade' && w < 0 && /^[CDF]$/.test(n))) continue; const nm = s === 'grade' ? `Grade ${n}` : n;
    out.push([k + w, w, `${nm}: ${w > 0 ? 'winning' : 'losing'}`, `${t[1]}-${t[0] - t[1]}, ${u(t[3])} at 1 unit a bet${s === 'race' ? '. A formula in the race has proven itself.' : w < 0 ? '. Stop betting it.' : '.'}`]); }
  return out;
}
/** Hold back a kind once 100 plays show it losing to the closing price by more than luck explains. It keeps being graded, so it can come back. */
export function judge(report) {
  const kinds = {}, books = {};
  for (const d of Object.values(report)) for (const [g, t] of Object.entries(d.plays || {})) { const o = g.startsWith('book ') ? books : kinds, x = (o[g.replace('book ', '')] ??= { t: [0, 0, 0, 0, 0, 0, 0] }); t.forEach((v, i) => (x.t[i] += v)); }
  for (const x of Object.values(kinds)) { const [n, s, q] = x.t, m = s / n, se = Math.sqrt(Math.max(0, q / n - m * m) / n); if (n >= 100 && m + 1.28 * se < 0) x.off = 1; }
  return { kinds, books };
}

/* ---------- What to know about one bet ---------- */
const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'), num = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
const mainRow = (b, e, m) => (b.lines || []).filter((x) => x.e === e && x.m === m).sort((x, y) => y.mn - x.mn)[0];
const TRACKED = ['basketball_nba', 'football_nfl', 'hockey_nhl', 'football_ncaaf'];
/** Everything the board knows that bears on a prop, as [1 for it, -1 against it, 0 just know it, short title, detail]. */
export function intel(b, v, steps) {
  const { p, side } = v, e = b.ev[p.e], out = [], add = (t, title, text) => out.push([t, title, text]), over = !side, day = e.t && new Date(Date.parse(e.t) - 5 * 36e5).toISOString().slice(0, 10), yes = p.l === 0.5 && p.g.every((g) => g[2] <= 1);
  const rate = (x) => (x[1] ? x[0] / x[1] : null), [w10, n10] = v.l10, r10 = rate(v.l10), rs = rate(v.season);
  if (n10 >= 5) add(r10 >= 0.7 ? 1 : r10 <= 0.4 ? -1 : 0, 'Recent form', `Hit in ${w10} of the last ${n10}.`);
  if (v.season[1] >= 8) add(rs >= 0.6 ? 1 : rs < 0.45 ? -1 : 0, 'Season', `Hit in ${v.season[0]} of ${v.season[1]}, ${Math.round(rs * 100)}%.${v.season[1] < 15 ? ' That is a small sample.' : ''}`);
  else add(0, 'Small sample', `Only ${v.season[1]} game${v.season[1] === 1 ? '' : 's'} to go on.`);
  if (p.av != null && !yes && p.l >= 1.5) { const gap = p.av / p.l - 1; const odd = p.l >= 4 && Math.abs(gap) >= 0.3 && gap > 0 === over; add(odd || Math.abs(gap) < 0.08 ? 0 : gap > 0 === over ? 1 : -1, 'Average', `${num(p.av)} over the last 10. The line is ${p.l}.${odd ? ' That is a big gap, so the books may expect a different role. Check the news.' : ''}`); }
  const at = p.hm == null ? null : p.hm ? p.sp?.h : p.sp?.a; if (at?.[1] >= 5 && rs != null) { const h = side ? at[1] - at[0] : at[0], d = h / at[1] - rs; add(d >= 0.1 ? 1 : d <= -0.1 ? -1 : 0, p.hm ? 'At home' : 'On the road', `Hit in ${h} of ${at[1]} ${p.hm ? 'home' : 'road'} games.`); }
  if (p.op?.avg) { const d = p.op.v / p.op.avg - 1, few = p.op.r <= p.op.of / 2; add(Math.abs(d) < 0.05 ? 0 : d > 0 === over ? 1 : -1, 'Matchup', `Opponent allows ${num(p.op.v)} a game, the ${nth(few ? p.op.r : p.op.of + 1 - p.op.r)} ${few ? 'fewest' : 'most'}. Average is ${num(p.op.avg)}.`); }
  const opp = p.tm === e.h ? e.a : e.h, vs = p.g.filter((g) => g[1] === opp); if (vs.length) add(0, 'Against this team', `${vs.filter((g) => (side ? g[2] < p.l : g[2] > p.l)).length} of ${vs.length} this season (${vs.map((g) => g[2]).join(', ')}).`);
  if (p.mn?.[1]) { const m = p.mn[0] / p.mn[1]; if (m >= 1.1 || m <= 0.9) add(m > 1 ? 0 : over ? -1 : 1, m > 1 ? 'Playing more' : 'Playing less', `${Math.round(p.mn[0])} minutes lately, ${Math.round(p.mn[1])} for the season.`); }
  if (p.lu && p.res == null) { if (p.lu[0] === 'inactive') add(-1, 'Not playing', 'Listed as inactive.'); else if (p.lu[0] === 'bench' && p.k.startsWith('basketball')) add(over ? -1 : 0, 'Off the bench', 'Not in the starting lineup.'); else if (p.lu[0] === 'starter') add(p.lu[1] ? 1 : 0, p.lu[1] ? 'Starting' : 'Expected to start', p.lu[1] ? 'Confirmed in the lineup.' : 'Not confirmed yet.'); }
  for (const x of p.to || []) { const h = side ? x[2] - x[1] : x[1]; add(x[2] >= 4 ? (h / x[2] >= 0.6 ? 1 : h / x[2] <= 0.4 ? -1 : 0) : 0, `${x[0]} is out`, x[2] ? `Hit in ${h} of ${x[2]} without him, averaging ${num(x[3])}.` : 'No games without him to compare.'); }
  if (p.ms >= 0.12) add(p.ms >= 0.24 ? (over ? 1 : -1) : 0, p.ms >= 0.24 ? 'Short-handed team' : 'Teammates out', `${outNames(e, p.tm)} out, ${Math.round(p.ms * 100)}% of the team's usual share of this stat.${p.ms >= 0.24 ? ' Players left usually do more.' : ''}`);
  if (p.res == null) add(p.inj ? -1 : 0, 'Injuries', p.inj ? `Listed as ${p.inj.filter(Boolean).join(', ')}. Check his status first.` : TRACKED.includes(p.k) ? 'Not on the injury report.' : "Not tracked for this league, so check the news.");
  if (v.priceEv != null && !p.fe) add(v.priceEv > 0.07 ? 0 : v.priceEv >= 0 ? 1 : v.priceEv <= -0.04 ? -1 : 0, 'Price', v.priceEv > 0.07 ? `${(v.priceEv * 100).toFixed(0)}% better than fair at one book. Either it is slow, or it knows something first. Check another book before betting.` : v.priceEv >= 0 ? `As good as or better than fair, going by ${p.nb} books.` : `Costs ${(-v.priceEv * 100).toFixed(1)}% more than fair, going by ${p.nb} books.`);
  if (v.best != null && !p.fe) { const m = market(quotes(p), p.k, p.m, p.l, v.book, steps); if (m?.sharp != null) { const s = (side ? 1 - m.sharp : m.sharp) * dec(v.best) - 1; add(s >= 0 ? 1 : s <= -0.05 ? -1 : 0, 'Sharp books', s >= 0 ? 'Your price beats what they think it is worth.' : s <= -0.05 ? 'They think this price is too low.' : 'Roughly in line with your price.'); } }
  if (p.op1) { const [l, o, u] = p.op1, now = p.bk[p.op1[3]] || [], was = side ? u : o, is = now[side]; const n = l !== p.l ? (p.l > l === over ? 1 : -1) : was != null && is != null && Math.abs(1 / dec(is) - 1 / dec(was)) >= 0.025 ? (dec(is) < dec(was) ? 1 : -1) : 0;
    if (n) add(n, 'Line movement', `${l !== p.l ? `First seen at ${l}, now ${p.l}.` : `First seen at ${was > 0 ? '+' : ''}${was}, now ${is > 0 ? '+' : ''}${is}.`} The market has moved ${n > 0 ? 'toward' : 'away from'} this bet.`); }
  const sp = mainRow(b, p.e, 'spreads'), tot = mainRow(b, p.e, 'totals'), us = p.tm === e.h ? 1 : p.tm === e.a ? -1 : 0;
  if (sp && us) { const line = sp.l * us, big = Math.abs(line), t = tot ? (tot.l - line) / 2 : null, say = `${line > 0 ? `${big}-point underdogs` : line < 0 ? `Favored by ${big}` : 'An even game'}${t ? `, with about ${num(t)} points expected from his team` : ''}.`;
    if (p.k.startsWith('basketball') && big >= 10) add(over ? -1 : 0, 'Blowout risk', `${say} Starters can sit late.`);
    else if (p.k.startsWith('football') && big >= 5.5 && /rush_(yds|attempts)$/.test(p.m) && p.sp && !/pass/.test(p.m)) add(line < 0 === over ? 1 : -1, 'Game flow', `${say} Teams that trail run less.`);
    else if (!/hockey|baseball|soccer/.test(p.k)) add(0, 'Game odds', say); }
  if (/hockey|soccer|baseball/.test(p.k) && tot) add(0, 'Game total', `${tot.l} expected between both teams.`);
  if (p.g[0]?.[0] && day) { let last = Date.parse(`${day.slice(0, 4)}-${p.g[0][0]}T12:00:00Z`); const dd = Date.parse(day + 'T12:00:00Z'); if (last > dd) last -= 365 * 864e5; const gap = Math.round((dd - last) / 864e5);
    if (gap === 1 && /basketball|hockey/.test(p.k)) add(over ? -1 : 0, 'Back to back', 'He also played yesterday.'); else if (gap >= (p.k.startsWith('football') ? 20 : 10)) add(-1, 'Long layoff', `His last game was ${gap} days ago.`); }
  if (hold(b, v)?.[0] === 'Bigger role tonight') for (const x of out) if (/^(Recent form|Season|Average|At home|On the road)$| is out$/.test(x[1]) && x[0] > 0) { x[0] = 0; if (x[1] === 'Recent form') x[2] += ' That was in a smaller role.'; }
  return out.sort((x, y) => y[0] ** 2 - x[0] ** 2 || y[0] - x[0]);
}
/**
 * News that makes a bet's past results misleading. Returns [title, text] when the bet should be held back, or null.
 * had = a play shown earlier, { l } being the line it was shown at.
 */
export function hold(b, v, had) {
  const { p, side } = v, e = b.ev[p.e] || {}, over = !side; if (p.res != null) return null;
  if (p.inj) return ['Injury news', `${p.p} is listed as ${p.inj.filter(Boolean).join(', ')}.`];
  if (p.lu?.[0] === 'inactive') return ['Not playing', `${p.p} is listed as inactive.`];
  if (p.lu?.[0] === 'bench' && over && p.k.startsWith('basketball')) return ['Not starting', `${p.p} is coming off the bench.`];
  if (side && p.ms >= 0.32) return ['Bigger role tonight', `${outNames(e, p.tm)} ${(e.aw?.[p.tm]?.length || 2) > 1 ? 'are' : 'is'} out. That is ${Math.round(p.ms * 100)}% of what his team usually does in this stat, so he should see more of it.`];
  // a backup stepping in as a starter: his past games came in a smaller role
  const gone = (e.aw?.[p.tm] || []).reduce((t, x) => t + x[1], 0); if (side && p.k === 'basketball_nba' && p.lu?.[0] === 'starter' && p.mn?.[1] < 22 && gone >= 36) return ['Bigger role tonight', `He usually plays ${Math.round(p.mn[1])} minutes, but is ${p.lu[1] ? 'starting' : 'expected to start'} with ${outNames(e, p.tm)} out. His past games may not mean much.`];
  const was = had?.l != null && had.l !== p.l ? had.l : p.fo?.[0];
  if (was != null && was !== p.l && p.l > was === !!side && Math.abs(p.l / was - 1) >= 0.08) return ['Line moved against it', `It was ${was} and is now ${p.l}. The books moved away from this bet.`];
  if (p.fo && p.fo[0] === p.l && p.f != null) { const d = (p.f - p.fo[1]) * (side ? -1 : 1); if (d <= -0.05) return ['Odds moved against it', `Across all books its chance went from ${Math.round((side ? 1 - p.fo[1] : p.fo[1]) * 100)}% to ${Math.round((side ? 1 - p.f : p.f) * 100)}%.`]; }
  return null;
}
const outNames = (e, t) => { const n = (e.aw?.[t] || []).map((x) => x[0]); return n.length > 4 ? `${n.slice(0, 4).join(', ')} and ${n.length - 4} more` : n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0] || 'Several teammates'; };
export const tally = (xs) => [xs.filter((x) => x[0] > 0).length, xs.filter((x) => x[0] < 0).length];

/**
 * A letter for one bet, from its price only, because price is what past games showed matters. ev = how much better than fair the odds are.
 * No bet without a boost gets an A until the Best prices list has proven itself on the scoreboard. Returns [letter, reason] or null when it can't be judged.
 */
export function grade(ev, d, { books = 9, list = false, proven = false, news = null } = {}) {
  if (news) return ['F', news]; if (ev == null || d == null || books < 4) return null; if (ev > 0.1 || (ev > 0.07 && !list)) return ['?', 'Price looks off, check first'];
  if (d > 4) return ['F', 'Long odds']; const n = Math.round(-ev * 100);
  if (ev <= -0.05) return ['F', `${n}% overpriced`]; if (ev <= -0.02) return ['D', `${n}% overpriced`]; if (ev < 0) return ['C', 'Fair price'];
  return [list && proven ? 'A' : 'B', 'Good price'];
}
/** The same for a bet with a profit boost on it, where ev is the return after the boost. */
export const TESTED = ['basketball_nba', 'hockey_nhl'];
const known = (w) => w.legs.length === 1 && !!w.legs[0].p && TESTED.includes(w.legs[0].k);
/** The best single for a boost at one book: a kind of bet that was tested on past games first, anything else only if there is none. */
export const bestBoost = (b, o) => boostPlays({ ...b, lines: [], props: b.props.filter((p) => TESTED.includes(p.k)) }, { ...o, legs: 1 }).plays.find((w) => w.ev >= 0.05) || boostPlays(b, { ...o, legs: 1 }).plays[0];
export const boostGrade = ({ ev, ...w }) => (ev > 0 && w.legs.length > 1 ? ['B', 'Parlay, not proven'] : ev >= 0.1 && known(w) ? ['A+', 'With a boost'] : ev >= 0.1 ? ['A', 'With a boost, not tested'] : ev >= 0.05 ? ['A', 'With a boost'] : ev > 0 ? ['B', 'With a boost'] : ['D', 'Boost is too small']);

/** Things for a bet minus things against it. Null for anything the score was not tested on: long odds, thin history, few books, hurt or benched. */
export function score(b, v, steps) {
  const p = v.p; if (p.off || p.lv || p.fe || p.alt || p.inj || !p.tm || v.best == null || dec(v.best) < 1.5 || dec(v.best) > 2.5 || p.n < 10 || p.f == null || p.nb < 4 || ['bench', 'inactive'].includes(p.lu?.[0]) || hold(b, v)) return null;
  const [good, bad] = tally(intel(b, v, steps)); return { good, bad, net: good - bad };
}
/** Every bet scoring +3 or better, one per player and two per game, so one game can't sink the list: strong plays first, then the highest score. */
export function bestList(b, props, { books, steps, skip = () => false } = {}) {
  const all = [], who = new Set(), games = {}; for (const p of props) for (const side of skip(p) ? [0] : [0, 1]) { const v = view(p, { books, side }), s = score(b, v, steps); if (s?.net >= 3) all.push({ v, ...s, strong: !!strongPlay(b, v, steps) }); }
  return all.sort((x, y) => y.strong - x.strong || y.net - x.net || y.v.season[0] / y.v.season[1] - x.v.season[0] / x.v.season[1]).filter(({ v: { p } }) => { const w = p.e + p.p; if (who.has(w) || (games[p.e] || 0) >= 2) return false; who.add(w); games[p.e] = (games[p.e] || 0) + 1; return true; });
}
/**
 * Strong play: hit 70% of the last ten and 60% of the season, and at least five more facts for it than against it.
 * From -200 to +150, not hurt or out of the lineup, and a price no worse than 5% under fair.
 */
export function strongPlay(b, v, steps) {
  const p = v.p; if (p.off || p.lv || p.fe || p.alt || p.inj || !p.tm || v.best == null || dec(v.best) < 1.5 || dec(v.best) > 2.5 || p.n < 10 || p.f == null || p.nb < 4 || ['bench', 'inactive'].includes(p.lu?.[0])) return null;
  const [w, n] = v.l10, [sw, sn] = v.season; if (!n || w / n < 0.7 || !sn || sw / sn < 0.6 || v.priceEv < -0.05 || hold(b, v)) return null;
  const facts = intel(b, v, steps), [good, bad] = tally(facts); return good - bad >= 5 ? { good, bad, net: good - bad } : null;
}
/** Every strong play on a set of props, best first, one per game. */
export function strongList(b, props, { books, steps, skip = () => false } = {}) {
  const all = []; for (const p of props) for (const side of skip(p) ? [0] : [0, 1]) { const v = view(p, { books, side }), s = strongPlay(b, v, steps); if (s) all.push({ v, ...s }); }
  const games = new Set(); return all.sort((x, y) => y.net - x.net || y.v.season[0] / y.v.season[1] - x.v.season[0] / x.v.season[1]).filter(({ v: { p } }) => { if (games.has(p.e)) return false; games.add(p.e); return true; });
}
