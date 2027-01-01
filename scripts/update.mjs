// Runs on a schedule in GitHub Actions. No AI involved, no dependencies to install.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { SPORTS, PLAYS, BOOKS, DEFAULT_BOOKS, KEEP_DAYS, PRIOR_FIRST } from './config.mjs';
import { view, pickBest, pickLong, pickSteady, hitList, bigList, needles, pickLines, gradeLine, isStrong, gradePlay, dec } from '../site/core.js';
import { LIVE, price, toScore, gameState, sameGame, readSummary, nowOf, bestLive, bestRule, tallyLive } from '../site/live.js';
import { gradeLeads, gradeLab, judgeRules, newRules, labKey, bets as factBets } from './scan.mjs';
import { fitSteps, slowBooks, topPlays, closing, tallyPlays, judge, strongList, bestList, score, hold, listTotals, cuts, grade, bestBoost, boosted, boostGrade, findings, lineGap, bigSwing, boostPair, pairResult, firstLead, misLong, longFor, topPrice, windy, perfect5 } from '../site/edge.js';
import { oddsNeed, slowdown, hurry, dropTwins, etDate, addDays, readEvent, buildIndex, findLog, hitModel, streak, statValue, scorers, unify, espnBox, espnOrder, notPlayer, readLines, toMinutes, mainPlayers, withWithout, absences, missingShare, learn, norm, decimal, r3 } from './lib.mjs';

const KEY = (process.env.PROPLINE_API_KEY || '').trim();
const BASE = process.env.PROPLINE_BASE || 'https://api.prop-line.com/v1';
const DATA = process.env.DATA_DIR || 'data';
const NOW = process.env.FAKE_NOW ? Date.parse(process.env.FAKE_NOW) : Date.now();
const H = 36e5, iso = (t) => new Date(t).toISOString();
const f = (...p) => path.join(DATA, ...p);
const readJson = (p, d) => { try { const b = fs.readFileSync(p); return JSON.parse(p.endsWith('.gz') ? zlib.gunzipSync(b) : b); } catch { return d; } };
const save = (p, o) => { fs.mkdirSync(path.dirname(p), { recursive: true }); const s = JSON.stringify(o); fs.writeFileSync(p, p.endsWith('.gz') ? zlib.gzipSync(s) : s); };

const state = readJson(f('state.json'), { ids: {}, season: {}, odds: {}, inj: {} });
const notes = [];
const SITE = 'https://jaep2st.github.io/slate-board/';
const utcDay = iso(NOW).slice(0, 10); // the request limit resets at midnight UTC
const etClock = (() => { const x = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(NOW).map((y) => [y.type, y.value])); return +x.hour + x.minute / 60; })();
let used = 0, remaining = state.quota?.day === utcDay ? state.quota.left : (readJson(f('meta.json'), {}).updated || '').startsWith(utcDay) ? readJson(f('meta.json'), {}).remaining ?? 1000 : 1000, stop = null, nextSlot = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(p, params = {}) {
  if (stop) throw new Error(stop);
  const u = new URL(BASE + p);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  for (let a = 0; ; a++) {
    const wait = Math.max(0, nextSlot - Date.now()); // stay under 5 requests a second
    nextSlot = Math.max(Date.now(), nextSlot) + (process.env.FAST ? 0 : 230);
    if (wait) await sleep(wait);
    let r;
    try { r = await fetch(u, { headers: { 'X-API-Key': KEY }, signal: AbortSignal.timeout(60000) }); used++; }
    catch (e) { if (a < 2) { await sleep(1500); continue; } throw new Error('PropLine could not be reached'); }
    const left = r.headers.get('X-Daily-Remaining');
    if (left != null && left !== '') remaining = +left; else remaining--;
    if (r.ok) return r.json();
    if (r.status === 401) { stop = 'PropLine rejected the API key. Check the PROPLINE_API_KEY secret.'; throw new Error(stop); }
    if (r.status === 429) {
      const ra = +r.headers.get('Retry-After') || 1;
      if (ra > 30) { stop = 'Daily PropLine request limit reached. It resets at 7pm ET (8pm in summer).'; remaining = 0; throw new Error(stop); }
      if (a < 4) { await sleep(ra * 1000 + 300); continue; }
    }
    if (r.status >= 500 && a < 2) { await sleep(2000); continue; }
    throw Object.assign(new Error(`PropLine error ${r.status}`), { status: r.status });
  }
}
const list = (x) => (Array.isArray(x) ? x : x?.events || x?.data || []);

const today = etDate(NOW);
const seasonStart = (s) => { const y = +today.slice(0, 4), d = `${y}-${s.start}`; return d <= today ? d : `${y - 1}-${s.start}`; };
const db = {}, loadDb = (k) => (db[k] ||= readJson(f('db', k + '.json.gz'), { ev: {} }));
const events = (k) => Object.values(loadDb(k).ev);
const touched = new Set();

const ids = (r) => ({ ...(r.home_team_key ? { hk: r.home_team_key } : {}), ...(r.away_team_key ? { ak: r.away_team_key } : {}), ...(r.espn_event_id ? { es: r.espn_event_id } : {}) });
/** Requests the odds will need until the reset at midnight UTC, going by the games actually coming up. */
const starts = {};
function needed() {
  let n = 0; const end = (Math.floor(NOW / (24 * H)) + 1) * 24 * H;
  for (const k of Object.keys(SPORTS)) {
    const ts = (starts[k] ||= events(k).filter((e) => !e.dup).map((e) => Date.parse(e.t)).filter((x) => x > NOW && x < end + 40 * H).sort((a, b) => a - b));
    for (let t = NOW; t < end; t += H / 6) { const x = ts.find((y) => y > t); if (x) n += oddsNeed((x - t) / H); }
  }
  return n;
}
/** 1 when requests are plentiful, higher as they run short, so odds last until the reset. The last 25 are kept for games starting soon. */
const thrift = () => slowdown(needed(), remaining);
async function refreshSchedule(k, s) {
  const d = loadDb(k), near = events(k).some((e) => Math.abs(Date.parse(e.t) - NOW) < 4 * 24 * H);
  const first = NOW - (state.season[k] || 0) > 22 * H || (near && !d.keyed);
  if (!first && (!near || NOW - (state.ids[k] || 0) < 5.5 * H * thrift())) return;
  const rows = list(await api(`/sports/${k}/ids`, first ? { from: seasonStart(s), to: addDays(today, 3) } : {}));
  if (first) d.keyed = 1;
  const start = seasonStart(s), gameKey = (h, a, t) => `${h}|${a}|${etDate(t)}`;
  const have = new Map(Object.values(d.ev).map((e) => [gameKey(e.h, e.a, e.t), e]));
  for (const r of rows) {
    if (!r.commence_time || !r.home_team || !r.away_team || etDate(r.commence_time) < start) continue;
    if (Date.parse(r.commence_time) > NOW + 4 * 24 * H) continue;
    const id = String(r.id);
    if (d.ev[id]) { Object.assign(d.ev[id], { t: iso(Date.parse(r.commence_time)), h: r.home_team, a: r.away_team }, ids(r)); continue; }
    const k2 = gameKey(r.home_team, r.away_team, r.commence_time), twin = have.get(k2);
    const both = twin && Math.abs(Date.parse(twin.t) - Date.parse(r.commence_time)) < 1.5 * H; // doubleheaders are not twins
    if (both) continue;
    have.set(k2, (d.ev[id] = { id, t: iso(Date.parse(r.commence_time)), h: r.home_team, a: r.away_team, ...ids(r) }));
  }
  unify(d, k, NOW, (id) => Object.values(boards).some((b) => b.ev[k + ':' + id]));
  state.ids[k] = NOW; if (first) state.season[k] = NOW;
  touched.add(k);
}

const FAST = 0.14 * H; // odds every 10 minutes once a game is within three hours
const rush = () => hurry(['basketball_nba', 'hockey_nhl', 'football_nfl'].flatMap((k) => events(k).filter((e) => !e.dup).map((e) => (Date.parse(e.t) - NOW) / 6e4)), needed(), remaining);
const late = {}; // event key -> 'pre' or 'live' prices
/* What each prop looked like about half an hour ago, so a slow book shows up even when the market drifts a little at a time. */
const refs = {}, loadRef = (k) => (refs[k] ||= readJson(f('db', 'ref-' + k + '.json.gz'), {})), REF = 0.42 * H;
function slowSince(k, now, last) {
  const R = loadRef(k), old = R[now.i], ok = old && NOW - old.at < 3 * H, turn = !ok || NOW - old.at >= REF;
  const sl = ok ? slowBooks({ ...old, sl: last?.sl }, now, k, now.m, DEFAULT_BOOKS, NOW, sig.steps, turn ? sig.speed : null) : null;
  if (turn) R[now.i] = { at: NOW, l: now.l, bk: now.bk, ...(now.ol?.length ? { ol: now.ol } : {}) };
  return sl;
}
const lagging = {}, ages = {};
const freshL = {}; // sport -> Map(event id -> game lines)
const twins = {}; // sport -> ids of games the feed lists a second time
const fresh = {}; // sport -> Map(event id -> rows)
async function refreshOdds(k, s) {
  const up = events(k).filter((e) => { const t = Date.parse(e.t); return t > NOW && etDate(t) <= addDays(today, 1); });
  // Games that kicked off before the board ever saw them get one catch-up try.
  state.late ||= {};
  const missed = events(k).filter((e) => {
    const t = Date.parse(e.t), be = boards[etDate(t)]?.ev?.[k + ':' + e.id];
    if (e.dup || t > NOW || t < NOW - 4.5 * H) return false;
    return be ? be.late === 'pre' && !be.mix : state.late[e.id] !== 2;
  });
  if (!up.length && !missed.length) return;
  const soon = Math.min(NOW + 9 * 24 * H, ...up.map((e) => Date.parse(e.t))) - NOW, age = NOW - (state.odds[k] || 0);
  const every = soon < 3 * H ? (rush() ? 0.11 * H : FAST) : soon < 14 * H ? 0.9 * H : 4 * H;
  const night = etClock >= 20.6 && etClock < 22 && age > 1.4 * H && up.some((e) => etDate(e.t) === addDays(today, 1)); // one look at tomorrow's lines for the 9pm message
  if (age < every * thrift() && !missed.length && !night) return;
  const params = { markets: [...Object.keys(s.markets), 'h2h', 'spreads', 'totals'].join(','), // game lines ride along in the same request
     bookmakers: Object.keys(BOOKS).join(','), includeLinks: 'true', includeBookIds: 'true', ...(missed.length ? { includePregameOnly: 'true' } : {}) };
  let rows;
  try { rows = list(await api(`/sports/${k}/odds`, params)); }
  catch (e) { if (e.status === 400 || e.status === 422) rows = list(await api(`/sports/${k}/odds`, { markets: params.markets })); else throw e; }
  const tw = dropTwins(rows, k === 'baseball_mlb' ? 1.5 : 8); rows = tw.kept; twins[k] = tw.gone; if (tw.gone.length) console.log(`Listed twice, second copy dropped: ${k} ${tw.gone.join(' ')}`);
  fresh[k] = new Map(); freshL[k] = new Map();
  const d = loadDb(k);
  for (const ev of rows) {
    const t = Date.parse(ev.commence_time);
    const id = String(ev.id);
    if (missed.some((e) => e.id === id)) {
      const pre = readEvent({ ...ev, bookmakers: (ev.bookmakers || []).filter((b) => b.pregame_only) }, s, NOW, true), kind = pre.length ? 'pre' : 'live';
      const have = new Set(pre.map((x) => x.pk + x.mk));
      const r = pre.concat(readEvent({ ...ev, bookmakers: (ev.bookmakers || []).filter((b) => !b.pregame_only) }, s, NOW).filter((x) => !have.has(x.pk + x.mk)).map((x) => ({ ...x, lv: 1 })));
      if (r.length) { fresh[k].set(id, r); late[k + ':' + id] = kind; }
      console.log(`Caught up on ${ev.away_team} at ${ev.home_team}: ${r.length} props, ${kind}, books: ${(ev.bookmakers || []).map((b) => b.key + (b.pregame_only ? '*' : '')).join(' ')}`);
      continue;
    }
    if (!(t > NOW) || etDate(t) > addDays(today, 1)) continue; // otherwise never take in-play prices
    d.ev[id] ||= { id, t: iso(t), h: d.nm?.[ev.home_team_key] || ev.home_team, a: d.nm?.[ev.away_team_key] || ev.away_team, ...ids(ev) };
    d.ev[id].t = iso(t);
    // A book whose newest price here is much older than everyone else's is lagging in the feed, not at the window.
    if (!ages.seen) { const b = ev.bookmakers?.[0], m = b?.markets?.[0]; Object.defineProperty(ages, 'seen', { value: 1 }); console.log('Feed fields:', JSON.stringify({ book: Object.keys(b || {}), market: Object.keys(m || {}), outcome: m?.outcomes?.[0] })); }
    const upd = (ev.bookmakers || []).map((b) => [b.key, Math.max(0, Date.parse(b.last_update) || 0, ...(b.markets || []).flatMap((m) => [m.last_update, ...(m.outcomes || []).map((o) => o.last_seen_at)]).map((x) => Date.parse(x) || 0))]).filter((x) => x[1]), ts = upd.map((x) => x[1]).sort((x, y) => x - y), mid = ts[ts.length >> 1];
    lagging[k + ':' + id] = upd.filter((x) => mid - x[1] > 36e5).map((x) => x[0]); for (const [b, x] of upd) (ages[b] ||= []).push((NOW - x) / 6e4);
    const slip = {}, gl = readLines(ev, NOW, k.startsWith('soccer'), slip); if (gl.length) freshL[k].set(id, gl);
    const r = readEvent(ev, s, NOW, false, slip); saveLinks(`${k}:${id}`, t, ev, slip, r, gl);
    if (r.length) fresh[k].set(id, r);
  }
  for (const i in state.late) if (!d.ev[i] || Date.parse(d.ev[i].t) < NOW - 48 * H) delete state.late[i];
  for (const e of missed) state.late[e.id] = 2;
  state.odds[k] = NOW; touched.add(k);
}

/** Links that open a bet at his books, one small file per game, only for lines the board shows. Free: the ids ride along with the odds. */
function saveLinks(key, t, ev, slip, props, lines) {
  const keep = new Set([...lines.map((x) => `gl:${x.m}:${x.l}`), ...props.flatMap((r) => [r.line, ...(r.ol || r.others || []).map((o) => o[1])].map((l) => `${r.pk}:${r.mk}:${l}`))]), b = Object.fromEntries(Object.entries(slip).filter(([i]) => keep.has(i))), ev1 = {};
  for (const x of ev.bookmakers || []) if (['fanduel', 'draftkings', 'betmgm', 'betrivers'].includes(x.key) && (x.link || x.book_event_id)) ev1[x.key] = [x.book_event_id ? String(x.book_event_id) : null, /^https:\/\//.test(x.link || '') ? x.link : null];
  if (!Object.keys(b).length) return; const name = key.replace(/[^\w-]/g, '_'); save(f('links', name + '.json'), { ev: ev1, b }); (state.lk ||= {})[name] = t;
}
const injuries = readJson(f('injuries.json'), {});
const HAS_INJ = /^(football|basketball_(nba|wnba)|hockey|baseball)/;
async function refreshInjuries(k) {
  if (!HAS_INJ.test(k) || NOW - (state.inj[k] || 0) < (events(k).some((e) => { const t = Date.parse(e.t) - NOW; return t > 0 && t < 3 * H; }) && thrift() < 2 ? 0.3 : 1.8) * H) return; // news matters most close to the game
  const r = await api(`/sports/${k}/injuries`);
  injuries[k] = {};
  for (const p of r.players || []) {
    const v = [p.official_status || p.status, p.injury_type || p.body_part || ''];
    if (p.player_id) injuries[k][p.player_id] = v;
    injuries[k][norm(p.player_name) + '|' + norm(p.team)] = v;
  }
  state.inj[k] = NOW;
}

/** Starting lineups for NBA, NFL and NHL, checked alongside the odds once a game is within four hours. */
const lineups = readJson(f('lineups.json'), {});
async function refreshLineups(k) {
  if (!['basketball_nba', 'football_nfl', 'hockey_nhl'].includes(k)) return;
  if (NOW - (state.lu?.[k] || 0) < 0.4 * H || !events(k).some((e) => { const t = Date.parse(e.t) - NOW; return t > 0 && t < 4 * H; })) return;
  (state.lu ||= {})[k] = NOW;
  const r = await api(`/sports/${k}/lineups`);
  for (const id in lineups) if (!lineups[id].t || Date.parse(lineups[id].t) < NOW - 30 * H) delete lineups[id];
  for (const g of r.games || []) {
    const same = (n, t) => { const a = norm(n), b = norm(t); return a && b && (a === b || a.endsWith(' ' + b) || b.endsWith(' ' + a)); };
    const home = g.teams?.find((t) => t.home), away = g.teams?.find((t) => !t.home);
    const e = events(k).find((e) => String(e.id) === String(g.event_id)) || events(k).find((e) => !e.dup && etDate(e.t) === g.game_date && home && away && same(e.h, home.team) && same(e.a, away.team));
    if (!e) continue;
    const who = {};
    for (const t of g.teams) for (const p of t.players || []) { const v = [p.role, p.status === 'confirmed' ? 1 : 0]; if (p.player_id) who[p.player_id] = v; who['n:' + norm(p.player_name)] = v; }
    lineups[k + ':' + e.id] = { t: e.t, who };
  }
  console.log(`${SPORTS[k].name}: lineups for ${(r.games || []).length} games`);
}
const roleOf = (k, e, pid, name) => { const w = lineups[k + ':' + e.id]?.who; return w ? w[pid] || w['n:' + norm(name)] || null : null; };
const isOut = (s) => /^(out|doubtful|inactive|suspen|injured|ir\b|\d+-day)/i.test(s || '');

/** Main players on a team who are ruled out for this game. */
const outMemo = {};
function teamOut(k, e, team, ix) {
  return (outMemo[k + e.id + team] ||= mainPlayers(ix, k, team, events(k)).map((m) => {
    const nm = events(k).flatMap((x) => (m.ids.has(x.id) ? x.p : [])).find((r) => r[0] === m.id)?.[1] || '';
    const role = roleOf(k, e, m.id, nm), inj = injuries[k]?.[m.id];
    return { ...m, nm, out: (role?.[0] === 'inactive' && role[1]) || (isOut(inj?.[0]) && !(role && role[0] === 'starter')) };
  }).filter((m) => m.out));
}

/** Everyone out for an NBA team tonight, not only the stars. */
const awayMemo = {};
function awayFor(k, e, team, ix) {
  if (k !== 'basketball_nba' || !team || Date.parse(e.t) < NOW) return null;
  return (awayMemo[e.id + team] ??= absences(ix, team, e, events(k), (id, nm) => { const role = roleOf(k, e, id, nm), inj = injuries[k]?.[id] || injuries[k]?.[norm(nm) + '|' + norm(team)]; return (role?.[0] === 'inactive' && role[1]) || (isOut(inj?.[0]) && role?.[0] !== 'starter'); }) || { all: [], out: [] });
}

/** How each player did with and without his main teammates, kept in its own small file so the board stays light. */
const mates = {}, mateMemo = {};
function noteMates(row, k, e, ix, team, games) {
  if (!/_(nba|wnba|nhl|nfl)$/.test(k) || !team || row.alt || SPORTS[k].markets[row.mk].play || Date.parse(e.t) < NOW) return;
  const M = (mateMemo[k + e.id + team] ??= mainPlayers(ix, k, team, events(k), 9).map((m) => { const id = [...m.ids][0], nm = ix.byId.get(id)?.p?.find((x) => x[0] === m.id)?.[1] || ''; return { ...m, nm, out: teamOut(k, e, team, ix).some((x) => x.id === m.id) || (awayFor(k, e, team, ix)?.out || []).some((x) => x.id === m.id) }; }));
  const rows = M.filter((m) => m.nm && m.id !== row.pid && norm(m.nm) !== norm(row.player)).map((m) => ({ m, w: withWithout(games, m, team, row.line) })).filter(({ w }) => w.on[1] >= 3 && w.off[1] >= 3).sort((a, b) => b.m.out - a.m.out || b.m.load - a.m.load).slice(0, 5).map(({ m, w }) => [m.nm, ...w.on, ...w.off, +m.out]);
  (mates[etDate(e.t)] ??= {})[`${k}:${e.id}:${row.pk}:${row.mk}`] = [row.line, rows];
}
const statKeys = (s) => { const x = new Set(['minutes']); for (const m of Object.values(s.markets)) { m.stats.forEach((q) => x.add(q.replace('-', ''))); if (typeof m.need === 'string') x.add(m.need); } return x; };
async function fetchBox(k, e, keep) {
  let r;
  try { r = await api(`/sports/${k}/events/${e.id}/stats`); }
  catch (err) { if (err.status === 404) r = { stats: [] }; else throw err; }
  const age = NOW - Date.parse(e.t), st = String(r.status || '');
  touched.add(k);
  e.q = NOW; // last tried
  if (/postponed|cancel|expired/.test(st)) { e.x = 1; return; }
  if (/in_progress|live|upcoming/.test(st) && age < 24 * H) return;
  const by = new Map(), h = norm(e.h), a = norm(e.a);
  for (const x of r.stats || []) {
    const n = norm(x.player_name);
    if (!n || (!x.player_id && [h, a].some((t) => t === n || t.startsWith(n + ' ') || t.endsWith(' ' + n))) || !keep.has(x.stat_type)) continue;
    const id = (x.player_id || n) + '|' + (x.team_abbr || '');
    if (!by.has(id)) by.set(id, [x.player_id || null, x.player_name, x.team_abbr || null, {}]);
    by.get(id)[3][x.stat_type] = x.stat_value;
  }
  if (by.size) { e.p = [...by.values()]; delete e.q; delete e.n; delete e.fe; }
  else if ((e.n = (e.n || 0) + 1) >= 4 || age > 5 * 24 * H) e.x = 1; // nothing on file, stop asking
}

async function fetchPlays(k, e) {
  touched.add(k);
  let r;
  try { r = await api(`/sports/${k}/events/${e.id}/plays`); }
  catch (err) { if (err.status !== 404) throw err; r = null; }
  if (r?.plays?.length && r.final !== false) { e.o = scorers(k, r.plays); delete e.oq; delete e.on; }
  else { e.oq = NOW; if ((e.on = (e.on || 0) + 1) >= 3) e.ox = 1; }
}

/** Finished games we have no box score for: board games first, then recent games of teams playing next. */
function boxQueue(active) {
  const q = [], picked = new Set(Object.values(boards).flatMap((b) => [b.pk, b.bp, b.sp, b.nd, ...Object.values(b.lg || {})].flatMap((a) => a || []).filter((x) => !x.r).map((x) => x.e || x.i?.split(':').slice(0, 2).join(':')))); // games with picks waiting for a result
  for (const k of active) {
    const s = SPORTS[k], ev = events(k);
    const playing = new Set();
    for (const e of ev) { const d = etDate(e.t); if (d >= today && d <= addDays(today, 1)) { playing.add(e.h); playing.add(e.a); } }
    const seen = {};
    for (const e of ev.filter((e) => !e.dup && Date.parse(e.t) < NOW - 2.3 * H).sort((x, y) => (x.t < y.t ? 1 : -1))) {
      let depth = 99;
      for (const t of [e.h, e.a]) { seen[t] = (seen[t] || 0) + 1; if (playing.has(t)) depth = Math.min(depth, seen[t]); }
      const listed = etDate(e.t) >= addDays(today, -3) && boards[etDate(e.t)]?.ev?.[k + ':' + e.id];
      if (e.p && !e.o && !e.ox && PLAYS.includes(k) && (depth < 99 || listed) && !(e.oq && NOW - e.oq < 0.9 * H)) q.push({ k, e, plays: 1, pr: listed ? -0.5 : 60 + s.rank * 3 + Math.min(depth, 40) / 10 });
      if (e.fe) q.push({ k, e, pr: 70 + s.rank }); // swap ESPN's box score for the fuller one when requests allow
      if (e.p || e.x || (e.q && NOW - e.q < 0.9 * H)) continue;
      const grade = etDate(e.t) >= addDays(today, -3) && boards[etDate(e.t)]?.ev?.[k + ':' + e.id];
      q.push({ k, e, pr: grade ? (picked.has(k + ':' + e.id) ? -2 : -1) : (depth <= 10 ? 0 : depth < 99 ? 20 : 40) + s.rank * 3 + Math.min(depth, 40) / 10 });
    }
  }
  return q.sort((x, y) => x.pr - y.pr);
}

/** Football box scores and touchdown order from ESPN's public pages, which don't use up PropLine requests. */
const ESPN = { football_nfl: 'nfl', football_ncaaf: 'college-football' };
async function espnFill(k) {
  const db0 = loadDb(k);
  if (!db0.names2) { db0.names2 = 1; touched.add(k); for (const e of events(k)) if (e.o && (!e.o[0] || !e.o[1])) { delete e.o; delete e.eq; if (e.fe) { delete e.p; delete e.fe; } } } // retry games whose scorer wasn't matched
  const near = new Set();
  for (const e of events(k)) { const d = etDate(e.t); if (d >= today && d <= addDays(today, 1)) { near.add(e.h); near.add(e.a); } }
  const need = events(k).filter((e) => e.es && !e.dup && !e.x && (!e.p || !e.o) && !(e.eq && NOW - e.eq < 6 * H) && Date.parse(e.t) < NOW - 4 * H && (near.has(e.h) || near.has(e.a) || etDate(e.t) >= addDays(today, -3)))
    .sort((x, y) => (x.t < y.t ? 1 : -1)).slice(0, 250);
  let i = 0, got = 0, bad = 0;
  await Promise.all([1, 2, 3, 4].map(async () => {
    while (i < need.length && bad < 8) {
      const e = need[i++]; e.eq = NOW;
      try {
        const r = await fetch(`${process.env.ESPN_BASE || 'https://site.api.espn.com'}/apis/site/v2/sports/football/${ESPN[k]}/summary?event=${encodeURIComponent(e.es)}`, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error(r.status);
        const b = espnBox(await r.json());
        if (!b) { bad++; continue; }
        if (!e.p) { e.p = b.p; e.fe = 1; }
        e.o ||= b.o; got++; touched.add(k); await sleep(120);
      } catch (err) { bad++; }
    }
  }));
  console.log(`${SPORTS[k].name}: ${got} of ${need.length} games filled from ESPN, ${bad} failed`);
}

/** Who scored first and last in NBA and NHL games, also from ESPN. PropLine charges a request per game, so it never got to these. */
const ORDER = { basketball_nba: 'basketball/nba', hockey_nhl: 'hockey/nhl' };
async function espnOrders(k) {
  const base = `${process.env.ESPN_BASE || 'https://site.api.espn.com'}/apis/site/v2/sports/${ORDER[k]}`, grab = async (u) => { const r = await fetch(base + u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  const last = (s) => norm(s).split(' ').pop(), same = (ours, full) => last(ours) === last(full) || norm(full).startsWith(norm(ours) + ' '), near = new Set(); // some teams come as just "Edmonton"
  for (const e of events(k)) { const d = etDate(e.t); if (d >= today && d <= addDays(today, 1)) { near.add(e.h); near.add(e.a); } }
  if (loadDb(k).names3 !== 2) { loadDb(k).names3 = 2; for (const e of events(k)) if (!e.o) { delete e.eq; delete e.eo; } }
  const need = events(k).filter((e) => e.p && !e.o && !e.dup && !e.x && (e.eo || 0) < 4 && !(e.eq && NOW - e.eq < 6 * H)).map((e) => [near.has(e.h) || near.has(e.a) ? 0 : 1, e])
    .sort((x, y) => x[0] - y[0] || (x[1].t < y[1].t ? 1 : -1)).slice(0, 220).map((x) => x[1]);
  let bad = 0, got = 0, i = 0; const pool = (fn) => Promise.all([1, 2, 3, 4].map(fn));
  const dates = [...new Set(need.filter((e) => !e.es).map((e) => etDate(e.t)))]; let n = 0;
  await pool(async () => {
    while (n < dates.length && bad < 8) {
      const d = dates[n++];
      try { const j = await grab(`/scoreboard?limit=200&dates=${d.replace(/-/g, '')}`), gs = (j.events || []).map((x) => { const c = x.competitions[0].competitors, t = (h) => c.find((y) => y.homeAway === h).team.displayName; return [x.id, t('home'), t('away')]; });
        for (const e of need) if (!e.es && etDate(e.t) === d) { const g = gs.filter((x) => same(e.h, x[1]) && same(e.a, x[2])); if (g.length === 1) e.es = g[0][0]; }
        await sleep(120);
      } catch { bad++; }
    }
  });
  await pool(async () => {
    while (i < need.length && bad < 8) {
      const e = need[i++]; e.eq = NOW; e.eo = (e.eo || 0) + 1; touched.add(k);
      if (!e.es) continue;
      try {
        const o = espnOrder(await grab(`/summary?event=${encodeURIComponent(e.es)}`), k === 'hockey_nhl');
        const short = (s) => { const w = norm(s).split(' '); return w[0][0] + ' ' + w.slice(1).join(' '); }; // hockey box scores say "N. MacKinnon"
        const id = (nm) => { if (!nm) return null; const all = e.p.filter((r) => r[0]); for (const f of [norm, short]) { const m = all.filter((r) => f(r[1]) === f(nm)), g = m.length > 1 ? m.filter((r) => r[3].goals > 0) : m; if (g.length === 1) return g[0][0]; } return null; }, ids = o && o.map(id);
        if (ids?.[0]) { e.o = ids; got++; delete e.oq; delete e.on; } else if (o) console.log(`${SPORTS[k].name}: no match for ${o[0]}, ${e.a} at ${e.h}`);
        await sleep(120);
      } catch { bad++; }
    }
  });
  console.log(`${SPORTS[k].name}: first scorers for ${got} of ${need.length} games, ${need.filter((e) => !e.es).length} not found, ${bad} failed`);
}

/** First touchdown of games being played right now, so it shows before the final whistle. */
async function espnLive(k) {
  for (const e of events(k).filter((e) => e.es && !e.dup && !e.p && Date.parse(e.t) < NOW && Date.parse(e.t) > NOW - 6 * H)) {
    const be = boards[etDate(e.t)]?.ev?.[k + ':' + e.id];
    if (!be || (be.f1 && be.fv)) continue;
    try {
      const r = await fetch(`${process.env.ESPN_BASE || 'https://site.api.espn.com'}/apis/site/v2/sports/football/${ESPN[k]}/summary?event=${encodeURIComponent(e.es)}`, { signal: AbortSignal.timeout(20000) });
      const j = r.ok ? await r.json() : null, b = j && espnBox(j, true), who = b?.o?.[0] && b.p.find((x) => x[0] === b.o[0]);
      if (who) { be.f1 = [who[0], who[1], who[2]]; be.fv = 1; be.seen = b.p.map((x) => x[0]); }
      for (const x of (j?.scoringPlays || []).slice(0, 4)) console.log(`  ${x.type?.text} | ${x.text}`);
      console.log(`${e.a} at ${e.h}: first TD ${who ? who[1] : b ? 'not scored yet or not matched' : 'unavailable'}`);
    } catch { console.log(`${e.a} at ${e.h}: ESPN unavailable`); }
  }
}

const boards = {};
const loadBoard = (d) => (boards[d] ||= readJson(f('boards', d + '.json'), { date: d, ev: {}, props: [] }));

let tune = {};
const sig = {}; // what the discrepancy finder has learned: value of a line step, slow books, record by kind
const tuneFor = (k, m, long) => { const n = SPORTS[k].name; return long ? tune[n + '|long']?.t ?? 1 : tune[n + '|' + m]?.t ?? tune[n]?.t ?? 1; };
function describe(row, k, e, ix) {
  const s = SPORTS[k], spec = s.markets[row.mk], log = findLog(ix, row.pid, row.player, e) || [];
  const games = [];
  for (const g of log) { if (g.t >= e.t) continue; const v = statValue(spec, g.s, ix.known); if (v != null) games.push({ ...g, v }); }
  games.sort((x, y) => (x.t < y.t ? 1 : -1));
  const vals = games.map((g) => g.v), scaled = k.startsWith('basketball') && !spec.count && !spec.play ? toMinutes(games) : null, m = hitModel(vals, row.line, row.fair?.p, scaled, spec.play || spec.field ? PRIOR_FIRST : undefined);
  const role = roleOf(k, e, row.pid, row.player), mins = games.map((g) => g.s.minutes).filter((x) => x > 0), mean5 = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const team = [...games, ...log].find((g) => g.team === e.h || g.team === e.a)?.team ?? null;
  const home = team == null ? null : team === e.h, opp = team == null ? null : home ? e.a : e.h;
  const rk = opp && ix.ranks[row.mk]?.by[opp];
  const split = (h) => { const x = games.filter((g) => g.home === h && g.v !== row.line); return [x.filter((g) => g.v > row.line).length, x.length]; };
  let inj = injuries[k]?.[row.pid] || injuries[k]?.[norm(row.player) + '|' + norm(team)];
  if (role?.[0] === 'inactive' && role[1]) inj = ['Out', 'not in the lineup'];
  // Teammates who are out, with this player's record in games they missed.
  const gone = team ? teamOut(k, e, team, ix).filter((x) => x.id !== row.pid).slice(0, 2).map((x) => {
    const w = games.filter((g) => g.team === team && !x.ids.has(g.id)), y = games.filter((g) => g.team === team && x.ids.has(g.id));
    return [x.nm, w.filter((g) => g.v > row.line).length, w.filter((g) => g.v !== row.line).length, w.length ? r3(mean5(w.map((g) => g.v))) : null, y.length ? r3(mean5(y.map((g) => g.v))) : null];
  }) : [];
  noteMates(row, k, e, ix, team, games);
  const ab = awayFor(k, e, team, ix), ms = ab?.all.length ? missingShare(ab, spec, ix.known) : null;
  const l10 = vals.slice(0, 10), mean = l10.reduce((a, b) => a + b, 0) / (l10.length || 1);
  // With a main teammate out, past games describe a different role, so only half the edge counts.
  const lean = tuneFor(k, row.mk, row.fe || row.alt) * (gone.length ? 0.5 : 1), q = m?.adj == null ? null : row.fair.p + lean * (m.adj - row.fair.p);
  return {
    i: `${k}:${e.id}:${row.pk}:${row.mk}${row.alt ? '~' + row.line : ''}`, ...(row.fe ? { fe: 1 } : {}), ...(row.alt ? { alt: 1 } : {}), ...(row.lv ? { lv: 1 } : {}), ...(row.np ? { np: 1 } : {}), k, e: `${k}:${e.id}`, p: row.player, pid: row.pid, tm: team, m: row.mk, l: row.line,
    f: r3(row.fair?.p), nb: row.fair?.n || 0, bk: row.bk, ol: row.others, ...(row.side?.length ? { xa: row.side } : {}),
    q: r3(q), q0: r3(m?.adj), ...(role ? { lu: role } : {}), ...(gone.length ? { to: gone } : {}), ...(ms != null ? { ms: r3(ms) } : {}), ...(mins.length >= 8 ? { mn: [r3(mean5(mins.slice(0, 5))), r3(mean5(mins))] } : {}), n: vals.length, sn: m ? [m.over, m.under, m.push] : null, st: streak(vals, row.line),
    sd: l10.length > 4 ? r3(Math.sqrt(l10.reduce((a, b) => a + (b - mean) ** 2, 0) / l10.length)) : null, av: l10.length ? r3(mean) : null,
    g: games.slice(0, 15).map((g) => [etDate(g.t).slice(5), g.opp, g.v, g.home == null ? null : g.home ? 1 : 0]),
    ...(k === 'basketball_nba' && !row.alt && !row.fe && vals.length > 15 ? { vs: vals.slice(0, 82) } : {}), // every result this season, so the Live tab can work out a hit rate at any line
    sp: home == null ? null : { h: split(true), a: split(false) }, hm: home,
    op: rk ? { r: rk[0], of: ix.ranks[row.mk].of, v: r3(rk[1]), avg: r3(ix.ranks[row.mk].avg) } : null,
    inj: inj && !/^(available|active)$/i.test(inj[0]) ? inj : null, at: iso(state.odds[k]),
  };
}

function buildBoards(active) {
  const dates = new Set([-4, -3, -2, -1, 0, 1].map((n) => addDays(today, n)));
  for (const d of dates) { const b = loadBoard(d); b.props = b.props.filter((p) => !notPlayer(p.p)); }
  for (const k of active) {
    const ix = buildIndex(events(k), SPORTS[k]);
    for (const d of dates) { const ks = Object.entries(boards[d].ev).filter(([, e]) => e.k === k && !e.st && Date.parse(e.t) > NOW), seen = (id) => Math.max(0, ...boards[d].props.filter((p) => p.e === id).map((p) => Date.parse(p.at) || 0)); // a second copy the feed has since taken down
      for (const id of dropTwins(ks.map(([id, e]) => ({ id, home_team: e.h, away_team: e.a, commence_time: e.t, bookmakers: { length: seen(id) } })), k === 'baseball_mlb' ? 1.5 : 8).gone) (twins[k] ||= []).push(id.slice(k.length + 1)); }
    for (const id of twins[k] || []) for (const d of dates) { const key = `${k}:${id}`, b = boards[d]; if (!b.ev[key] || b.ev[key].st) continue; delete b.ev[key]; b.props = b.props.filter((p) => p.e !== key); b.lines = (b.lines || []).filter((x) => x.e !== key); }
    for (const [id, rows] of fresh[k] || []) {
      const e = ix.byId.get(id) || loadDb(k).ev[id], date = etDate(e.t), key = `${k}:${id}`;
      for (const d of dates) if (d !== date && boards[d].ev[key]) { delete boards[d].ev[key]; boards[d].props = boards[d].props.filter((p) => p.e !== key); } // game moved
      const b = loadBoard(date), now = rows.map((r) => describe(r, k, e, ix)).filter((p) => !p.alt || p.sn?.[0]), ids = new Set(now.map((p) => p.i)), was = new Map(b.props.filter((p) => p.nt).map((p) => [p.i, p.nt])), before = new Map(b.props.filter((p) => p.e === key).map((p) => [p.i, p]));
      for (const p of now) if (!p.alt && !p.fe && !p.lv && !late[key]) { const sl = slowSince(k, p, before.get(p.i)); if (sl) p.sl = sl; }
      for (const p of now) if (was.has(p.i)) p.nt = was.get(p.i);
      for (const p of now) { const o = before.get(p.i); if (o?.op1) p.op1 = o.op1; else if (!p.lv && !p.alt && !p.fe && !late[key]) { const bk = DEFAULT_BOOKS.find((x) => p.bk[x]?.[0] != null && p.bk[x]?.[1] != null); if (bk) p.op1 = [p.l, ...p.bk[bk], bk]; } if (o?.fo) p.fo = o.fo; else if (!p.lv && !p.alt && !p.fe && !late[key] && p.f != null && p.nb >= 4) p.fo = [p.l, p.f]; } // where it opened, to show line movement
      const old = b.props.filter((p) => !late[key] && p.e === key && !ids.has(p.i)).map((p) => ({ ...p, off: 1 })); // line taken down
      b.ev[key] = { k, h: e.h, a: e.a, t: e.t, hb: ix.abbr[e.h], ab: ix.abbr[e.a], ...(b.ev[key]?.f1 ? { f1: b.ev[key].f1, seen: b.ev[key].seen, fv: b.ev[key].fv } : {}), ...(late[key] ? { late: late[key], mix: 1 } : {}) };
      { const aw = Object.fromEntries([e.h, e.a].map((t) => [t, (awayFor(k, e, t, ix)?.out || []).filter((x) => x.min >= 8).slice(0, 6).map((x) => [x.nm, Math.round(x.min)])]).filter(([, x]) => x.length)); if (Object.keys(aw).length) b.ev[key].aw = aw; }
      if (lagging[key]?.length) b.ev[key].lag = lagging[key]; b.props = b.props.filter((p) => p.e !== key).concat(now, old);
    }
    for (const [id, rows] of freshL[k] || []) {
      const e = ix.byId.get(id) || loadDb(k).ev[id], date = etDate(e.t), key = `${k}:${id}`, b = loadBoard(date);
      b.ev[key] ||= { k, h: e.h, a: e.a, t: e.t, hb: ix.abbr[e.h], ab: ix.abbr[e.a] };
      const before = new Map((b.lines || []).filter((x) => x.e === key).map((x) => [x.i, x]));
      b.lines = (b.lines || []).filter((x) => x.e !== key).concat(rows.map((x) => {
        const y = { i: `gl:${key}:${x.m}:${x.l}`, e: key, ...x, at: iso(NOW) }, o = before.get(y.i), two = Object.values(y.bk).every((z) => z.length < 3);
        const sl = two ? slowSince(k, y, o) : null; if (sl) y.sl = sl; return y; }));
      if (lagging[key]?.length) b.ev[key].lag = lagging[key];
    }
    // Refresh history on props that are waiting for tip, and grade finished ones.
    for (const d of dates) for (const [key, be] of Object.entries(boards[d].ev)) {
      if (be.k !== k) continue;
      const e = ix.byId.get(key.slice(k.length + 1));
      if (!e) continue;
      be.h = e.h; be.a = e.a; be.hb ||= ix.abbr[e.h]; be.ab ||= ix.abbr[e.a];
      if (e.x && !e.p) { be.st = 'x'; continue; }
      // A game added after kickoff has no first TD market left, so list its players with history and no odds.
      if (be.late && SPORTS[k].markets.player_1st_td && !boards[d].props.some((p) => p.e === key && p.m === 'player_1st_td'))
        for (const p of boards[d].props.filter((p) => p.e === key && p.m === 'player_anytime_td' && !p.alt))
          boards[d].props.push(describe({ pk: p.i.split(':').slice(2, -1).join(':'), player: p.p, pid: p.pid, mk: 'player_1st_td', line: 0.5, bk: {}, others: [], fair: null, lv: 1, np: 1 }, k, e, ix));
      // First-scorer history that arrived after the game started: fill in the past games, leave prices and estimates alone.
      for (const p of boards[d].props) if (p.e === key && !p.n && p.res == null && SPORTS[k].markets[p.m]?.play && Date.parse(e.t) <= NOW) {
        const x = describe({ pk: '', player: p.p, pid: p.pid, mk: p.m, line: p.l, bk: {}, others: [], fair: null }, k, e, ix);
        for (const q of ['tm', 'n', 'sn', 'st', 'sd', 'av', 'g', 'sp', 'hm', 'op']) p[q] = x[q];
      }
      const mine = boards[d].props.filter((p) => p.e === key);
      if (be.f1) for (const p of mine) if (p.m === 'player_1st_td' && p.res == null) {
        if (p.pid === be.f1[0] || norm(p.p) === norm(be.f1[1])) p.res = 1; else if (be.seen?.includes(p.pid)) p.res = 0;
      }
      if (e.p) {
        be.st = 'f';
        for (const p of mine) {
          if (p.res != null || (SPORTS[k].markets[p.m]?.play && !e.o && !e.ox && PLAYS.includes(k))) continue; // still waiting on play-by-play
          const g = (findLog(ix, p.pid, p.p, { h: be.h, a: be.a }) || []).find((x) => x.id === e.id);
          const v = g ? statValue(SPORTS[k].markets[p.m], g.s, ix.known) : null;
          const spec = SPORTS[k].markets[p.m];
          if (v == null && g && (spec.play || !spec.need)) continue; // played, but the feed has no such stat: leave it ungraded
          p.res = v == null ? 'dnp' : v;
        }
      } else if (!fresh[k]?.has(e.id) && Date.parse(e.t) > NOW && mine.length) {
        boards[d].props = boards[d].props.filter((p) => p.e !== key).concat(mine.map((p) => ({ ...p, ...describe({ pk: p.i.split(':').slice(2, -1).join(':'), player: p.p, pid: p.pid, mk: p.m, line: p.l, bk: p.bk, others: p.ol, fe: p.fe, alt: p.alt, fair: p.f == null ? null : { p: p.f, n: p.nb } }, k, e, ix), at: p.at, i: p.i, ...(p.nt ? { nt: p.nt } : {}) })));
      }
    }
  }
  return dates;
}

const isYes = (p) => !!SPORTS[p.k].markets[p.m]?.thr;
const upcoming = (b) => b.props.filter((p) => !p.off && !p.lv && Date.parse(b.ev[p.e]?.t) - NOW > 10 * 6e4 && NOW - Date.parse(p.at) < 3.5 * H);
/** Lock in the day's needles (11am ET weekends, 4:30pm weekdays) so the record can't change after the fact. */
function lockNeedles() {
  const b = boards[today], dow = new Date(today + 'T12:00:00Z').getUTCDay();
  if (b.nd || etClock < (dow % 6 === 0 ? 11 : 16.5)) return;
  const x = needles(upcoming(b), { books: DEFAULT_BOOKS, skip: isYes }); if (!x.length && etClock < 19) return; // keep looking until 7pm
  b.nd = x.map(({ v, shots, sharp }) => ({ i: v.p.i, s: v.side, l: v.p.l, price: v.best, bk: v.book, w: v.l10[0], n: v.l10[1], sw: v.season[0], sn: v.season[1], ...(shots ? { shots } : {}), ...(sharp ? { sharp: 1 } : {}) }));
  console.log(`Needles: ${b.nd.length}`);
}
/** One boost pick per book per day, locked at the same time as the needles, so the top grades keep a real record. */
function lockBoosts() {
  const b = boards[today], dow = new Date(today + 'T12:00:00Z').getUTCDay(); if (b.bo || etClock < (dow % 6 === 0 ? 11 : 16.5)) return;
  const x = DEFAULT_BOOKS.map((book) => bestBoost({ ...b, lines: [] }, { book, pct: 30, lo: 2, hi: 6, sig, now: NOW })).filter((w) => w?.ev > 0); if (!x.length && etClock < 19) return;
  b.bo = x.map((w) => { const g = w.legs[0]; return { i: g.id, s: g.s, l: g.l, price: g.price, bk: w.bk, pct: 30, g: boostGrade(w)[0] }; });
}
/** The day's big swing and its boosted twin, fixed once so the record can't be rewritten later. */
function lockSwing() {
  const b = boards[today], dow = new Date(today + 'T12:00:00Z').getUTCDay(); if (etClock < (dow % 6 === 0 ? 11 : 16.5)) return;
  for (const [k, fn] of [['sw', bigSwing], ['du', boostPair]]) { if (b[k]) continue; const w = fn({ ...b, lines: [] }, { books: DEFAULT_BOOKS, sig, now: NOW }); if (w) b[k] = { at: new Date(NOW).toISOString(), bk: w.bk, d: w.d, pay: w.pay, chance: Math.round(w.chance * 1e4) / 1e4, ev: Math.round(w.ev * 1e4) / 1e4, legs: w.legs.map((x) => ({ i: x.id, e: x.e, k: x.k, m: x.m, who: x.p.p, s: x.s, l: x.l, price: x.price })) }; }
}
const gradePair = (b, w) => { const r = w ? pairResult(b, w) : 0; return r ? [1, +(r > 0), Math.round(1e4 / w.pay) / 1e4, r > 0 ? Math.round((w.pay - 1) * 1e3) / 1e3 : -1] : null; };
const gradeOnes = (xs) => { const t = [0, 0, 0, 0]; for (const x of xs) { if (typeof x.p.res !== 'number') continue; const o = dec(x.price), w = x.p.res > x.p.l === !x.s; if (x.p.res === x.p.l) continue; [1, +w, 1 / o, w ? o - 1 : -1].forEach((v, i) => (t[i] = Math.round((t[i] + v) * 1e3) / 1e3)); } return t[0] ? t : null; };
function gradeBoosts(b, out) {
  for (const x of b.bo || []) { const res = b.props.find((p) => p.i === x.i)?.res; if (typeof res !== 'number' || res === x.l) continue; const d = boosted(dec(x.price), x.pct), u = res > x.l === !x.s ? d - 1 : -1, t = ((out.grade ??= {})[x.g + ' with a 30% boost'] ??= [0, 0, 0, 0, 0]); [1, +(u > 0), 1 / d, u, u * u].forEach((y, i) => (t[i] = Math.round((t[i] + y) * 1e3) / 1e3)); }
}
/** Best prices picks split by whether the line itself was better, and whether the stats agreed. */
function gradeGaps(b, out) {
  for (const x of b.pk || []) { if (x.held || !('gap' in x || 'net' in x || x.id.startsWith('gl:')) || !(x.at >= '2026-12-30T07') || !['win', 'loss'].includes(x.r)) continue;
    const d = dec(x.price), u = x.r === 'win' ? d - 1 : -1, put = (k) => { const t = ((out.gap ??= {})[k] ??= [0, 0, 0, 0, 0]); [1, +(u > 0), 1 / d, u, u * u].forEach((y, i) => (t[i] = Math.round((t[i] + y) * 1e3) / 1e3)); };
    put(x.gap > 0 ? 'Better line' : 'Same line, better odds'); if (x.gap > 0 && x.net >= 3) put('Better line and strong stats'); if (!(x.gap > 0) && x.net >= 3) put('Better odds and strong stats'); }
}
/** Longshot records: needles at their locked price, and big plays by spot in each sport (top 2, then 3 to 10) at the last price. */
function gradeLong(b) {
  const o = { nd: [0, 0, 0, 0] }, add = (k, res, l, s, price) => { if (typeof res !== 'number' || res === l) return; const x = (o[k] ||= [0, 0, 0, 0]), w = res > l === !s; x[0]++; x[1] += w ? 1 : 0; x[2] += 1 / decimal(price); x[3] += w ? decimal(price) - 1 : -1; };
  for (const x of b.nd || []) add('nd', b.props.find((p) => p.i === x.i)?.res, x.l, x.s, x.price);
  const ps = b.props.filter((p) => b.ev[p.e]?.late !== 'live');
  for (const n of [10, 5]) for (const x of bigList(ps, { books: DEFAULT_BOOKS, n, skip: isYes })) if (x.spot <= 10) add((x.spot <= 2 ? 't' : 'r') + n, x.v.p.res, x.v.p.l, x.v.side, x.v.best);
  return o;
}
function gradeBig(b) {
  const res = new Map(b.props.map((p) => [p.i, p.res])), out = {};
  for (const k of ['single', 'parlay']) { const g = b.big?.[k] && gradePlay(b.big[k], (i) => res.get(i)); if (g && g.r !== 'push') out[k] = [1, g.r === 'win' ? 1 : 0, b.big[k].lo, g.profit]; }
  return out;
}

/** From 9pm, note tomorrow's price on every prop the board leans on, to learn whether betting early beats waiting. */
function nightSnapshot() {
  if (etClock < 21) return;
  for (const p of boards[addDays(today, 1)].props) {
    if (p.nt || p.off || p.fe || p.alt || p.lv || p.q == null || p.f == null || Math.abs(p.q - p.f) < 0.02 || NOW - Date.parse(p.at) > 3.5 * H) continue;
    const v = view(p, { books: DEFAULT_BOOKS });
    if (v.best != null) p.nt = [p.l, v.side, v.best];
  }
}
/** Night price against the last price before the game, by sport: [props, better early, worse early, total gain where the line held, how many held]. */
function gradeEarly(b) {
  const out = {};
  for (const p of b.props) {
    if (!p.nt || p.off || p.lv || !(Date.parse(b.ev[p.e]?.t) <= NOW)) continue;
    const [l, side, price] = p.nt, x = (out[SPORTS[p.k].name] ||= [0, 0, 0, 0, 0]);
    const last = Math.max(0, ...DEFAULT_BOOKS.map((k) => p.bk[k]?.[side]).filter((y) => y != null).map(decimal));
    if (p.l !== l) { x[0]++; if (p.l > l === !side) x[1]++; else x[2]++; continue; } // over 24.5 is better to hold than over 25.5
    if (!last) continue;
    const gain = decimal(price) / last - 1;
    x[0]++; x[3] += gain; x[4]++; if (gain > 0.005) x[1]++; else if (gain < -0.005) x[2]++;
  }
  return out;
}

/** How the edges have done, by size. Uses the last price seen before the game. */
/** Write down every top play the first time it shows, then grade it against the closing price and the result. */
function logPlays(dates) {
  for (const d of dates) {
    const b = boards[d]; b.pk ||= [];
    if (d >= today) { const have = new Set(b.pk.map((x) => x.id.replace(/:[-\d.]+$/, '') + x.s));
      for (const x of topPlays(b, { books: DEFAULT_BOOKS, sig, now: NOW, shadow: true })) if (NOW - Date.parse(x.at) < H && !have.has(x.id.replace(/:[-\d.]+$/, '') + x.s))
        b.pk.push({ id: x.id, e: x.e, k: x.k, m: x.m, s: x.s, l: x.l, bk: x.bk, price: x.price, fair: r3(x.fair), ev: r3(x.ev), kind: x.kind, agree: x.agree, ...(lineGap(x) ? { gap: Math.round(lineGap(x) * 10) / 10 } : {}), ...(x.p ? { net: score(b, view(x.p, { books: DEFAULT_BOOKS, side: x.s }), sig.steps)?.net ?? null } : {}), ...(x.held ? { held: 1 } : {}), at: iso(NOW) }); }
    for (const x of b.pk) {
      const e = b.ev[x.e]; if (!e || !(Date.parse(e.t) <= NOW)) continue;
      if (x.clv === undefined) { const c = closing(b, x, sig.steps); x.clv = c == null ? null : r3(c); }
      if (x.r) continue; if (e.st === 'x') { x.r = 'void'; continue; }
      if (x.id.startsWith('gl:')) { if (e.sc) x.r = gradeLine(x.m, x.l, x.s, e.sc); continue; }
      const res = b.props.find((p) => p.i === x.id)?.res; if (res != null) x.r = res === 'dnp' ? 'void' : res === x.l ? 'push' : res > x.l === !x.s ? 'win' : 'loss';
    }
  }
}

/**
 * Live record: during NBA, NFL and NHL games, note what Best live chances is showing, using the same rules as the app and
 * ESPN's public box scores. Each player, stat and side counts once, the first time it shows. Graded once stats are final.
 */
async function logLive(dates) {
  const base = `${process.env.ESPN_BASE || 'https://site.api.espn.com'}/apis/site/v2/sports/`, grab = async (u) => { const r = await fetch(base + u, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`ESPN ${r.status}`); return r.json(); };
  for (const d of dates) {
    if (d > today || d < addDays(today, -4)) continue; const b = boards[d]; b.lc ||= [];
    const on = Object.entries(b.ev).filter(([, e]) => LIVE[e.k] && !/ncaa/.test(e.k) && !e.st && NOW > Date.parse(e.t) && NOW - Date.parse(e.t) < 5 * H), games = {}, box = {};
    for (const k of new Set(on.map(([, e]) => e.k))) {
      for (const x of (await grab(`${LIVE[k].path}/scoreboard?limit=200&dates=${d.replace(/-/g, '')}${LIVE[k].q || ''}`)).events || []) { const g = { ...gameState(k, x.competitions[0], x.status), id: x.id }, m = on.find(([, e]) => e.k === k && sameGame(g, e)); if (m && g.state === 'in') games[m[0]] = g; }
    }
    await Promise.all(Object.entries(games).map(async ([id, g]) => { try { box[id] = readSummary(b.ev[id].k, await grab(`${LIVE[b.ev[id].k].path}/summary?event=${g.id}`)); } catch (e) { console.error('live record', id, e.message); } }));
    const all = b.props.filter((p) => box[p.e]), now = (p, l = p.l) => nowOf(p, l, games[p.e], box[p.e], () => all);
    const vs = all.filter((p) => { const s = LIVE[p.k].m[p.m]; return s?.[1] && !p.alt && !p.np && !p.lv && !p.off && p.tm && (!toScore(p.k, p.m) || p.l === 0.5); }).map((p) => view(p, { books: DEFAULT_BOOKS, ...(toScore(p.k, p.m) ? { side: 0 } : {}) })).filter((v) => bestRule(v) && !(v.side && p0(v))).sort((x, y) => y.edge - x.edge);
    let rank = 0, add = 0;
    for (const x of bestLive(vs, now)) { rank++; const { v, n } = x; if (b.lc.some((y) => y.i === v.p.i && y.s === v.side)) continue; const c = x.odds != null ? n.c : now(v.p, x.line).c; add++;
      b.lc.push({ i: v.p.i, e: v.p.e, k: v.p.k, s: v.side, l: x.odds != null ? v.p.l : x.line, ...(x.odds != null ? { odds: x.odds } : { q: price(v.side ? c.under : c.over, c.push, -110).need }), c: r3(v.side ? c.under : c.over), had: n.cur, left: r3(n.g.left), rank, at: iso(NOW) }); }
    for (const x of b.lc) { if (x.r) continue; if (b.ev[x.e]?.st === 'x') { x.r = 'void'; continue; } const res = b.props.find((p) => p.i === x.i)?.res; if (res != null) x.r = res === 'dnp' ? 'void' : res === x.l ? 'push' : res > x.l === !x.s ? 'win' : 'loss'; }
    if (on.length || add) console.log(`Live record ${d}: ${Object.keys(games).length} games on, ${rank} chances now, ${add} new, ${b.lc.length} in all`);
  }
}
const p0 = (v) => v.p.to && v.p.k.startsWith('basketball'); // no basketball unders when a main teammate is out

/** Write down each strong play the first time it shows on game day, at that price, then grade it. */
function logStrong() {
  const b = boards[today]; b.sp ||= [];
  for (const { v, net } of strongList(b, upcoming(b).filter((p) => NOW - Date.parse(p.at) < H), { books: DEFAULT_BOOKS, steps: sig.steps, skip: isYes })) {
    const p = v.p; if (b.sp.some((x) => x.e === p.e)) continue; // one a game, the first to show
    b.sp.push({ i: p.i, e: p.e, who: p.p, s: v.side, l: p.l, price: v.best, bk: v.book, net });
  }
}
/** The same for every bet scoring +3 or better, one per player and two per game. */
function logBest() {
  const b = boards[today]; b.bp ||= []; let n = 0;
  for (const { v, net, strong } of bestList(b, upcoming(b).filter((p) => NOW - Date.parse(p.at) < H), { books: DEFAULT_BOOKS, steps: sig.steps, skip: isYes })) {
    const p = v.p; const top = n++ < 8 || strong, had = b.bp.find((x) => x.e === p.e && x.who === p.p), same = b.bp.filter((x) => x.e === p.e && !x.out); if (had) { if (top) had.top = 1; continue; } if (same.length >= 2) continue;
    b.bp.push({ i: p.i, e: p.e, who: p.p, s: v.side, l: p.l, price: v.best, bk: v.book, net, ...(top ? { top: 1 } : {}) });
  }
}
/** Take back any play the site showed today once news or the market turns against it, and say why. */
function pullPlays() {
  const b = boards[today], card = state.cards?.[today] || [];
  for (const c of card) if (!(b.bp || []).some((x) => x.i === c.i && x.s === c.s)) { const p = b.props.find((x) => x.i === c.i); if (p) (b.cp ||= []).some((x) => x.i === c.i) || b.cp.push({ i: c.i, e: p.e, who: p.p, s: c.s, l: c.l, price: c.price, top: 1, card: 1 }); }
  for (const x of [...(b.bp || []), ...(b.cp || [])]) {
    const e = b.ev[x.e], p = b.props.find((y) => y.i === x.i); if (x.out || !p || p.off || !e || e.st || Date.parse(e.t) <= NOW) continue;
    const v = view(p, { books: DEFAULT_BOOKS, side: x.s }), h = hold(b, v, x), s = h ? null : score(b, v, sig.steps);
    const why = h || (!x.card && s && s.net <= 0 ? ['Case fell apart', `Now ${s.good} for it and ${s.bad} against.`] : null); if (why) x.out = [...why, iso(NOW)];
  }
}
/** Tell his phone when a play from the top of the list is pulled. One message for the lot, four a day at most, 9am to midnight. */
async function sendPulls() {
  const b = boards[today], al = (state.alerts ||= {}); if (!TOPIC || etClock < 9) return;
  const pk = new Set((b.pk || []).map((x) => x.id.replace(/~.*$/, '') + x.s)), xs = [...(b.bp || []), ...(b.cp || [])].filter((x) => x.out && (x.card || pk.has(x.i + x.s)) && // only picks he could have seen on the first screen or his phone
    !x.told && (!x.bk || DEFAULT_BOOKS.includes(x.bk)) && Date.parse(b.ev[x.e]?.t) > NOW); if (!xs.length) return;
  if (al.pd !== today) { al.pd = today; al.pn = 0; } if (al.pn >= 4) return;
  const text = xs.slice(0, 6).map((x) => { const p = b.props.find((y) => y.i === x.i), m = SPORTS[p.k].markets[p.m]; return `${x.who}, ${m.thr === x.l + 0.5 ? (x.s ? 'no ' : '') + m.label : `${x.s ? 'under' : 'over'} ${x.l} ${m.label}`}\n${x.out[0]}. ${x.out[1]}`; }).concat(xs.length > 6 ? [`And ${xs.length - 6} more on the site.`] : []).join('\n\n');
  if (await post(xs.length === 1 ? 'Pick pulled' : `${xs.length} picks pulled`, text)) { al.pn++; for (const x of xs) x.told = 1; console.log(`Pulled picks sent: ${xs.length}`); } else notes.push('A pulled pick message did not go through.');
}
/** Keep every pick from the other lists too, at the price it first showed, so all lists can be compared fairly. */
function logLists() {
  const b = boards[today], lg = (b.lg ||= {}), ps = upcoming(b).filter((p) => NOW - Date.parse(p.at) < H), vs = ps.filter((p) => !p.off && !p.lv).map((p) => view(p, { books: DEFAULT_BOOKS }));
  const now = { steady: pickSteady(vs), value: pickBest(vs, {}).slice(0, 8).filter(isStrong), hits: Object.values(Object.groupBy(ps, (p) => p.k)).flatMap((q) => hitList(q, { books: DEFAULT_BOOKS, odds: 'mid', per: 10, skip: isYes })) };
  for (const [n, L] of Object.entries(now)) { const a = (lg[n] ||= []); for (const v of L) { const p = v.p; if (v.best == null || a.some((x) => x.i === p.i && x.s === v.side)) continue; a.push({ i: p.i, e: p.e, s: v.side, l: p.l, price: v.best, bk: v.book }); } }
}
/** Closing price and result for every logged pick, then the scoreboard totals. */
function scoreboard(b) {
  const by = new Map(b.props.map((p) => [p.i, p])), id = (x) => x.i.replace(/~.*$/, '') + x.s, L = { best: b.bp, strong: b.sp, needles: b.nd, ...b.lg };
  for (const x of Object.values(L).flatMap((a) => a || [])) { const p = by.get(x.i), e = b.ev[x.e || p?.e]; if (!p || !e || !(Date.parse(e.t) <= NOW)) continue;
    if (x.clv === undefined) { const c = closing(b, { ...x, id: x.i, e: p.e, k: p.k, m: p.m }, sig.steps); x.clv = c == null ? null : r3(c); }
    if (!x.r) { if (e.st === 'x') x.r = 'void'; else if (p.res != null) x.r = p.res === 'dnp' ? 'void' : p.res === x.l ? 'push' : p.res > x.l === !x.s ? 'win' : 'loss'; } }
  const pk = (b.pk || []).filter((x) => !x.held), had = new Set(pk.map((x) => x.id.replace(/~.*$/, '') + x.s));
  return Object.fromEntries(Object.entries({ prices: pk, both: (b.bp || []).filter((x) => had.has(id(x))), ...L }).filter(([, a]) => a?.length).map(([n, a]) => [n, listTotals(a).map((x) => Math.round(x * 1e4) / 1e4)]));
}
function gradeStrong(b, list = b.sp) {
  const o = [0, 0, 0, 0]; for (const x of list || []) { const res = b.props.find((p) => p.i === x.i)?.res; if (typeof res !== 'number' || res === x.l) continue; const w = res > x.l === !x.s; o[0]++; o[1] += w ? 1 : 0; o[2] += 1 / decimal(x.price); o[3] += w ? decimal(x.price) - 1 : -1; } return o;
}

/** Top 10 per sport on the Hit rates list, for each odds setting, at the last prices before each game. */
function gradeHits(b) {
  const ps = b.props.filter((p) => b.ev[p.e]?.late !== 'live'), out = {}, skip = (p) => !!SPORTS[p.k].markets[p.m]?.thr;
  for (const odds of ['any', 'mid', 'plus']) for (const good of [false, true]) {
    const o = (out[odds + (good ? '+' : '')] = [0, 0, 0, 0]);
    for (const v of hitList(ps, { books: DEFAULT_BOOKS, odds, good, per: 10, skip })) { if (typeof v.p.res !== 'number' || v.p.res === v.p.l) continue; const w = v.p.res > v.p.l === !v.side; o[0]++; o[1] += w ? 1 : 0; o[2] += v.need; o[3] += w ? decimal(v.best) - 1 : -1; }
  }
  return out;
}

/** The game-line prices the board would have flagged, at the last price before each game. */
function gradeLines(b) {
  const out = [0, 0, 0, 0];
  for (const v of pickLines(b.lines || [], { books: DEFAULT_BOOKS })) {
    const sc = b.ev[v.x.e]?.sc; if (!sc) continue; const g = gradeLine(v.x.m, v.x.l, v.s, sc); if (g === 'push') continue;
    out[0]++; out[1] += g === 'win' ? 1 : 0; out[2] += v.fair; out[3] += g === 'win' ? decimal(v.best) - 1 : -1;
  }
  return out;
}

/* Final scores for every league, from ESPN's public scoreboards. Used for team form and to grade game lines. */
const SCORES = { basketball_nba: 'basketball/nba', football_nfl: 'football/nfl', hockey_nhl: 'hockey/nhl', baseball_mlb: 'baseball/mlb', basketball_wnba: 'basketball/wnba', football_ncaaf: 'football/college-football&groups=80', basketball_ncaab: 'basketball/mens-college-basketball&groups=50', soccer_epl: 'soccer/eng.1', soccer_uefa_champions_league: 'soccer/uefa.champions', soccer_la_liga: 'soccer/esp.1', soccer_serie_a: 'soccer/ita.1', soccer_bundesliga: 'soccer/ger.1', soccer_ligue_1: 'soccer/fra.1', soccer_mls: 'soccer/usa.1' };
async function teamForm(dates) {
  const file = f('db', 'scores.json.gz'), S = readJson(file, {}); let asked = 0, bad = 0;
  const base = `${process.env.ESPN_BASE || 'https://site.api.espn.com'}/apis/site/v2/sports/`;
  const pull = async (k, day) => { // one day at a time: ESPN turns down date ranges
    const [p, q = ''] = SCORES[k].split('&'), ymd = day.replace(/-/g, ''); asked++;
    const r = await fetch(`${base}${p}/scoreboard?limit=200&dates=${ymd}${q ? '&' + q : ''}`, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(r.status);
    for (const e of (await r.json()).events || []) {
      const c = e.competitions?.[0]; if (!c || !(c.status || e.status)?.type?.completed || e.season?.type === 1) continue;
      const t = (h) => c.competitors.find((x) => x.homeAway === h), h = t('home'), a = t('away'); if (!h?.team || !a?.team || h.score == null || a.score == null) continue;
      if (k.startsWith('soccer') && /AET|PEN/.test((c.status || e.status).type.name || '')) continue; // bets settle on 90 minutes
      for (const x of [h, a]) S[k].tm[x.team.id] = [x.team.displayName, x.team.location || '', x.team.name || x.team.shortDisplayName || '', x.team.abbreviation || ''];
      S[k].g[e.id] = [e.date, h.team.id, a.team.id, +h.score, +a.score];
    }
  };
  const ks = active0.filter((k) => SCORES[k]);
  for (const k of ks) {
    S[k] ||= { g: {}, tm: {} }; S[k].days ||= {}; const start = seasonStart(SPORTS[k]), days = [];
    for (let d = today; d >= start && days.length < 45; d = addDays(d, -1)) if (!S[k].days[d]) days.push(d); // newest first; older days fill in over the next few runs
    let i = 0, off = 0; await Promise.all([1, 2, 3, 4].map(async () => { while (i < days.length && off < 4) { const d = days[i++]; try { await pull(k, d); if (d < addDays(today, -1)) S[k].days[d] = 1; await sleep(60); } catch (e) { off++; bad++; if (off === 1) console.error('scores', k, d, e.message); } } }));
    for (const d in S[k].days) if (d < start) delete S[k].days[d];
    for (const id in S[k].g) if (S[k].g[id][0] < start) delete S[k].g[id];
    // find our teams in ESPN's list
    const T = Object.entries(S[k].tm), pro = /nba|nfl|nhl|mlb|wnba/.test(k), one = (xs) => (xs.length === 1 ? xs[0][0] : null), last = (s) => norm(s).split(' ').pop(), memo = {};
    const find = (nm) => (memo[nm] ??= one(T.filter(([, x]) => norm(x[0]) === norm(nm))) || (pro && one(T.filter(([, x]) => last(x[0]) === last(nm)))) || one(T.filter(([, x]) => norm(x[1]) === norm(nm))) || one(T.filter(([, x]) => norm(nm).startsWith(norm(x[1]) + ' ') && x[1])) || '');
    const by = {}; for (const [id, g] of Object.entries(S[k].g)) for (const x of [1, 2]) (by[g[x]] ||= []).push([id, g, x === 1]);
    for (const x of Object.values(by)) x.sort((p, q) => (p[1][0] < q[1][0] ? 1 : -1));
    const lost = new Set();
    for (const dt of dates) { const b = boards[dt]; for (const e of Object.values(b.ev)) { if (e.k !== k) continue; const h = find(e.h), a = find(e.a);
      if (!h) lost.add(e.h); if (!a) lost.add(e.a);
      if (h && a && !e.sc) { const g = (by[h] || []).find(([, g, home]) => home && g[2] === a && Math.abs(Date.parse(g[0]) - Date.parse(e.t)) < 20 * H); if (g) e.sc = [g[1][3], g[1][4]]; }
      if (dt >= today) { b.tf ||= {}; for (const [nm, id] of [[e.h, h], [e.a, a]]) if (id && !(NOW > Date.parse(e.t) && b.tf[k + '|' + nm])) b.tf[k + '|' + nm] = (by[id] || []).filter(([, g]) => Date.parse(g[0]) < Date.parse(e.t) - H).slice(0, 15).map(([, g, home]) => [etDate(g[0]).slice(5), S[k].tm[home ? g[2] : g[1]]?.[3] || '', home ? g[3] : g[4], home ? g[4] : g[3], home ? 1 : 0]); }
    } }
    console.log(`${SPORTS[k].name} scores: ${Object.keys(S[k].g).length} games, ${T.length} teams${lost.size ? ', not matched: ' + [...lost].slice(0, 12).join(', ') : ''}`);
  }
  save(file, S); console.log(`Scores: ${asked} ESPN requests, ${bad} failed`);
}

function gradeDay(b) {
  const out = { edge: {}, sport: {}, both: [0, 0, 0, 0], best: [0, 0, 0, 0], long: [0, 0, 0, 0], steady: [0, 0, 0, 0], tune: {} };
  const add = (o, k, win, fair, profit) => { const x = (o[k] ||= [0, 0, 0, 0]); x[0]++; x[1] += win; x[2] += fair; x[3] += profit; };
  // Raw edges against results, used to learn how far to trust each kind of prop.
  for (const p of b.props) {
    const raw = p.q0 ?? p.q;
    if (typeof p.res !== 'number' || raw == null || p.f == null || p.res === p.l || p.off || p.lv || b.ev[p.e]?.late === 'live') continue;
    const x = (out.tune[`${SPORTS[p.k].name}|${p.fe || p.alt ? 'long' : p.m}`] ||= [0, 0, 0]), edge = raw - p.f;
    x[0] += edge * edge; x[1] += edge * ((p.res > p.l ? 1 : 0) - p.f); x[2]++;
  }
  for (const p of b.props) {
    if (p.lv || b.ev[p.e]?.late === 'live') continue; // prices taken mid-game can't be judged fairly
    if (typeof p.res !== 'number' || p.q == null || p.f == null || p.res === p.l || p.off || p.fe || p.alt) continue;
    const over = p.q >= p.f, edge = Math.abs(p.q - p.f), fair = over ? p.f : 1 - p.f;
    const best = Math.max(...DEFAULT_BOOKS.map((x) => p.bk[x]?.[over ? 0 : 1]).filter((x) => x != null).map(decimal), 0);
    if (!best) continue;
    const win = p.res > p.l === over ? 1 : 0, profit = win ? best - 1 : -1;
    const bucket = edge < 0.03 ? '0-3' : edge < 0.05 ? '3-5' : edge < 0.08 ? '5-8' : '8+';
    add(out.edge, bucket, win, fair, profit);
    if (edge >= 0.03) add(out.sport, SPORTS[p.k].name, win, fair, profit);
    if (edge >= 0.03 && fair * best > 1) { out.both[0]++; out.both[1] += win; out.both[2] += fair; out.both[3] += profit; }
  }
  // The five picks the Best bets screen would have shown, using the last prices before each game.
  const all = b.props.filter((p) => !p.off && !p.lv && b.ev[p.e]?.late !== 'live').map((p) => view(p, { books: DEFAULT_BOOKS }));
  for (const [name, picks] of [['best', pickBest(all, {}).slice(0, 5)], ['long', pickLong(all).slice(0, 10)], ['steady', pickSteady(all).slice(0, 5)]]) for (const v of picks) {
    if (typeof v.p.res !== 'number' || v.p.res === v.p.l) continue;
    const win = v.p.res > v.p.l === !v.side ? 1 : 0;
    const o = out[name]; o[0]++; o[1] += win; o[2] += v.fair; o[3] += win ? decimal(v.best) - 1 : -1;
  }
  return out;
}

/**
 * One phone message a day through the free ntfy app, only if a topic has been set up. Up to three picks that are worth
 * betting and one longshot, ranked by expected return, plus how the last card did. No strong picks means no message.
 * Football posts early, so its picks go out at 9pm the night before. Other days wait for lines and lineups:
 * weekends from 11am ET, weekdays from 4:30pm.
 */
const TOPIC = (process.env.NTFY_TOPIC || '').trim();
async function post(title, message) { try { const r = await fetch(process.env.NTFY_BASE || 'https://ntfy.sh', { method: 'POST', body: JSON.stringify({ topic: TOPIC, title, message, click: SITE }), signal: AbortSignal.timeout(15000) }); return r.ok; } catch { return false; } }
function cardPicks(b) {
  const live = b.props.filter((p) => !p.off && !p.lv && !p.to && Date.parse(b.ev[p.e]?.t) - NOW > 10 * 6e4 && NOW - Date.parse(p.at) < 3.5 * H).map((p) => view(p, { books: DEFAULT_BOOKS })).filter((v) => !hold(b, v));
  const best = pickBest(live, {}).filter(isStrong).sort((x, y) => y.ev - x.ev).slice(0, 3);
  for (const v of pickSteady(live)) if (best.length < 3 && !best.some((x) => x.p.p === v.p.p)) best.push(v); // fill up with steady bets
  return { best, needle: (b.nd || needles(upcoming(b), { books: DEFAULT_BOOKS, skip: isYes }).map(({ v }) => ({ i: v.p.i, s: v.side, l: v.p.l, price: v.best, bk: v.book }))).find((x) => Date.parse(b.ev[b.props.find((p) => p.i === x.i)?.e]?.t) > NOW) };
}
function gradeCard(d) {
  const b = boards[d] || readJson(f('boards', d + '.json'), { props: [] }), out = [0, 0, 0, 0];
  for (const c of state.cards?.[d] || []) {
    const r = b.props.find((p) => p.i === c.i)?.res;
    if (typeof r !== 'number' || r === c.l) continue;
    const win = r > c.l === !c.s;
    out[0]++; out[1] += win ? 1 : 0; out[2] += c.f; out[3] += win ? decimal(c.price) - 1 : -1;
  }
  return out;
}
const cardDone = (d) => { const b = boards[d] || readJson(f('boards', d + '.json'), { props: [] }); return state.cards[d].every((c) => b.props.find((p) => p.i === c.i)?.res != null); };
/** Say so once when a list, grade or formula is proven or failing: a note on Best bets for three days, and one phone message a day at most. */
/** The pattern lab. Judges its rules on every update and searches for new ones once a week, early on Monday. No Claude and no odds requests. */
function runLab(report) {
  const L = (state.lab ||= { rules: [] }), was = new Map(L.rules.map((r) => [labKey(r.t), r.st])); judgeRules(L.rules, report, today);
  for (const r of L.rules) if (r.st !== was.get(labKey(r.t))) { const [n, w, , p] = r.n, won = r.st === 'won'; if (won || r.st === 'out') (state.said ||= {})['lab|' + labKey(r.t) + r.st + today] = { d: today, w: won ? 1 : -1, t: won ? 'A new pattern passed its test' : 'A pattern was dropped', x: `${r.t.join(', ')}. ${w}-${n - w}, ${p > 0 ? '+' : ''}${p.toFixed(1)}u on new games.`, ...(won ? {} : { sent: 1 }) }; }
  L.rules = L.rules.filter((r) => r.st !== 'out' || r.on >= addDays(today, -30)).slice(-40);
  const wk = addDays(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7)); if (L.wk === wk || etClock < 6 || today < '2027-01-04') return; L.wk = wk; // the first search waits until the site has saved nine days of its own
  const t0 = Date.now(), all = fs.readdirSync(f('boards')).map((x) => x.slice(0, 10)).filter((d) => d < today).sort().flatMap((d) => factBets(boards[d] || readJson(f('boards', d + '.json'), { props: [] }), d, sig.steps, /./)), add = newRules(all, L.rules, today);
  L.rules.push(...add); L.last = { d: today, n: all.length, add: add.length }; console.log(`Pattern lab: ${all.length} bets searched in ${Math.round((Date.now() - t0) / 1e3)}s, ${add.length} new rules, ${L.rules.filter((r) => r.st !== 'out').length} running`);
}
/** What each pattern would have done on every saved day, including the days it was found on. The page shows it day by day; records count only from each start date. */
/** Wind forecast for outdoor NFL games, from Open-Meteo (free for personal use, no key). Kept in state, so a started game keeps the last forecast from before kickoff. */
const FIELD = { Ravens: [39.278, -76.623], Bills: [42.774, -78.787], Panthers: [35.226, -80.853], Bears: [41.862, -87.617], Bengals: [39.095, -84.516], Browns: [41.506, -81.7], Broncos: [39.744, -105.02], Packers: [44.501, -88.062], Jaguars: [30.324, -81.638], Chiefs: [39.049, -94.484], Dolphins: [25.958, -80.239], Patriots: [42.091, -71.264], Giants: [40.813, -74.074], Jets: [40.813, -74.074], Eagles: [39.901, -75.168], Steelers: [40.447, -80.016], '49ers': [37.403, -121.97], Seahawks: [47.595, -122.332], Buccaneers: [27.976, -82.503], Titans: [36.166, -86.771], Commanders: [38.908, -76.864] };
async function weather() {
  const W = (state.wx ||= {}); for (const k in W) if (NOW - Date.parse(W[k].t) > 8 * 24 * H) delete W[k];
  for (const b of Object.values(boards)) for (const [key, e] of Object.entries(b.ev)) { if (e.k !== 'football_nfl') continue; const at = FIELD[e.h.split(' ').pop()], t = Date.parse(e.t), old = W[key]; if (!at) continue;
    if (t > NOW && t - NOW < 6 * 24 * H && !(old && old.t === e.t && NOW - Date.parse(old.at) < (t - NOW < 4 * H ? 1 : 3) * H)) { const r = await fetch(`${process.env.WX_BASE || 'https://api.open-meteo.com'}/v1/forecast?latitude=${at[0]}&longitude=${at[1]}&hourly=wind_speed_10m,temperature_2m&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=UTC&forecast_days=8`, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(r.status);
      const j = (await r.json()).hourly, i = j.time.findIndex((x) => Date.parse(x + 'Z') > t - H), avg = (a) => { const v = a.slice(i, i + 4).filter((x) => x != null); return v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : null; }; if (i >= 0) W[key] = { w: avg(j.wind_speed_10m), f: avg(j.temperature_2m), t: e.t, at: iso(NOW) }; }
    if (W[key]?.w != null) e.wx = { w: W[key].w, f: W[key].f }; }
}
const gradeWind = (b) => { const t = [0, 0, 0, 0]; for (const x of windy(b, DEFAULT_BOOKS)) { const sc = b.ev[x.e].sc, g = sc && gradeLine('totals', x.l, 1, sc); if (!g || g === 'push') continue; const o = dec(x.price); [1, +(g === 'win'), 1 / o, g === 'win' ? o - 1 : -1].forEach((v, i) => (t[i] = Math.round((t[i] + v) * 1e3) / 1e3)); } return t[0] ? t : null; };
const dayHist = (b, d) => ({ ...gradeLeads(b, d, sig.steps), first: gradeOnes(firstLead(b, DEFAULT_BOOKS)), mis: gradeOnes(misLong(b, DEFAULT_BOOKS)), lf: gradeOnes(longFor(b, DEFAULT_BOOKS)), top: gradeOnes(topPrice(b, DEFAULT_BOOKS)), wind: gradeWind(b), p5: gradeOnes(perfect5(b, DEFAULT_BOOKS, isYes)) });
function fillHist(report) { for (const d of Object.keys(report)) { if (report[d].hist?.p5 !== undefined) continue; const b = boards[d] || readJson(f('boards', d + '.json'), null); if (b) report[d].hist = dayHist(b, d); } }
async function sendFindings(report) {
  const said = (state.said ||= {}), old = (d, n) => d < addDays(today, -n); for (const k in said) if (old(said[k].d, 45)) delete said[k];
  for (const [k, w, t, x] of findings(report)) if (!said[k]) said[k] = { d: today, w, t, x };
  const al = (state.alerts ||= {}), xs = Object.values(said).filter((x) => !x.sent && !old(x.d, 3)); if (!TOPIC || !xs.length || al.fd === today || etClock < 9 || etClock > 23) return;
  if (await post(xs.length === 1 ? xs[0].t : `${xs.length} new results`, xs.slice(0, 5).map((x) => (xs.length === 1 ? x.x : `${x.t}\n${x.x}`)).join('\n\n'))) { al.fd = today; for (const x of xs) x.sent = 1; } else notes.push('A results message did not go through.');
}
async function sendAlerts() {
  if (!TOPIC) return;
  const al = (state.alerts ||= {}); state.cards ||= {};
  if (!al.hello) { if (await post('Slate alerts are on', 'You will get one message a day with the best picks. Quiet days stay quiet.')) al.hello = 1; else { notes.push('Phone alerts are not going through. Check the NTFY_TOPIC secret.'); return; } }
  if (al.msg === today) return; // one card a day, always
  const next = addDays(today, 1), football = (d) => active0.some((k) => k.startsWith('football') && events(k).some((e) => !e.dup && etDate(e.t) === d)), dow = new Date(today + 'T12:00:00Z').getUTCDay();
  let slate;
  if (etClock >= 21 && etClock < 23.5) { if (!state.cards[next]) slate = next; }
  else if (etClock >= (dow % 6 === 0 ? 11 : 16.5) && etClock < 20.5 && !state.cards[today] && (football(today) || !football(next))) slate = today;
  if (!slate) return;
  const { best, needle } = cardPicks(boards[slate]), byId = new Map(boards[slate].props.map((p) => [p.i, p]));
  if (!best.length || (best.length < 2 && slate === today && etClock < 18)) return console.log(`Daily card for ${slate}: waiting, ${best.length} picks worth betting so far`);
  const name = (v) => { const m = SPORTS[v.p.k].markets[v.p.m]; return m.thr === v.p.l + 0.5 ? (v.side ? 'No ' : '') + m.label : `${v.side ? 'Under' : 'Over'} ${v.p.l} ${m.label}`; };
  const line = (v) => `${v.p.p}, ${name(v)}\n${v.best > 0 ? '+' : ''}${v.best} ${BOOKS[v.book].n}, ${Math.round(v.prob * 100)}% chance, needs ${Math.round(v.need * 100)}%${((g) => (g && g[0] !== '?' ? `. Grade ${g[0]}` : ''))(grade(v.priceEv, dec(v.best), { books: v.p.nb }))}`;
  const leg = (g) => { const p = byId.get(g.i), m = SPORTS[p.k].markets[p.m]; return `${p.p} ${m.thr === g.l + 0.5 ? (g.s ? 'no ' : '') + m.label : `${g.s ? 'under' : 'over'} ${g.l} ${m.label}`}`; };
  const last = Object.keys(state.cards).filter((d) => d < slate && cardDone(d)).sort().pop(), g = last && gradeCard(last);
  const text = best.map((v, i) => `${i + 1}. ${line(v)}`).concat(needle ? [`Longshot: ${leg(needle)}, +${needle.price} ${BOOKS[needle.bk].n}`] : [], g?.[0] ? [`Last card: ${g[1]}-${g[0] - g[1]}, ${g[3] > 0 ? '+' : ''}${g[3].toFixed(1)}u at 1u each`] : []).join('\n\n');
  const day = slate === today ? "Today's" : new Date(slate + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) + "'s";
  if (!(await post(best.length === 1 ? `${day} best bet` : `${day} ${best.length} best bets`, text))) { notes.push('The daily phone message did not go through.'); return; }
  al.msg = today;
  state.cards[slate] = best.map((v) => ({ i: v.p.i, l: v.p.l, s: v.side, price: v.best, f: r3(v.fair) }));
  for (const d in state.cards) if (d < addDays(today, -KEEP_DAYS)) delete state.cards[d];
  console.log(`Daily card sent for ${slate}: ${best.length} picks`);
}

let active0 = [];
async function main() {
  if (!KEY) notes.push('Waiting for the PROPLINE_API_KEY secret to be added in GitHub.');
  const attempt = async (what, fn) => { try { await fn(); } catch (e) { const m = stop || `${what}: ${e.message}`; if (!notes.includes(m)) notes.push(m); console.error(what, e.message); } };
  for (const d of [-4, -3, -2, -1, 0, 1]) loadBoard(addDays(today, d));
  let active = [];
  if (KEY) {
    for (const [k, s] of Object.entries(SPORTS)) await attempt(s.name + ' schedule', () => refreshSchedule(k, s));
    for (const k in starts) delete starts[k]; // the schedule may have just changed
    active = Object.keys(SPORTS).filter((k) => events(k).some((e) => Math.abs(Date.parse(e.t) - NOW) < 4.5 * 24 * H));
    for (const k of active) { await attempt(SPORTS[k].name + ' odds', () => refreshOdds(k, SPORTS[k])); if (fresh[k]?.size) { await attempt(SPORTS[k].name + ' injuries', () => refreshInjuries(k)); await attempt(SPORTS[k].name + ' lineups', () => refreshLineups(k)); } }
    for (const k of active) if (ESPN[k]) await attempt(SPORTS[k].name + ' box scores', async () => { await espnFill(k); await espnLive(k); });
    for (const k of active) if (ORDER[k]) await attempt(SPORTS[k].name + ' first scorers', () => espnOrders(k));
    // Keep enough requests for the rest of the day's odds, spend what is left on box scores.
    const budget = Math.min(150, Math.max(0, Math.floor(remaining - needed() * 1.2 - 60)));
    // Grading finished games comes first: picks up to 40 a run no matter what, other games on the board from the cushion. Old games only get what is left.
    const all = boxQueue(active), n = (p) => all.filter(p).length, spare = Math.max(0, Math.floor(remaining - needed() - 30));
    const q = all.slice(0, Math.min(Math.max(0, remaining - 20), Math.max(budget, Math.min(40, n((x) => x.pr === -2)), Math.min(40, spare, n((x) => x.pr < 0))))), keep = Object.fromEntries(active.map((k) => [k, statKeys(SPORTS[k])]));
    let i = 0;
    await Promise.all([1, 2, 3, 4].map(async () => { while (i < q.length && !stop) { const x = q[i++]; await attempt('Box scores', () => (x.plays ? fetchPlays(x.k, x.e) : fetchBox(x.k, x.e, keep[x.k]))); } }));
  }
  const report = readJson(f('report.json'), {});
  tune = learn(report);
  Object.assign(sig, readJson(f('signals.json'), {}), judge(report)); sig.speed ||= {}; sig.steps = fitSteps(Object.values(boards).flatMap((b) => b.props), sig.steps);
  active0 = active;
  const dates = buildBoards(active);
  await attempt('Weather', weather);
  await attempt('Final scores', () => teamForm(dates));
  nightSnapshot();
  logPlays(dates);
  await attempt('Live record', () => logLive(dates));
  lockNeedles(); lockBoosts(); lockSwing();
  logStrong(); pullPlays(); logBest(); logLists();
  for (const d of dates) {
    const b = boards[d];
    if (!b.props.length && !b.lines?.length) continue;
    const sb = d <= today ? scoreboard(b) : null; save(f('boards', d + '.json'), b);
    if (d <= today) { report[d] = gradeDay(b); report[d].early = gradeEarly(b); report[d].big = gradeBig(b); report[d].lines = gradeLines(b); report[d].plays = tallyPlays(b.pk || []); report[d].hits = gradeHits(b); report[d].strong = gradeStrong(b); report[d].sb = sb; report[d].best3 = gradeStrong(b, b.bp); report[d].pulled = gradeStrong(b, (b.bp || []).filter((x) => x.out)); report[d].longs = gradeLong(b); if (b.props.length) report[d].cuts = cuts(b, { books: DEFAULT_BOOKS, name: (p) => SPORTS[p.k]?.markets[p.m]?.label || p.m, skip: isYes }); if (report[d].cuts) { gradeBoosts(b, report[d].cuts); gradeGaps(b, report[d].cuts); } report[d].swing = gradePair(b, b.sw); report[d].duo = gradePair(b, b.du); report[d].first = d >= '2026-12-31' ? gradeOnes(firstLead(b, DEFAULT_BOOKS)) : null; report[d].mis = d >= '2026-12-31' ? gradeOnes(misLong(b, DEFAULT_BOOKS)) : null; report[d].hist = dayHist(b, d); report[d].lf = d >= '2027-01-01' ? report[d].hist.lf : null; report[d].top = d >= '2027-01-01' ? report[d].hist.top : null; report[d].wind = d >= '2027-01-01' ? report[d].hist.wind : null; report[d].p5 = d >= '2027-01-01' ? report[d].hist.p5 : null; report[d].leads = d >= '2026-12-31' ? gradeLeads(b, d, sig.steps) : null; report[d].lab = gradeLab(b, d, sig.steps, (state.lab ||= { rules: [] }).rules); report[d].live = tallyLive(b.lc || []); if (state.cards?.[d]) report[d].card = gradeCard(d); }
  }
  await attempt('Pattern days', async () => fillHist(report));
  await attempt('Pattern lab', async () => runLab(report));
  save(f('report.json'), report);
  Object.assign(sig, judge(report)); save(f('signals.json'), sig);
  { const med = (a) => Math.round(a.sort((x, y) => x - y)[a.length >> 1]), pk = [...dates].flatMap((d) => boards[d].pk || []); console.log(`Quote age, minutes: ${Object.entries(ages).map(([b, a]) => b + ' ' + med(a)).join(', ')}`); console.log(`Top plays logged: ${pk.length}, ${JSON.stringify(pk.reduce((o, x) => ((o[x.kind] = (o[x.kind] || 0) + 1), o), {}))}. Lagging: ${Object.values(lagging).flat().length}. Moves seen: ${JSON.stringify(sig.speed)}`); }
  save(f('tune.json'), learn(report));
  await sendPulls(); if (boards[today]?.bp) save(f('boards', today + '.json'), boards[today]);
  save(f('lineups.json'), lineups);
  await sendFindings(report);
  await sendAlerts();
  for (const k of touched) save(f('db', k + '.json.gz'), loadDb(k));
  for (const k in refs) { for (const i in refs[k]) if (NOW - refs[k][i].at > 3 * H) delete refs[k][i]; save(f('db', 'ref-' + k + '.json.gz'), refs[k]); }
  save(f('injuries.json'), injuries);
  state.quota = { day: utcDay, left: remaining };
  save(f('state.json'), state);
  for (const x of fs.existsSync(f('links')) ? fs.readdirSync(f('links')) : []) { const n = x.replace('.json', ''); if (!(state.lk?.[n] > NOW - 5 * H)) { fs.rmSync(f('links', x)); delete state.lk?.[n]; } }
  for (const d in mates) save(f('mates', d + '.json'), { ...readJson(f('mates', d + '.json'), {}), ...Object.fromEntries(Object.entries(mates[d]).filter(([, x]) => x[1].length)) });
  for (const x of fs.existsSync(f('mates')) ? fs.readdirSync(f('mates')) : []) if (x.slice(0, 10) < addDays(today, -KEEP_DAYS)) fs.rmSync(f('mates', x));
  const have = fs.existsSync(f('boards')) ? fs.readdirSync(f('boards')).map((x) => x.slice(0, 10)).sort() : [];
  for (const d of have) if (d < addDays(today, -KEEP_DAYS)) fs.rmSync(f('boards', d + '.json'));
  const wait = active.length ? boxQueue(active).filter((x) => x.pr < 40).length : 0;
  save(f('meta.json'), {
    updated: iso(NOW), notes, lab: state.lab || null, news: Object.values(state.said || {}).filter((x) => x.d >= addDays(today, -2)).map(({ d, w, t, x }) => ({ d, w, t, x })), remaining, need: Math.round(needed()), gap: rush() ? 420 : 600, fast: active.some((k) => events(k).some((e) => { const x = Date.parse(e.t) - NOW; return !e.dup && x > 0 && x < 3.1 * H; })) && thrift() < 2, backlog: wait, dates: have.filter((d) => d >= addDays(today, -KEEP_DAYS)),
    books: Object.fromEntries(Object.entries(BOOKS).map(([k, b]) => [k, b.n])), defaultBooks: DEFAULT_BOOKS,
    sports: Object.fromEntries(Object.entries(SPORTS).map(([k, s]) => [k, s.name])),
    thr: Object.fromEntries(Object.entries(SPORTS).map(([k, s]) => [k, Object.fromEntries(Object.entries(s.markets).filter(([, x]) => x.thr && !x.as).map(([m, x]) => [m, x.thr]))])),
    markets: Object.fromEntries(Object.entries(SPORTS).map(([k, s]) => [k, Object.fromEntries(Object.entries(s.markets).map(([m, x]) => [m, x.label]))])),
  });
  console.log(`Done. ${used} requests, ${remaining} left today, odds need about ${Math.round(needed())} until the reset, ${wait} box scores still to collect.`, notes);
  if (stop && /key/.test(stop)) process.exitCode = 1;
}
await main();
