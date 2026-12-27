// Shared by the page and the updater, so the picks on screen are the picks that get graded.
export const dec = (a) => (a > 0 ? 1 + a / 100 : 1 + 100 / -a);
export const DEFAULTS = { minOdds: -200, maxOdds: 400, bankroll: 1000, unitPct: 1, kelly: 25, cap: 0.5 };

/** The better side of a prop, the best price at your books, and the stake. */
export function view(p, c = {}) {
  c = { ...DEFAULTS, ...c };
  const has = (s) => Object.values(p.bk).some((x) => x[s] != null);
  const side = p.fe || p.alt || (p.f != null && p.f < 0.2) ? 0 : // nobody bets "no first TD" at -10000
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
export const isStrong = (v) => v.ev >= 0.05 && v.priceEv >= 0.015 && v.p.nb >= 4 && v.p.n >= 10 && !v.p.to && !(v.p.lu && v.p.lu[0] === 'bench') && !v.p.off;
