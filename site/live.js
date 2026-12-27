// Live chances from ESPN's public box scores. Fitted on 465 NBA and 230 NFL games from 2026-27, checked on later games it had not seen.
const lgam = (x) => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953]; let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const q of c) s += q / ++y; return -t + Math.log((2.5066282746310005 * s) / x); };
/** Chance a count with this mean and variance beats x. */
function countOver(m, v, x) {
  if (x < 0) return 1; if (m <= 0) return 0;
  v = Math.max(v, m * 1.02); const k = (m * m) / (v - m), p = k / (k + m); let s = 0;
  for (let i = 0; i <= Math.floor(x); i++) s += Math.exp(lgam(i + k) - lgam(k) - lgam(i + 1) + k * Math.log(p) + i * Math.log(1 - p));
  return Math.min(1, Math.max(0, 1 - s));
}
/** Same for yardage. */
function yardsOver(m, v, x) {
  if (x <= 0) return 1; if (m <= 0) return 0;
  const a = (m * m) / v, b = (x * m) / v;
  if (b < a + 1) { let s = 1 / a, t = s; for (let n = 1; n < 300; n++) { t *= b / (a + n); s += t; if (t < s * 1e-9) break; } return 1 - s * Math.exp(-b + a * Math.log(b) - lgam(a)); }
  let c = 1e30, d = 1 / (b + 1 - a), h = d, q = b + 1 - a;
  for (let i = 1; i < 300; i++) { const an = -i * (i - a); q += 2; d = 1 / (an * d + q); c = q + an / c; const e = d * c; h *= e; if (Math.abs(e - 1) < 1e-9) break; }
  return h * Math.exp(-b + a * Math.log(b) - lgam(a));
}

// [weight on the pregame expectation, variance per unit, extra variance, bias]
const FIT = { pts: [3, 3, 0.05, 1], reb: [6, 1.6, 0, 0.95], ast: [3, 1.3, 0, 0.9], thr: [6, 1.15, 0.1, 0.95], pra: [3, 3, 0, 1], passyd: [12, 16, 0.1, 1.05], comp: [3, 2.5, 0, 1], rushyd: [3, 10, 0.35, 1.05], car: [1.8, 2, 0.1, 1], recyd: [12, 16, 0.2, 1], rec: [12, 1.15, 0.15, 0.95] };
// How much of the usual output is left, by score margin. Rows: 3, 2, 1 and half a quarter left.
const LEFT = [0.75, 0.5, 0.25, 0.125];
const SCORE = {
  starter: { at: [2.5, 7.5, 12.5, 17.5, 22.5, 28], abs: 1, t: [[1.04, 1.04, 0.99, 0.93, 0.92, 0.99], [1.06, 1.03, 1, 0.97, 0.95, 0.72], [1.07, 1.01, 0.99, 0.78, 0.6, 0.33], [1.35, 1.24, 1.03, 0.73, 0.34, 0.14]] },
  bench: { at: [2.5, 7.5, 12.5, 17.5, 22.5, 28], abs: 1, t: [[0.94, 0.96, 1.02, 1.13, 1.17, 0.94], [0.94, 0.92, 0.95, 0.94, 0.97, 1.23], [0.93, 0.9, 0.97, 1.01, 0.94, 1.38], [0.75, 0.77, 0.82, 0.9, 1, 1.05]] },
  pass: { at: [-21, -14, -7, 0, 7, 14, 21], t: [[1, 1.33, 1.08, 0.97, 0.94, 0.86, 1], [1.1, 1.23, 1.1, 1.01, 0.86, 0.68, 0.63], [1.27, 1.61, 1.36, 1.23, 0.72, 0.66, 0.45], [1.29, 2.06, 1.86, 1.38, 0.82, 0.68, 0.33]] },
  run: { at: [-21, -14, -7, 0, 7, 14, 21], t: [[1, 0.81, 0.89, 0.99, 1.02, 1.02, 1], [0.71, 0.84, 0.98, 1.05, 1.09, 1.02, 0.97], [0.79, 0.75, 0.77, 1.11, 1.32, 1.11, 1.02], [0.99, 1.07, 1.01, 1.29, 1.52, 1.36, 0.86]] },
};
const spot = (xs, v) => { if (v <= xs[0]) return [0, 0, 0]; for (let i = 1; i < xs.length; i++) if (v <= xs[i]) return [i - 1, i, (v - xs[i - 1]) / (xs[i] - xs[i - 1])]; return [xs.length - 1, xs.length - 1, 0]; };
export function scoreEffect(kind, lead, left) {
  const s = SCORE[kind]; if (!s) return 1;
  const [a, b, f] = spot(s.at, s.abs ? Math.abs(lead) : lead), rows = s.t.map((r) => r[a] * (1 - f) + r[b] * f);
  if (left >= 0.75) return 1 + (rows[0] - 1) * Math.min(1, (1 - left) / 0.25); // no effect at the opening tip
  const [i, j, g] = spot([...LEFT].reverse(), left), up = [...rows].reverse(); return up[i] * (1 - g) + up[j] * g;
}

// Touchdowns: share still to come by share of the clock left (more come late in each half), from 1,129 scores in 230 games.
const TDS = [[0, 0], [0.0625, 0.08], [0.125, 0.15], [0.25, 0.275], [0.375, 0.4], [0.5, 0.515], [0.625, 0.665], [0.75, 0.785], [0.875, 0.895], [1, 1]];
/** Touchdowns still expected. Pass catchers score more when behind and less when ahead, runners less when behind. Touches count a little. */
export function tdLeft(mu, left, { role, lead = 0, touches, usual } = {}) {
  const [i, j, f] = spot(TDS.map((x) => x[0]), left), x = Math.max(-1, Math.min(1, lead / 14)), t = Math.min(1, (1 - left) / 0.5);
  const effect = role === 'catch' ? Math.exp(-0.4 * x * t) : role === 'run' ? Math.exp(0.4 * Math.min(0, x) * t) : 1;
  const busy = usual > 0 && touches != null ? (4 * usual + touches) / (4 * usual + usual * (1 - left)) : 1;
  return mu * (TDS[i][1] * (1 - f) + TDS[j][1] * f) * effect * busy;
}

const sum = (...k) => (s) => k.reduce((a, x) => a + (s[x] || 0), 0);
/** Markets the Live tab can follow. fit = which tested model prices it; none means tracking only. */
export const LIVE = {
  basketball_nba: { path: 'basketball/nba', total: 2880, quarter: 720, m: {
    player_points: [sum('pts'), 'pts'], player_rebounds: [sum('reb'), 'reb'], player_assists: [sum('ast'), 'ast'], player_threes: [sum('thr'), 'thr'], player_points_rebounds_assists: [sum('pts', 'reb', 'ast'), 'pra'],
    player_points_rebounds: [sum('pts', 'reb'), 'pra'], player_points_assists: [sum('pts', 'ast'), 'pra'], player_rebounds_assists: [sum('reb', 'ast'), 'pra'], player_steals: [sum('stl')], player_blocks: [sum('blk')], player_turnovers: [sum('to')], player_blocks_steals: [sum('stl', 'blk')] } },
  football_nfl: { path: 'football/nfl', total: 3600, quarter: 900, m: {
    player_pass_yds: [sum('passyd'), 'passyd', 'pass'], player_pass_completions: [sum('comp'), 'comp', 'pass'], player_reception_yds: [sum('recyd'), 'recyd', 'pass'], player_receptions: [sum('rec'), 'rec', 'pass'], player_rush_yds: [sum('rushyd'), 'rushyd'], player_rush_attempts: [sum('car'), 'car', 'run'],
    player_anytime_td: [sum('td'), 'td'], player_2plus_td: [sum('td'), 'td'], player_3plus_td: [sum('td'), 'td'], player_pass_tds: [sum('passtd')], player_pass_attempts: [sum('att')], player_pass_interceptions: [sum('int')], player_rush_reception_yds: [sum('rushyd', 'recyd')], player_pass_rush_yds: [sum('passyd', 'rushyd')] } },
};

/** Chance the rest of the game adds more than `need`, from the pregame expectation, what has happened, and the score. */
function restOver(fit, mu, now, left, need, effect = 1) {
  if (need < 0) return 1; if (left <= 0) return 0;
  const [w, a, b, g] = FIT[fit], pace = (w * mu + now) / (w * mu + mu * (1 - left)), m = Math.max(0.02, mu * left * pace * g * effect);
  return (/yd$/.test(fit) ? yardsOver : countOver)(m, a * m + b * m * m, need);
}
/** The expectation that makes a pregame line hit with chance p. */
export function meanFrom(fit, line, p) {
  let lo = 0.01, hi = Math.max(4, line * 4);
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (restOver(fit, m, 0, 1, line) < p) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** Over/under/push chances for a line right now. */
export function chance({ sport, market, mu, now, left, line, lead = 0, starter = true, role, touches, usual }) {
  const [, fit, group] = LIVE[sport].m[market] || [];
  if (!fit || !(mu > 0)) return null;
  if (fit === 'td') { const m = tdLeft(mu, left, { role, lead, touches, usual }), over = left <= 0 ? +(now > line) : countOver(m, m * 1.02, line - now); return { over, under: 1 - over, push: 0 }; }
  const effect = scoreEffect(sport === 'basketball_nba' ? (starter ? 'starter' : 'bench') : group, lead, left);
  const over = restOver(fit, mu, now, left, line - now, effect);
  const push = Number.isInteger(line) && !/yd$/.test(fit) ? Math.max(0, restOver(fit, mu, now, left, line - now - 1, effect) - over) : 0;
  return { over, under: Math.max(0, 1 - over - push), push };
}
const pay = (a) => (a > 0 ? a / 100 : 100 / -a);
/** Expected return, and the shortest odds that still leave a 5% cushion. */
export function price(win, push, odds) {
  const lose = Math.max(0, 1 - win - push), need = win > 0 ? (0.05 + lose) / win : Infinity;
  return { ev: win * pay(odds) - lose, need: !Number.isFinite(need) ? null : need >= 1 ? Math.ceil(need * 100 - 1e-6) : -Math.floor(100 / need + 1e-6) };
}

const nick = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim().split(' ').pop();
export const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/ (jr|sr|ii|iii|iv|v)$/, '').trim();
/** Score, clock and share of the game left for one scoreboard entry or summary header. */
export function gameState(sport, comp, status) {
  const cfg = LIVE[sport], st = status || comp.status, side = (h) => comp.competitors.find((c) => c.homeAway === h), home = side('home'), away = side('away');
  const [m, s] = String(st.displayClock || '0:00').split(':'), clock = s == null ? parseFloat(m) || 0 : +m * 60 + parseFloat(s), per = st.period || 0;
  const state = st.type?.state, left = state === 'post' ? 0 : state === 'pre' || !per ? 1 : per > 4 ? Math.min(0.06, clock / cfg.total) : Math.min(1, ((4 - per) * cfg.quarter + clock) / cfg.total);
  return { state, left, detail: st.type?.shortDetail || '', per, home: { n: nick(home.team.displayName), a: home.team.abbreviation, s: +home.score || 0 }, away: { n: nick(away.team.displayName), a: away.team.abbreviation, s: +away.score || 0 } };
}
export const sameGame = (g, e) => g.home.n === nick(e.h) && g.away.n === nick(e.a);
/** ESPN summary -> { game, players: Map(name -> { stats, home, starter, ... }) } */
export function readSummary(sport, j) {
  const comp = j?.header?.competitions?.[0]; if (!comp) return null;
  const game = gameState(sport, comp), homeId = comp.competitors.find((c) => c.homeAway === 'home').team?.id, players = new Map();
  for (const t of j.boxscore?.players || []) for (const g of t.statistics || []) for (const a of g.athletes || []) {
    const key = plain(a.athlete.displayName), v = {};
    if (!players.has(key)) players.set(key, { id: a.athlete.id, name: a.athlete.displayName, home: String(t.team.id) === String(homeId), starter: a.starter !== false, s: {} });
    const p = players.get(key);
    (g.keys || []).forEach((k, i) => { const sep = k.includes('/') ? '/' : '-', ks = k.split(sep), xs = String(a.stats?.[i] ?? '').split(sep); if (ks.length === 1) v[k] = parseFloat(a.stats?.[i]); else ks.forEach((q, n) => (v[q] = parseFloat(xs[n]))); });
    const put = (o) => { for (const [to, from] of Object.entries(o)) if (Number.isFinite(v[from])) p.s[to] = v[from]; };
    if (sport === 'basketball_nba') { put({ min: 'minutes', pts: 'points', reb: 'rebounds', ast: 'assists', thr: 'threePointFieldGoalsMade', stl: 'steals', blk: 'blocks', to: 'turnovers', pf: 'fouls' }); if (a.didNotPlay) p.dnp = 1; if (a.ejected) p.gone = 'Ejected'; }
    else {
      if (g.name === 'passing') put({ passyd: 'passingYards', comp: 'completions', att: 'passingAttempts', passtd: 'passingTouchdowns', int: 'interceptions' });
      if (g.name === 'rushing') put({ rushyd: 'rushingYards', car: 'rushingAttempts' });
      if (g.name === 'receiving') put({ recyd: 'receivingYards', rec: 'receptions' });
      if (g.name !== 'passing') for (const k in v) if (/touchdowns$/i.test(k) && v[k] > 0) p.s.td = (p.s.td || 0) + v[k];
    }
  }
  // "WAS-S.Cosmi was injured during the play."
  const hurt = (j.drives?.previous || []).concat(j.drives?.current || []).flatMap((d) => d.plays || []).flatMap((p) => [...String(p.text || '').matchAll(/([A-Z][A-Za-z]{0,2}\.[A-Z][A-Za-z'\- ]*?) was injured/g)].map((m) => plain(m[1].replace('.', ' '))));
  for (const [k, p] of players) { const w = k.split(' '); if (hurt.includes(`${w[0][0]} ${w.slice(1).join(' ')}`)) p.hurt = 1; }
  return { game, players };
}
/** Things that change a live bet. Foul trouble is information only: it made no difference in testing. */
export function warnings(sport, g, p) {
  const out = [], lead = Math.abs(g.home.s - g.away.s), mine = p ? (p.home ? g.home.s - g.away.s : g.away.s - g.home.s) : 0;
  if (p?.gone) out.push(['r', p.gone]); if (p?.hurt) out.push(['r', 'Hurt on a play, check status']); if (p?.dnp) out.push(['r', 'Has not played']);
  if (sport === 'basketball_nba' && g.left <= 0.5 && lead >= 15) out.push(['w', lead >= 20 ? 'Blowout, starters may sit' : 'Blowout risk']);
  if (sport === 'football_nfl' && g.left <= 0.5 && lead >= 10 && p) out.push(['w', mine > 0 ? 'Big lead, less passing' : 'Trailing, more passing']);
  if (p?.s.pf >= 4) out.push(['', `${p.s.pf} fouls`]);
  return out;
}
