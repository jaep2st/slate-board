import { BOOKS, PRIOR_GAMES, HALF_LIFE } from './config.mjs';

export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\(.*?\)/g, ' ').toLowerCase().replace(/[.'’`]/g, '').replace(/[^a-z0-9]+/g, ' ')
  .replace(/\b(jr|sr|ii|iii|iv|v)\b\s*$/, '').trim().replace(/\s+/g, ' ');

const etFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' });
export const etDate = (t) => etFmt.format(new Date(t));
export const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/** Requests one sport needs per 10 minutes, by hours until its next game: odds, plus lineups and injuries. */
export const oddsNeed = (h) => (h < 3 ? 1.5 : h < 14 ? 0.3 : 0.05);
/** How much to stretch the time between checks so the day's requests can't run out. */
export const slowdown = (need, left) => Math.max(1, Math.min(60, need / Math.max(1, left - 25)));

/** Check about every 7 minutes instead of 10 when an NBA, NHL or NFL game is under 50 minutes away. Only with 60 requests to spare beyond what the rest of the day needs, so it switches itself off first. */
export const hurry = (mins, need, left) => left - need > 60 && mins.some((m) => m > 0 && m <= 50);

export const implied = (a) => (a > 0 ? 100 / (a + 100) : -a / (-a + 100));
export const decimal = (a) => (a > 0 ? 1 + a / 100 : 1 + 100 / -a);
const okPrice = (a) => Number.isFinite(a) && Math.abs(a) >= 100;

/** Remove the vig from one book's over/under pair. Null when the pair makes no sense. */
export function devig(over, under) {
  if (!okPrice(over) || !okPrice(under)) return null;
  const o = implied(over), u = implied(under), sum = o + u;
  if (sum < 0.97 || sum > 1.3) return null;
  return o / sum;
}

/** Weighted no-vig chance of the over, across every book with both sides posted. */
export function fairOver(prices) {
  let sw = 0, s = 0, n = 0;
  for (const [bk, [o, u]] of Object.entries(prices)) {
    const p = devig(o, u);
    if (p == null) continue;
    const w = BOOKS[bk]?.w ?? 1;
    s += p * w; sw += w; n++;
  }
  return n ? { p: s / sw, n } : null;
}

/** values = newest first. Pushes are left out. scaled = the same games adjusted to expected minutes; both count equally. */
export function hitModel(values, line, fair, scaled = null, trust = PRIOR_GAMES) {
  let w = 0, w2 = 0, h = 0, over = 0, under = 0, push = 0;
  values.forEach((v, i) => {
    if (v === line) { push++; return; }
    const k = 0.5 ** (i / HALF_LIFE);
    w += k; w2 += k * k;
    if (v > line) over++; else under++;
    h += k * (scaled ? ((v > line) + (scaled[i] > line)) / 2 : +(v > line));
  });
  if (!w) return null;
  const rate = h / w, neff = (w * w) / w2;
  // Rare events need far more proof: two hits in five games says little about a 3% shot.
  const prior = fair == null ? 0 : Math.max(trust, 4 / Math.max(0.005, Math.min(fair, 1 - fair)));
  const adj = fair == null ? null : (neff * rate + prior * fair) / (neff + prior);
  return { over, under, push, rate, neff, adj };
}

export function streak(values, line) {
  let n = 0, dir = 0;
  for (const v of values) {
    const d = Math.sign(v - line);
    if (!d) break;
    if (!dir) dir = d; else if (d !== dir) break;
    n++;
  }
  return n * dir; // +6 = over in six straight
}

/** Stat value for one box score line, or null when it does not apply. */
export function statValue(spec, s, known) {
  if (s.minutes === 0) return null;
  if (spec.need) {
    const k = spec.need === 1 ? spec.stats[0] : spec.need;
    if (s[k] == null) return null;
  }
  if (spec.count) return spec.stats.some((k) => known.has(k)) ? spec.stats.filter((k) => s[k] >= spec.count).length : null;
  let t = 0;
  for (const raw of spec.stats) {
    const neg = raw[0] === '-', k = neg ? raw.slice(1) : raw;
    if (s[k] == null && !known.has(k)) return null; // feed has never carried this stat
    t += (neg ? -1 : 1) * (s[k] ?? 0);
  }
  return t;
}

/** Read one outcome as {player, side, line}. Handles Over/Under, Yes/No, "3+" and name-only rows. */
export function readOutcome(o, spec) {
  const name = String(o.name || '').trim(), low = name.toLowerCase();
  let side, line = o.point ?? null, player = o.description;
  const plus = low.match(/^(\d+)\+/);
  if (low === 'over' || low === 'yes') side = 0;
  else if (low === 'under' || low === 'no') side = 1;
  else if (plus) { side = 0; line = +plus[1] - 0.5; }
  else { side = 0; player = name; }
  // Some books send yes/no markets with a placeholder line, so the market's own threshold wins.
  if (spec.thr && (line == null || spec.thr > 1 || spec.field || low === 'yes' || low === 'no')) line = spec.thr - 0.5;
  if (!player || line == null || !okPrice(o.price)) return null;
  return { player: String(player).replace(/\s*\([^)]*\)\s*$/, '').trim(), side, line: +line, pid: o.player_id || null };
}

/** First and last scorer of a game from its play-by-play, as [firstId, lastId]. */
export function scorers(k, plays) {
  const at = (x) => x.order ?? x.sequence ?? 0, l = [...(plays || [])].sort((a, b) => at(a) - at(b));
  let ids;
  if (k.startsWith('football')) ids = l.filter((x) => x.scoring_play && /touchdown/i.test(`${x.type} ${x.description}`)).map((x) => {
    for (const role of [/^scorer$/i, /^receiver$/i, /^rusher$/i, /return|recover|intercept/i]) { const q = (x.participants || []).find((y) => role.test(y.role)); if (q) return q.player_id; }
    return null;
  });
  else if (k.startsWith('hockey')) ids = l.filter((x) => x.type === 'goal' && x.period_type !== 'SO').map((x) => x.player_id);
  else ids = l.filter((x) => x.shot_result === 'made' && x.free_throw_number == null && !/free/i.test(x.type)).map((x) => x.player_id);
  return [ids[0] ?? null, ids.at(-1) ?? null];
}

/**
 * Longshots hit less often than their odds say, even after the usual cut is removed. On the first 3,769 graded ones the
 * best fit was a power near 1.17; 1.12 is used because they came from only 17 games. First and last scorer fields already add up.
 */
export const lessLong = (f, spec = {}) => (f && f.p < 0.35 && !spec.field ? { ...f, p: f.p * (f.p / 0.35) ** 0.12 } : f);

/** Some books list "Yes", "No" or "No goalscorer" where a name should be. */
export const notPlayer = (s) => /^(yes|no|none|other|field|no (goal ?)?scorer|no (goal|basket|touchdown).*)$/i.test(String(s || '').trim());
/** Turn one event's odds into one row per player and market. */
/** True chances from one book's prices, any number of outcomes, with its cut taken out (longshots lose more of it). */
export function noVig(prices) {
  const q = prices.map(implied); if (q.reduce((a, b) => a + b, 0) <= 1) return q.map((x) => x / q.reduce((a, b) => a + b, 0));
  let lo = 1, hi = 3; for (let i = 0; i < 40; i++) { const k = (lo + hi) / 2; if (q.reduce((s, x) => s + x ** k, 0) > 1) lo = k; else hi = k; }
  return q.map((x) => x ** lo);
}
/** Moneyline, spread and total rows for one game. Keeps every number at least one book uses as its main line. */
export function readLines(ev, now, soccer = false, ids = null) {
  const rows = new Map(), h = norm(ev.home_team), a = norm(ev.away_team);
  for (const b of ev.bookmakers || []) {
    if (!BOOKS[b.key] || b.pregame_only) continue;
    for (const m of b.markets || []) {
      if (!['h2h', 'spreads', 'totals'].includes(m.key) || m.period || m.team || m.suspended_at) continue;
      const os = (m.outcomes || []).filter((o) => o.price != null && Math.abs(o.price) >= 100 && !(o.liquidity != null && o.liquidity < 25) && !(o.last_seen_at && now - Date.parse(o.last_seen_at) > 6 * 36e5));
      if (m.key === 'h2h' && os.length > (soccer ? 3 : 2)) continue; // three-way hockey prices settle differently
      const side = (o) => { const n = norm(o.name || ''); if (m.key === 'totals') return /^over/.test(n) ? 0 : /^under/.test(n) ? 1 : null; if (/^(draw|tie|x)$/.test(n) || o.side === 'draw') return 2; if (o.side === 'home' || n === h) return 0; if (o.side === 'away' || n === a) return 1; return null; };
      for (const o of os) {
        const s = side(o); if (s == null) continue; const l = m.key === 'h2h' ? 0 : m.key === 'totals' ? o.point : s ? -o.point : o.point; if (!Number.isFinite(l)) continue;
        const key = m.key + '|' + l; if (!rows.has(key)) rows.set(key, { m: m.key, l, bk: {}, main: new Set() });
        const r = rows.get(key), main = (o.line_type || m.line_type || 'main') === 'main'; (r.bk[b.key] ||= [])[s] ??= o.price; if (main) { r.bk[b.key][s] = o.price; r.main.add(b.key); } keepId(ids, `gl:${m.key}:${l}`, b.key, s, o.book_outcome_id, main);
      }
    }
  }
  const out = [];
  for (const r of rows.values()) {
    if (!r.main.size) continue; const need = r.m === 'h2h' && soccer ? 3 : 2, f = Array(need).fill(0); let w = 0, n = 0;
    for (const [bk, x] of Object.entries(r.bk)) { for (let i = 0; i < need; i++) x[i] ??= null; if (x.slice(0, need).some((p) => p == null)) continue; const q = noVig(x.slice(0, need)), wt = BOOKS[bk].w; q.forEach((p, i) => (f[i] += p * wt)); w += wt; n++; }
    out.push({ m: r.m, l: r.l, bk: r.bk, mn: r.main.size, mb: [...r.main], f: n ? f.map((x) => Math.round((x / w) * 1e4) / 1e4) : null, nb: n });
  }
  return out.sort((x, y) => (x.m < y.m ? -1 : x.m > y.m ? 1 : y.mn - x.mn));
}

/** ids, when given, is filled with each book's own bet ids by player, bet and line, for links that open the bet. */
const SLIP = new Set(['fanduel', 'draftkings', 'betmgm', 'betrivers']);
const keepId = (ids, key, bk, side, id, main) => { if (!ids || !id || !SLIP.has(bk)) return; const x = ((ids[key] ||= {})[bk] ||= []); if (x[side] == null || main) x[side] = String(id); };
export function readEvent(ev, sport, now, late = false, ids = null) {
  const rows = new Map(), idByName = new Map();
  const all = [];
  for (const b of ev.bookmakers || []) {
    if (!BOOKS[b.key]) continue;
    for (const m of b.markets || []) {
      const spec = sport.markets[m.key];
      if (!spec || m.period || (m.suspended_at && !late)) continue;
      for (const o of m.outcomes || []) {
        if (o.dfs_odds_type || (o.liquidity != null && o.liquidity < 25)) continue;
        if (o.last_seen_at && now - Date.parse(o.last_seen_at) > 6 * 36e5) continue;
        const r = readOutcome(o, spec);
        if (!r || notPlayer(r.player)) continue;
        const nm = norm(r.player);
        if (r.pid) idByName.set(nm, r.pid);
        all.push({ ...r, nm, bk: b.key, price: o.price, mk: spec.as || m.key, oid: o.book_outcome_id, main: (o.line_type || m.line_type || 'main') === 'main' });
      }
    }
  }
  for (const r of all) {
    const pk = idByName.get(r.nm) || r.nm, key = pk + '|' + r.mk;
    if (!rows.has(key)) rows.set(key, { pk, player: r.player, pid: idByName.get(r.nm) || null, mk: r.mk, lines: new Map() });
    const L = rows.get(key).lines;
    if (!L.has(r.line)) L.set(r.line, { bk: {}, main: new Set() });
    const at = L.get(r.line);
    const pair = (at.bk[r.bk] ||= [null, null]);
    if (pair[r.side] == null || r.main) pair[r.side] = r.price;
    if (r.main) at.main.add(r.bk);
    keepId(ids, `${pk}:${r.mk}:${r.line}`, r.bk, r.side, r.oid, r.main);
  }
  // Exchange prices with no real money behind them: one side only, or a wide gap between the sides. Tested Dec 26-28, they were 3 to 4 times further off than any book.
  for (const row of rows.values()) for (const at of row.lines.values()) for (const bk of ['novig', 'prophetx']) {
    const x = at.bk[bk]; if (x && (x[0] == null || x[1] == null || implied(x[0]) + implied(x[1]) > 1.16)) { delete at.bk[bk]; at.main.delete(bk); }
  }
  for (const [k, row] of rows) { for (const [l, at] of row.lines) if (!Object.keys(at.bk).length) row.lines.delete(l); if (!row.lines.size) rows.delete(k); }
  // Longshots are mostly priced one way only. Where one player must win (first TD, last TD, first goal),
  // a book's prices are scaled to add up to 100%. Otherwise the margin is a rough allowance.
  const field = {};
  for (const row of rows.values()) if (sport.markets[row.mk].field) for (const at of row.lines.values())
    for (const [bk, x] of Object.entries(at.bk)) if (x[0] != null) { const t = ((field[row.mk] ||= {})[bk] ||= [0, 0]); t[0] += implied(x[0]); t[1]++; }
  const rough = (mk, bks) => {
    let s = 0, sw = 0, n = 0;
    for (const [bk, x] of Object.entries(bks)) {
      if (x[0] == null) continue;
      const t = field[mk]?.[bk], p = implied(x[0]), w = BOOKS[bk]?.w ?? 1;
      s += w * (t && t[1] >= 8 && t[0] > 1.02 ? p / t[0] : p ** 1.12); sw += w; n++;
    }
    return n ? { p: s / sw, n } : null;
  };
  const out = [];
  for (const row of rows.values()) {
    let best = null;
    for (const [line, at] of row.lines) {
      const f = fairOver(at.bk);
      const score = [f ? 1 : 0, at.main.size, f ? f.n : 0, Object.keys(at.bk).length, -Math.abs((f ? f.p : 1) - 0.5)];
      if (!best || cmp(score, best.score) > 0) best = { line, at, f, score };
    }
    const others = [];
    for (const [line, at] of row.lines) if (line !== best.line)
      for (const bk of at.main) if (at.bk[bk][0] != null && at.bk[bk][1] != null) others.push([bk, line, ...at.bk[bk]]);
    // One book's yes/no pair is a weak guide for first and last scorer, so use the whole field from every book instead.
    const own = best.f && !(sport.markets[row.mk].field && best.f.n < 2) ? best.f : null, fair = lessLong(own || rough(row.mk, best.at.bk), sport.markets[row.mk]);
    out.push({ ...row, lines: undefined, line: best.line, bk: best.at.bk, fair, fe: own ? 0 : 1, others, side: Object.keys(best.at.bk).filter((k) => !best.at.main.has(k)) });
    // Big alternate lines, like 100+ yards: up to three per player, from about +200 to +2500.
    const big = [...row.lines].filter(([l, at]) => { const d = Math.max(0, ...Object.values(at.bk).map((x) => (x[0] == null ? 0 : decimal(x[0])))); return l > best.line && d >= 3 && d <= 26; }).sort((a, b) => a[0] - b[0]);
    const pickd = big.length <= 3 ? big : [big[0], big[big.length >> 1], big.at(-1)];
    for (const [line, at] of pickd) { const f = fairOver(at.bk); out.push({ ...row, lines: undefined, line, bk: at.bk, fair: lessLong(f || rough(row.mk, at.bk), sport.markets[row.mk]), fe: f ? 0 : 1, others: [], alt: 1 }); }
  }
  return out;
}
const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

/** Work out which box-score abbreviation belongs to which team by how often they appear together. */
export function abbrTeams(events) {
  const c = {};
  const like = (ab, team) => { // letters of the abbreviation appear in order in the team name
    let i = 0; const t = norm(team).replace(/ /g, '');
    for (const ch of t) if (ch === ab.toLowerCase()[i]) i++;
    return i === ab.length ? 0.5 : 0;
  };
  const abbrs = (e) => [...new Set(e.p.map((r) => r[2]).filter(Boolean))];
  for (const e of events) for (const ab of abbrs(e)) for (const t of [e.h, e.a]) {
    c[ab] ||= {}; c[ab][t] = (c[ab][t] || 0) + 1;
  }
  return (e) => {
    const m = {};
    for (const ab of abbrs(e)) {
      const h = (c[ab]?.[e.h] || 0) + like(ab, e.h), a = (c[ab]?.[e.a] || 0) + like(ab, e.a);
      m[ab] = h === a ? null : h > a;
    }
    const known = Object.entries(m).filter(([, v]) => v !== null);
    if (known.length === 1) for (const k in m) if (m[k] === null) m[k] = !known[0][1];
    return m; // abbr -> true when home
  };
}

/** Player game logs and "allowed" averages from stored box scores. */
export function buildIndex(events, sport) {
  const done = events.filter((e) => !e.dup && e.p && e.p.length).sort((x, y) => (x.t < y.t ? 1 : -1));
  for (const e of done) if (e.o) for (const r of e.p) if (r[0]) { if (e.o[0]) r[3].first_score = +(r[0] === e.o[0]); if (e.o[1]) r[3].last_score = +(r[0] === e.o[1]); }
  const known = new Set();
  for (const e of done) for (const r of e.p) for (const k in r[3]) known.add(k);
  const side = abbrTeams(done), logs = new Map(), allowed = {}, abbr = {};
  const push = (k, g) => { if (!logs.has(k)) logs.set(k, []); logs.get(k).push(g); };
  for (const e of done) {
    const homeOf = side(e), sums = {};
    for (const ab in homeOf) if (homeOf[ab] != null) abbr[homeOf[ab] ? e.h : e.a] ||= ab;
    for (const [pid, name, ab, s] of e.p) {
      const home = ab ? homeOf[ab] ?? null : null;
      const g = { id: e.id, t: e.t, home, team: home == null ? null : home ? e.h : e.a, opp: home == null ? null : home ? e.a : e.h, s };
      if (pid) push(pid, g);
      push('n:' + norm(name), g);
      if (home == null) continue;
      for (const [mk, spec] of Object.entries(sport.markets)) {
        if (spec.as || spec.play || spec.count) continue;
        const v = statValue(spec, s, known);
        if (v != null) { (sums[mk] ||= {})[g.opp] = (sums[mk]?.[g.opp] || 0) + v; }
      }
    }
    for (const mk in sums) for (const team in sums[mk]) {
      const x = ((allowed[mk] ||= {})[team] ||= [0, 0]); x[0] += sums[mk][team]; x[1]++;
    }
  }
  const ranks = {};
  for (const mk in allowed) {
    const list = Object.entries(allowed[mk]).filter(([, x]) => x[1] >= 4).map(([t, x]) => [t, x[0] / x[1]]).sort((a, b) => a[1] - b[1]);
    if (list.length < 8) continue;
    const avg = list.reduce((s, x) => s + x[1], 0) / list.length;
    ranks[mk] = { avg, of: list.length, by: Object.fromEntries(list.map(([t, v], i) => [t, [i + 1, v]])) };
  }
  return { logs, ranks, known, abbr, byId: new Map(events.map((e) => [e.id, e])) };
}

/** Game log for a player, making sure a shared name belongs to one of today's two teams. */
export function findLog(ix, pid, name, ev) {
  if (pid && ix.logs.has(pid)) return ix.logs.get(pid);
  const l = ix.logs.get('n:' + norm(name));
  if (!l) return null;
  const mine = l.filter((g) => g.team === ev.h || g.team === ev.a);
  if (!mine.length) return l.every((g) => g.team == null) ? l : null;
  if (new Set(mine.map((g) => g.team)).size > 1) return mine.filter((g) => g.team === mine[0].team);
  // Same name on another team: a trade is fine, but two games on one day means two different people.
  const days = new Set(mine.map((g) => g.t.slice(0, 10)));
  return l.some((g) => g.team !== mine[0].team && days.has(g.t.slice(0, 10))) ? mine : l;
}
export const r3 = (x) => (x == null ? null : Math.round(x * 1e4) / 1e4);

/** The feed sometimes lists a neutral-site game twice, once as "Utah Mammoth (Neutral Venue)". Drop only that kind of note, since "Miami (OH)" is a real name. */
export const plainTeam = (n) => (n || '').replace(/\s*\([^)]*\b(venue|site|neutral)\b[^)]*\)/i, '');
/** Splits one sport's odds rows into the games to keep and the ids of second copies. The copy with the most books stays. */
export function dropTwins(rows, gapHours = 8) {
  const key = (r) => [plainTeam(r.home_team), plainTeam(r.away_team)].sort().join('|'), kept = [], gone = [];
  for (const r of [...rows].sort((x, y) => (y.bookmakers?.length || 0) - (x.bookmakers?.length || 0))) { const t = Date.parse(r.commence_time); if (kept.some((x) => key(x) === key(r) && Math.abs(Date.parse(x.commence_time) - t) < gapHours * 36e5)) gone.push(String(r.id)); else kept.push(r); }
  return { kept, gone };
}
/** One name per team, however the feed spells it, and one entry per game. */
export function unify(d, k, now, listed = () => false) {
  const ev = Object.values(d.ev); d.nm ||= {};
  for (const e of ev) for (const [n, key] of [[e.h, e.hk], [e.a, e.ak]]) if (key && n && n.length > (d.nm[key] || '').length) d.nm[key] = n;
  for (const e of ev) { e.h = plainTeam(e.h); e.a = plainTeam(e.a); if (e.hk) e.h = d.nm[e.hk]; if (e.ak) e.a = d.nm[e.ak]; delete e.dup; }
  const gap = (k === 'baseball_mlb' ? 1.5 : 8) * 36e5, groups = new Map();
  const worth = (e) => (e.p ? 4 : 0) + (listed(e.id) ? 2 : 0) + (e.es ? 1 : 0);
  for (const e of ev.filter((e) => Date.parse(e.t) < now).sort((x, y) => worth(y) - worth(x))) {
    const g = [e.h, e.a].sort().join('|');
    if (!groups.has(g)) groups.set(g, []);
    const twin = groups.get(g).find((x) => Math.abs(Date.parse(x.t) - Date.parse(e.t)) < gap);
    if (twin) { e.dup = 1; twin.es ||= e.es; delete e.p; delete e.o; } else groups.get(g).push(e);
  }
}

/** ESPN football summary -> our box score rows plus [first, last] touchdown scorer. Null if the game isn't final. */
export function espnBox(j, live = false) {
  if ((!live && j?.header?.competitions?.[0]?.status?.type?.completed !== true) || !j?.boxscore?.players?.length) return null;
  const by = new Map();
  for (const t of j.boxscore.players) for (const g of t.statistics || []) for (const a of g.athletes || []) {
    const id = 'espn:' + a.athlete.id;
    if (!by.has(id)) by.set(id, [id, a.athlete.displayName, t.team.abbreviation, { rushing_yards: 0, rushing_attempts: 0, rushing_tds: 0, receiving_yards: 0, receptions: 0, receiving_tds: 0, anytime_td: 0, first_td: 0 }]);
    const s = by.get(id)[3], v = {};
    (g.keys || []).forEach((key, i) => { const ks = key.split('/'), xs = String(a.stats?.[i] ?? '').split('/'); ks.forEach((q, n) => { const x = parseFloat(xs[n]); if (Number.isFinite(x)) v[q] = x; }); });
    const put = (o) => { for (const [to, from] of Object.entries(o)) if (v[from] != null) s[to] = v[from]; };
    if (g.name === 'passing') put({ passing_yards: 'passingYards', passing_tds: 'passingTouchdowns', passing_completions: 'completions', passing_attempts: 'passingAttempts', interceptions: 'interceptions' });
    if (g.name === 'rushing') put({ rushing_yards: 'rushingYards', rushing_attempts: 'rushingAttempts', rushing_tds: 'rushingTouchdowns' });
    if (g.name === 'receiving') put({ receiving_yards: 'receivingYards', receptions: 'receptions', receiving_tds: 'receivingTouchdowns' });
    if (g.name === 'kicking') put({ field_goals_made: 'fieldGoalsMade', kicking_points: 'totalKickingPoints' });
    if (g.name !== 'passing') for (const q in v) if (/touchdowns$/i.test(q) && v[q] > 0) s.anytime_td = 1;
  }
  // Scoring plays are written like "Jane Doe 5 Yd pass from ...", so the scorer is the name at the front.
  const rows = [...by.values()].sort((a, b) => b[1].length - a[1].length);
  const tds = (j.scoringPlays || []).filter((x) => /\bTD\b|touchdown/i.test(`${x.type?.text} ${x.type?.abbreviation} ${x.scoringType?.displayName}`));
  // College plays read "R. Marriott pass to J. Derry for 15 yds", with initials instead of first names.
  const who = (x) => {
    const text = x.text.match(/\bpass to (.+)/i)?.[1] || x.text, t = norm(text) + ' ';
    const full = rows.find((r) => t.startsWith(norm(r[1]) + ' '));
    if (full) return full[0];
    const short = rows.filter((r) => { const [f, ...l] = norm(r[1]).split(' '); return l.length && t.startsWith(`${f[0]} ${l.join(' ')} `); });
    return short.length === 1 ? short[0][0] : null;
  };
  const o = [tds.length ? who(tds[0]) : null, tds.length ? who(tds.at(-1)) : null];
  if (o[0]) by.get(o[0])[3].first_td = 1;
  return { p: [...by.values()], o: j.scoringPlays ? o : undefined };
}

/** First and last scorer of a finished NBA or NHL game from ESPN's play-by-play, as [name, name]. Free throws and shootouts don't count. */
export function espnOrder(j, hockey) {
  if (j?.header?.competitions?.[0]?.status?.type?.completed !== true || !j.plays?.length) return null;
  const names = new Map();
  for (const t of j.boxscore?.players || []) for (const g of t.statistics || []) for (const a of g.athletes || []) names.set(String(a.athlete?.id), a.athlete?.displayName);
  const hits = j.plays.filter((x) => x.scoringPlay && (hockey ? !/shootout/i.test(`${x.type?.text} ${x.period?.displayValue} ${x.text}`) : x.scoreValue >= 2 && !/free throw/i.test(`${x.type?.text} ${x.text}`)));
  const who = (x) => { const ps = x?.participants || [], s = (hockey && ps.find((q) => /^scorer$/i.test(q.playerType || q.type || ''))) || ps[0]; return s ? names.get(String(s.athlete?.id)) || s.athlete?.displayName || null : null; };
  return hits.length ? [who(hits[0]), who(hits.at(-1))] : null;
}

/**
 * Each game's stat rescaled to the minutes the player is getting lately. Basketball only: on 17,000 stored NBA
 * cases it predicted better than plain hit rate, while in soccer it did worse.
 */
export function toMinutes(games) {
  const mins = games.map((g) => g.s.minutes);
  if (games.length < 5 || mins.some((m) => !(m > 0))) return null;
  let w = 0, s = 0;
  mins.forEach((m, i) => { const k = 0.5 ** (i / 3); w += k; s += k * m; });
  return games.map((g) => g.v * Math.min(1.6, Math.max(0.6, s / w / g.s.minutes)));
}

const LOAD = { basketball: (s) => (s.points || 0) + 1.5 * (s.assists || 0) + (s.rebounds || 0), football: (s) => (s.rushing_yards || 0) + (s.receiving_yards || 0) + 0.5 * (s.passing_yards || 0), hockey: (s) => (s.shots_on_goal || 0) + 2 * (s.points_nhl || 0) };
/** A team's main contributors who played lately: the ones whose absence changes everyone else's role. */
/**
 * Everyone missing tonight who played in the team's last ten games, with what they gave per game. A player hurt for weeks
 * has mostly dropped out of those ten games already, so only fresh absences count for much.
 */
export function absences(ix, team, e, events, isAway) {
  const last = events.filter((x) => x.p && !x.dup && x.t < e.t && (x.h === team || x.a === team)).sort((a, b) => (a.t < b.t ? 1 : -1)).slice(0, 10), ids = new Set(last.map((x) => x.id)), all = [];
  if (last.length < 5) return null;
  for (const [id, log] of ix.logs) { if (id.startsWith('n:')) continue; const g = log.filter((x) => x.team === team && ids.has(x.id)).map((x) => x.s); if (g.length) all.push({ id, g, min: g.reduce((a, s) => a + (s.minutes || 0), 0) / last.length }); }
  const name = (id) => { for (const x of last) { const r = x.p.find((y) => y[0] === id); if (r) return r[1]; } return ''; };
  for (const x of all) { x.nm = name(x.id); x.out = !!isAway(x.id, x.nm); }
  return { all, out: all.filter((x) => x.out).sort((a, b) => b.min - a.min) };
}
/** Share of the team's recent production of a stat that is missing tonight, 0 to 1. */
export function missingShare(ab, spec, known) {
  if (!ab) return null; const use = (s) => (spec.count || spec.play || spec.need ? s.minutes || 0 : statValue(spec, s, known) || 0), sum = (xs) => xs.reduce((a, x) => a + x.g.reduce((b, s) => b + use(s), 0), 0), t = sum(ab.all);
  return t ? sum(ab.out) / t : null;
}

export function mainPlayers(ix, k, team, events, top = k.startsWith('football') ? 5 : 4) {
  const load = LOAD[k.split('_')[0]];
  if (!load) return [];
  const last = events.filter((e) => e.p && !e.dup && (e.h === team || e.a === team)).sort((a, b) => (a.t < b.t ? 1 : -1)).slice(0, 5).map((e) => e.id), out = [];
  for (const [id, log] of ix.logs) {
    if (id.startsWith('n:')) continue;
    const g = log.filter((x) => x.team === team);
    if (g.length < 4 || !g.some((x) => last.includes(x.id))) continue;
    out.push({ id, load: g.reduce((a, x) => a + load(x.s), 0) / g.length, ids: new Set(g.map((x) => x.id)) });
  }
  return out.sort((a, b) => b.load - a.load).slice(0, top);
}
/** One player's results with and without a teammate: [over, decided, average] for each. Games the player missed himself never count. */
export function withWithout(games, mate, team, line) {
  const t = (xs) => [xs.filter((g) => g.v > line).length, xs.filter((g) => g.v !== line).length, xs.length ? r3(xs.reduce((a, g) => a + g.v, 0) / xs.length) : null], mine = games.filter((g) => g.team === team);
  return { on: t(mine.filter((g) => mate.ids.has(g.id))), off: t(mine.filter((g) => !mate.ids.has(g.id))) };
}

/**
 * How much of each claimed edge has actually shown up in graded results. 1 = all of it, 0 = none.
 * Starts at 1 and only moves as evidence builds. Props in one game move together, so each counts for less than one.
 */
export function learn(report) {
  const sum = {};
  for (const d of Object.values(report)) for (const [g, [a, b, n]] of Object.entries(d.tune || {})) { const x = (sum[g] ||= [0, 0, 0]); x[0] += a; x[1] += b; x[2] += n; }
  const fit = ([a, b, n], prior, hold) => ({ t: Math.round(Math.min(1, Math.max(0, (0.4 * b + hold * prior) / (0.4 * a + hold))) * 1000) / 1000, n });
  const out = {}, bySport = {};
  for (const [g, x] of Object.entries(sum)) { const [sp, m] = g.split('|'); if (m === 'long') { out[g] = fit(x, 1, 1); continue; } const y = (bySport[sp] ||= [0, 0, 0]); x.forEach((v, i) => (y[i] += v)); }
  for (const [sp, x] of Object.entries(bySport)) out[sp] = fit(x, 1, 1);
  for (const [g, x] of Object.entries(sum)) { const [sp, m] = g.split('|'); if (m !== 'long') out[g] = fit(x, out[sp].t, 2); }
  return out;
}
