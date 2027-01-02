// Shared by the page and the updater, so the picks on screen are the picks that get graded.
export const dec = (a) => (a > 0 ? 1 + a / 100 : 1 + 100 / -a);
export const DEFAULTS = { minOdds: -200, maxOdds: 400, bankroll: 1000, unitPct: 1, kelly: 25, cap: 0.5 };

/** The better side of a prop (or the side asked for in c.side), the best price at your books, and the stake. */
export function view(p, c = {}) {
  c = { ...DEFAULTS, ...c };
  const has = (s) => Object.values(p.bk).some((x) => x[s] != null);
  const side = c.side != null ? c.side : p.fe || p.alt || (p.f != null && p.f < 0.2) ? 0 : // nobody bets "no first TD" at -10000
     p.q != null && p.f != null ? (p.q >= p.f ? 0 : 1) : p.sn && p.sn[1] > p.sn[0] && has(1) ? 1 : has(0) ? 0 : 1;
  const flip = (x) => (x == null ? null : side ? 1 - x : x), prob = flip(p.q), fair = flip(p.f);
  let best = null, book = null;
  for (const b of c.books) { const x = p.bk[b]?.[side]; if (x != null && (best == null || dec(x) > dec(best))) { best = x; book = b; } }
  const hits = (n) => { const v = p.g.slice(0, n).map((g) => g[2]).filter((x) => x !== p.l); return [v.filter((x) => (side ? x < p.l : x > p.l)).length, v.length]; };
  const edge = prob == null || fair == null ? null : prob - fair;
  const ev = prob == null || best == null ? null : prob * dec(best) - 1;
  const priceEv = fair == null || best == null ? null : fair * dec(best) - 1;
  const kelly = ev > 0 ? ev / (dec(best) - 1) : 0;
  const cap = best != null && dec(best) >= 3 ? Math.min(c.cap, 0.25) : c.cap; // longshots lose often, so stakes stay small
  const units = edge > 0 ? Math.min(cap, Math.round((kelly * c.kelly) / c.unitPct * 20) / 20) : 0;
  const v = { p, side, prob, fair, best, book, edge, ev, priceEv, kelly, units, need: best == null ? null : 1 / dec(best),
    l5: hits(5), l10: hits(10), season: p.sn ? [p.sn[side], p.sn[0] + p.sn[1]] : [0, 0], streak: side ? -p.st : p.st };
  if (!isStrong(v)) v.units = Math.min(v.units, 0.25); // leans stay small
  return v;
}

/** Players whose past games are for neither team are skipped (tm is empty): often a feed mix-up or a fresh trade. */
/** A pick needs history and price on its side: enough games, three books, and a price better than fair. */
export function pickBest(views, c = {}, by = 'value', loose = false) {
  c = { ...DEFAULTS, ...c };
  const ok = views.filter((v) => v.best != null && v.p.tm && !v.p.fe && !v.p.alt && v.edge != null && v.edge >= 0.02 && v.ev >= 0.02 && v.p.n >= 8 && v.p.nb >= 3
    && v.p.inj == null && dec(v.best) >= dec(c.minOdds) && dec(v.best) <= dec(c.maxOdds)
    && v.priceEv < 0.15 // far better than every other book is usually a stale or wrong line
    && !(v.side && v.p.to && v.p.k.startsWith('basketball')) // teammates get more shots and minutes when a main player sits, so no unders
    && (loose ? v.priceEv <= 0 : v.priceEv > 0));
  ok.sort((a, b) => (by === 'likely' ? b.prob - a.prob : b.kelly - a.kelly));
  const players = new Set(), games = {}, out = [];
  for (const v of ok) { // one per player and two per game, so one bad night can't sink the list
    const who = v.p.e + v.p.p;
    if (players.has(who) || (games[v.p.e] || 0) >= 2) continue;
    players.add(who); games[v.p.e] = (games[v.p.e] || 0) + 1; out.push(v);
  }
  return out;
}

/** Longshots at +200 or longer: hit at least twice this season, and priced better than the estimate. */
export function pickLong(views) {
  const ok = views.filter((v) => v.best != null && v.p.tm && dec(v.best) >= 3 && v.p.inj == null && v.p.n >= 5 && v.season[0] >= 2
    && Object.values(v.p.bk).filter((x) => x[v.side] != null).length >= 2 && v.edge > 0 && v.ev > 0 && v.priceEv < 0.25 && !(v.side && v.p.to && v.p.k.startsWith('basketball'))).sort((a, b) => b.ev - a.ev);
  const players = new Set(), games = {}, out = [];
  for (const v of ok) {
    const who = v.p.e + v.p.p;
    if (players.has(who) || (games[v.p.e] || 0) >= 3) continue;
    players.add(who); games[v.p.e] = (games[v.p.e] || 0) + 1; out.push(v);
  }
  return out;
}

/**
 * Worth betting, or only a lean? Needs a real price advantage confirmed by several books, enough history,
 * and a settled role. Everything else that passes the basic checks is a lean.
 */
export const isStrong = (v) => dec(v.best || -1e4) <= 3 && v.ev >= 0.05 && v.priceEv >= 0.015 && v.p.nb >= 4 && v.p.n >= 10 && !v.p.to && !(v.p.lu && v.p.lu[0] === 'bench') && !v.p.off;

/**
 * Steady bets, -180 to +110: our number beats the books' average by 2 to 7 points and the price is close to fair.
 * Bigger gaps than that usually mean we are missing something. Flat stake, one per player, two per game.
 */
export const STEADY = { min: -180, max: 110, units: 0.5 };
export function pickSteady(views) {
  const ok = views.filter((v) => v.best != null && v.edge != null && !v.p.fe && !v.p.alt && !v.p.off && !v.p.lv && v.p.tm && !v.p.inj && !v.p.to && v.p.lu?.[0] !== 'bench' && v.p.nb >= 4 && v.p.n >= 10
    && dec(v.best) >= dec(STEADY.min) && dec(v.best) <= dec(STEADY.max) && v.edge >= 0.02 && v.edge <= 0.07 && v.ev >= 0.02 && v.priceEv >= -0.03 && v.priceEv < 0.15).sort((a, b) => b.ev - a.ev);
  const players = new Set(), games = {}, out = [];
  for (const v of ok) {
    const who = v.p.e + v.p.p; if (players.has(who) || (games[v.p.e] || 0) >= 2) continue;
    players.add(who); games[v.p.e] = (games[v.p.e] || 0) + 1; out.push({ ...v, steady: 1, units: STEADY.units });
  }
  return out;
}

/* ---------- Hit rates: who has cleared this line most often, longest odds first among ties ---------- */
export const HITS = { any: 1, mid: 1.5, plus: 2 }; // shortest odds allowed, as decimals: any, -200, even money
/** The price is at least as good as the rest of the market says it should be. Far better is usually an old price. */
export const fairPrice = (v) => v.p.nb >= 4 && v.priceEv != null && v.priceEv >= 0 && v.priceEv <= 0.1;
/** Six or more of the last ten, one bet per player. per = most from each sport. skip leaves out "No" bets. */
export function hitList(props, { books, odds = 'mid', good = false, per = 0, skip = () => false } = {}) {
  const all = [];
  for (const p of props) {
    if (p.off || p.lv || p.alt || p.fe || p.inj || !p.tm || p.g.length < 10) continue;
    for (const side of skip(p) ? [0] : [0, 1]) { const v = view(p, { books, side }), [w, n] = v.l10; if (v.best == null || n < 8 || w / n < 0.6 || dec(v.best) < HITS[odds] || (good && !fairPrice(v))) continue; all.push({ v, rate: w / n }); }
  }
  const who = new Set(), sport = {};
  return all.sort((a, b) => b.rate - a.rate || dec(b.v.best) - dec(a.v.best)).map((x) => x.v).filter((v) => { const k = v.p.e + v.p.p; if (who.has(k) || (per && (sport[v.p.k] || 0) >= per)) return false; who.add(k); sport[v.p.k] = (sport[v.p.k] || 0) + 1; return true; });
}

/* ---------- Longshots ---------- */
const longOk = (p) => !p.off && !p.lv && !p.inj && p.tm;
const longViews = (p, books, skip) => (p.fe || p.alt || skip(p) ? [0] : [0, 1]).map((side) => view(p, { books, side })).filter((v) => v.best != null && dec(v.best) >= 2.2);
/**
 * Big plays, +120 and longer: hit rate times payout, highest first, the way SportsChatPlace orders its list. At least 40%
 * of the last n games, one bet per player. spot = where it stands in its own sport, counted over the whole day.
 */
export function bigList(props, { books, n = 10, skip = () => false, only = () => true } = {}) {
  const all = [];
  for (const p of props) { if (!longOk(p) || p.g.length < Math.min(n, 8) || !only(p)) continue;
    for (const v of longViews(p, books, skip)) { const g = p.g.slice(0, n), w = g.filter((x) => (v.side ? x[2] < p.l : x[2] > p.l)).length; if (w / g.length >= 0.4) all.push({ v, w, n: g.length, score: (w / g.length) * dec(v.best) }); } }
  const who = new Set(), spot = {};
  return all.sort((a, b) => b.score - a.score || dec(a.v.best) - dec(b.v.best)).filter((x) => { const k = x.v.p.e + x.v.p.p; if (who.has(k)) return false; who.add(k); x.spot = spot[x.v.p.k] = (spot[x.v.p.k] || 0) + 1; return true; });
}
const SHARPS = ['pinnacle', 'novig', 'prophetx'], WEAK = ['player_power_play_points', 'player_anytime_td', 'player_1st_td', 'player_last_td', 'player_first_goal', 'player_first_basket'];
/**
 * Needles: up to three a day from +120 to +250 that pass every check. Hit half or more of the last ten, the season says the
 * odds are too long as well, the price is no worse than the sharp books', and a goal scorer has to be a high-shot player.
 */
export function needles(props, { books, skip = () => false } = {}) {
  const shots = new Map(props.filter((p) => p.m === 'player_shots_on_goal' && !p.alt && p.av != null).map((p) => [p.e + p.p, p.av])), all = [];
  for (const p of props) {
    if (!longOk(p) || p.fe || p.to || p.n < 10 || p.g.length < 10 || p.lu?.[0] === 'bench' || WEAK.includes(p.m) || (p.m === 'player_goals' && !(shots.get(p.e + p.p) >= 2.8))) continue;
    for (const v of longViews(p, books, skip)) {
      const d = dec(v.best); if (d > 3.5) continue;
      const [w, n] = v.l10, s = v.season[1] ? v.season[0] / v.season[1] : 0; if (!n || w / n < 0.5 || s * d < 1.05) continue;
      const line = Object.entries(p.bk).filter(([, x]) => x[v.side] != null).map(([k, x]) => [k, dec(x[v.side])]), sharp = line.filter(([k]) => SHARPS.includes(k)).map((x) => x[1]), mid = line.map((x) => x[1]).sort((a, b) => a - b)[line.length >> 1], ref = sharp.length ? sharp.reduce((a, b) => a + b, 0) / sharp.length : mid;
      if (line.length < 4 || d < ref * 0.97 || d > ref * 1.2) continue; // far better than everyone is usually an old price
      all.push({ v, shots: p.m === 'player_goals' ? shots.get(p.e + p.p) : null, sharp: sharp.length > 0, score: ((w / n + 2 * s) / 3) * d });
    }
  }
  const games = new Set(); return all.sort((a, b) => b.score - a.score).filter((x) => !games.has(x.v.p.e) && games.add(x.v.p.e)).slice(0, 3);
}

/* ---------- Game lines: moneyline, spread, total ---------- */
/** One line, side by side. Sides are home, away (and draw), or over, under. Spreads are stored from the home team's view. */
export function lineView(x, { books } = {}) {
  const n = x.m === 'h2h' ? Math.max(2, ...Object.values(x.bk).map((b) => b.length)) : 2;
  return { x, sides: Array.from({ length: n }, (_, s) => {
    let best = null, book = null;
    for (const k of books || Object.keys(x.bk)) { const a = x.bk[k]?.[s]; if (a != null && (best == null || dec(a) > dec(best))) { best = a; book = k; } }
    const fair = x.f?.[s] ?? null; return { s, best, book, fair, need: best == null ? null : 1 / dec(best), ev: fair == null || best == null ? null : fair * dec(best) - 1 };
  }) };
}
/** Prices worth a look: at least 1% better than the average of four or more books. Far more than that is usually a stale price. */
export const goodLine = (x, y) => y.ev != null && y.ev >= 0.01 && y.ev <= 0.08 && x.nb >= 4 && dec(y.best) <= 4;
export function pickLines(lines, c) {
  const out = [], seen = new Set(), all = lines.flatMap((x) => lineView(x, c).sides.filter((y) => goodLine(x, y)).map((y) => ({ x, ...y }))).sort((a, b) => b.ev - a.ev);
  for (const v of all) { const k = v.x.e + v.x.m; if (!seen.has(k)) { seen.add(k); out.push(v); } } return out;
}
/** Win, loss or push from the final score [home, away]. */
export function gradeLine(m, l, s, [h, a]) {
  const d = m === 'totals' ? h + a - l : h - a + (m === 'spreads' ? l : 0);
  if (m === 'h2h' && s === 2) return d === 0 ? 'win' : 'loss';
  return d === 0 ? 'push' : d > 0 === !s ? 'win' : 'loss';
}

const beats = (v) => v.priceEv > 0 && v.priceEv < 0.2;
/**
 * Two plays a day at +300 or longer, chosen for the best chance of hitting, not the biggest payout.
 * Chance is a range: [what the market says, what our estimate says], low to high.
 */
export function bigPlays(views, c = {}) {
  const books = c.books || [], sound = (v) => v.p.tm && !v.p.inj && !v.p.to && !v.p.off && !v.p.lv && v.p.n >= 10 && v.fair != null && v.prob != null && v.edge > 0;
  const mid = (v) => (v.prob + v.fair) / 2;
  const single = views.filter((v) => sound(v) && v.best >= 300 && v.best <= 800 && beats(v) && v.p.nb >= 2 && v.season[0] >= 3 && Object.values(v.p.bk).filter((x) => x[v.side] != null).length >= 2)
    .sort((a, b) => mid(b) * dec(b.best) ** 0.5 - mid(a) * dec(a.best) ** 0.5)[0] || null;
  // Legs: priced better than fair at one shared book, two-sided fair price from several books, different games.
  let parlay = null;
  const legs = views.filter((v) => sound(v) && !v.p.fe && !v.p.alt && v.p.nb >= 4 && v.edge >= 0.02);
  for (const bk of books) {
    const at = legs.map((v) => ({ v, price: v.p.bk[bk]?.[v.side] })).filter((x) => x.price != null && dec(x.price) >= 1.5 && dec(x.price) <= 3 && x.v.fair * dec(x.price) > 1.005 && x.v.fair * dec(x.price) < 1.15)
      .sort((a, b) => mid(b.v) * dec(b.price) - mid(a.v) * dec(a.price)).slice(0, 14);
    const consider = (xs) => {
      const pay = xs.reduce((s, x) => s * dec(x.price), 1); if (pay < 4 || pay > 8) return;
      const chance = xs.reduce((s, x) => s * mid(x.v), 1), score = chance * pay ** 0.5;
      if (!parlay || score > parlay.score) parlay = { score, bk, pay, legs: xs, lo: xs.reduce((s, x) => s * x.v.fair, 1), hi: xs.reduce((s, x) => s * x.v.prob, 1) };
    };
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      if (at[i].v.p.e === at[j].v.p.e) continue;
      consider([at[i], at[j]]);
      for (let k = j + 1; k < at.length; k++) if (at[k].v.p.e !== at[i].v.p.e && at[k].v.p.e !== at[j].v.p.e) consider([at[i], at[j], at[k]]);
    }
  }
  const leg = (v, price) => ({ i: v.p.i, l: v.p.l, s: v.side, price });
  const american = (d) => Math.round(d >= 2 ? (d - 1) * 100 : -100 / (d - 1));
  return {
    single: single && { bk: single.book, price: single.best, lo: Math.min(single.fair, single.prob), hi: Math.max(single.fair, single.prob), legs: [leg(single, single.best)] },
    parlay: parlay && { bk: parlay.bk, price: american(parlay.pay), lo: parlay.lo, hi: parlay.hi, legs: parlay.legs.map((x) => leg(x.v, x.price)) },
  };
}
/** win / loss / push-adjusted payout for a play once its legs are graded, or null while any leg is open. */
export function gradePlay(play, resOf) {
  let pay = 1, open = false, live = 0;
  for (const g of play.legs) {
    const r = resOf(g.i);
    if (r == null) { open = true; continue; }
    if (r === 'dnp' || r === g.l) continue; // a void leg drops out of the parlay
    if (r > g.l === !!g.s) return { r: 'loss', profit: -1 };
    pay *= dec(g.price); live++;
  }
  return open ? null : live ? { r: 'win', profit: pay - 1 } : { r: 'push', profit: 0 };
}
