// Runs on a schedule in GitHub Actions. No AI involved, no dependencies to install.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { SPORTS, PLAYS, BOOKS, DEFAULT_BOOKS, KEEP_DAYS } from './config.mjs';
import { view, pickBest, pickLong } from '../site/core.js';
import { etDate, addDays, readEvent, buildIndex, findLog, hitModel, streak, statValue, scorers, unify, espnBox, norm, decimal, r3 } from './lib.mjs';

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
const utcDay = iso(NOW).slice(0, 10); // the request limit resets at midnight UTC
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
/** 1 when requests are plentiful, higher as they run short, so odds last until the reset. */
const thrift = () => Math.min(8, Math.max(1, ((24 - (NOW % (24 * H)) / H) * 14) / Math.max(1, remaining)));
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

const late = {}; // event key -> 'pre' or 'live' prices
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
  const every = soon < 3 * H ? 0.4 * H : soon < 14 * H ? 0.9 * H : 4 * H;
  if (age < every * thrift() && !missed.length) return;
  const params = { markets: Object.keys(s.markets).join(','), bookmakers: Object.keys(BOOKS).join(','), ...(missed.length ? { includePregameOnly: 'true' } : {}) };
  let rows;
  try { rows = list(await api(`/sports/${k}/odds`, params)); }
  catch (e) { if (e.status === 400 || e.status === 422) rows = list(await api(`/sports/${k}/odds`, { markets: params.markets })); else throw e; }
  fresh[k] = new Map();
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
    const r = readEvent(ev, s, NOW);
    if (r.length) fresh[k].set(id, r);
  }
  for (const i in state.late) if (!d.ev[i] || Date.parse(d.ev[i].t) < NOW - 48 * H) delete state.late[i];
  for (const e of missed) state.late[e.id] = 2;
  state.odds[k] = NOW; touched.add(k);
}

const injuries = readJson(f('injuries.json'), {});
const HAS_INJ = /^(football|basketball_(nba|wnba)|hockey|baseball)/;
async function refreshInjuries(k) {
  if (!HAS_INJ.test(k) || NOW - (state.inj[k] || 0) < 1.8 * H) return;
  const r = await api(`/sports/${k}/injuries`);
  injuries[k] = {};
  for (const p of r.players || []) {
    const v = [p.official_status || p.status, p.injury_type || p.body_part || ''];
    if (p.player_id) injuries[k][p.player_id] = v;
    injuries[k][norm(p.player_name) + '|' + norm(p.team)] = v;
  }
  state.inj[k] = NOW;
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
  const q = [];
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
      q.push({ k, e, pr: grade ? -1 : (depth <= 10 ? 0 : depth < 99 ? 20 : 40) + s.rank * 3 + Math.min(depth, 40) / 10 });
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

function describe(row, k, e, ix) {
  const s = SPORTS[k], spec = s.markets[row.mk], log = findLog(ix, row.pid, row.player, e) || [];
  const games = [];
  for (const g of log) { if (g.t >= e.t) continue; const v = statValue(spec, g.s, ix.known); if (v != null) games.push({ ...g, v }); }
  games.sort((x, y) => (x.t < y.t ? 1 : -1));
  const vals = games.map((g) => g.v), m = hitModel(vals, row.line, row.fair?.p);
  const team = games.find((g) => g.team === e.h || g.team === e.a)?.team ?? null;
  const home = team == null ? null : team === e.h, opp = team == null ? null : home ? e.a : e.h;
  const rk = opp && ix.ranks[row.mk]?.by[opp];
  const split = (h) => { const x = games.filter((g) => g.home === h && g.v !== row.line); return [x.filter((g) => g.v > row.line).length, x.length]; };
  const inj = injuries[k]?.[row.pid] || injuries[k]?.[norm(row.player) + '|' + norm(team)];
  const l10 = vals.slice(0, 10), mean = l10.reduce((a, b) => a + b, 0) / (l10.length || 1);
  return {
    i: `${k}:${e.id}:${row.pk}:${row.mk}${row.alt ? '~' + row.line : ''}`, ...(row.fe ? { fe: 1 } : {}), ...(row.alt ? { alt: 1 } : {}), ...(row.lv ? { lv: 1 } : {}), ...(row.np ? { np: 1 } : {}), k, e: `${k}:${e.id}`, p: row.player, pid: row.pid, tm: team, m: row.mk, l: row.line,
    f: r3(row.fair?.p), nb: row.fair?.n || 0, bk: row.bk, ol: row.others,
    q: r3(m?.adj), n: vals.length, sn: m ? [m.over, m.under, m.push] : null, st: streak(vals, row.line),
    sd: l10.length > 4 ? r3(Math.sqrt(l10.reduce((a, b) => a + (b - mean) ** 2, 0) / l10.length)) : null, av: l10.length ? r3(mean) : null,
    g: games.slice(0, 15).map((g) => [etDate(g.t).slice(5), g.opp, g.v, g.home == null ? null : g.home ? 1 : 0]),
    sp: home == null ? null : { h: split(true), a: split(false) }, hm: home,
    op: rk ? { r: rk[0], of: ix.ranks[row.mk].of, v: r3(rk[1]), avg: r3(ix.ranks[row.mk].avg) } : null,
    inj: inj && !/^(available|active)$/i.test(inj[0]) ? inj : null, at: iso(state.odds[k]),
  };
}

function buildBoards(active) {
  const dates = new Set([-4, -3, -2, -1, 0, 1].map((n) => addDays(today, n)));
  for (const d of dates) loadBoard(d);
  for (const k of active) {
    const ix = buildIndex(events(k), SPORTS[k]);
    for (const [id, rows] of fresh[k] || []) {
      const e = ix.byId.get(id) || loadDb(k).ev[id], date = etDate(e.t), key = `${k}:${id}`;
      for (const d of dates) if (d !== date && boards[d].ev[key]) { delete boards[d].ev[key]; boards[d].props = boards[d].props.filter((p) => p.e !== key); } // game moved
      const b = loadBoard(date), now = rows.map((r) => describe(r, k, e, ix)).filter((p) => !p.alt || p.sn?.[0]), ids = new Set(now.map((p) => p.i));
      const old = b.props.filter((p) => !late[key] && p.e === key && !ids.has(p.i)).map((p) => ({ ...p, off: 1 })); // line taken down
      b.ev[key] = { k, h: e.h, a: e.a, t: e.t, hb: ix.abbr[e.h], ab: ix.abbr[e.a], ...(b.ev[key]?.f1 ? { f1: b.ev[key].f1, seen: b.ev[key].seen, fv: b.ev[key].fv } : {}), ...(late[key] ? { late: late[key], mix: 1 } : {}) };
      b.props = b.props.filter((p) => p.e !== key).concat(now, old);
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
        boards[d].props = boards[d].props.filter((p) => p.e !== key).concat(mine.map((p) => ({ ...p, ...describe({ pk: p.i.split(':').slice(2, -1).join(':'), player: p.p, pid: p.pid, mk: p.m, line: p.l, bk: p.bk, others: p.ol, fe: p.fe, alt: p.alt, fair: p.f == null ? null : { p: p.f, n: p.nb } }, k, e, ix), at: p.at, i: p.i })));
      }
    }
  }
  return dates;
}

/** How the edges have done, by size. Uses the last price seen before the game. */
function gradeDay(b) {
  const out = { edge: {}, sport: {}, both: [0, 0, 0, 0], best: [0, 0, 0, 0], long: [0, 0, 0, 0] };
  const add = (o, k, win, fair, profit) => { const x = (o[k] ||= [0, 0, 0, 0]); x[0]++; x[1] += win; x[2] += fair; x[3] += profit; };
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
  for (const [name, picks] of [['best', pickBest(all, {}).slice(0, 5)], ['long', pickLong(all).slice(0, 10)]]) for (const v of picks) {
    if (typeof v.p.res !== 'number' || v.p.res === v.p.l) continue;
    const win = v.p.res > v.p.l === !v.side ? 1 : 0;
    const o = out[name]; o[0]++; o[1] += win; o[2] += v.fair; o[3] += win ? decimal(v.best) - 1 : -1;
  }
  return out;
}

async function main() {
  if (!KEY) notes.push('Waiting for the PROPLINE_API_KEY secret to be added in GitHub.');
  const attempt = async (what, fn) => { try { await fn(); } catch (e) { const m = stop || `${what}: ${e.message}`; if (!notes.includes(m)) notes.push(m); console.error(what, e.message); } };
  for (const d of [-4, -3, -2, -1, 0, 1]) loadBoard(addDays(today, d));
  let active = [];
  if (KEY) {
    for (const [k, s] of Object.entries(SPORTS)) await attempt(s.name + ' schedule', () => refreshSchedule(k, s));
    active = Object.keys(SPORTS).filter((k) => events(k).some((e) => Math.abs(Date.parse(e.t) - NOW) < 4.5 * 24 * H));
    for (const k of active) { await attempt(SPORTS[k].name + ' odds', () => refreshOdds(k, SPORTS[k])); if (fresh[k]?.size) await attempt(SPORTS[k].name + ' injuries', () => refreshInjuries(k)); }
    for (const k of active) if (ESPN[k]) await attempt(SPORTS[k].name + ' box scores', async () => { await espnFill(k); await espnLive(k); });
    // Keep enough requests for the rest of the day's odds, spend what is left on box scores.
    const hoursLeft = 24 - (NOW % (24 * H)) / H;
    const budget = Math.min(450, Math.max(0, remaining - Math.ceil(hoursLeft * 14) - 10));
    const q = boxQueue(active).slice(0, budget), keep = Object.fromEntries(active.map((k) => [k, statKeys(SPORTS[k])]));
    let i = 0;
    await Promise.all([1, 2, 3, 4].map(async () => { while (i < q.length && !stop) { const x = q[i++]; await attempt('Box scores', () => (x.plays ? fetchPlays(x.k, x.e) : fetchBox(x.k, x.e, keep[x.k]))); } }));
  }
  const dates = buildBoards(active);

  const report = readJson(f('report.json'), {});
  for (const d of dates) {
    const b = boards[d];
    if (!b.props.length) continue;
    save(f('boards', d + '.json'), b);
    if (d <= today) report[d] = gradeDay(b);
  }
  save(f('report.json'), report);
  for (const k of touched) save(f('db', k + '.json.gz'), loadDb(k));
  save(f('injuries.json'), injuries);
  state.quota = { day: utcDay, left: remaining };
  save(f('state.json'), state);
  const have = fs.existsSync(f('boards')) ? fs.readdirSync(f('boards')).map((x) => x.slice(0, 10)).sort() : [];
  for (const d of have) if (d < addDays(today, -KEEP_DAYS)) fs.rmSync(f('boards', d + '.json'));
  const wait = active.length ? boxQueue(active).filter((x) => x.pr < 40).length : 0;
  save(f('meta.json'), {
    updated: iso(NOW), notes, remaining, backlog: wait, dates: have.filter((d) => d >= addDays(today, -KEEP_DAYS)),
    books: Object.fromEntries(Object.entries(BOOKS).map(([k, b]) => [k, b.n])), defaultBooks: DEFAULT_BOOKS,
    sports: Object.fromEntries(Object.entries(SPORTS).map(([k, s]) => [k, s.name])),
    thr: Object.fromEntries(Object.entries(SPORTS).map(([k, s]) => [k, Object.fromEntries(Object.entries(s.markets).filter(([, x]) => x.thr && !x.as).map(([m, x]) => [m, x.thr]))])),
    markets: Object.fromEntries(Object.entries(SPORTS).map(([k, s]) => [k, Object.fromEntries(Object.entries(s.markets).map(([m, x]) => [m, x.label]))])),
  });
  console.log(`Done. ${used} requests, ${remaining} left today, ${wait} box scores still to collect.`, notes);
  if (stop && /key/.test(stop)) process.exitCode = 1;
}
await main();
