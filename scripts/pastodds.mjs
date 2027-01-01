// Tests the pick formulas on past odds from The Odds API. Never prints the key or a request address.
const KEY = (process.env.ODDS_API_KEY || '').trim(), MODE = process.env.MODE || 'check', CAP = +process.env.CAP || 0;
const BASE = process.env.ODDS_API_BASE || 'https://api.the-odds-api.com';
export let left = null, spent = 0;
export async function ask(path, q = {}) {
  const r = await fetch(`${BASE}/v4/${path}?${new URLSearchParams({ ...q, apiKey: KEY })}`, { signal: AbortSignal.timeout(30000) }).catch(() => null);
  if (!r) return { status: 0 };
  const h = (n) => (r.headers.get(n) == null ? null : +r.headers.get(n)); left = h('x-requests-remaining') ?? left; spent += h('x-requests-last') || 0;
  const body = await r.json().catch(() => null);
  return { status: r.status, body, last: h('x-requests-last'), used: h('x-requests-used'), code: r.ok ? null : body?.error_code || 'unknown' };
}
if (MODE === 'check') {
  if (!KEY) { console.log('RESULT: the secret ODDS_API_KEY is empty or missing'); process.exit(1); }
  const r = await ask('sports'); console.log(`RESULT: status ${r.status}${r.code ? ', ' + r.code : ''}, credits left ${left}, used this month ${r.used}, this check cost ${r.last}, sports in season ${Array.isArray(r.body) ? r.body.length : 0}`);
  if (r.status !== 200) process.exit(1);
}
/* ---------- Test the formulas on past games ----------
 * Raw odds are kept encrypted on the "past" branch, so they are never public and never paid for twice. Only totals are printed. */
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { SPORTS, DEFAULT_BOOKS } from './config.mjs';
import { buildIndex, findLog, statValue, readEvent, absences, missingShare, norm, etDate, r3, hitModel, toMinutes, mainPlayers, withWithout } from './lib.mjs';
import { cuts, RACE, topPlays, closing, boostPlays, grade, quotes, market, lineGap, score, betterLine, LEADS, firstLead, longFor, lockIn } from '../site/edge.js';
import { view, dec } from '../site/core.js';
import { bets, scan, longFacts, longSay, pick } from './scan.mjs';

const PUB = process.env.PUB || 'pub', STORE = process.env.STORE || 'past/odds.bin', secret = () => crypto.createHash('sha256').update('slate-past:' + KEY).digest();
const seal = (o) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', secret(), iv), d = Buffer.concat([c.update(zlib.gzipSync(JSON.stringify(o))), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); };
const open = (b) => { const d = crypto.createDecipheriv('aes-256-gcm', secret(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()]))); };
const SK = (k) => (k === 'hockey_nhl' ? 'icehockey_nhl' : k), BK = { hardrockbet: 'hardrock' }, ASK = 'draftkings,fanduel,betmgm,betrivers,fanatics,hardrockbet,bovada,pinnacle,novig,prophetx';
const PLAN = { basketball_nba: { from: '2026-11-10', m: ['player_points', 'player_rebounds', 'player_assists', 'player_threes', 'player_points_rebounds_assists'] }, hockey_nhl: { from: '2026-11-01', m: ['player_shots_on_goal', 'player_points', 'player_assists'] } };
const UNTIL = '2026-12-26'; // the site has its own odds from here on, and the rules were shaped on them
const isYes = (p) => !!SPORTS[p.k].markets[p.m]?.thr, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

/** The same facts the site had before the game, worked out from box scores up to that day only. */
function facts(row, k, e, ix, here, ab) {
  const spec = SPORTS[k].markets[row.mk], log = findLog(ix, row.pid, row.player, e) || [], games = [];
  for (const g of log) { if (g.t >= e.t) continue; const v = statValue(spec, g.s, ix.known); if (v != null) games.push({ ...g, v }); }
  games.sort((x, y) => (x.t < y.t ? 1 : -1)); const vals = games.map((g) => g.v), l10 = vals.slice(0, 10), mins = games.map((g) => g.s.minutes).filter((x) => x > 0);
  const team = games.find((g) => g.team === e.h || g.team === e.a)?.team ?? null, home = team == null ? null : team === e.h, opp = team == null ? null : home ? e.a : e.h, rk = opp && ix.ranks[row.mk]?.by[opp];
  const split = (h) => { const x = games.filter((g) => g.home === h && g.v !== row.line); return [x.filter((g) => g.v > row.line).length, x.length]; }, cnt = (f) => vals.filter(f).length, ms = team && ab[team]?.all.length ? missingShare(ab[team], spec, ix.known) : null;
  const me = here.get(row.pid || norm(row.player)), res = me && (k !== 'basketball_nba' || me.minutes > 0) ? statValue(spec, me, ix.known) : null;
  const adj = hitModel(vals, row.line, row.fair?.p, k === 'basketball_nba' ? toMinutes(games) : null)?.adj;
  return { q: r3(adj), i: `${k}:${e.id}:${row.pk}:${row.mk}`, k, e: `${k}:${e.id}`, p: row.player, tm: team, m: row.mk, l: row.line, f: r3(row.fair?.p), nb: row.fair?.n || 0, bk: row.bk, ol: row.others, fe: row.fe, ...(row.alt ? { alt: 1 } : {}),
    n: vals.length, sn: vals.length ? [cnt((v) => v > row.line), cnt((v) => v < row.line), cnt((v) => v === row.line)] : null, st: 0, av: l10.length ? r3(mean(l10)) : null, ...(mins.length >= 8 ? { mn: [r3(mean(mins.slice(0, 5))), r3(mean(mins))] } : {}), ...(ms != null ? { ms: r3(ms) } : {}),
    g: games.slice(0, 15).map((g) => [etDate(g.t).slice(5), g.opp, g.v, g.home == null ? null : g.home ? 1 : 0]), sp: home == null ? null : { h: split(true), a: split(false) }, hm: home,
    op: rk ? { r: rk[0], of: ix.ranks[row.mk].of, v: r3(rk[1]), avg: r3(ix.ranks[row.mk].avg) } : null, inj: null, res };
}
const add = (a, b) => { for (const s in b) for (const k in b[s]) { const t = ((a[s] ??= {})[k] ??= [0, 0, 0, 0, 0]); b[s][k].forEach((x, i) => (t[i] += x)); } return a; };
const say = (t) => `${String(t[0]).padStart(5)} bets, won ${((t[1] / t[0]) * 100).toFixed(1)}%, needed ${((t[2] / t[0]) * 100).toFixed(1)}%, return ${((t[3] / t[0]) * 100).toFixed(1)}% give or take ${((Math.sqrt(t[4]) / t[0]) * 100).toFixed(1)}`;

const EARLY = MODE === 'early', HOURS = 5; // the early snapshot was fixed at five hours before the start, before any early odds were seen
const tally = {}, put = (k, x, w, d) => { const t = (tally[k] ??= { n: 0, s: 0, q: 0, g: 0, w: 0, p: 0, pq: 0, i: 0 }); if (x != null) { t.n++; t.s += x; t.q += x * x; } if (d) { const u = w ? d - 1 : -1; t.g++; t.w += +w; t.i += 1 / d; t.p += u; t.pq += u * u; } };
/** Follow every early bet to the late odds: did the same line get more or less likely, and is the price still there? */
function follow(early, late) {
  const L = new Map(late.map((p) => [p.p + '|' + p.m, p]));
  for (const p of early) { if (typeof p.res !== 'number' || p.nb < 4) continue; const q = L.get(p.p + '|' + p.m);
    for (const side of [0, 1]) { const v = view(p, { books: DEFAULT_BOOKS, side }); if (v.best == null || v.priceEv == null || v.priceEv > 0.15) continue; const d = dec(v.best); if (d < 1.5 || d > 2.5) continue;
      const g = v.priceEv >= 0.02 ? 'A 2%+ better than fair' : v.priceEv >= 0 ? 'B 0-2% better' : v.priceEv > -0.02 ? 'C fair' : v.priceEv > -0.05 ? 'D 2-5% over' : 'E 5%+ over', real = p.res !== p.l, w = p.res > p.l === !side, G = (k, x) => put(k, x, w, real ? d : 0);
      const say = q == null ? 'gone' : q.l !== p.l ? ((q.l > p.l) === !side ? 'line moved for' : 'line moved against') : 'same line'; let clv = null, lv = null;
      if (say === 'same line' && q.nb >= 4 && q.f != null) { clv = d * (side ? 1 - q.f : q.f) - 1; lv = view(q, { books: DEFAULT_BOOKS, side }); }
      G(g, clv); G(g + ' > ' + say, clv);
      if (g[0] === 'A' && lv?.best != null) { const ld = dec(lv.best); put(g + ' > price later ' + (ld > d + 0.005 ? 'better' : ld < d - 0.005 ? 'worse' : 'same'), clv, w, real ? d : 0); put(g + ' > late price instead', null, w, real ? ld : 0); put(g + ' > ' + (lv.priceEv >= 0 ? 'still good late' : 'not good late'), clv, w, real ? d : 0); }
    } }
}
/** The site's own Best prices list, replayed on saved odds. Costs nothing. */
const LISTS = MODE === 'lists', sigs = () => (sigs.x ??= { steps: JSON.parse(fs.readFileSync(`${PUB}/data/signals.json`)).steps });
const k0 = (k) => k.split('_')[1];
/** Player props where one of his books has an easier number than most, alone and paired with strong stats. Groups were fixed before looking. */
function gaps(when, ps, close, ev, id, half) {
  const t = Date.parse(ev.t), C = { ev: { [id]: ev }, props: close.map((p) => ({ ...p, at: new Date(t - 12e5).toISOString() })) }, B = { ev: { [id]: ev }, lines: [], props: ps }, st = sigs().steps;
  for (const p of ps) { if (typeof p.res !== 'number' || p.nb + (p.ol?.length || 0) < 5) continue; const q = quotes(p);
    for (const s of [0, 1]) { let best = null, same = null;
      for (const [bk, l, o, u] of q) { const a = s ? u : o; if (!DEFAULT_BOOKS.includes(bk) || a == null) continue; const d = dec(a); if (d < 1.5 || d > 2.5) continue; const r = market(q, p.k, p.m, l, bk, st); if (!r || r.n < 4) continue;
        const e = (s ? 1 - r.p : r.p) * d - 1, g = lineGap({ m: p.m, s, l, main: p.l }), x = { bk, l, s, d, a, e, g }; if (e > 0.15) continue; if (g > 0) { if (!best || e > best.e) best = x; } else if (g === 0 && (!same || e > same.e)) same = x; }
      const v = view(p, { books: DEFAULT_BOOKS, side: s }), sc = p.n >= 10 ? score(B, { ...v, p: { ...p, res: null } }, st)?.net : null, hot = v.l10?.[1] >= 8 && v.l10[0] / v.l10[1] >= 0.7;
      const note = (n, x) => { if (p.res === x.l) return; const c = when === 'early' ? closing(C, { id: p.i, e: id, k: p.k, m: p.m, l: x.l, s: x.s, bk: x.bk, price: x.a }, st) : null, w = p.res > x.l === !x.s; for (const z of [`GAP ${when} ${n}`, `GAP both ${n}`, `GAP both ${n}, half ${half + 1}`, `GAP both ${n}, ${k0(p.k)}`]) put(z, c, w, x.d); };
      for (const [nm, x] of [['1 better line', best], ['2 same line', same]]) { if (!x) continue; note(nm, x); note(nm + (x.e >= 0.02 ? ' a) 2%+ better than fair' : x.e >= 0 ? ' b) 0-2% better' : x.e > -0.03 ? ' c) up to 3% over' : ' d) 3%+ over'), x);
        if (sc >= 3) { note(nm + ' + score 3+', x); if (x.e >= 0) note(nm + ' + score 3+ + good price', x); } if (hot) { note(nm + ' + hot 70%', x); if (x.e >= 0) note(nm + ' + hot 70% + good price', x); } } } }
}
function replay(when, ps, close, ev, id, half) {
  const t = Date.parse(ev.t), mins = when === 'early' ? HOURS * 60 : 20, now = t - mins * 6e4, at = new Date(now).toISOString(), P = ps.map((p) => ({ ...p, at })), run = (props) => topPlays({ ev: { [id]: ev }, lines: [], props }, { books: DEFAULT_BOOKS, sig: sigs(), now, shadow: true });
  const C = { ev: { [id]: ev }, props: close.map((p) => ({ ...p, at: new Date(t - 12e5).toISOString() })) };
  const note = (g, x) => { const p = x.p; if (typeof p.res !== 'number') return; const clv = when === 'early' ? closing(C, { id: p.i, e: id, k: p.k, m: p.m, l: x.l, s: x.s, bk: x.bk, price: x.price }, sigs().steps) : null, d = dec(x.price); put(`${when} ${g}`, clv, p.res > x.l === !x.s, p.res === x.l ? 0 : d); };
  for (const x of run(P)) { note('0 THE LIST', x); note('0 THE LIST, half ' + (half + 1), x); note('0 THE LIST, ' + x.k, x); }
  for (const p of P) { const L = run([p])[0]; for (const side of [0, 1]) { const v = view(p, { books: DEFAULT_BOOKS, side }); if (typeof p.res !== 'number' || p.res === p.l || v.best == null) continue; const d = dec(v.best), on = !!L && L.s === side && L.l === p.l, g = grade(v.priceEv, d, { books: p.nb, list: on }); if (!g) continue; const w = p.res > p.l === !side, band = d < 1.5 ? 'short' : d <= 2.5 ? 'mid' : d <= 4 ? '+150 to +300' : 'long';
    for (const z of [`GRADE ${g[0]} ${when}`, `GRADE ${g[0]} both`, `GRADE ${g[0]} both, half ${half + 1}`, `GRADE ${g[0]} both, ${band}`, `GRADE ${g[0]} both, ${k0(p.k)}`]) put(z, null, w, d); } }
  for (const p of P) for (const x of run([p])) {
    note('1 every one', x); note('1 every one, half ' + (half + 1), x); note('2 better by ' + (x.ev >= 0.05 ? '5%+' : x.ev >= 0.03 ? '3-5%' : '2-3%'), x); note('3 kind ' + x.kind, x); note('4 ' + (x.s ? 'under' : 'over'), x); note('5 book ' + x.bk, x);
    note('6 sharp books ' + (x.sharp == null ? 'none' : x.sharp >= 0.03 ? 'say 3%+' : 'say 0-3%'), x); note('7 ' + (x.price > 0 ? 'plus money' : 'minus odds'), x); note('8 ' + p.k + ' ' + p.m.slice(7), x); }
  for (const p of P) for (const x of run([{ ...p, q: null, f: p.f }].map((y) => ({ ...y, q: y.f })))) note('9 without the past games check', x);
}
/** The boost finder on saved odds: 30% boosts, singles and three legs, one book at a time. Errors are worked out by game or by day, since bets in one game move together. */
const B = {}, days = {}, clus = (g, c, u, plain, ev) => { const t = (B[g] ??= {}), x = (t[c] ??= [0, 0, 0, 0, 0]); x[0]++; x[1] += u; x[2] += plain; x[3] += +(u > 0); x[4] += ev; };
function settle(g, c, w) { const o = w.legs.map((x) => (typeof x.p.res !== 'number' ? null : x.p.res === x.l ? 0 : x.p.res > x.l === !x.s ? 1 : -1)); if (o.some((x) => x == null || x === 0)) return; const win = o.every((x) => x > 0); clus(g, c, win ? w.pay - 1 : -1, win ? w.d - 1 : -1, w.ev); }
function boosts(when, d, ev, id, ps, k) {
  const at = '2026-01-01T00:00:00Z', P = ps.map((p) => ({ ...p, at })), E = { ...ev, t: '2026-01-01T05:00:00Z' }, now = Date.parse(at) + 1; { const x = (days[when + '|' + d] ??= { ev: {}, props: [], lines: [] }); x.ev[id] = E; x.props.push(...P); }
  for (const book of DEFAULT_BOOKS) boostPlays({ ev: { [id]: E }, props: P, lines: [] }, { book, pct: 30, legs: 1, lo: 2, hi: 6, sig: sigs(), now }).plays.forEach((w, i) => { if (i < 3) { settle(`${when} singles, top 3 in each game`, id, w); settle(`${when} singles, top 3 in each game, ${k}`, id, w); } });
}
function boostDays() {
  const now = Date.parse('2026-01-01T00:00:01Z');
  for (const [key, b] of Object.entries(days)) { const [when, d] = key.split('|'), h = d < '2026-12-04' ? 1 : 2;
    for (const [nm, legs, pct, lo, hi] of [['swing 2 legs', 2, 0, 5, 26], ['swing 3 legs', 3, 0, 6, 26], ['swing 4 legs', 4, 0, 8, 41], ['boosted 30% 2 legs', 2, 30, 2, 6], ['boosted 50% 2 legs', 2, 50, 2, 6]]) {
      const all = DEFAULT_BOOKS.flatMap((book) => boostPlays(b, { book, pct, legs, lo, hi, sig: sigs(), now }).plays.slice(0, 1)).sort((x, y) => y.ev - x.ev); if (all[0]) for (const z of [when, 'both', 'half ' + h]) settle(`DAY ${nm} ${z}`, d, all[0]); for (const w of all) settle(`EACHBOOK ${nm} both`, d, w); }
    for (const book of DEFAULT_BOOKS) { boostPlays(b, { book, pct: 30, legs: 1, lo: 2, hi: 6, sig: sigs(), now }).plays.forEach((w, i) => { if (!i) { settle(`${when} best single of the day`, d, w); settle(`${when} best single of the day, half ${h}`, d, w); } settle(`${when} five best singles of the day`, d, w); });
      boostPlays(b, { book, pct: 30, legs: 3, lo: 2, hi: 6, sig: sigs(), now }).plays.forEach((w, i) => { if (!i) settle(`${when} best 3-leg of the day`, d, w); settle(`${when} three best 3-legs of the day`, d, w); }); } }
  for (const [g, t] of Object.entries(B).sort()) { const c = Object.values(t), n = c.reduce((a, x) => a + x[0], 0), u = c.reduce((a, x) => a + x[1], 0), m = u / n, se = Math.sqrt(c.reduce((a, x) => a + (x[1] - m * x[0]) ** 2, 0)) / n, sum = (i) => c.reduce((a, x) => a + x[i], 0) / n * 100; console.log(`RESULT: BOOST ${g.padEnd(50)} ${n} bets, ${c.length} groups, boosted ${(m * 100).toFixed(1)}% +-${(se * 100).toFixed(1)}, unboosted ${sum(2).toFixed(1)}%, won ${sum(3).toFixed(1)}%, finder expected ${sum(4).toFixed(1)}%`); }
}
/**
 * What parlays are worth by the kind of leg. For one book on one night this is the exact average over every possible parlay with legs from different games, so no lucky pick can sway it. Errors are by night.
 */
function parlays() {
  const P = {}, put = (g, d, x) => { const t = ((P[g] ??= {})[d] ??= [0, 0]); t[0]++; t[1] += x; }, sym = (xs, k) => { const e = [1, ...Array(k).fill(0)]; for (const x of xs) for (let i = k; i > 0; i--) e[i] += e[i - 1] * x; return e[k]; };
  for (const [key, b] of Object.entries(days)) { const [when, d] = key.split('|');
    for (const book of DEFAULT_BOOKS) { const G = {}, leg = (g, e, w, o) => { const x = ((G[g] ??= {})[e] ??= [0, 0, 0]); x[0]++; x[1] += w ? o : 0; x[2] += +w; };
      for (const p of b.props) { if (typeof p.res !== 'number' || p.res === p.l || p.nb < 4) continue;
        for (const side of [0, 1]) { const v = view(p, { books: [book], side }); if (v.best == null || v.priceEv == null || v.priceEv > 0.07) continue; const o = dec(v.best), w = p.res > p.l === !side, x = v.priceEv, hot = v.l10?.[1] >= 8 && v.l10[0] / v.l10[1] >= 0.8;
          if (o >= 1.5 && o <= 2.5) { leg('any prop', p.e, w, o); leg(x >= 0 ? 'good price (B)' : x > -0.02 ? 'fair (C)' : x > -0.05 ? 'overpriced (D)' : 'badly overpriced (F)', p.e, w, o); if (hot) leg('hot 80%+', p.e, w, o); if (hot && x >= -0.02) leg('hot 80%+ at a fair price', p.e, w, o); }
          if (o >= 1.2 && o < 1.5) leg('heavy favorites -500 to -200', p.e, w, o); if (o > 2.5 && o <= 4) { leg('longer legs +150 to +300', p.e, w, o); if (x >= 0) leg('longer legs at a good price', p.e, w, o); }
          const g = betterLine(p, side, { books: [book], steps: sigs().steps }); if (g && p.res !== g.l) leg('better line at a good price', p.e, p.res > g.l === !side, dec(g.price)); } }
      for (const [g, es] of Object.entries(G)) { const v = Object.values(es); for (const k of [1, 2, 3, 4]) { if (v.length < k) continue; const n = sym(v.map((x) => x[0]), k), m = sym(v.map((x) => x[1]), k) / n, hit = sym(v.map((x) => x[2]), k) / n;
        for (const [nm, bst] of [['', 0], [' +30% boost', 0.3], [' +50% boost', 0.5]]) { if (bst && !/good price|fair \(C\)/.test(g)) continue; for (const z of [when, 'both', 'half ' + (d < '2026-12-04' ? 1 : 2)]) put(`${g} | ${k} leg${nm} | ${z}`, d, (1 + bst) * m - bst * hit - 1); } } } } }
  for (const [g, t] of Object.entries(P).sort()) { const c = Object.values(t), n = c.reduce((a, x) => a + x[0], 0), m = c.reduce((a, x) => a + x[1], 0) / n, se = Math.sqrt(c.reduce((a, x) => a + (x[1] - m * x[0]) ** 2, 0)) / n; console.log(`RESULT: PARLAY ${g.padEnd(58)} ${(m * 100).toFixed(1)}% +-${(se * 100).toFixed(1)} nights ${c.length}`); }
}
/* ---------- January 1: the locked patterns on games nobody had looked at ----------
 * NBA games that were not among the first 246, plus NFL. Every rule below was fixed before these odds were bought. */
/** A public tracker's recipe (Copy Cat Bettor), fixed from his posted slips before looking at our games: legs from different games at one book, each -125 to +125, at a fair price or better, with a 30% boost.
 * "Average" is the exact average over every such parlay on a night. "One a night" takes the three best-priced legs. First touchdowns are also split by position, to check a public first touchdown sheet. */
async function recipe(nights, halfOf) {
  const seen = new Set();
  const T = {}, put = (g, d, x, w) => { const t = ((T[g] ??= {})[d] ??= [0, 0, 0]); t[0]++; t[1] += x; t[2] += w; }, sym = (xs, k) => { const e = [1, ...Array(k).fill(0)]; for (const x of xs) for (let i = k; i > 0; i--) e[i] += e[i - 1] * x; return e[k]; };
  const pos = {}; { const r = await fetch('https://github.com/nflverse/nflverse-data/releases/download/rosters/roster_2026.csv').then((x) => x.text()).catch(() => ''); for (const l of r.split('\n').slice(1)) { const c = l.split(','); if (/^(QB|RB|FB|WR|TE)$/.test(c[2])) pos[norm(c[6])] = c[2] === 'FB' ? 'RB' : c[2]; } console.log('RESULT: positions', Object.keys(pos).length); }
  for (const [key, b] of nights) { const [S, d] = key.split('|'), h = halfOf(S, d);
    for (const book of DEFAULT_BOOKS) { const legs = []; for (const p of b.props) { if (typeof p.res !== 'number' || p.res === p.l || p.nb < 4 || SPORTS[p.k].markets[p.m]?.thr) continue; for (const s of [0, 1]) { const v = view(p, { books: [book], side: s }); if (v.best == null || v.priceEv == null || v.priceEv > 0.1) continue; const o = dec(v.best); if (o >= 1.8 && o <= 2.25) legs.push({ e: p.e, i: p.p, o, x: v.priceEv, w: p.res > p.l === !s }); } }
      for (const [n, lo, hi] of [['fair or better', 0, 9], ['any price', -9, 9], ['overpriced', -9, -0.02]]) { const G = {}; for (const l of legs) if (l.x >= lo && l.x < hi) { const t = (G[l.e] ??= [0, 0, 0]); t[0]++; t[1] += l.w ? l.o : 0; t[2] += +l.w; } const v = Object.values(G);
        for (const k of [1, 2, 3]) { if (v.length < k) continue; const c = sym(v.map((x) => x[0]), k), m = sym(v.map((x) => x[1]), k) / c, hit = sym(v.map((x) => x[2]), k) / c; for (const z of ['', ` | half ${h}`]) { put(`${S} average ${k} leg, ${n}, 30% boost${z}`, d, 1.3 * m - 0.3 * hit - 1, hit); if (!z) put(`${S} average ${k} leg, ${n}, no boost`, d, m - 1, hit); } } }
      const top = []; for (const l of legs.filter((l) => l.x >= 0).sort((x, y) => y.x - x.x)) if (top.length < 3 && !top.some((t) => t.e === l.e)) top.push(l);
      for (const k of [1, 2, 3]) if (top.length >= k) { const q = top.slice(0, k), o = q.reduce((a, l) => a * l.o, 1), w = q.every((l) => l.w); if (S !== 'NFL') for (const z of ['', ` | half ${h}`]) put(`BOTH top price, ${k} leg, no boost${z}`, d, w ? o - 1 : -1, +w); put(`${S} top price, ${k} leg, no boost`, d, w ? o - 1 : -1, +w); if (k === 1 && S !== 'NFL') { const l = q[0]; put(`BOTH top price at ${book}`, d, w ? o - 1 : -1, +w); put(`BOTH top price, ${l.x >= 0.04 ? '4%+' : l.x >= 0.02 ? '2-4%' : '0-2%'} better`, d, w ? o - 1 : -1, +w); const id = d + l.i + l.o; if (!seen.has(id)) put('BOTH top price, same player counted once a night', d, w ? o - 1 : -1, +w); seen.add(id); const r = legs.filter((y) => y.x >= 0).sort((x, y) => y.x - x.x).slice(1, 4); for (const y of r) put('BOTH next three best prices', d, y.w ? y.o - 1 : -1, +y.w); } for (const z of ['', ` | half ${h}`]) put(`${S} one a night per book, ${k} leg, 30% boost${z}`, d, w ? 1.3 * (o - 1) : -1, +w); } }
    for (const p of b.props) { if (!/1st_td|anytime_td/.test(p.m) || typeof p.res !== 'number') continue; const v = view(p, { books: DEFAULT_BOOKS, side: 0 }); if (v.best == null) continue; const o = dec(v.best), w = p.res > p.l, q = pos[norm(p.p)] || 'unknown', m = p.m.slice(7); put(`${S} ${m} ${q}`, d, w ? o - 1 : -1, +w); if (m === '1st_td') put(`${S} ${m} ${q} ${o < 11 ? 'under +1000' : o < 21 ? '+1000 to +2000' : 'longer'}`, d, w ? o - 1 : -1, +w); } }
  for (const [g, t] of Object.entries(T).sort()) { const v = Object.values(t), n = v.reduce((a, x) => a + x[0], 0), m = v.reduce((a, x) => a + x[1], 0) / n, se = Math.sqrt(v.reduce((a, x) => a + (x[1] - m * x[0]) ** 2, 0)) / n; console.log(`RESULT: RECIPE ${g.padEnd(56)} won ${((v.reduce((a, x) => a + x[2], 0) / n) * 100).toFixed(1)}% of ${n}, ${v.length} nights, return ${(m * 100).toFixed(1)}% +-${(se * 100).toFixed(1)}`); }
}
/** Arbitrage, middles and hedged promos across his four books only, at odds 20 minutes before the start. */
function locks(nights) {
  const P = {}, put = (g, d, x, w) => { const t = ((P[g] ??= {})[d] ??= [0, 0, 0]); t[0]++; t[1] += x; t[2] += +!!w; }, best = {}, top = (g, d, x) => { const b = (best[g] ??= {}); if (b[d] == null || x > b[d]) b[d] = x; }, ds = new Set();
  { const N = {}; for (const [key, b] of nights) { const x = (N[key.split('|')[1]] ??= { ev: {}, props: [], lines: [] }); Object.assign(x.ev, b.ev); x.props.push(...b.props); } for (const f of fs.readdirSync(`${PUB}/data/boards`).filter((x) => x >= '2026-12-26' && x < '2027')) { const b = JSON.parse(fs.readFileSync(`${PUB}/data/boards/${f}`)); N['board ' + f.slice(0, 10)] = { ...b, props: b.props.filter((p) => b.ev[p.e]?.late !== 'live') }; }
    for (const [kind, pct, stake] of [['boost', 25, 25], ['boost', 30, 25], ['boost', 50, 10], ['bonus', 0, 10], ['none', 0, 25]]) for (const cap of kind === 'bonus' ? [25, 50] : [40, 60, 100]) for (const bk of ['draftkings', 'fanduel', 'betmgm', 'betrivers']) { const w = Object.values(N).map((b) => lockIn(b, { books: DEFAULT_BOOKS, book: bk, kind, pct, stake, cap })), g = (i) => w.map((x) => x[i]?.win ?? 0).sort((a, c) => a - c), mid = (a) => a[a.length >> 1].toFixed(2), h = w.filter((x) => x[0]).map((x) => x[0].hedge).sort((a, c) => a - c); console.log(`RESULT: LOCK ${kind} ${pct}% $${stake} at ${bk}, second bet up to $${cap}: best ${mid(g(0))}, third best ${mid(g(2))}, tenth best ${mid(g(9))}, worst night ${g(0)[0].toFixed(2)}, nights with one ${w.filter((x) => x.length).length} of ${w.length}, usual second bet $${h.length ? h[h.length >> 1].toFixed(0) : '-'}`); } }
  const all = nights.map(([key, b]) => [key.split('|')[1], b.props, 'past']); for (const f of fs.readdirSync(`${PUB}/data/boards`).filter((x) => x >= '2026-12-26' && x < '2027')) { const b = JSON.parse(fs.readFileSync(`${PUB}/data/boards/${f}`)); all.push([f.slice(0, 10), b.props.filter((p) => !p.off && !p.lv && !p.alt && b.ev[p.e]?.late !== 'live'), 'Dec 26 to 31']); }
  for (const [d, props, when] of all) { ds.add(d); for (const p of props) { const q = quotes(p).filter((x) => DEFAULT_BOOKS.includes(x[0]));
    for (const [b1, l1, o1] of q) for (const [b2, l2, , u2] of q) { if (b1 === b2 || o1 == null || u2 == null || l1 > l2) continue; const o = dec(o1), u = dec(u2), cost = 1 / o + 1 / u, done = typeof p.res === 'number';
      const ret = done ? ((p.res > l1 ? 1 : p.res === l1 ? 1 / o : 0) + (p.res < l2 ? 1 : p.res === l2 ? 1 / u : 0)) / cost - 1 : null, mid = done && p.res > l1 && p.res < l2;
      if (cost < 1) { put(`ARB ${when}, guaranteed ${cost > 0.98 ? 'under 2%' : cost > 0.95 ? '2 to 5%' : 'over 5%'}`, d, 1 / cost - 1); top('ARB best of the night', d, 1 / cost - 1); }
      if (l2 > l1 && done) { const g = l2 - l1, rel = g / Math.max(1, l1); for (const z of [`MIDDLE ${when}, cost ${cost < 1 ? 'nothing' : cost < 1.03 ? 'under 3%' : cost < 1.06 ? '3 to 6%' : 'over 6%'}`, `MIDDLE ${when}, gap ${g}`, `MIDDLE ${when}, all`, ...(cost < 1.06 ? [`MIDDLE ${when}, under 6% cost, gap ${g >= 2 ? '2+' : '1'}`] : [])]) put(z, d, ret, mid); }
      if (l1 === l2) { const H = (x, y, b) => { for (const pct of [25, 30, 50]) { const a = 1 + (x - 1) * (1 + pct / 100); if (x < 2) continue; top(`BOOST ${pct}% hedged, ${b}, profit on $25`, d, 25 * a - 25 - (25 * a) / y); } top(`BONUS BET hedged, ${b}, cash per $10`, d, (10 * (x - 1) / y) * (y - 1)); }; H(o, u, b1); H(u, o, b2); } } } }
  for (const [g, t] of Object.entries(P).sort()) { const v = Object.values(t), n = v.reduce((a, x) => a + x[0], 0), m = v.reduce((a, x) => a + x[1], 0) / n, se = Math.sqrt(v.reduce((a, x) => a + (x[1] - m * x[0]) ** 2, 0)) / n; console.log(`RESULT: LOCK ${g.padEnd(50)} ${n} found on ${v.length} nights, average ${(m * 100).toFixed(1)}% +-${(se * 100).toFixed(1)}${/MIDDLE/.test(g) ? `, both won ${((v.reduce((a, x) => a + x[2], 0) / n) * 100).toFixed(1)}%` : ''}`); }
  for (const [g, b] of Object.entries(best).sort()) { const v = Object.values(b).sort((x, y) => x - y), q = (x) => v[Math.floor((v.length - 1) * x)]; console.log(`RESULT: LOCK ${g.padEnd(50)} nights ${v.length} of ${ds.size}, typical best ${q(0.5).toFixed(3)}, poor night ${q(0.1).toFixed(3)}, good night ${q(0.9).toFixed(3)}, nights above zero ${v.filter((x) => x > 0).length}`); }
}
/** SportsChatPlace's player page, rebuilt: hit rate over the last 5 (or 10) games, 40% or better, times the DraftKings payout, highest first, one bet per player. */
function scp(nights) {
  const P = {}, put = (g, d, o, w) => { const t = ((P[g] ??= {})[d] ??= [0, 0, 0, 0]); t[0]++; t[1] += w ? o - 1 : -1; t[2] += +w; t[3] += 1 / o; };
  const all = nights.map(([key, b]) => [key.split('|')[0], key.split('|')[1], b.props]); for (const f of fs.readdirSync(`${PUB}/data/boards`).filter((x) => x >= '2026-12-26' && x < '2027')) { const b = JSON.parse(fs.readFileSync(`${PUB}/data/boards/${f}`)); for (const [S, k] of [['NBA', 'basketball_nba'], ['NHL', 'hockey_nhl'], ['NFL', 'football_nfl']]) all.push([S, f.slice(0, 10), b.props.filter((p) => p.k === k && !p.off && !p.lv && !p.inj && b.ev[p.e]?.late !== 'live'), 1]); }
  for (const [S, d, props, live] of all) for (const [n, nm] of [[5, 'last 5'], [10, 'last 10']]) for (const [bk, bn] of [[['draftkings'], 'DraftKings'], [DEFAULT_BOOKS, 'best of his books']]) { const xs = [];
    for (const p of props) { if (typeof p.res !== 'number' || p.res === p.l || p.alt) continue; const g = (p.g || []).slice(0, n); if (g.length < (n === 5 ? 5 : 8)) continue; const yes = !!SPORTS[p.k].markets[p.m]?.thr;
      for (const s of yes || p.fe ? [0] : [0, 1]) { const v = view(p, { books: bk, side: s }); if (v.best == null) continue; const h = g.filter((x) => (s ? x[2] < p.l : x[2] > p.l)).length, o = dec(v.best), w = s ? p.res < p.l : p.res > p.l; if (h / g.length < 0.4) continue; xs.push({ id: p.p, s: (h / g.length) * o, h, n: g.length, o, w, yes }); } }
    xs.sort((a, b) => b.s - a.s); const who = new Set(), L = xs.filter((x) => !who.has(x.id) && who.add(x.id)), T = `${nm}, ${bn}`;
    L.slice(0, 10).forEach((x, i) => { for (const [k, q] of [['top 1', 1], ['top 3', 3], ['top 5', 5], ['top 10', 10]]) if (i < q) { put(`${T} | ALL ${k}`, S + d, x.o, x.w); if (k === 'top 5') { put(`${T} | ${S} ${k}`, S + d, x.o, x.w); put(`${T} | ${k}, ${live ? 'Dec 26 to 31' : 'past games'}`, S + d, x.o, x.w); put(`${T} | ${k}, ${x.o < 2.2 ? 'under +120' : x.o < 3 ? '+120 to +200' : x.o < 6 ? '+200 to +500' : '+500 up'}`, S + d, x.o, x.w); put(`${T} | ${k}, ${x.yes ? 'scorers' : 'player stats'}`, S + d, x.o, x.w); } } });
    if (n === 5) { const E = xs.filter((x) => x.h === 5 && !x.yes && x.o >= 1.87 && x.o < 2.2).sort((x, y) => y.o - x.o), z = live ? 'Dec 26 to 31' : d < '2026-12-04' ? 'older half' : 'newer half', w5 = new Set(), E5 = E.filter((x) => !w5.has(x.id) && w5.add(x.id)).slice(0, 5); for (const x of E) for (const k of ['', ` | ${S}`, ` | ${z}`, ` | ${x.o < 2 ? 'minus odds' : 'plus odds'}`]) put(`${T} PERFECT 5, -115 to +119, all${k}`, S + d, x.o, x.w); for (const x of E5) for (const k of ['', ` | ${S}`, ` | ${z}`]) put(`${T} PERFECT 5, longest five odds${k}`, S + d, x.o, x.w); }
    if (n === 5) for (const x of xs) put(`${T} | everyone ${x.h} of 5`, S + d, x.o, x.w);
  }
  for (const [g, t] of Object.entries(P).sort()) { const v = Object.values(t), n = v.reduce((a, x) => a + x[0], 0), m = v.reduce((a, x) => a + x[1], 0) / n, se = Math.sqrt(v.reduce((a, x) => a + (x[1] - m * x[0]) ** 2, 0)) / n, W = v.reduce((a, x) => a + x[2], 0); console.log(`RESULT: SCP ${g.padEnd(58)} ${W}/${n} won ${((W / n) * 100).toFixed(1)}%, needed ${((v.reduce((a, x) => a + x[3], 0) / n) * 100).toFixed(1)}%, return ${(m * 100).toFixed(1)}% +-${(se * 100).toFixed(1)}`); }
}
/** Learn from every pregame fact at once, starting from the market's fair chance, then bet games it never saw. Trained on one set of games and tested on the other, both ways, then on the site's own days from Dec 26. */
function model(nights, oldIds) {
  const lg = (x) => Math.log(x / (1 - x)), sg = (x) => 1 / (1 + Math.exp(-x)), cl = (x, a) => Math.max(-a, Math.min(a, x)), SH = ['pinnacle', 'novig', 'prophetx'], KINDS = ['basketball_nba|points', 'basketball_nba|rebounds', 'basketball_nba|assists', 'basketball_nba|threes', 'basketball_nba|points_rebounds_assists', 'hockey_nhl|shots_on_goal', 'hockey_nhl|points', 'hockey_nhl|assists'];
  const NAMES = ['season rate', 'last 10', 'last 5', 'last game', 'average against the line', 'minutes going up', 'matchup', 'home', 'teammates out', 'sharp books disagree', 'other lines higher', 'longer odds', ...KINDS.map((k) => 'over ' + k.split('_')[1])];
  const row = (p, d, set) => { const kd = KINDS.indexOf(p.k + '|' + p.m.replace('player_', '')); if (kd < 0 || typeof p.res !== 'number' || p.res === p.l || p.nb < 4 || p.alt || p.fe || p.lv || p.off || p.inj || !(p.n >= 8) || !(p.f > 0.15 && p.f < 0.85)) return null;
    const g = p.g || [], rt = (n) => { const v = g.slice(0, n).map((x) => x[2]).filter((x) => x !== p.l); return v.length ? (v.filter((x) => x > p.l).length + 4 * p.f) / (v.length + 4) - p.f : 0; }, sn = p.sn ? (p.sn[0] + 8 * p.f) / (p.sn[0] + p.sn[1] + 8) - p.f : 0;
    const sh = SH.map((k) => p.bk[k]).filter((x) => x?.[0] != null && x[1] != null).map((x) => [1 / dec(x[0]), 1 / dec(x[1])]).map(([a, c]) => a / (a + c)), ol = (p.ol || []).map((x) => x[1]).filter((x) => x != null);
    const x = [sn * 4, rt(10) * 4, rt(5) * 4, g[0] && p.l ? cl(g[0][2] / p.l - 1, 1) : 0, p.av != null && p.l ? cl(p.av / p.l - 1, 1) * 2 : 0, p.mn ? cl(p.mn[0] / p.mn[1] - 1, 0.5) * 4 : 0, p.op ? p.op.r / p.op.of - 0.5 : 0, p.hm == null ? 0 : p.hm ? 0.5 : -0.5, p.ms ? cl(p.ms, 0.6) * 2 : 0, sh.length ? cl(sh.reduce((a, b) => a + b, 0) / sh.length - p.f, 0.1) * 20 : 0, ol.length ? cl((ol.reduce((a, b) => a + b, 0) / ol.length - p.l) / Math.max(1, p.l), 0.5) * 2 : 0, p.f - 0.5, ...KINDS.map((_, i) => +(i === kd))];
    return { p, d, set, e: p.e, b: lg(p.f), x, y: +(p.res > p.l) }; };
  const R = nights.flatMap(([key, b]) => b.props.map((p) => row(p, key.split('|')[1], oldIds.has(p.e) ? 'A' : 'B')).filter(Boolean)); for (const f of fs.readdirSync(`${PUB}/data/boards`).filter((x) => x >= '2026-12-26' && x < '2027')) { const b = JSON.parse(fs.readFileSync(`${PUB}/data/boards/${f}`)); R.push(...b.props.filter((p) => b.ev[p.e]?.late !== 'live').map((p) => row(p, f.slice(0, 10), 'C')).filter(Boolean)); }
  const fit = (T, lam) => { const n = NAMES.length, w = Array(n).fill(0); for (let it = 0; it < 12; it++) { const G = w.map((v) => -lam * v), H = w.map((_, i) => w.map((_, j) => (i === j ? lam : 0))); for (const r of T) { let z = r.b; for (let i = 0; i < n; i++) z += w[i] * r.x[i]; const q = sg(z), v = q * (1 - q); for (let i = 0; i < n; i++) { if (!r.x[i]) continue; G[i] += (r.y - q) * r.x[i]; for (let j = 0; j < n; j++) H[i][j] += v * r.x[i] * r.x[j]; } } const M = H.map((h, i) => [...h, G[i]]); for (let i = 0; i < n; i++) { const pv = M[i][i]; for (let j = i; j <= n; j++) M[i][j] /= pv; for (let k = 0; k < n; k++) if (k !== i && M[k][i]) { const c = M[k][i]; for (let j = i; j <= n; j++) M[k][j] -= c * M[i][j]; } } for (let i = 0; i < n; i++) w[i] += M[i][n]; } return w; };
  const pr = (w, r) => sg(r.b + r.x.reduce((a, v, i) => a + v * w[i], 0)), ll = (T, q) => -T.reduce((a, r) => a + Math.log(r.y ? q(r) : 1 - q(r)), 0) / T.length, hash = (s) => parseInt(crypto.createHash('md5').update(s).digest('hex').slice(0, 6), 16) % 5;
  const best = (T) => { let b = null; for (const lam of [10, 30, 100, 300, 1000, 3000]) { let s = 0; for (let k = 0; k < 5; k++) { const w = fit(T.filter((r) => hash(r.e) !== k), lam), H = T.filter((r) => hash(r.e) === k); s += ll(H, (r) => pr(w, r)) * H.length; } if (!b || s < b[1]) b = [lam, s]; } return b[0]; };
  const P = {}, put = (g, d, x) => { const t = ((P[g] ??= {})[d] ??= [0, 0, 0]); t[0]++; t[1] += x; t[2] += +(x > 0); };
  const play = (nm, T, q) => { const N = {}; for (const r of T) for (const s of [0, 1]) { const v = view(r.p, { books: DEFAULT_BOOKS, side: s }); if (v.best == null || v.priceEv == null || v.priceEv > 0.1) continue; const o = dec(v.best); if (o < 1.5 || o > 3) continue; const c = q(r), ev = (s ? 1 - c : c) * o - 1; (N[r.d] ??= []).push({ ev, fe: v.priceEv, o, w: r.y === 1 - s, id: r.p.p, e: r.e }); }
    for (const [d, xs] of Object.entries(N)) { const u = (x) => (x.w ? x.o - 1 : -1), pick = (key, k) => { const out = []; for (const x of [...xs].sort((a, b) => b[key] - a[key])) { if (out.length >= k) break; if (x[key] > 0 && !out.some((y) => y.id === x.id) && out.filter((y) => y.e === x.e).length < 2) out.push(x); } return out; };
      for (const k of [1, 3, 5]) { for (const x of pick('ev', k)) put(`${nm} | model, top ${k} a night`, d, u(x)); for (const x of pick('fe', k)) put(`${nm} | price only, top ${k} a night`, d, u(x)); } for (const x of xs) { if (x.ev > 0.05) put(`${nm} | model says 5%+`, d, u(x)); else if (x.ev > 0.02) put(`${nm} | model says 2-5%`, d, u(x)); } } };
  const A = R.filter((r) => r.set === 'A'), Bn = R.filter((r) => r.set === 'B'), C = R.filter((r) => r.set === 'C'); console.log(`RESULT: MODEL props: older games ${A.length}, newer games ${Bn.length}, Dec 26 to 31 ${C.length}`);
  for (const [nm, tr, te] of [['learn older, bet newer', A, Bn], ['learn newer, bet older', Bn, A], ['learn all past, bet Dec 26-31', [...A, ...Bn], C]]) { const lam = best(tr), w = fit(tr, lam); console.log(`RESULT: MODEL ${nm}: penalty ${lam}, error market ${ll(te, (r) => r.p.f).toFixed(5)}, model ${ll(te, (r) => pr(w, r)).toFixed(5)}. Weights: ${NAMES.map((n, i) => n + ' ' + w[i].toFixed(3)).join(', ')}`); play(nm, te, (r) => pr(w, r)); }
  for (const [g, t] of Object.entries(P)) { const v = Object.values(t), n = v.reduce((a, x) => a + x[0], 0), m = v.reduce((a, x) => a + x[1], 0) / n, se = Math.sqrt(v.reduce((a, x) => a + (x[1] - m * x[0]) ** 2, 0)) / n; console.log(`RESULT: MODEL ${g.padEnd(52)} ${v.reduce((a, x) => a + x[2], 0)}/${n} return ${(m * 100).toFixed(1)}% +-${(se * 100).toFixed(1)}; winning nights ${v.filter((x) => x[1] > 0).length} of ${v.length}`); }
}
/** Does a player's record without a teammate who is out tonight beat the odds? Groups and the bar (both halves up, 3%+ on 200+ bets) were fixed before looking. */
const mateMemo = {}, MT = {};
function mateBet(p, S, id, half, M) {
  const put = (g, x, w) => { for (const z of [g, `${g} | ${S}`, `${g} | ${half === 1 ? 'older' : half === 2 ? 'newer' : half}`]) { const t = ((MT[z] ??= {})[id] ??= [0, 0, 0, 0]); t[0]++; t[1] += w ? x - 1 : -1; t[2] += +w; t[3] += 1 / x; } };
  for (const s of [0, 1]) { const v = view(p, { books: DEFAULT_BOOKS, side: s }); if (v.best == null || v.priceEv == null || v.priceEv > 0.15) continue; const o = dec(v.best); if (o < 1.5 || o > 2.5) continue; const w = p.res > p.l === !s, sd = s ? 'under' : 'over', good = v.priceEv >= 0;
    const both = (g) => { put(g, o, w); if (good) put(g + ' + good price', o, w); };
    if (!M.length) { both(`0 nobody big out, ${sd}`); continue; } both(`1 a main teammate out, ${sd}`); if (M.length > 1) both(`1 two or more out, ${sd}`);
    const hit = (x) => (s ? x[1] - x[0] : x[0]), L = M.filter((m) => m.off[1] >= 3).sort((a, b) => b.off[1] - a.off[1])[0]; if (!L) { both(`2 first games without him, ${sd}`); continue; }
    const r = hit(L.off) / L.off[1], up = L.on[2] ? L.off[2] / L.on[2] - 1 : 0; both(`3 won ${r >= 0.7 ? '70%+' : r >= 0.5 ? '50 to 70%' : 'under 50%'} without him`); if (L.off[1] >= 6 && r >= 0.7) both('4 won 70%+ without him, 6+ games'); if (r >= 0.7) both(`5 won 70%+ without him, ${sd}`);
    if ((s ? -up : up) >= 0.15 && L.on[1] >= 5) both(`6 average 15%+ better for the bet without him, ${sd}`); }
}
function mateSay() {
  for (const f of fs.readdirSync(`${PUB}/data/boards`).filter((x) => x >= '2026-12-26' && x < '2027')) { const b = JSON.parse(fs.readFileSync(`${PUB}/data/boards/${f}`)); for (const p of b.props) { const S = { basketball_nba: 'NBA', hockey_nhl: 'NHL', football_nfl: 'NFL' }[p.k]; if (!S || p.alt || p.fe || p.lv || p.off || p.inj || p.n < 8 || p.nb < 4 || SPORTS[p.k].markets[p.m]?.thr || typeof p.res !== 'number' || p.res === p.l || b.ev[p.e]?.late === 'live') continue; mateBet(p, S, p.e, 'Dec 26 to 31', (p.to || []).map((x) => ({ off: [x[1], x[2], x[3]], on: [0, 9, x[4]] }))); } }
  for (const [g, t] of Object.entries(MT).sort()) { const v = Object.values(t), n = v.reduce((a, x) => a + x[0], 0); if (n < 25) continue; const m = v.reduce((a, x) => a + x[1], 0) / n, se = Math.sqrt(v.reduce((a, x) => a + (x[1] - m * x[0]) ** 2, 0)) / n; console.log(`RESULT: MATE ${g.padEnd(66)} ${v.reduce((a, x) => a + x[2], 0)}/${n} return ${(m * 100).toFixed(1)}% +-${(se * 100).toFixed(1)}`); }
}
const JAN = { basketball_nba: { from: '2026-11-10', m: [...PLAN.basketball_nba.m, 'player_first_basket'] }, football_nfl: { from: '2026-10-04', m: ['player_pass_yds', 'player_rush_yds', 'player_reception_yds', 'player_receptions', 'player_anytime_td', 'player_1st_td'] }, hockey_nhl: PLAN.hockey_nhl }, BUY = ['hockey_nhl']; // the NBA and NFL games were bought first; hockey was added the same evening with the same rules and pass bar
async function january() {
  const past = open(fs.readFileSync(STORE)), bag = /^(model|scp|arb|mates)$/.test(MODE) ? { ...past.odds, ...past.jan } : MODE === 'recipeold' ? past.odds : (past.jan ??= {}), ks = Object.keys(JAN), db = Object.fromEntries(ks.map((k) => [k, Object.values(JSON.parse(zlib.gunzipSync(fs.readFileSync(`${PUB}/data/db/${k}.json.gz`))).ev)])), buy = MODE === 'jan';
  const todo = Object.fromEntries(ks.map((k) => [k, db[k].filter((e) => e.p?.length && !e.dup && etDate(e.t) >= JAN[k].from && etDate(e.t) < UNTIL && (/^(model|scp|arb|mates)$/.test(MODE) || (MODE === 'recipeold') === !!past.odds[`${k}:${e.id}`])).map((e) => [crypto.createHash('md5').update(k + e.id).digest('hex'), e]).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map((x) => x[1])]));
  console.log('RESULT: new games to choose from', ks.map((k) => `${k} ${todo[k].length}`).join(', ')); let stop = '', miss = 0; if (buy) await ask('sports'); const start = left;
  const go = async (k, e) => {
    const key = `${k}:${e.id}`, cost = JAN[k].m.length * 10; if (bag[key]) return; if (spent + cost + 1 > CAP) { stop = 'cap'; return; } if (!(left - cost >= 1000)) { stop = 'floor'; return; }
    const d = etDate(e.t); if (!past.ids[k + d]) { const r = await ask(`historical/sports/${k === 'football_nfl' ? 'americanfootball_nfl' : SK(k)}/events`, { date: `${d}T16:00:00Z` }); if (r.status !== 200) { stop = `events ${r.status} ${r.code}`; return; } past.ids[k + d] = (r.body?.data || []).map((x) => [x.id, x.home_team, x.away_team, x.commence_time]); }
    const last = (s) => norm(s).split(' ').pop(), same = (x, y) => last(x) === last(y) || norm(x).startsWith(norm(y)) || norm(y).startsWith(norm(x)), hit = past.ids[k + d].find((x) => same(x[1], e.h) && same(x[2], e.a) && Math.abs(Date.parse(x[3]) - Date.parse(e.t)) < 8 * 36e5); if (!hit) { miss++; return; }
    const r = await ask(`historical/sports/${k === 'football_nfl' ? 'americanfootball_nfl' : SK(k)}/events/${hit[0]}/odds`, { date: new Date(Math.min(Date.parse(e.t), Date.parse(hit[3])) - 20 * 6e4).toISOString().slice(0, 19) + 'Z', bookmakers: ASK, markets: JAN[k].m.join(','), oddsFormat: 'american' });
    if (r.status === 404) { miss++; return; } if (r.status !== 200) { stop = `odds ${r.status} ${r.code}`; return; }
    bag[key] = (r.body?.data?.bookmakers || []).map((b) => ({ key: BK[b.key] || b.key, markets: b.markets.map((m) => ({ key: m.key, outcomes: m.outcomes.map((o) => ({ name: o.name, description: o.description, price: o.price, point: o.point })) })) }));
  };
  if (buy) { for (const k of BUY) { if (stop === 'cap') stop = ''; for (const e of todo[k]) { if (stop) break; await go(k, e); } } fs.writeFileSync(STORE, seal(past)); }
  console.log(`RESULT: credits used this run ${spent}, left ${left} (was ${start}). Saved ${ks.map((k) => `${k} ${todo[k].filter((e) => bag[`${k}:${e.id}`]?.length).length}`).join(', ')}, not matched ${miss}. Stopped: ${stop || 'done'}`);
  const T = {}, st = sigs().steps, note = (g, e, o, w, half) => { for (const z of [g, `${g} | half ${half}`]) { const t = ((T[z] ??= {})[e] ??= [0, 0, 0, 0]); t[0]++; t[1] += w ? o - 1 : -1; t[2] += +w; t[3] += 1 / o; } }, C = {}, ixs = {}; let shown = {};
  for (const k of ks) for (const e of todo[k]) { const raw = bag[`${k}:${e.id}`]; if (!raw?.length) continue; const d = etDate(e.t), half = d < (k === 'football_nfl' ? '2026-11-15' : '2026-12-04') ? 1 : 2, ix = (ixs[k + d] ??= buildIndex(db[k].filter((x) => etDate(x.t) < d), SPORTS[k])), S = { football_nfl: 'NFL', hockey_nhl: 'NHL' }[k] || 'NBA', id = `${k}:${e.id}`;
    const here = new Map(e.p.flatMap((x) => [[norm(x[1]), x[3]], ...(x[0] ? [[x[0], x[3]]] : [])])), short = new Map(); for (const x of e.p) { const w = norm(x[1]).split(' '), q = w[0][0] + ' ' + w.at(-1); short.set(q, short.has(q) ? null : x[0]); }
    const who = (n) => e.p.find((x) => norm(x[1]) === norm(n))?.[0] || short.get(norm(n)[0] + ' ' + norm(n).split(' ').at(-1)) || null, in1 = new Set(e.p.filter((x) => k !== 'basketball_nba' || x[3].minutes > 0).map((x) => x[0])), ab = {}, aw = {};
    if (k === 'basketball_nba') for (const t of [e.h, e.a]) { ab[t] = absences(ix, t, e, db[k], (x) => !in1.has(x)); const o = (ab[t]?.out || []).filter((x) => x.min >= 8).slice(0, 6).map((x) => [x.nm, Math.round(x.min)]); if (o.length) aw[t] = o; }
    const ps = readEvent({ home_team: e.h, away_team: e.a, bookmakers: raw }, SPORTS[k], Date.parse(e.t) - 20 * 6e4).filter((r) => !r.alt).map((r) => facts({ ...r, pid: who(r.player) }, k, e, ix, here, ab)), b = { ev: { [id]: { k, h: e.h, a: e.a, t: e.t, aw } }, lines: [], props: ps };
    if (MODE === 'mates') { for (const p of ps) { const team = p.tm, spec = SPORTS[k].markets[p.m]; if (!team || spec.thr || typeof p.res !== 'number' || p.res === p.l || p.n < 8 || p.nb < 4) continue; const pid = who(p.p), M = (mateMemo[k + d + team] ??= mainPlayers(ix, k, team, db[k].filter((x) => etDate(x.t) < d))).filter((m) => m.id !== pid && !in1.has(m.id)); const g = (findLog(ix, pid, p.p, e) || []).map((x) => ({ ...x, v: statValue(spec, x.s, ix.known) })).filter((x) => x.v != null); mateBet(p, S, id, half, M.map((m) => withWithout(g, m, team, p.l))); } continue; }
    if ((shown[k] = (shown[k] || 0) + 1) <= 2) { const by = {}; for (const p of ps) { const t = (by[p.m.slice(7)] ??= [0, 0, 0]); t[0]++; t[1] += +(p.res != null); t[2] += +(p.f != null); } console.log(`RESULT: ${id} ${e.a} at ${e.h}: market, props, with result, with fair: ${Object.entries(by).map(([m, t]) => m + ' ' + t.join('/')).join('; ')}`); }
    for (const p of ps) { if (typeof p.res !== 'number' || p.res === p.l) continue; for (const s of [0, 1]) { const g = betterLine(p, s, { books: DEFAULT_BOOKS }); if (g && p.res !== g.l) note(`${S} better line at a good price`, id, dec(g.price), p.res > g.l === !s, half); } }
    { const all = bets(b, d, st, /./); for (const [n, t] of Object.entries(LEADS)) for (const x of pick(all, t)) note(`${S} lead ${n}`, id, x.o, x.w, half); }
    for (const x of firstLead(b, DEFAULT_BOOKS)) if (typeof x.p.res === 'number') note(`${S} first scorer test`, id, dec(x.price), x.p.res > x.p.l, half);
    for (const x of longFor(b, DEFAULT_BOOKS)) if (typeof x.p.res === 'number' && x.p.res !== x.p.l) note(`${S} long shots, more for`, id, dec(x.price), x.p.res > x.p.l === !x.s, half);
    for (const p of ps) { if (!/first_basket|1st_td|anytime_td/.test(p.m) || typeof p.res !== 'number') continue; const v = view(p, { books: DEFAULT_BOOKS, side: 0 }); if (v.best == null) continue; const o = dec(v.best), w = p.res > p.l, m = p.m.slice(7); note(`${S} every ${m}`, id, o, w, half); note(`${S} ${m} ${o < 3 ? 'under +200' : o < 7 ? '+200 to +600' : o < 13 ? '+600 to +1200' : '+1200 up'}`, id, o, w, half); }
    { const at = '2026-01-01T00:00:00Z', P = ps.map((p) => ({ ...p, at })), E = { ...b.ev[id], t: '2026-01-01T05:00:00Z' }, now = Date.parse(at) + 1, x = (days[`${S}|${d}`] ??= { ev: {}, props: [], lines: [] }); x.ev[id] = E; x.props.push(...P);
      for (const book of DEFAULT_BOOKS) boostPlays({ ev: { [id]: E }, props: P, lines: [] }, { book, pct: 30, legs: 1, lo: 2, hi: 6, sig: sigs(), now }).plays.slice(0, 3).forEach((w) => { const q = w.legs[0], r = q.p.res; if (typeof r === 'number' && r !== q.l) note(`${S} boosted 30% singles, top 3 a game`, id, w.pay, r > q.l === !q.s, half); }); }
    add((C[S] ??= {}), cuts(b, { books: DEFAULT_BOOKS, name: (p) => SPORTS[p.k].markets[p.m]?.label || p.m, skip: isYes })); }
  if (MODE === 'mates') return mateSay();
  if (MODE === 'arb') return locks(Object.entries(days));
  if (MODE === 'scp') return scp(Object.entries(days));
  if (MODE === 'model') return model(Object.entries(days), new Set(Object.keys(past.odds)));
  if (/^recipe/.test(MODE)) return recipe(Object.entries(days), (S, d) => d < (S === 'NFL' ? '2026-11-15' : '2026-12-04') ? 1 : 2);
  for (const [key, b] of Object.entries(days)) { const [S, d] = key.split('|'), now = Date.parse('2026-01-01T00:00:01Z'); for (const book of DEFAULT_BOOKS) for (const [n, legs, pct, lo, hi] of [['2-leg with a 30% boost, best per book', 2, 30, 2, 6], ['big swing, best per book', 2, 0, 5, 26]]) { const w = boostPlays(b, { book, pct, legs, lo, hi, sig: sigs(), now }).plays[0]; if (!w) continue; const o = w.legs.map((x) => (typeof x.p.res !== 'number' || x.p.res === x.l ? null : x.p.res > x.l === !x.s)); if (o.some((x) => x == null)) continue; note(`${S} ${n}`, d, w.pay, o.every(Boolean), d < (S === 'NFL' ? '2026-11-15' : '2026-12-04') ? 1 : 2); } }
  for (const [g, t] of Object.entries(T).sort()) { const v = Object.values(t), n = v.reduce((a, x) => a + x[0], 0), m = v.reduce((a, x) => a + x[1], 0) / n, se = Math.sqrt(v.reduce((a, x) => a + (x[1] - m * x[0]) ** 2, 0)) / n; console.log(`RESULT: JAN ${g.padEnd(52)} ${v.reduce((a, x) => a + x[2], 0)}/${n} needed ${((v.reduce((a, x) => a + x[3], 0) / n) * 100).toFixed(1)}% return ${(m * 100).toFixed(1)}% +-${(se * 100).toFixed(1)}`); }
  for (const S in C) for (const s of ['grade', 'race', 'price', 'side', 'odds', 'hit']) for (const [k, t] of Object.entries(C[S][s] || {})) if (t[0] >= 10) console.log(`RESULT: CUT ${S} ${s} ${k.padEnd(44)} ${say(t)}`);
}
async function test() {
  const past = fs.existsSync(STORE) ? open(fs.readFileSync(STORE)) : { ids: {}, odds: {} }, bag = EARLY ? (past.early ??= {}) : past.odds, db = Object.fromEntries(Object.keys(PLAN).map((k) => [k, Object.values(JSON.parse(zlib.gunzipSync(fs.readFileSync(`${PUB}/data/db/${k}.json.gz`))).ev)]));
  const pick = (k) => db[k].filter((e) => e.p?.length && !e.dup && etDate(e.t) >= PLAN[k].from && etDate(e.t) < UNTIL).map((e) => [crypto.createHash('md5').update(k + e.id).digest('hex'), e]).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map((x) => x[1]); // a fixed shuffle, so games are not hand picked
  const todo = Object.fromEntries(Object.keys(PLAN).map((k) => [k, pick(k)])); console.log('RESULT: games to choose from', Object.entries(todo).map(([k, x]) => `${k} ${x.length}`).join(', '));
  const cost = (k) => PLAN[k].m.length * 10; let stop = '', miss = 0;
  if (!LISTS) await ask('sports'); const start = left;
  const go = async (k, e) => {
    const key = `${k}:${e.id}`; if (bag[key] || (EARLY && !past.odds[key]?.length)) return; if (spent + cost(k) + 1 > CAP) { stop = 'cap'; return; } if (left != null && left - cost(k) < (EARLY ? 100 : 8000)) { stop = 'floor'; return; }
    const d = etDate(e.t), at = new Date(Date.parse(`${d}T16:00:00Z`)).toISOString().slice(0, 19) + 'Z';
    if (!past.ids[k + d]) { const r = await ask(`historical/sports/${SK(k)}/events`, { date: at }); if (r.status !== 200) { stop = `events ${r.status} ${r.code}`; return; } past.ids[k + d] = (r.body?.data || []).map((x) => [x.id, x.home_team, x.away_team, x.commence_time]); }
    const last = (s) => norm(s).split(' ').pop(), same = (x, y) => last(x) === last(y) || norm(x).startsWith(norm(y)) || norm(y).startsWith(norm(x)), hit = past.ids[k + d].find((x) => same(x[1], e.h) && same(x[2], e.a) && Math.abs(Date.parse(x[3]) - Date.parse(e.t)) < 8 * 36e5); if (!hit) { miss++; console.log(`RESULT: no match ${k} ${e.a} at ${e.h} ${e.t}`); return; }
    const r = await ask(`historical/sports/${SK(k)}/events/${hit[0]}/odds`, { date: new Date(Math.min(Date.parse(e.t), Date.parse(hit[3])) - (EARLY ? HOURS * 60 : 20) * 6e4).toISOString().slice(0, 19) + 'Z', bookmakers: ASK, markets: PLAN[k].m.join(','), oddsFormat: 'american' });
    if (r.status === 404) { miss++; return; } if (r.status !== 200) { stop = `odds ${r.status} ${r.code}`; return; }
    bag[key] = (r.body?.data?.bookmakers || []).map((b) => ({ key: BK[b.key] || b.key, markets: b.markets.map((m) => ({ key: m.key, outcomes: m.outcomes.map((o) => ({ name: o.name, description: o.description, price: o.price, point: o.point })) })) }));
  };
  const nba = todo.basketball_nba, nhl = todo.hockey_nhl; for (let i = 0; !LISTS && i < Math.max(nba.length, nhl.length) && !stop; i++) { if (nba[i]) await go('basketball_nba', nba[i]); if (nhl[i] && !stop) await go('hockey_nhl', nhl[i]); }
  if (!LISTS) fs.mkdirSync(STORE.split('/').slice(0, -1).join('/') || '.', { recursive: true }); if (!LISTS) fs.writeFileSync(STORE, seal(past));
  console.log(`RESULT: credits used this run ${spent}, left ${left} (was ${start}). Games saved ${Object.keys(bag).length}, not matched ${miss}. Stopped: ${stop || 'done'}`);
  const all = {}, half = [{}, {}], bySport = {}, ixs = {}; let props = 0, noRes = 0, thin = 0, nG = 0;
  for (const k of Object.keys(PLAN)) for (const e of todo[k]) {
    const raw = bag[`${k}:${e.id}`]; if (!raw?.length) continue; const d = etDate(e.t), ix = (ixs[k + d] ??= buildIndex(db[k].filter((x) => etDate(x.t) < d), SPORTS[k]));
    const here = new Map(e.p.flatMap((x) => [[norm(x[1]), x[3]], ...(x[0] ? [[x[0], x[3]]] : [])])), short = new Map(); for (const x of e.p) { const w = norm(x[1]).split(' '), q = w[0][0] + ' ' + w.at(-1); short.set(q, short.has(q) ? null : x[0]); }
    const who = (n) => e.p.find((x) => norm(x[1]) === norm(n))?.[0] || short.get(norm(n)[0] + ' ' + norm(n).split(' ').at(-1)) || null,  in1 = new Set(e.p.filter((x) => k !== 'basketball_nba' || x[3].minutes > 0).map((x) => x[0])), ab = {}, aw = {};
    if (k === 'basketball_nba') for (const t of [e.h, e.a]) { ab[t] = absences(ix, t, e, db[k], (id) => !in1.has(id)); const o = (ab[t]?.out || []).filter((x) => x.min >= 8).slice(0, 6).map((x) => [x.nm, Math.round(x.min)]); if (o.length) aw[t] = o; }
    const read = (raw, mins) => readEvent({ home_team: e.h, away_team: e.a, bookmakers: raw }, SPORTS[k], Date.parse(e.t) - mins * 6e4).filter((r) => !r.alt).map((r) => facts({ ...r, pid: who(r.player) }, k, e, ix, here, ab)), ps = read(raw, EARLY ? HOURS * 60 : 20);
    if (EARLY) follow(ps, read(past.odds[`${k}:${e.id}`], 20)); props += ps.length; noRes += ps.filter((p) => p.res == null).length; thin += ps.filter((p) => p.n < 10).length; nG++;
    if (LISTS) { const ev = { k, h: e.h, a: e.a, t: e.t }, id = `${k}:${e.id}`; replay('late', ps, ps, ev, id, d < '2026-12-04' ? 0 : 1); boosts('late', d, ev, id, ps, k); gaps('late', ps, ps, ev, id, d < '2026-12-04' ? 0 : 1); if (past.early?.[id]?.length) gaps('early', read(past.early[id], HOURS * 60), ps, ev, id, d < '2026-12-04' ? 0 : 1); if (past.early?.[id]?.length) boosts('early', d, ev, id, read(past.early[id], HOURS * 60), k); if (past.early?.[id]?.length) replay('early', read(past.early[id], HOURS * 60), ps, ev, id, d < '2026-12-04' ? 0 : 1); continue; }
    { const no = ps.filter((p) => p.res == null); if (nG <= 6) console.log(`RESULT: ${k} ${e.a} at ${e.h}: ${ps.length} props, box ${e.p.length} players, no result ${no.length}: ${no.slice(0, 5).map((p) => `${p.p}/${p.m.slice(7)}/${p.res == null && here.has(norm(p.p)) ? 'in box ' + Object.keys(here.get(norm(p.p))).slice(0, 5) : 'not in box'}/n${p.n}`).join('; ')}`); }
    const c = cuts({ ev: { [`${k}:${e.id}`]: { k, h: e.h, a: e.a, t: e.t, aw } }, lines: [], props: ps }, { books: DEFAULT_BOOKS, name: (p) => SPORTS[p.k].markets[p.m]?.label || p.m, skip: isYes });
    add(all, c); add(half[d < '2026-12-04' ? 0 : 1], c); add((bySport[k] ??= {}), c);
  }
  console.log(`RESULT: ${nG} games, ${props} props, ${noRes} without a result, ${thin} with under 10 past games`);
  if (EARLY || LISTS) for (const [k, t] of Object.entries(tally).sort()) { const se = (s, q, n) => (Math.sqrt(Math.max(0, q / n - (s / n) ** 2) / n) * 100).toFixed(1); console.log(`RESULT: FOLLOW ${k.padEnd(46)} ${t.n ? `against late fair ${((t.s / t.n) * 100).toFixed(1)}% +-${se(t.s, t.q, t.n)} on ${t.n};` : ''} ${t.g ? `return ${((t.p / t.g) * 100).toFixed(1)}% +-${se(t.p, t.pq, t.g)} on ${t.g}, won ${((t.w / t.g) * 100).toFixed(1)} needed ${((t.i / t.g) * 100).toFixed(1)}` : ''}`); }
  if (LISTS) { boostDays(); { const T = {}; for (const [key, b] of Object.entries(days)) { const [w, d] = key.split('|'); longFacts(b, (g, e, u) => { for (const z of w === 'late' ? ['', d < '2026-12-04' ? ' | half 1' : ' | half 2'] : [' | five hours before']) { const t = ((T[g + z] ??= {})[e] ??= [0, 0, 0]); t[0]++; t[1] += u; t[2] += +(u > 0); } }); } longSay(T, (t) => console.log('RESULT: ' + t)); return; }
      parlays(); const st = sigs().steps, get = (h) => Object.entries(days).filter(([key]) => key.startsWith('late|') && (key.split('|')[1] < '2026-12-04') === (h === 1)).flatMap(([key, b]) => bets(b, key.split('|')[1], st));
      const fresh = fs.readdirSync(`${PUB}/data/boards`).filter((x) => x >= '2026-12-26' && x < '2026-12-31').flatMap((x) => bets(JSON.parse(fs.readFileSync(`${PUB}/data/boards/${x}`)), x.slice(0, 10), st)); return scan(get(1), get(2), fresh, (t) => console.log('RESULT: ' + t)); }
  const show = (title, S, only) => { for (const s of only || Object.keys(S)) { if (!S[s]) continue; console.log(`RESULT: == ${title} / ${s}`); for (const [k, t] of Object.entries(S[s]).filter(([, t]) => t[0] >= (s === 'race' ? 1 : 20)).sort((x, y) => y[1][3] / y[1][0] - x[1][3] / x[1][0])) console.log(`RESULT:   ${k.padEnd(46)} ${say(t)}`); } };
  show('ALL', all); show('first half', half[0], ['race', 'mix', 'side', 'price']); show('second half', half[1], ['race', 'mix', 'side', 'price']); for (const k in bySport) show(k, bySport[k], ['race', 'mix', 'side']);
}
if (MODE === 'test' || MODE === 'early' || MODE === 'lists') await test();
if (/^(jan|janfree|recipe|recipeold|model|scp|arb|mates)$/.test(MODE)) await january();
