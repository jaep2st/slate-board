import { LIVE, toScore, price, gameState, sameGame, readSummary, warnings, plain, nowOf, lineToTake, inPlay, livePlay, bestLive, bestRule, findPlayer } from './live.js?v=9771b5d95db3';
import { dec, view as mkView, pickBest, pickLong, pickSteady, hitList, bigList, needles, fairPrice, isStrong, gradePlay, lineView, goodLine, pickLines, gradeLine, DEFAULTS } from './core.js?v=9771b5d95db3';
import { intel, tally, strongPlay, strongList, bestList, score as betScore, hold, LISTS, LOCKED, verdict as listVerdict, groupSay, RACE, topPlays, boostPlays, KIND, RULES, market, quotes, grade, boostGrade, TESTED, findings, boosted, lineGap, pairResult, tagBet, LEADS, firstLead, groupNow, misLong, longFor, topPrice, windy, perfect5, lockIn } from './edge.js?v=9771b5d95db3';
const $ = (q) => document.querySelector(q), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('slate.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('slate.' + k, JSON.stringify(v)); return true; } catch { toast('This browser is blocking saved data'); return false; } } };
const cfg = { liveCap: 2, ...DEFAULTS, ...store.get('cfg2', {}) };
let bets = store.get('bets', []), meta = null, report = {}, tune = {}, sig = {}, hurt = {}, tab = 'best', date = null, shown = 40, sheet = null, jumped = false, day = null;
const viewed = new WeakMap(), boards = {}, FD = { gp: 5, side: '', n: 'l10', min: 0, edge: 0, lo: null, hi: null, when: 'up', market: '', game: '', grade: '', sort: 'edge' }, F = { by: 'top', sport: 'all', q: '', lm: '', ...FD, ...store.get('filters', {}) };
if (!store.get('openOnly', 0)) { F.when = 'up'; store.set('openOnly', 1); } // Dec 30: started and finished games are left out unless he asks for them
/* Odds range: positions on the slider, with open ends. */
const ODDS = [null, -1000, -500, -400, -300, -250, -200, -180, -160, -150, -140, -130, -120, -110, 100, 110, 120, 130, 150, 180, 200, 250, 300, 400, 500, 700, 1000, 2000, null], TOP = ODDS.length - 1;
const RANGES = [[null, null], [-500, -180], [-180, 110], [-130, 130], [100, 200], [200, 500], [500, 1000], [1000, null]];
const ranged = (f) => f.lo != null || f.hi != null, inOdds = (f, a) => a != null && (f.lo == null || dec(a) >= dec(f.lo) - 1e-9) && (f.hi == null || dec(a) <= dec(f.hi) + 1e-9);
const oddsText = (f) => { const s = (a) => (a > 0 ? '+' : '') + a; return !ranged(f) ? 'Any odds' : f.hi == null ? `${s(f.lo)} and longer` : f.lo == null ? `${s(f.hi)} and shorter` : `${s(f.lo)} to ${s(f.hi)}`; };
const SORTS = [['edge', 'Biggest edge'], ['grade', 'Best grade'], ['hit', 'Highest hit rate'], ['odds', 'Longest odds'], ['time', 'Start time']];
const VIEWS = [['B or better', { grade: 'B', when: 'up' }], ['-180 to +110', { lo: -180, hi: 110, edge: 2, when: 'up' }], ['Plus money', { lo: 100, hi: 200, edge: 2, when: 'up' }], ['Unders', { side: 'under', lo: -200, hi: 200, edge: 2, when: 'up' }], ['Hot last 10', { min: 80, lo: -250, sort: 'hit', when: 'up' }], ['Longshots', { lo: 300, n: 'season', when: 'up' }]];
let mine = store.get('views', []), rowsNow = [], seq = [], at = -1, allMk = false; const place = {};
const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = { ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', f: '<path d="M4 7h16M7 12h10M10 17h4"/>', live: '<circle cx="12" cy="12" r="2.5"/><path d="M7.5 16.5a6.4 6.4 0 010-9M16.5 7.5a6.4 6.4 0 010 9M4.7 19.3a10.3 10.3 0 010-14.6M19.3 4.7a10.3 10.3 0 010 14.6"/>', best: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.700 19.400l1.200-6L3.400 9.300l6-.7z"/>', props: '<path d="M5 20V11M12 20V4M19 20v-6"/>', bets: '<path d="M5 4h14v16l-3.500-2-3.500 2-3.500-2L5 20zM9 9h6M9 13h4"/>', more: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', l: '<path d="M15 5l-7 7 7 7"/>', r: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', d: '<path d="M6 9l6 6 6-6"/>', s: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.500-4.500"/>' };

const etNow = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(Date.now() - 5 * 36e5)); // last night's slate stays up until 5am ET
const am = (a) => (a == null ? '–' : (a > 0 ? '+' : '') + a), pct = (x, d = 0) => (x == null ? '–' : (x * 100).toFixed(d) + '%'), sg = (x, d = 1) => (x > 0 ? '+' : '') + (x * 100).toFixed(d) + '%';
const myBooks = () => cfg.books || meta.defaultBooks, C = () => ({ ...cfg, books: myBooks() }), inGame = (p) => p.lv || board().ev[p.e]?.late === 'live', view = (p, side) => mkView(inGame(p) ? { ...p, q: null, f: null, fe: 0, alt: meta.thr?.[p.k]?.[p.m] ? 1 : p.alt } : p, { ...C(), ...(board().ev[p.e]?.late ? { books: Object.keys(meta.books) } : {}), side }); // mid-game prices don't match full-game hit rates
const yn = (k, m, l) => meta.thr?.[k]?.[m] === l + 0.5, sideName = (s, k, m, l) => (yn(k, m, l) ? (s ? 'No' : 'Yes') : s ? 'Under' : 'Over');
/** Chosen markets are kept as one string, "Points|Assists". */
const mks = (f) => (f.market ? f.market.split('|') : []), inMk = (f, p) => !f.market || mks(f).includes(lab(p.k, p.m));
const lab = (k, m) => meta.markets[k]?.[m] || m, low = (s) => (/^(Pts|Reb\+|Blk|RBI|Hits\+|\d)/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
const pickText = (m, k, s, l) => (yn(k, m, l) ? (s ? 'No ' + low(lab(k, m)) : lab(k, m)) : `${s ? 'Under' : 'Over'} ${l} ${low(lab(k, m))}`);
const code = (e, home) => (home ? e.hb : e.ab) || String(home ? e.h : e.a).split(' ').pop().slice(0, 3).toUpperCase();
const COL = ['#b3372b', '#1f5fa8', '#0f766e', '#6b3fa0', '#a8580f', '#1d3f72', '#8a2354', '#3f6b1f', '#4a5568', '#0e6f94'];
const av = (p, e) => { const t = p.tm || p.p, h = [...t].reduce((a, c) => (a * 31 + c.charCodeAt()) >>> 0, 7); return `<span class="av" style="background:${COL[h % COL.length]}" aria-hidden="true">${esc(p.tm ? code(e, p.tm === e.h) : p.p.split(' ').map((w) => w[0]).join('').slice(0, 2))}</span>`; };
const begun = (e) => Date.parse(e.t) <= Date.now() || (!!e.now && e.now[0] !== 'pre'), when = (e) => (e.st === 'f' || e.now?.[0] === 'post' ? 'Final' : e.st === 'x' ? 'Not played' : e.now?.[0] === 'in' ? `Live, ${e.now[1]}` : begun(e) ? 'Started' : new Date(e.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
const game = (e) => `${esc(code(e, false))} at ${esc(code(e, true))}`;
const result = (res, l, s) => (res == null ? null : res === 'dnp' ? 'dnp' : res === l ? 'push' : res > l === !s ? 'win' : 'loss');
const resTag = (p, side) => { const r = result(p.res, p.l, side); return r ? `<span class="tag ${r === 'win' ? 'g' : r === 'loss' ? 'r' : ''}">${{ win: 'Hit', loss: 'Missed', push: 'Push', dnp: 'Did not play' }[r]}${typeof p.res === 'number' && !meta.thr?.[p.k]?.[p.m] ? ', finished with ' + p.res : ''}</span>` : ''; };
const toastEl = $('#toast'); // panels redraw around it, so keep hold of it
function toast(m) { const t = toastEl; ($('#sheet').open ? $('#sheet') : $('#filters').open ? $('#filters') : document.body).append(t); t.textContent = m; requestAnimationFrame(() => t.classList.add('on')); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); }
async function get(p) { const r = await fetch(`data/${p}?v=${Math.floor(Date.now() / 6e4)}`); if (!r.ok) throw new Error(r.status); return r.json(); }
async function load1(d, again) { if (again || !boards[d]) try { boards[d] = await get(`boards/${d}.json`); } catch { boards[d] ??= { ev: {}, props: [] }; } return boards[d].all ? boards[d] : trim(boards[d]); }
/* Games and leagues switched off. They disappear everywhere on this phone, except bets already logged. */
cfg.offL ??= []; cfg.offG ??= {};
const isOff = (id, e) => cfg.offL.includes(e?.k) || !!cfg.offG[id], every = (b) => b.all || b.props;
function trim(b) { b.all ??= b.props; b.props = b.all.filter((p) => !isOff(p.e, b.ev[p.e])); viewed.delete(b); return b; }
function saveOff() { store.set('cfg2', cfg); Object.values(boards).forEach(trim); if (cfg.offL.includes(F.sport)) F.sport = 'all'; if (F.game && isOff(F.game, board().ev[F.game])) F.game = ''; }
const offCount = (b) => Object.entries(b.ev).filter(([id, e]) => isOff(id, e)).length;
const board = () => boards[date] || { ev: {}, props: [] };

/* Lineup, teammate and minutes flags. */
const roleTags = (p) => {
  const t = [], [l5, all] = p.mn || [];
  if (p.lu && p.res == null) { if (p.lu[0] === 'starter') t.push(`<span class="tag g">${p.lu[1] ? 'Confirmed starter' : 'Expected to start'}</span>`); else if (p.lu[0] === 'bench' && p.k === 'basketball_nba') t.push('<span class="tag">Off the bench</span>'); }
  for (const x of p.to || []) t.push(`<span class="tag w">${esc(x[0])} out</span>`);
  if (all && l5 / all >= 1.2) t.push('<span class="tag g">Minutes up</span>'); else if (all && l5 / all <= 0.8) t.push('<span class="tag r">Minutes down</span>');
  return t.join('');
};
/** Strong now, or marked strong before the game started. */
const isStrongPlay = (v, b) => { const p = v.p, e = b.ev[p.e]; return begun(e) || e.st ? !!b.sp?.some((x) => x.i === p.i && x.s === v.side && x.l === p.l) : !!strongPlay(b, v, sig.steps); };
const net = (v, b) => { const e = b.ev[v.p.e]; return begun(e) || e.st ? b.bp?.find((x) => x.i === v.p.i && x.s === v.side && x.l === v.p.l)?.net : betScore(b, v, sig.steps)?.net; };
const mark = (n) => (n == null ? '' : `<span class="score ${n >= 3 ? 'up' : n < 0 ? 'dn' : ''}">${n > 0 ? '+' : ''}${n}<span class="vh"> score</span></span>`);
const heldBy = (v, b) => { const e = b.ev[v.p.e]; return !e || begun(e) || e.st ? null : hold(b, v); };
const star = (v, b) => heldBy(v, b) ? '<span class="held">Check news</span>' : (isStrongPlay(v, b) && !/[DF]/.test(gradeOf(v, b)?.[0]) ? '<span class="strong">Strong</span>' : '') + mark(net(v, b));
/** Everything that bears on a bet, for and against, in plain words. */
function know(v, b) {
  const xs = intel(b, v, sig.steps), [g, n] = tally(xs), line = ([t, h, s]) => `<li class="${t > 0 ? 'yes' : t < 0 ? 'nope' : ''}">${t > 0 ? ico(I.ok) : t < 0 ? ico(I.x) : '<i></i>'}<span><b>${esc(h)}</b><span class="vh">${t > 0 ? ' for it' : t < 0 ? ' against it' : ''}</span><span class="dim">${esc(s)}</span></span></li>`;
  return `<div class="ghead kn"><h2>What to know</h2><span class="sm"><b class="go">${g} for</b> · <b class="no">${n} against</b></span></div>${isStrongPlay(v, b) ? `<p class="sm strongline"><span class="strong">Strong</span> High hit rate, with at least five more things for it than against it.</p>` : ''}${heldBy(v, b) ? `<p class="warnbox"><b>${esc(heldBy(v, b)[0])}</b>${esc(heldBy(v, b)[1])} Held off the best list.</p>` : ''}<ul class="know">${xs.map(line).join('')}</ul>`;
}
function why(v) {
  const o = v.p.op, long = v.best != null && dec(v.best) >= 3, b = [long ? `Hit in ${v.season[0]} of ${v.season[1]} this season` : `Hit in ${v.l10[0]} of the last ${v.l10[1]}`];
  if (v.streak >= 4) b.push(`${v.streak} straight`);
  if (o) { const more = o.v >= o.avg; if (more === !v.side) b.push(`opponent allows ${more ? 'more' : 'less'} than average`); }
  if (v.priceEv > 0 && !v.p.fe) b.push(`${meta.books[v.book]} is paying more than the fair price`);
  return (b.length > 1 ? b.slice(0, -1).join(', ') + ', and ' + b.at(-1) : b[0]) + '.';
}
const meter = (v) => { const long = v.need < 0.34, lo = long ? 0 : 0.2, hi = long ? Math.max(v.prob, v.need) * 1.35 : 0.9, dp = long ? 1 : 0, w = (x) => Math.max(2, Math.min(100, ((x - lo) / (hi - lo)) * 100)); return `<span class="meter" aria-hidden="true"><i style="width:${w(v.prob)}%"></i><u style="left:${w(v.need)}%"></u></span><span class="legend"><span><b class="num go">${pct(v.prob, dp)}</b> estimated chance</span><span class="dim">needs <b class="num">${pct(v.need, dp)}</b></span></span>`; };
const dayName = (d) => new Date(d + 'T12:00').toLocaleDateString([], { weekday: 'long' });
/** Is the best price worth paying? Compared with the fair price across every book. */
const gtag = (g) => (g ? `<span class="gd g${/[?–]/.test(g[0]) ? 'x' : g[0][0]}"><b>${g[0]}</b>${esc(g[1])}</span>` : '');
/** An A without a boost has to be earned: the Best prices list must be making money over 500 graded picks. */
let provenM = {}; const proven = () => { if (provenM.r === report) return provenM.v; const t = Object.entries(report).filter(([d, r]) => d >= LOCKED && r.sb?.prices).reduce((a, [, r]) => a.map((x, i) => x + r.sb.prices[i]), Array(9).fill(0)); provenM = { r: report, v: listVerdict(t)[1] === 'Making money' }; return provenM.v; };
let topk = {}; const onTop = (b) => { if (topk.b !== b || Date.now() - topk.at > 6e4) topk = { b, at: Date.now(), s: new Set(topPlays(b, { books: myBooks(), sig }).map((x) => x.id.replace(/~.*$/, '') + x.s + x.l)) }; return topk.s; };
const gradeOf = (v, b = board()) => { const p = v.p, e = b.ev[p.e]; if (v.best == null || p.res != null || !e || begun(e) || e.st) return null; const h = Math.floor((Date.now() - Date.parse(p.at)) / 36e5), age = stale(v, e) ? `, ${h}h old` : ''; if (h > 12) return ['–', 'Old odds, check your book']; const long = dec(v.best) > 4 || heldBy(v, b); if (!long && (p.nb < 4 || v.priceEv == null)) return ['–', 'Too few books to grade']; const g = grade(v.priceEv ?? 0, dec(v.best), { books: long ? 9 : p.nb, news: heldBy(v, b)?.[0], list: onTop(b).has(p.i.replace(/~.*$/, '') + v.side + p.l), proven: proven() }); return g && age ? [g[0], g[1] + age] : g; };
/** What it graded at the last odds before the start, so started and finished games still show one. */
const preGrade = (v, b = board()) => { const p = v.p, e = b.ev[p.e]; if (v.best == null || !e || !(begun(e) || e.st) || p.lv || p.fe || p.np || e.late === 'live') return null; if (p.nb < 4 || v.priceEv == null) return ['–', 'Too few books to grade']; const g = grade(v.priceEv, dec(v.best), { books: p.nb }); return g && g[0] !== '?' ? [g[0], g[1] + ' before the game'] : null; };
const shut = (e) => begun(e) || !!e.st, shutTag = (e) => `<span class="tag shut">Closed · ${esc(e.st || e.now ? when(e) : 'game started')}</span>`;
const priceTag = (v) => { const e = board().ev[v.p.e]; return e && shut(e) ? shutTag(e) : gtag(gradeOf(v)); };
/** Live prices: our live chance against the odds. Never above a B, because live calls have no proven record yet. */
const liveGrade = (ev, gap) => (gap > 0.15 ? ['?', 'Looks too good, check first'] : ev >= 0.05 - 1e-9 ? ['B', 'Good live price'] : ev >= 0 ? ['C', 'Too close to call'] : ev >= -0.05 ? ['D', 'Overpriced'] : ['F', 'Badly overpriced']);
const topGrade = (x) => grade(x.ev, dec(x.price), { books: x.n, list: true, proven: proven() });
const GR = [['A+', 'Bet it. A profit boost on an NBA or NHL player prop at a good price. On the newest test they made 10% in the NBA and 4% in the NHL, so use NBA first.', 'gA'], ['A', 'Good bet. A smaller boost, a boost on a type of bet that hasn\'t been tested, or a list that has made money over 500 picks.', 'gA'], ['B', 'Small bets only. The odds are fair or better, but these broke about even at best on 3,524 tested bets.', 'gB'], ['C', 'Close to fair, but you still lose a little. About -2% on 10,403 tested bets.', 'gC'], ['D', 'Overpriced. About -3% on 42,448.', 'gD'], ['F', 'Don\'t bet it. Badly overpriced, very long odds, or news against it. About -8% on 40,146.', 'gF']];
function openGrades() { $('#sheet').innerHTML = `${topBar()}<div class="in"><h2 class="big">What the grades mean</h2><p class="dim sm" style="margin-bottom:14px">A grade says how good the odds are, not how likely the bet is to win. Even an A+ loses often, so keep every bet small.</p><div class="card">${GR.map(([g, t, c]) => `<div class="grow"><span class="gd big ${c}"><b>${g}</b></span><span>${t}</span></div>`).join('')}</div><h2>Good to know</h2><p class="dim sm">Tested on 614 past NBA, NHL and NFL games, plus every sport from Dec 26 to 29. Game lines use the same rules but weren't tested. Live grades use our live chance and stop at B, because live calls have no proven record yet. The grades don't count hit rate or score, because those didn't make money on past games. No grade means too few books to judge the price, or the odds are old.</p></div>`; const s = $('#sheet'); show(s); s.scrollTop = 0; }
const stale = (v, e) => { const h = (Date.now() - Date.parse(v.p.at)) / 36e5; return !begun(e) && !e.st && h > 2.5 ? `<span class="tag w">Price is ${Math.round(h)}h old, check your book</span>` : ''; };
/** What keeps a lean from being worth betting. */
const lacks = (v) => (v.p.to ? 'a main teammate is out' : v.p.nb < 4 ? `only ${v.p.nb} books agree on a fair price` : v.p.n < 10 ? `only ${v.p.n} games of history` : v.priceEv < 0.015 ? 'the odds barely beat the fair price' : v.ev < 0.05 ? 'the expected return is small' : v.p.lu?.[0] === 'bench' ? 'coming off the bench' : '');
function pickCard(v, b) {
  const e = b.ev[v.p.e];
  return `<article class="card"><button class="pick" data-open="${esc(v.p.i)}"><span class="head">${av(v.p, e)}<span><span class="name">${esc(v.p.p)}</span><span class="dim sm">${esc(meta.sports[v.p.k])} · ${game(e)} · ${when(e)}</span></span><span class="odds"><b class="num">${am(v.best)}</b><small>${esc(meta.books[v.book])}</small></span></span>
  <span class="bet">${esc(pickText(v.p.m, v.p.k, v.side, v.p.l))}</span>${star(v, b)}${meter(v)}<span class="why">${esc(why(v))}${v.priceEv > 0 && !v.steady && !v.p.fe && !v.p.alt && !isStrong(v) && lacks(v) ? ` <b>Lean only: ${esc(lacks(v))}.</b>` : ''}</span>${resTag(v.p, v.side)}${priceTag(v)}${roleTags(v.p)}${v.edge != null ? `<span class="tag g">${sg(v.edge)} edge</span>` : ''}${v.units >= 0.05 ? `<span class="tag">Stake ${v.units.toFixed(2)}u</span>` : ''}</button></article>`;
}
const chips = (b, ks) => { const s = ks || [...new Set(b.props.map((p) => p.k))]; return `<div class="scroll">${[['all', 'All sports'], ...s.map((k) => [k, meta.sports[k]])].map(([k, n]) => `<button class="chip" data-sport="${k}" aria-pressed="${F.sport === k}">${esc(n)}</button>`).join('')}</div>`; };
const seg = (key, cur, xs) => `<div class="seg">${xs.map(([k, n]) => `<button data-${key}="${k}" aria-pressed="${cur === k}">${n}</button>`).join('')}</div>`;

const row = (v, b, n) => { const e = b.ev[v.p.e], x = v[n], rs = result(v.p.res, v.p.l, v.side); return `<button class="item" data-open="${esc(v.p.i)}" data-side="${v.side}">${av(v.p, e)}<span><span class="name">${esc(v.p.p)}</span><span class="l">${esc(pickText(v.p.m, v.p.k, v.side, v.p.l))}</span><span class="m">${rs ? `<b class="${rs === 'win' ? 'go' : rs === 'loss' ? 'no' : ''}">${{ win: 'Hit', loss: 'Missed', push: 'Push', dnp: 'Did not play' }[rs]}</b> · ` : ''}<b>${am(v.best)}</b> · ${v.edge == null ? (v.p.np ? 'bet closed' : inGame(v.p) ? 'in-game odds' : 'no edge') : `<b class="${v.edge > 0.02 ? 'go' : ''}">${sg(v.edge)} edge</b>`} · ${when(e)}</span>${priceTag(v)}</span><span class="hit"><b class="num">${x[1] ? pct(x[0] / x[1]) : '–'}</b><small>${x[0]} of ${x[1]}</small></span></button>`; };
const KINDS = ['First TD', 'Anytime TD', 'Last TD', '2+ TDs', '3+ TDs', '4+ TDs', 'First basket', 'Double-double', 'Triple-double', 'First goal', 'Anytime goal', '2+ goals', 'Hat trick', 'Home runs', '2+ home runs'];
/* ---------- Top plays: one ranked list of prices and numbers that are out of line with the market ---------- */
const ago = (at) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 6e4)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`; };
const betText = (x, e) => (x.id.startsWith('gl:') ? lineText(e, x.m, x.l, x.s) : pickText(x.m, x.k, x.s, x.l));
const lineIs = (x) => (x.m === 'spreads' ? pts(sideLine('spreads', x.main, x.s)) : x.main);
/** How much easier this book's number is than the one most books use, or nothing when it is the same or harder. */
const gapTag = (x) => { const d = lineGap(x); return d > 0 ? `<span class="gap"><b>Better line by ${d}</b> ${esc(meta.books[x.bk])} ${x.m === 'spreads' ? pts(sideLine('spreads', x.l, x.s)) : x.l}, most books ${lineIs(x)}</span>` : ''; };
/** Why this play is on the list, in one sentence. */
function reason(x) {
  const bk = esc(meta.books[x.bk]), low = x.main !== x.l && (x.m === 'spreads' || (x.s ? x.l > x.main : x.l < x.main));
  if (x.slow) return `The market moved ${Math.round(x.slow[1] * 100)} points this way and ${bk} had not followed at the last check.`;
  if (low) return `${bk} has the easier number. Most books are at ${lineIs(x)}.`;
  if (x.main !== x.l) return `${bk} has a harder number than most (${lineIs(x)}), but the odds more than make up for it.`;
  return `${bk} is paying more than ${x.n} other books say it should.`;
}
const SIGNALS = (x) => [['Price', 1], ['Sharp books', x.sharp > 0], ...(x.p ? [['History', x.hist > 0.01]] : [])];
const signalRow = (x) => `<span class="sigs">${SIGNALS(x).map(([n, on]) => `<span class="${on ? 'yes' : ''}">${on ? ico(I.ok) : '<i></i>'}<span>${n}</span><span class="vh">${on ? ' agrees' : ' has no signal'}</span></span>`).join('')}</span>`;
/* ---------- Boost finder ---------- */
const BO = { book: 'fanduel', pct: 30, legs: 1, sport: 'all', ...store.get('boost', {}), hi: 500, on: 0 }; let boosts = [];
const american = (d) => (d >= 2 ? Math.round((d - 1) * 100) : -Math.round(100 / (d - 1)));
/** Every game that day is final, or started five hours ago. The site then opens on the next day. */
const nightOver = (b) => { const xs = Object.values(b.ev); return xs.length > 0 && xs.every((e) => e.st || Date.now() - Date.parse(e.t) > 5 * 36e5); };
/** What a stake is in dollars, from the bankroll in Settings. */
const usd = (u) => { const x = (cfg.bankroll * cfg.unitPct * u) / 100; return '$' + (x >= 10 ? Math.round(x).toLocaleString() : (Math.round(x * 2) / 2).toFixed(x % 1 && Math.round(x * 2) % 2 ? 2 : 0)); };
function openBoost(legs = 1) { Object.assign(BO, { book: 'all', game: 'all', legs, sport: 'all', on: 0, open: 0 }); drawBoost(); const s = $('#sheet'); show(s); s.scrollTop = 0; }
let CORR = null; const sgpOn = () => +BO.legs === 9; // 9 = same-game parlay
fetch('corr.json').then((x) => x.json()).then((x) => { CORR = x; if (sgpOn() && $('#sheet').open && $('#sheet [data-boleg]')) drawBoost(); }).catch(() => {});
/** The best boost bets at one book, proven kinds first. */
function boostPicks(b, book) {
  if (sgpOn()) return boostPlays({ ...b, props: b.props.filter((p) => !isOff(p.e, b.ev[p.e])) }, { same: true, game: BO.game === 'all' ? '' : BO.game, corr: CORR, book, pct: +BO.pct, legs: 3, sport: BO.sport, lo: BO.big ? 5 : 3, hi: BO.big ? 16 : 5, sig });
  const o = { book, pct: +BO.pct, legs: +BO.legs, sport: BO.sport, lo: 2, hi: dec(+BO.hi), sig }, r = boostPlays(b, o); if (+BO.legs > 1) { const t = boostPlays({ ...b, lines: [], props: b.props.filter((p) => TESTED.includes(p.k)) }, o); return t.plays.length ? t : r; }
  const sure = boostPlays({ ...b, lines: [], props: b.props.filter((p) => TESTED.includes(p.k)) }, o).plays.filter((w) => boostGrade(w)[0] === 'A+'), had = new Set(sure.map((w) => w.legs[0].id)); return { ...r, plays: [...sure, ...r.plays.filter((w) => !had.has(w.legs[0].id))] };
}
/** Units for a boosted bet: a quarter of the full Kelly amount. Tested A+ singles go up to 2.5, two-leg parlays stop at 1. */
const boostUnits = (w) => { const k = (w.ev / (w.pay - 1)) * 25; return boostGrade(w)[0] === 'A+' ? Math.max(0.5, Math.min(w.chance < 0.35 ? 1 : 2.5, Math.round(k * 2) / 2)) : w.legs.length === 2 && w.legs.every((x) => TESTED.includes(x.k ?? x.p?.k)) ? Math.max(0.5, Math.min(1, Math.round(k * 2) / 2)) : Math.max(0.1, Math.min(w.chance < 0.35 ? Math.min(0.25, cfg.cap) : cfg.cap, Math.round(k * 20) / 20)); };
/** The best single and the best two-leg parlay for a boost right now, for the first screen. */
function boostTop(b) {
  const o = { pct: +BO.pct, hi: 6, sig }, t = { ...b, lines: [], props: b.props.filter((p) => TESTED.includes(p.k)) }, go = (legs) => myBooks().map((book) => boostPlays(t, { ...o, book, legs, lo: 2 }).plays.find((w) => legs > 1 || boostGrade(w)[0] === 'A+')).filter(Boolean).sort((x, y) => y.ev - x.ev)[0];
  return [go(1), go(2)].filter(Boolean);
}
function drawBoost() {
  const b = board(), ks = Object.keys(meta.sports).filter((k) => b.props.some((p) => p.k === k && !begun(b.ev[p.e]))); if (BO.sport !== 'all' && !ks.includes(BO.sport)) BO.sport = 'all'; if (BO.book !== 'all' && !myBooks().includes(BO.book)) BO.book = 'all';
  const sel = (id, name, opts) => `<label class="pick1"><select data-bo="${id}" aria-label="${name}">${opts.map(([v, n]) => `<option value="${v}" ${String(BO[id]) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>${ico(I.d)}</label>`;
  const units = (w) => (w.same ? 1 : boostUnits(w)), games = Object.entries(b.ev).filter(([id, e]) => !begun(e) && !e.st && !isOff(id, e) && /nba|nhl|nfl|ncaa/.test(e.k) && b.props.some((p) => p.e === id && !p.off)).sort((x, y) => (x[1].t < y[1].t ? -1 : 1)).map(([id, e]) => [id, game(e)]); if (BO.game !== 'all' && !games.some(([id]) => id === BO.game)) BO.game = 'all';
  const all = BO.book === 'all', got = (all ? myBooks() : [BO.book]).map((k) => boostPicks(b, k)), same = sgpOn(), few = !same && +BO.legs > 1 && got.every((r) => r.games < +BO.legs), r = got[0]; boosts = all ? got.map((x) => x.plays[0]).filter(Boolean).sort((x, y) => (boostGrade(y)[0] === 'A+') - (boostGrade(x)[0] === 'A+') || y.ev - x.ev) : r.plays;
  const list = boosts.slice(0, all ? 4 : 3), title = (w) => (w.same ? '3-leg SGP' : w.legs.length > 1 ? `${w.legs.length}-leg parlay` : w.legs[0].p ? w.legs[0].p.p : betText(w.legs[0], b.ev[w.legs[0].e])), bk = (k) => meta.books[k]; if (BO.on >= list.length) BO.on = 0;
  const leg = (x) => { const e = b.ev[x.e]; return `<button class="leg" ${x.p ? `data-open="${esc(x.id)}"` : `data-gl="${esc(x.id)}"`} data-side="${x.s}"><span><span class="name">${esc(x.p ? x.p.p : `${e.a} at ${e.h}`)}</span><span class="dim sm">${esc(betText(x, e))}</span></span><b class="num">${am(x.price)}</b></button>`; };
  const one = (w, i) => { const x = w.legs[0], e = b.ev[x.e], open = i === BO.on, solo = w.legs.length === 1, [g] = boostGrade(w); return `<div class="bopt ${open ? 'open' : ''}"><button class="bhead" data-bon="${i}" aria-expanded="${open}"><span class="gd big g${g[0]}"><b>${g}</b></span><span><span class="name">${esc(title(w))}</span>${solo && !x.p ? '' : `<span class="l">${solo ? esc(betText(x, e)) : esc(w.legs.map((y) => y.p.p.replace(/ (Jr\.?|Sr\.?|II|III|IV)$/, '').split(' ').at(-1)).join(', '))}</span>`}<span class="m">${all ? `<b class="bkn">${esc(bk(w.bk))}</b> · ` : ''}${solo ? `${all ? '' : game(e) + ' · '}${when(e)}` : `${w.same ? `${game(e)} · ` : ''}${pct(w.chance)} to win`}</span></span><span class="hit"><b class="num go">${w.same ? 'About ' : ''}${am(w.same ? Math.round(american(w.d) / 10) * 10 : american(w.pay))}</b><small>${w.same ? 'before boost' : `Was ${am(american(w.d))}`}</small></span></button>
    ${open ? `<div class="bbody">${solo ? `<p class="dim sm">${pct(w.chance)} chance to win, worth ${sg(w.ev)} on average with the boost. <b class="bkn">Bet ${usd(units(w))} to win ${usd(units(w) * (w.pay - 1))}.</b></p>${goBook(x.bk || w.bk, x.e, x.id, x.l, x.s, x.price)}` : w.same ? `${w.legs.map(leg).join('')}<label class="sgl">Odds on your slip, before the boost<input inputmode="numeric" data-sgp="${i}" placeholder="Like +${Math.round(american(w.d) / 10) * 10}" aria-label="Odds on your slip"></label><p class="sm sgv" data-sgv>Bet it only at <b>${am(american(w.floor))} or longer</b>. Books reprice same-game parlays, so your slip decides.</p>` : `${w.legs.map(leg).join('')}<p class="dim sm">${pct(w.chance)} to win. <b class="bkn">Bet ${usd(units(w))} to win ${usd(units(w) * (w.pay - 1))}.</b></p>`}<div class="two"><button class="btn" data-boost="${i}" data-units="${units(w)}">Add to My bets</button>${solo ? `<button class="btn alt" ${x.p ? `data-open="${esc(x.id)}"` : `data-gl="${esc(x.id)}"`} data-side="${x.s}">See stats</button>` : ''}</div></div>` : ''}</div>`; };
  $('#sheet').innerHTML = `${topBar()}<div class="in"><h2 class="big">Use a profit boost</h2>
  <div class="seg" role="group" aria-label="Boost size" style="margin:0 0 14px">${[...new Set([20, 25, 30, 50, +BO.pct])].sort((x, y) => x - y).map((n) => `<button data-bopct="${n}" aria-pressed="${+BO.pct === n}">${n}%</button>`).join('')}</div>
  <div class="seg" role="group" aria-label="Bet type" style="margin:0 0 14px">${[[1, 'Single'], [2, '2 legs'], [3, '3 legs'], [9, 'SGP']].map(([n, t]) => `<button data-boleg="${n}" aria-pressed="${+BO.legs === n}">${t}</button>`).join('')}</div>
  ${same ? `<div class="bo4" style="margin-bottom:12px">${sel('game', 'Game', [['all', 'Any game'], ...games])}${sel('book', 'Book', [['all', 'All my books'], ...myBooks().map((k) => [k, bk(k)])])}</div><div class="seg" role="group" aria-label="Payout" style="margin:0 0 14px">${[[0, 'Easier to hit'], [1, 'Bigger payout']].map(([n, t]) => `<button data-bobig="${n}" aria-pressed="${+!!BO.big === n}">${t}</button>`).join('')}</div>` : ''}
  ${list.length ? `<div class="card blist">${list.map(one).join('')}</div><p class="dim sm">${same ? 'Build it in your book, then type the odds here. Chances allow for how the players move together. On the last five days, they said 14% would win and 15% did (646 parlays).' : `${all && +BO.legs === 1 ? 'The best bet at each of your books.' : 'Best one first.'} Use it only with a boost, and check that the odds still match before you bet.`}</p>`
    : `<div class="card blist">${empty(few ? 'Not enough games yet' : 'Nothing good yet', same ? 'No three legs in this game are priced well enough. Try the other payout, another book or another game.' : few ? `Only ${r.games} game${r.games === 1 ? ' has' : 's have'} priced bets, and each leg needs its own game. Try fewer legs.` : 'Books post most props in the afternoon. Check again an hour or two before the games.')}</div>`}
  <details class="more1" ${BO.open ? 'open' : ''} data-boopen><summary>One book, one sport or another size</summary><div class="bo4">${sel('book', 'Book', [['all', 'All my books'], ...myBooks().map((k) => [k, bk(k)])])}${sel('pct', 'Boost size', [10, 15, 20, 25, 30, 33, 40, 50, 75, 100].map((n) => [n, n + '%']))}${sel('legs', 'Bet type', [[1, 'Single'], [2, '2 legs'], [3, '3 legs'], [4, '4 legs']])}${sel('sport', 'Sport', [['all', 'Any sport'], ...ks.map((k) => [k, meta.sports[k]])])}</div></details>
  <button class="item card recrow" data-act="lock" style="margin-top:14px"><span><span class="name">Lock in a profit instead</span><span class="m">Cover both sides and keep a few dollars either way</span></span>${ico(I.r)}</button>
  ${recBox('boost')}<details class="more1"><summary>How this works</summary><p class="dim sm">Every bet here is +100 or longer, because most boosts require it. On the first 246 past NBA and NHL games, the best three singles in each game made 13% to 15% with a 30% boost. On new games the NBA made 10% and the NHL 4%, which is not proven by itself. The NFL lost 9% on 135, too few to judge. The five best of each day made 3% to 12%. Two legs pay more: average pairs of fairly priced bets made 21%, against 13% for singles. The exact top pairs only broke even though, so bet less on them. Three legs made about 17% on average and are much harder to hit. For same-game parlays, the odds on your slip decide.</p></details></div>`;
}
/** One long shot a day for a few dollars, with its own record, so it is clear whether the idea makes money. */
function openSwing() {
  const b = board(), w = b.sw, r = w ? pairResult(b, w) : 0, on = w && w.legs.some((x) => !b.ev[x.e] || begun(b.ev[x.e])), had = w && bets.some((x) => x.swing && x.date === date);
  const news = w && !on ? w.legs.map((x) => { const p = every(b).find((y) => y.i === x.i); return !p || p.off ? `${x.who} is no longer listed.` : hold(b, view(p, x.s), { l: x.l }) ? `Check the news on ${x.who}.` : ''; }).filter(Boolean) : [];
  const leg = (x) => { const e = b.ev[x.e], p = every(b).find((y) => y.i === x.i); return `<button class="leg" data-open="${esc(x.i)}" data-side="${x.s}"><span><span class="name">${esc(x.who)}</span><span class="dim sm">${esc(pickText(x.m, x.k, x.s, x.l))}${e ? ` · ${when(e)}` : ''}${typeof p?.res === 'number' ? ` · finished with ${p.res}` : ''}</span></span><b class="num">${am(x.price)}</b></button>`; };
  $('#sheet').innerHTML = `${topBar()}<div class="in"><h2 class="big">Big swing</h2><p class="dim sm" style="margin-bottom:12px">One long shot a day for ${usd(0.5)} or less. It is still a test, so expect to lose most days.</p>${recBox('swing')}
  ${w ? `<div class="card blist"><div class="bbody" style="padding-top:14px"><div class="phd2"><span><b class="name" style="display:block">2-leg parlay</b><span class="dim sm">${esc(meta.books[w.bk])}</span></span><span class="hit"><b class="num go">${am(american(w.pay))}</b><small>${r ? (r > 0 ? 'Won' : 'Lost') : `${usd(0.5)} pays ${usd(0.5 * w.pay)}`}</small></span></div>${w.legs.map(leg).join('')}<p class="dim sm" style="margin:12px 0">About ${pct(w.chance)} to win, or 1 day in ${Math.round(1 / w.chance)}.</p>${news.length ? `<p class="no sm">${esc(news.join(' '))} Skip it today.</p>` : ''}${on || had ? `<p class="dim sm">${had ? 'This is in My bets.' : 'Closed. A game has started.'}</p>` : `<button class="btn" data-act="addswing">Add to My bets</button>`}</div></div><p class="dim sm">Both legs must go on one parlay slip at ${esc(meta.books[w.bk])}. Skip it if the odds are lower there.</p>`
    : `<div class="card blist">${empty('Not picked yet', "It is chosen about 4:30 PM ET on weekdays and 11 AM on weekends, once books have posted odds. Some days nothing is good enough.")}</div>`}
  <details class="more1"><summary>Why only two legs</summary><p class="dim sm">We replayed this rule on past NBA and NHL games. Three legs won 3 of 58 and four legs won 0 of 50. Two legs won 13 of 76 and still lost about 10%, which is too close to call. The record above decides whether this stays.</p></details></div>`;
  const s = $('#sheet'); if (!s.open) show(s); s.scrollTop = 0;
}
function addSwing() {
  const b = board(), w = b.sw; if (!w || w.legs.some((x) => !b.ev[x.e] || begun(b.ev[x.e]))) return toast('A game has started');
  bets.push({ date, k: w.legs[0].k, m: w.legs[0].m, side: w.legs[0].s, line: w.legs[0].l, price: american(w.pay), units: 0.5, book: w.bk, at: Date.now(), swing: 1, id: 'parlay:' + Date.now(), player: '2-leg parlay', legs: w.legs.map((x) => ({ i: x.i, l: x.l, s: x.s, price: x.price, t: `${x.who}, ${pickText(x.m, x.k, x.s, x.l)}` })) });
  if (store.set('bets', bets)) { $('#sheet').close(); toast('Added to My bets'); markSoon(); }
}
/** Judges the odds typed from the slip against the chance of all three legs. */
document.addEventListener('input', (e) => { const n = e.target.dataset?.sgp; if (n == null) return; const w = boosts[+n], v = parseInt(String(e.target.value).replace(/[^\d-]/g, ''), 10), out = e.target.closest('.bbody').querySelector('[data-sgv]'); w.slip = Math.abs(v) >= 100 ? v : null; if (!w.slip) { out.className = 'sm sgv'; out.innerHTML = `Bet it only at <b>${am(american(w.floor))} or longer</b>. Books reprice same-game parlays, so your slip decides.`; return; }
  const d = dec(w.slip), pay = boosted(d, +BO.pct), ev = w.chance * pay - 1, ok = d >= w.floor - 0.005; out.className = `sm sgv ${ok ? 'yes' : 'nope'}`; out.innerHTML = ok ? `<b>Good with your boost.</b> ${usd(1)} wins ${usd(pay - 1)}, worth ${sg(ev)} on average.` : `<b>Pass.</b> You need ${am(american(w.floor))} or longer for this one.`; });
function addBoost(i, units) {
  if (boosts[i].same) { if (!boosts[i].slip) return toast('Type the odds from your slip first'); boosts[i].pay = boosted(dec(boosts[i].slip), +BO.pct); }
  const w = boosts[i], b = board(), one = w.legs.length === 1, x = w.legs[0]; if (w.legs.some((l) => begun(b.ev[l.e]))) return toast('A game has started');
  const price = american(w.pay), base = { date, k: x.k, m: x.m, side: x.s, line: x.l, price, units, book: w.bk, at: Date.now(), boost: +BO.pct }, e = b.ev[x.e];
  bets.push(!one ? { ...base, id: 'parlay:' + Date.now(), player: `${w.legs.length}-leg parlay`, legs: w.legs.map((l) => ({ i: l.id, l: l.l, s: l.s, price: l.price, t: `${l.p.p}, ${betText(l, b.ev[l.e])}` })) } : x.p ? { ...base, id: x.id, player: x.p.p } : { ...base, id: x.id, gl: 1, e: x.e, player: `${e.a} at ${e.h}`, t: betText(x, e) });
  if (store.set('bets', bets)) { $('#sheet').close(); toast('Added to My bets'); markSoon(); }
}
/* ---------- Lock in a profit: the promo on one side, cash on the other side at a second book ---------- */
const LK = { kind: 'boost', pct: 30, stake: 25, book: 'draftkings', ...store.get('lock', {}) };
function openLock() { LK.on = 0; if (!myBooks().includes(LK.book)) LK.book = myBooks()[0]; drawLock(); const s = $('#sheet'); if (!s.open) show(s); s.scrollTop = 0; }
function drawLock() {
  const b = board(), c = (x) => '$' + x.toFixed(2), bk = (k) => esc(meta.books[k]), none = LK.kind === 'none', bonus = LK.kind === 'bonus', ok = (e, at) => b.ev[e] && !begun(b.ev[e]) && !b.ev[e].st && !isOff(e, b.ev[e]) && Date.now() - Date.parse(at) < 45 * 6e4;
  const seg = (id, name, xs) => `<div class="seg" role="group" aria-label="${name}" style="margin:0 0 12px">${xs.map(([v, t]) => `<button data-lk="${id}" data-v="${v}" aria-pressed="${String(LK[id]) === String(v)}">${t}</button>`).join('')}</div>`;
  const xs = lockIn(b, { books: myBooks(), book: none ? null : LK.book, kind: LK.kind, pct: +LK.pct, stake: +LK.stake, cap: LK.stake * (bonus ? 4 : 2.4), ok }).slice(0, 3);
  const row = (x, i) => { const e = b.ev[x.e], t = (s) => betText({ ...x, s }, e), a = LK.kind === 'boost' ? american(boosted(dec(x.price), +LK.pct)) : x.price, open = i === (LK.on ?? 0);
    return `<div class="bopt ${open ? 'open' : ''}"><button class="bhead lkh" data-lkon="${i}" aria-expanded="${open}"><span><span class="name">${esc(x.p ? x.p.p : `${e.a} at ${e.h}`)}</span><span class="l">${x.m === 'h2h' ? 'Moneyline, both teams' : x.m === 'spreads' ? `Spread, ${esc(t(x.s))} and the other side` : `${esc(t(x.s))} and ${esc(t(1 - x.s).replace(/ .*/, '').toLowerCase())}`}</span><span class="m">${bk(x.bk)} and ${bk(x.bk2)} · ${when(e)}</span></span><span class="hit"><b class="num go">+${c(x.win)}</b><small>either way</small></span></button>
    ${open ? `<div class="bbody"><ol class="lks"><li><b>${bk(x.bk)}:</b> ${c(+LK.stake)}${bonus ? ' bonus bet' : ''} on ${esc(t(x.s))} at ${am(x.price)}${LK.kind === 'boost' ? `, ${am(a)} with the boost` : ''}</li><li><b>${bk(x.bk2)}:</b> ${c(x.hedge)} cash on ${esc(t(1 - x.s))} at ${am(x.price2)}</li></ol>${goBook(x.bk, x.e, x.id, x.l, x.s, x.price)}${goBook(x.bk2, x.e, x.id, x.l, 1 - x.s, x.price2)}</div>` : ''}</div>`; };
  $('#sheet').innerHTML = `${topBar()}<div class="in"><h2 class="big">Lock in a profit</h2><p class="dim sm" style="margin-bottom:14px">Bet one side with your promo and the other side with cash at a second book. You keep about the same amount no matter who wins.</p>
  ${seg('kind', 'Promo', [['boost', 'Profit boost'], ['bonus', 'Bonus bet'], ['none', 'No promo']])}${LK.kind === 'boost' ? seg('pct', 'Boost size', [20, 25, 30, 50].map((n) => [n, n + '%'])) : ''}${seg('stake', bonus ? 'Bonus bet amount' : 'First bet', [5, 10, 25, 50].map((n) => [n, '$' + n]))}${none ? '' : seg('book', 'Book with the promo', myBooks().map((k) => [k, { draftkings: 'DK', betmgm: 'MGM', betrivers: 'Rivers' }[k] || bk(k)]))}
  ${xs.length ? `<div class="card blist">${xs.map(row).join('')}</div>` : `<div class="card">${empty(none ? 'None right now' : 'Nothing to lock in yet', none ? 'Without a promo these are rare and pay cents. They showed up at each book on about 2 nights in 3.' : 'This needs fresh odds at two of your books. Look again about 30 minutes before the games.')}</div>`}
  <h2>Before you place it</h2><div class="card"><ul class="pbn lkn"><li>Open both slips first. Place them only if both odds still match.</li><li>Place the promo bet first, then the cash bet right away.</li><li>Your boost has to allow a single. Ones that need a parlay or SGP won't work here.</li><li>Check each book's rule if the player sits out. Both bets are usually refunded, but if only one is, the other is a normal bet that can lose.</li></ul></div>
  <details class="more1"><summary>How often it was there</summary><p class="dim sm">Checked on 64 nights with the odds from just before the games. A 30% boost on $25 locked in something on every night at DraftKings, FanDuel and BetMGM, and on 57 at BetRivers. The third best was usually about $3.50, with a second bet of about $35 to $40. A $10 bonus bet usually turned into about $6 in cash. Some of those odds could have changed before you got both bets in. Books can also limit accounts that do this a lot.</p></details></div>`;
  fillBooks();
}
let tops = [];
const topsFor = (b) => topPlays(b, { books: myBooks(), sig });
function playCard(x, b, i) {
  const e = b.ev[x.e], f = fairOdds(x.fair);
  return `<article class="card"><button class="pick play" data-top="${i}"><span class="phd"><span><span class="name">${esc(x.p ? x.p.p : `${e.a} at ${e.h}`)}${x.p && x.l === x.p.l ? star(view(x.p, x.s), b) : ''}</span><span class="dim sm">${esc(meta.sports[x.k])}${x.p ? ` · ${game(e)}` : ''} · ${when(e)}</span></span>${gtag(topGrade(x))}</span>
  <span class="deal"><span class="bet">${esc(betText(x, e))}</span><span class="odds"><b class="num">${am(x.price)}</b><small>${esc(meta.books[x.bk])}</small></span></span>
  <span class="trio"><span><b class="num">${am(f)}</b><small>Fair odds</small></span><span><b class="num go">${sg(x.ev)}</b><small>Advantage</small></span><span><b class="num">${usd(x.units)}</b><small>Bet size</small></span></span>
  ${gapTag(x) || `<span class="why">${reason(x)}</span>`}${signalRow(x)}</button></article>`;
}
const sumPlays = (g) => Object.values(report).reduce((a, d) => { for (const [k, x] of Object.entries(d.plays || {})) if (g ? k === g : !k.startsWith('book ')) x.forEach((v, i) => (a[i] += v)); return a; }, [0, 0, 0, 0, 0, 0, 0]);
/** News that has come up on a bet he logged, before its game starts. */
const betNews = (x) => { if (x.gl || x.legs || x.live) return null; const b = boards[x.date], p = b && every(b).find((y) => y.i === x.id), e = p && b.ev[p.e]; return !e || begun(e) || e.st || p.off ? null : hold(b, view(p, x.side), { l: x.line }); };
let bestN = 5, topN = 3, topF = false;
/** One line per bet. The reasons are on the bet's own page. */
const playRow = (x, b, i) => { const e = b.ev[x.e], g = topGrade(x), why = x.p && hold(b, view(x.p, x.s), { l: x.l }); return `<button class="item tr" data-top="${i}"><span class="gd g${g?.[0]?.[0] || 'n'}"><b>${g?.[0] || '–'}</b></span><span><span class="name">${esc(x.p ? x.p.p : `${e.a} at ${e.h}`)}</span><span class="l">${esc(betText(x, e))}</span><span class="m">${why ? '<b class="warnt">Check news</b> · ' : ''}${esc(meta.sports[x.k])} · ${when(e)}</span></span><span class="hit"><b class="num">${am(x.price)}</b><small>${esc(meta.books[x.bk])}</small></span></button>`; };
const boostRow = (w, b) => { const g = boostGrade(w)[0], one = w.legs.length === 1, x = w.legs[0], u = boostUnits(w), last = (n) => n.replace(/ (Jr\.?|Sr\.?|II|III|IV)$/, '').split(' ').at(-1); return `<button class="item tr" data-act="boost" data-legs="${w.legs.length}"><span class="gd g${g[0]}"><b>${g}</b></span><span><span class="name">${one ? esc(x.p.p) : '2-leg parlay'}</span><span class="l">${esc(one ? betText(x, b.ev[x.e]) : w.legs.map((y) => last(y.p.p)).join(' and '))}</span><span class="m">${usd(u)} wins ${usd(u * (w.pay - 1))}</span></span><span class="hit"><b class="num go">${am(american(w.pay))}</b><small>${esc(meta.books[w.bk])}</small></span></button>`; };
/** The daily routine. Only steps that past games or plain limits support; the check times follow today's games. */
function playbook() {
  const n0 = boards[etNow()], b = n0 && !nightOver(n0) ? n0 : board(), hm = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), ts = Object.values(b?.ev || {}).filter((e) => TESTED.includes(e.k) || e.k === 'football_nfl').map((e) => Date.parse(e.t)).filter((t) => t > Date.now()).sort((x, y) => x - y);
  const waves = []; for (const t of ts) if (!waves.length || t - waves.at(-1) > 2.5 * 36e5) waves.push(t);
  const when1 = waves.length ? `Good times to look today: <b>${waves.slice(0, 3).map((t) => hm(t - 30 * 6e4)).join(', ')}</b>.` : 'No NBA, NHL or NFL games are left to start today.', good = findings(report).filter((x) => x[1] > 0 && /making money|: winning/.test(x[2]));
  const step = (n, h, t) => `<li><b class="num">${n}</b><span><b>${h}</b><span>${t}</span></span></li>`;
  return `<p class="dim sm" style="margin-bottom:12px">Nobody wins every day. This keeps you on the bets that tested best and off the ones that lose.</p><div class="card"><ol class="pbk">
  ${step(1, "Set the day's limit first", `${usd(5 / cfg.unitPct)} today, boosts included. That is 5% of your bankroll. When it is gone, stop.`)}
  ${step(2, 'Look about 30 minutes before games', `By then lineups are mostly out and more books have odds. ${when1}`)}
  ${step(3, 'Use every profit boost on an A+ single', `Up to ${usd(2.5)} each. NBA first. It is the only thing that clearly made money on past games twice: 10% on the newest 1,843 bets with a 30% boost.`)}
  ${step(4, 'No boost? Two small bets at most', `From Best prices, ${usd(0.5)} each. ${good.length ? `Proven so far: ${esc(good.map((x) => x[2].split(':')[0]).join(', '))}.` : 'Nothing without a boost has been proven yet.'}`)}
  ${step(5, 'Check three things before you place it', "Your book's odds match or beat the site, there is no news flag, and you don't already have a bet on that player.")}
  ${step(6, 'Add it to My bets', 'With the odds and amount you really got. That is how you find out if it is working for you.')}
  ${step(7, "Nothing good? Don't bet", 'Skipping a day costs nothing. Bad bets do.')}
  ${step(8, 'Recount every Sunday', `Update your bankroll under More, Bankroll and limits. Every bet size follows it. It is set to $${(+cfg.bankroll).toLocaleString()} now.`)}</ol></div>
  <button class="item card recrow" data-act="boost" style="margin-top:14px"><span><span class="name">Have a profit boost?</span><span class="m">See the best bet to use it on</span></span>${ico(I.r)}</button>
  <button class="item card recrow" data-act="lock" style="margin-top:10px"><span><span class="name">Lock in a profit</span><span class="m">Turn a boost or bonus bet into cash either way</span></span>${ico(I.r)}</button>
  <h2>Never</h2><div class="card"><ul class="pbn"><li>Bet a D or F grade. F grades lost about 8% on 40,146 tested bets.</li><li>Bet more to win back a loss.</li><li>Take odds longer than +300, or parlays without a boost. The one exception is the daily big swing, at $5 or less.</li><li>Bet just because a player is hot. NBA bets that hit 8 or more of the last 10 lost about 9% on 1,205 new tests.</li><li>Raise your bet size after a good night. Wait for a list to say Making money.</li></ul></div>`;
}
/** News on a bet he already logged comes before everything else. */
const betWarn = () => { const xs = bets.filter((x) => !x.done && x.date === date && betNews(x)); return xs.length ? `<button class="warnbox" data-tab="bets"><b>News on ${xs.length === 1 ? 'one of your bets' : `${xs.length} of your bets`}</b>${esc(xs.map((x) => x.player).join(', '))}. Tap to see it.</button>` : ''; };
/** Every bet scoring +3 or better, any sport, one per player. Lives under More, since scores lost money on past games. */
function bestNow(b) {
  const go = (p) => begun(b.ev[p.e]) || b.ev[p.e].st, ps = b.props.filter((p) => F.sport === 'all' || p.k === F.sport), by = new Map(ps.map((p) => [p.i, p])), up = bestList(b, ps.filter((p) => !go(p)), { books: myBooks(), steps: sig.steps, skip: (p) => !!yn(p.k, p.m, p.l) }).filter((x) => !ckOn() || passes(x.v, b));
  const past = (b.bp || []).filter((x) => by.has(x.i) && go(by.get(x.i))).map((x) => ({ ...x, r: result(by.get(x.i).res, x.l, x.s) })), n = (r) => past.filter((x) => x.r === r).length;
  const row = ({ v, net: k, good, bad, strong }) => { const p = v.p, e = b.ev[p.e]; return `<button class="item hrow" data-open="${esc(p.i)}" data-side="${v.side}"><span class="rate"><b class="num go">+${k}</b>${strong && !/[DF]/.test(gradeOf(v, b)?.[0]) ? '<span class="strong">Strong</span>' : `<small>${good} to ${bad}</small>`}</span><span><span class="name">${esc(p.p)}</span><span class="l">${esc(pickText(p.m, p.k, v.side, p.l))}</span><span class="m">${when(e)} · ${game(e)}</span>${priceTag(v)}</span><span class="hit"><b class="num">${am(v.best)}</b><small>${esc(meta.books[v.book])}</small></span></button>`; };
  const pulled = (b.bp || []).filter((x) => x.out && (x.top || x.net >= 5) && by.has(x.i) && !go(by.get(x.i))).sort((x, y) => (x.out[2] < y.out[2] ? 1 : -1));
  const cut = pulled.length ? `<h2>Pulled</h2><p class="dim sm" style="margin-bottom:10px">These were on the list earlier. Something changed.</p>${recBox('pulled')}<div class="card">${pulled.map((x) => { const p = by.get(x.i); return `<button class="item" data-open="${esc(x.i)}" data-side="${x.s}"><span><span class="name">${esc(x.who)}</span><span class="l">${esc(pickText(p.m, p.k, x.s, x.l))}</span><span class="m full"><b class="no">${esc(x.out[0])}.</b> ${esc(x.out[1])}</span></span></button>`; }).join('')}</div>` : '';
  return `<p class="dim sm" style="margin-bottom:10px">Form, matchup and news, scored for and against. Research only: scores of 3 or more lost about 3% on 1,128 past bets.</p>${recBox('best')}<div class="card">${up.length ? up.slice(0, bestN).map(row).join('') : empty('Nothing scores high enough', '' + (ckOn() ? 'Nothing here passes the switches above.' : 'No upcoming bet reaches +3 right now. Skipping is fine.'))}</div>${up.length > bestN ? `<button class="btn alt" data-act="bmore">Show more of ${up.length}</button>` : ''}${cut}${past.length ? `<p class="dim sm">This day, already started: ${n('win')} won, ${n('loss')} lost, ${past.length - n('win') - n('loss')} open or void.</p>` : ''}`;
}
function drawTop(head, b) {
  const inSport = (x) => F.sport === 'all' || x.k === F.sport; tops = topsFor(b).filter(inSport); const total = tops.length; if (ckOn()) tops = tops.filter((x) => topPasses(x, b));
  const up = Object.entries(b.ev).filter(([id, e]) => !begun(e) && !e.st && !isOff(id, e) && (F.sport === 'all' || e.k === F.sport)).length, at = Math.max(0, ...b.props.filter((p) => inSport(p) && !begun(b.ev[p.e])).map((p) => Date.parse(p.at) || 0));
  const past = (b.pk || []).filter((x) => !x.held && b.ev[x.e] && begun(b.ev[x.e]) && !isOff(x.e, b.ev[x.e]) && inSport(x)).sort((x, y) => (b.ev[x.e].t < b.ev[y.e].t ? -1 : 1));
  const done = (x) => { const e = b.ev[x.e], p = x.id.startsWith('gl:') ? null : every(b).find((y) => y.i === x.id); return `<button class="item" ${p ? `data-open="${esc(x.id)}" data-side="${x.s}"` : `data-gl="${esc(x.id)}" data-side="${x.s}"`}><span><span class="name">${esc(p ? p.p : `${e.a} at ${e.h}`)}</span><span class="l">${esc(betText(x, e))}</span><span class="m">${am(x.price)} ${esc(meta.books[x.bk])}${x.clv == null ? '' : ` · <b class="${x.clv >= 0 ? 'go' : 'no'}">${sg(x.clv)}</b> at close`}</span></span><span class="hit"><b class="${x.r === 'win' ? 'go' : x.r === 'loss' ? 'no' : ''}">${{ win: 'Won', loss: 'Lost', push: 'Push', void: 'Void' }[x.r] || 'Open'}</b></span></button>`; };
  const wait = (x) => !!(x.p && hold(b, view(x.p, x.s), { l: x.l })); tops = [...tops.filter((x) => !wait(x)), ...tops.filter(wait)]; // bets with news to check go last
  const bs = up ? boostTop(b) : [], swing = up || b.sw ? `<button class="item" data-act="swing"><span><span class="name">Big swing of the day</span><span class="m">${b.sw ? `${am(american(b.sw.pay))} at ${esc(meta.books[b.sw.bk])}, ${usd(0.5)} or less` : 'Not picked yet'}</span></span>${ico(I.r)}</button>` : '', link = (act, n, m) => `<button class="item" data-act="${act}"><span><span class="name">${n}</span><span class="m">${m}</span></span>${ico(I.r)}</button>`;
  const all = ckOn() && up ? ckAll(b).length : 0, every1 = all ? `<button class="btn alt" data-act="ckall">See all ${all} bets that pass</button>` : '';
  const rec = listSums((d) => d >= LOCKED).prices, won = (meta.news || []).filter((x) => x.w > 0 && /making money|winning|passed/i.test(x.t)), n = [F.sport !== 'all', CK.hot, CK.price, CK.news].filter(Boolean).length;
  $('#main').innerHTML = head + betWarn() + won.slice(0, 1).map(findCard).join('') +
    `<div class="ghead th"><h2>With a ${+BO.pct}% boost</h2><button class="see" data-act="boost">See all</button></div><div class="card">${bs.length ? bs.map((w) => boostRow(w, b)).join('') : `<button class="item" data-act="boost"><span><span class="name">Nothing good enough yet</span><span class="m">Check again closer to game time</span></span>${ico(I.r)}</button>`}</div>` +
    `<div class="ghead th"><h2>Without a boost</h2><button class="see" data-act="tfil" aria-expanded="${topF || n > 0}">Filter${n ? ` (${n})` : ''}</button></div>` + every1 +
    (tops.length ? `<div class="card">${tops.slice(0, topN).map((x, i) => playRow(x, b, i)).join('')}</div>${tops.length > topN ? `<button class="btn alt" data-act="tmore">Show all ${tops.length}</button>` : ''}<p class="dim sm" style="margin-top:12px">${usd(0.5)} each, two at most.${at ? ` Odds from ${ago(new Date(at))}.` : ''}</p>` :
      `<div class="card">${empty(up ? (total ? 'None pass your checks' : 'No plays right now') : 'No upcoming games', up ? total ? `${total} play${total > 1 ? 's are' : ' is'} hidden by your filters.` : `None of your books is out of line on ${up} upcoming game${up === 1 ? '' : 's'}. More show up as game time gets closer.` : 'Every game on this day has started.')}</div>${!up && meta.dates.find((d) => d > date) ? `<button class="btn" data-date="${meta.dates.find((d) => d > date)}">See ${dayName(meta.dates.find((d) => d > date))}'s plays</button>` : ''}`) +
    `<div class="card" style="margin-top:22px">${swing}${link('score', 'Track record', rec?.[4] ? `${rec[5]}-${rec[4] - rec[5]}, ${rec[7] > 0 ? '+' : ''}${rec[7].toFixed(1)}u without a boost since Dec 30` : 'How every list is doing')}${link('play', 'Daily playbook', 'When to look and how much to bet')}${link('grades', 'What grades mean', 'From A+ to F')}</div>` +
    (past.length ? `<details class="more1 pastd"><summary>${date === etNow() ? 'Already started' : 'How they did'} (${past.length})</summary><div class="card">${past.map(done).join('')}</div></details>` : '');
}
/** A top play opens the full page for that prop or line, set to the exact number, side and book. */
function openTop(i) {
  const x = tops[i]; if (!x) return;
  if (!x.p) return openLine(x.id, x.s, x.w == null ? x : undefined); // a windy under is picked for the wind, not the price
  seq = []; at = -1; openSheet(x.id, x.s, x);
}
function verdict(x) {
  const floor = am(fairOdds(x.fair / (1 + RULES.ev / 2)));
  return `<div class="verdict go"><b>${esc(betText(x, board().ev[x.e]))} at ${am(x.price)}</b><span>${reason(x)} Pass if the odds are worse than ${floor}.</span></div>${signalRow(x)}`;
}
/* ---------- Longshots: a few needles that pass every check, then the big plays ranked by hit rate times payout ---------- */
const LO = { n: 10, ...store.get('longs', {}) }; let longN = 10;
const noBet = (p) => !!yn(p.k, p.m, p.l);
function drawLong(head, b) {
  const inS = (p) => F.sport === 'all' || p.k === F.sport, go = (p) => !!(begun(b.ev[p.e]) || b.ev[p.e].st), books = myBooks(), byId = new Map(b.props.map((p) => [p.i, p]));
  const row = ({ p, side, price, bk, w, n, why, l = p.l }) => { const r = result(p.res, l, side), e = b.ev[p.e]; return `<button class="item hrow" data-open="${esc(p.i)}" data-side="${side}"><span class="rate"><b class="num">${pct(w / n)}</b><small>${w}/${n}</small></span><span><span class="name">${esc(p.p)}${l === p.l ? star(view(p, side), b) : ''}</span><span class="l">${esc(pickText(p.m, p.k, side, l))}</span><span class="m">${why || `${esc(meta.sports[p.k])} · ${when(e)} · ${game(e)}`}</span></span><span class="hit"><b class="num">${am(price)}</b><small>${r ? `<b class="${r === 'win' ? 'go' : r === 'loss' ? 'no' : ''}">${{ win: 'Won', loss: 'Lost', push: 'Push', dnp: 'Void' }[r]}</b>` : esc(meta.books[bk])}</small></span></button>`; };
  const nd = (b.nd ? b.nd.map((x) => ({ ...x, p: byId.get(x.i) })).filter((x) => x.p) : needles(b.props.filter((p) => !go(p)), { books, skip: noBet }).map(({ v, shots, sharp }) => ({ p: v.p, s: v.side, l: v.p.l, price: v.best, bk: v.book, w: v.l10[0], n: v.l10[1], sw: v.season[0], sn: v.season[1], shots, sharp }))).filter((x) => inS(x.p));
  const why = (x) => `Season ${x.sw}/${x.sn}${x.shots ? ` · ${x.shots.toFixed(1)} shots a game` : ''} · ${when(b.ev[x.p.e])} · ${game(b.ev[x.p.e])}`;
  const pool = b.props.filter((p) => b.ev[p.e].late !== 'live' && inS(p)), base = bigList(pool, { books, n: LO.n, skip: noBet }), ord = (m) => (KINDS.indexOf(m) + 1 || 99);
  const kinds = [...new Set(pool.filter((p) => !p.off).map((p) => lab(p.k, p.m)))].sort((x, y) => ord(x) - ord(y) || (x < y ? -1 : 1)); if (F.lm && !kinds.includes(F.lm)) F.lm = '';
  const list = F.lm ? bigList(pool, { books, n: LO.n, skip: noBet, only: (p) => lab(p.k, p.m) === F.lm }) : base, big = ({ v, w, n }) => row({ p: v.p, side: v.side, price: v.best, bk: v.book, w, n });
  const top = F.lm ? [] : list.filter((x) => x.spot <= 2), rest = (F.lm ? list : list.filter((x) => x.spot > 2)).filter((x) => date < etNow() || !go(x.v.p) || F.lm), first = F.lm === 'First TD' ? Object.values(b.ev).filter((e) => e.f1 && inS({ k: e.k })) : [];
  $('#main').innerHTML = head + (F.lm ? '' : `<h2 style="margin-top:6px">Needles</h2><p class="dim sm" style="margin-bottom:10px">Up to three a day, +120 to +250, that pass every check: recent form, season form and price.${b.nd || !nd.length ? '' : ' Not final yet.'}</p>${recBox('needles')}<div class="card">${nd.length ? nd.map((x) => row({ ...x, side: x.s, why: why(x) })).join('') : empty('No needles today', 'Nothing passes every check. The big plays below are still open.')}</div>`) +
    `<div class="ghead" ${F.lm ? 'style="margin-top:6px"' : ''}><h2>Big plays</h2><label class="see typ">${esc(F.lm || 'All types')}${ico(I.d)}<select data-lt aria-label="Bet type"><option value="">All types</option>${kinds.map((m) => `<option ${m === F.lm ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label></div>
    <p class="dim sm">+120 and longer, ranked by hit rate times payout.</p><div class="count dim sm"><span class="flip">${[[10, 'Last 10'], [5, 'Last 5']].map(([k, n]) => `<button data-ln="${k}" aria-pressed="${LO.n === k}">${n}</button>`).join('')}</span></div>` +
    (first.length ? `<div class="card pad">${first.map((e) => `<div class="fact"><span>${game(e)} first TD</span><span class="go">${esc(e.f1[1])}</span></div>`).join('')}</div>` : '') +
    (!list.length ? `<div class="card">${empty('Nothing here yet', F.lm ? 'No one has hit this in 40% of recent games at these odds.' : 'Plays show up as books post them.')}</div>` : (top.length ? `<h3 class="grp">Top 2 in each sport</h3>${recBox('t' + LO.n)}<div class="card">${top.sort((x, y) => go(x.v.p) - go(y.v.p) || (F.sport === 'all' ? y.score - x.score : x.spot - y.spot)).map(big).join('')}</div>` : '') +
      (rest.length && F.lm ? `${F.lm ? '' : '<h3 class="grp">Next best</h3>' + recBox('r' + LO.n)}<div class="card">${rest.slice(0, longN).map(big).join('')}</div>${rest.length > longN ? `<button class="btn alt" data-act="longmore">Show more</button>` : ''}` : '')) +
    `<button class="item card recrow" data-lab="mis" style="margin-top:18px"><span><span class="name">Mispriced long shots</span><span class="m">Your book pays more than it should</span></span>${ico(I.r)}</button><button class="item card recrow" data-lab="lf" style="margin-top:10px"><span><span class="name">More for than against</span><span class="m">+200 to +300 with the facts on its side</span></span>${ico(I.r)}</button><h2>Go longer</h2><p class="dim sm" style="margin-bottom:10px">Every open bet at these odds or longer, biggest edge first.</p><div class="seg" role="group" aria-label="Shortest odds" style="margin:0">${[400, 1000, 2500, 5000].map((x) => `<button data-act="long" data-lo="${x}">+${x.toLocaleString()}</button>`).join('')}</div><p class="dim sm" style="margin-top:12px">Betting them all on Dec 26 to 30 lost 33% at +400 to +1000, 37% to +2500, 45% to +5000 and 73% past that. The biggest hit was +22500. ${usd(0.5)} or less on these.</p>`;
}
function drawSteady(head, b) {
  const all = b.props.filter((p) => !p.off && (F.sport === 'all' || p.k === F.sport)).map((p) => view(p)), go = (v) => begun(b.ev[v.p.e]) || b.ev[v.p.e].st, top = pickSteady(all.filter((v) => !go(v) && (!ckOn() || passes(v, b)))).slice(0, 5), past = pickSteady(all.filter(go)).slice(0, 5);
  $('#main').innerHTML = head + `<h2 style="margin-top:6px">Steady bets</h2><p class="dim sm" style="margin-bottom:10px">From -180 to +110, up to five at a time. Bet the same amount on each. At these odds you need to win about 53% to come out ahead.</p>` + recBox('steady') +
    (top.length ? top.map((v) => pickCard(v, b)).join('') : `<div class="card">${empty(b.props.length ? 'No steady bets right now' : 'No props yet', b.props.length ? 'Nothing in this range has a big enough edge. Check again closer to game time.' : 'Lines show up here as the books post them.')}</div>`) +
    (past.length ? `<h2>${date === etNow() ? 'Already started' : 'How they did'}</h2>${past.map((v) => pickCard(v, b)).join('')}` : '');
}
/* ---------- Quick checks: three switches that stay on across the app until he turns them off ---------- */
const CK = { hot: false, price: false, news: false, ...store.get('quick', {}) }, CKN = { hot: 'Hot 70%+', price: 'Good or fair price', news: 'No news flags' }, ckOn = () => CK.hot || CK.price || CK.news;
const hotAt = (p, side, l) => { const g = p.g.slice(0, 10); return g.length >= 8 && g.filter((x) => (side ? x[2] < l : x[2] > l)).length / g.length >= 0.7; };
/** Does a bet pass every switch that is on? */
const passes = (v, b, l = v.p.l) => (!CK.hot || hotAt(v.p, v.side, l)) && (!CK.price || l !== v.p.l || (v.p.nb >= 4 && v.priceEv != null && v.priceEv > -0.015 && v.priceEv <= 0.07)) && (!CK.news || !hold(b, v));
/** Best prices are fair or better by definition. Game lines have no player, so they drop out when Hot is on. */
const topPasses = (x, b) => (x.p ? (!CK.hot || hotAt(x.p, x.s, x.l)) && (!CK.news || !hold(b, view(x.p, x.s))) : !CK.hot);
const ckRow = () => `<div class="ckrow" role="group" aria-label="Quick checks">${Object.entries(CKN).map(([k, n]) => `<button class="ck" role="switch" aria-checked="${CK[k]}" data-ck="${k}">${n}</button>`).join('')}</div>`;
/** Every upcoming bet from -200 to +150 that passes, any list or none. */
const ckAll = (b) => b.props.filter((p) => !p.off && !p.lv && !p.alt && (F.sport === 'all' || p.k === F.sport) && !begun(b.ev[p.e]) && !b.ev[p.e].st).flatMap((p) => (yn(p.k, p.m, p.l) ? [0] : [0, 1]).map((side) => view(p, side))).filter((v) => v.best != null && dec(v.best) >= 1.5 && dec(v.best) <= 2.5 && passes(v, b));
/* ---------- Hit rates: highest first, with the best odds beside it ---------- */
const HO = { odds: 'mid', good: false, ...store.get('hits', {}) }; let hitsN = 20;
function drawHits(head, b) {
  const skip = (p) => !!yn(p.k, p.m, p.l), go = (p) => begun(b.ev[p.e]) || b.ev[p.e].st, ps = b.props.filter((p) => F.sport === 'all' || p.k === F.sport), o = { books: myBooks(), odds: HO.odds, skip }, so = { books: myBooks(), steps: sig.steps, skip };
  const byId = new Map(ps.map((p) => [p.i, p])), up = (HO.good ? strongList(b, ps.filter((p) => !go(p)), so).map((x) => x.v) : hitList(ps.filter((p) => !go(p)), o)).filter((v) => !ckOn() || passes(v, b)), past = HO.good ? (b.sp || []).filter((x) => byId.has(x.i) && go(byId.get(x.i))).map((x) => view(byId.get(x.i), x.s)) : hitList(ps.filter((p) => go(p) && b.ev[p.e].late !== 'live'), { ...o, per: 10 }).slice(0, 20);
  const row = (v) => { const p = v.p, e = b.ev[p.e], [w, n] = v.l10, res = result(p.res, p.l, v.side), good = fairPrice(v), s = v.season[1] ? v.season[0] / v.season[1] : null; return `<button class="item hrow" data-open="${esc(p.i)}" data-side="${v.side}"><span class="rate"><b class="num">${pct(w / n)}</b><small>${w}/${n}</small></span><span><span class="name">${esc(p.p)}${HO.good ? '' : star(v, b)}</span><span class="l">${esc(pickText(p.m, p.k, v.side, p.l))}</span><span class="m">${s == null ? '' : `Season ${pct(s)} · `}${when(e)} · ${game(e)}</span>${priceTag(v, e)}</span><span class="hit"><b class="num ${!res && good ? 'go' : ''}">${am(v.best)}</b><small>${res ? `<b class="${res === 'win' ? 'go' : res === 'loss' ? 'no' : ''}">${{ win: 'Won', loss: 'Lost', push: 'Push', dnp: 'Void' }[res] || ''}</b>` : esc(meta.books[v.book])}</small></span></button>`; };
  $('#main').innerHTML = head + `<div class="ghead" style="margin-top:6px"><h2>Hit rates</h2><button class="see" data-act="hgood" aria-pressed="${HO.good}">${HO.good ? 'Show everyone' : 'Strong plays only'}</button></div>
  <p class="dim sm">${HO.good ? 'Hit 70% of the last 10 and 60% of the season, with at least five more things for it than against it. One a game, strongest first.' : 'Last 10 games, highest first, best odds at your books. Green odds are fair or better.'}</p>${recBox(HO.good ? 'strong' : { any: 'hitsany', plus: 'hitsplus' }[HO.odds] || 'hits')}
  <div class="count dim sm" ${HO.good ? 'hidden' : ''}><span class="flip">${[['any', 'Any odds'], ['mid', '-200 or longer'], ['plus', 'Plus money']].map(([k, n]) => `<button data-ho="${k}" aria-pressed="${HO.odds === k}">${n}</button>`).join('')}</span></div>
  ${!up.length && past.length ? '' : `<div class="card">${up.length ? up.slice(0, hitsN).map(row).join('') : empty('Nothing on the list', HO.good ? 'Nothing is strong right now. Skipping is fine.' : 'Try other odds or another sport.')}</div>`}${up.length > hitsN ? `<button class="btn alt" data-act="hmore">Show more of ${up.length}</button>` : ''}
  ${past.length ? `<h2>${date === etNow() ? 'Already started' : 'How they did'}</h2><div class="card">${past.map(row).join('')}</div>` : ''}`;
}
function drawBest() {
  const b = board(); const bar = seg('by', F.by === 'likely' ? 'value' : F.by, [['top', 'Top'], ['hits', 'Hit rates'], ['steady', 'Steady'], ['value', 'Value'], ['long', 'Long']]).replace('class="seg"', 'class="seg five"'); let head = notes() + bar + chips(b).replace('<div class="scroll">', `<div class="scroll"><button class="chip gbtn" data-act="games" aria-label="Choose games${offCount(b) ? `, ${offCount(b)} off` : ''}">${ico(I.f)}Games${offCount(b) ? ` <b>${offCount(b)} off</b>` : ''}</button>`);
  if (F.by === 'long') return drawLong(head, b);
  head += ckRow();
  if (F.by === 'top') return drawTop(topF || F.sport !== 'all' || ckOn() ? head : notes() + bar, b);
  if (F.by === 'hits') return drawHits(head, b);
  if (F.by === 'steady') return drawSteady(head, b);
  const all = b.props.filter((p) => !p.off && (F.sport === 'all' || p.k === F.sport)).map((p) => view(p)), go = (v) => begun(b.ev[v.p.e]) || b.ev[v.p.e].st;
  const next = all.filter((v) => !go(v) && (!ckOn() || passes(v, b))), top = pickBest(next, C(), F.by).slice(0, 8), past = pickBest(all.filter(go), C(), F.by).slice(0, 8), strong = top.filter(isStrong), leans = top.filter((v) => !isStrong(v)), later = meta.dates.find((d) => d > date), near = top.length || !next.length ? [] : pickBest(next, C(), F.by, true).slice(0, 3);
  $('#main').innerHTML = head + `<h2 style="margin-top:6px">Value</h2><p class="dim sm" style="margin-bottom:10px">Hit rate and price together. The record covers the ones worth betting, not the leans.</p>` + recBox('value') +
    (!b.props.length ? empty('No props yet', 'Lines show up here as the books post them.') : '') +
    (b.props.length && date === etNow() && later ? `<button class="btn alt" data-date="${later}" style="margin:0 0 14px">See ${dayName(later)}'s picks early</button>` : '') +
    `<div class="count dim sm"><span>Ranked by</span><span class="flip"><button data-by="value" aria-pressed="${F.by === 'value'}">Return</button><button data-by="likely" aria-pressed="${F.by === 'likely'}">Chance of winning</button></span></div>` +
    (top.length ? `<h2 style="margin-top:6px">Worth betting</h2>${strong.length ? strong.map((v) => pickCard(v, b)).join('') : `<div class="card">${empty('Nothing is strong enough', 'The leans below pass the basic checks, but not all of them. Skipping is a good play.')}</div>`}${leans.length ? `<h2>Leans</h2><p class="dim sm" style="margin-bottom:10px">Close, but missing something. Skip these or bet very small.</p>${leans.map((v) => pickCard(v, b)).join('')}` : ''}` : '') +
    (next.length && !top.length ? `<div class="card">${empty('Nothing worth betting right now', 'No prop has both the hit rate and the price. Prices move, so check again closer to game time.')}</div>` : '') +
    (near.length ? `<h2>Close, but the price is short</h2>${near.map((v) => pickCard(v, b)).join('')}` : '') +
    (past.length ? `<h2>${date === etNow() ? 'Already started' : 'How they did'}</h2>${past.map((v) => pickCard(v, b)).join('')}` : '') +
    (b.props.length ? '<p class="dim sm" style="margin:16px 0">These are estimates, and plenty will lose. Check injury news before betting.</p>' : '');
}
const empty = (t, s) => `<div class="empty"><b>${t}</b>${s}</div>`;
function notes() {
  const n = [...meta.notes.slice(0, 2)], age = (Date.now() - Date.parse(meta.updated)) / 6e4;
  if (age > 100) n.unshift('Odds have not updated in a while, so don\'t bet from these prices. It normally restarts by itself within the hour.');
  if (!n.length && F.by === 'top') return ''; // the list says when odds were checked
  return `<p class="dim sm">Updated ${age < 1.5 ? 'just now' : age < 90 ? Math.round(age) + ' min ago' : age < 2880 ? Math.round(age / 60) + ' hours ago' : Math.round(age / 1440) + ' days ago'}</p>` + (n.length ? `<div class="note">${n.map(esc).join('<br>')}</div>` : '');
}

const NS = { l5: 'Last 5', l10: 'Last 10', season: 'Season' }, rate = (v) => { const x = v[F.n]; return x[1] ? x[0] / x[1] : null; };
/** Every prop worked out once per side, so searching and filtering stay instant. */
function views(b) {
  const k = [F.side, cfg.no, JSON.stringify(cfg)].join('|'), c = viewed.get(b) || {}; viewed.set(b, c);
  return (c[k] ??= b.props.filter((p) => F.side !== 'under' || !yn(p.k, p.m, p.l) || cfg.no).map((p) => view(p, F.side ? +(F.side === 'under') : !cfg.no && yn(p.k, p.m, p.l) ? 0 : undefined))); // scorer bets show as the player doing it unless "No" bets are switched on
}
/** The game page that is open: { id, tm, was }. was = his Props filters, put back when he leaves. */
let G = null;
function openGame(id) {
  if (!board().ev[id]) return; const from = tab, y = scrollY; if (!G) G = { was: { ...F }, from, y }; Object.assign(G, { id, tm: '' }); Object.assign(F, FD, { q: '', sport: 'all' });
  for (const d of [$('#sheet'), $('#filters')]) if (d.open) d.close(); tab = 'props'; shown = 40; draw(); scrollTo(0, 0);
}
function leaveGame() { if (!G) return; Object.assign(F, G.was); G = null; shown = 40; }
function propRows() {
  const b = board(), q = F.q.trim().toLowerCase(), live = (e) => begun(e) || e.st;
  let r = ((ckOn() || 'BC'.includes(F.grade || '-')) && !F.side ? [0, 1].flatMap((side) => b.props.filter((p) => !side || !yn(p.k, p.m, p.l) || cfg.no).map((p) => view(p, side))) : views(b)).filter(({ p }) => (F.sport === 'all' || p.k === F.sport) && (!G || (p.e === G.id && (!G.tm || p.tm === G.tm))) && (!F.game || p.e === F.game) && inMk(F, p) && (!F.when || (F.when === 'up' && (G || isPast())) || !live(b.ev[p.e]) === (F.when === 'up')) && (!q || [p.p, b.ev[p.e].h, b.ev[p.e].a].some((x) => x.toLowerCase().includes(q))));
  if (F.side) r = r.filter((v) => v.best != null || Object.values(v.p.bk).some((x) => x[v.side] != null)); // only bets a book actually offers on that side
  if (ckOn()) r = r.filter((v) => (live(b.ev[v.p.e]) ? F.when !== 'up' && (!CK.hot || hotAt(v.p, v.side, v.p.l)) : passes(v, b)));
  if (ranged(F)) r = r.filter((v) => inOdds(F, v.best));
  if (F.gp) r = r.filter((v) => v.p.n >= F.gp);
  if (F.edge) r = r.filter((v) => v.edge >= F.edge / 100);
  if (F.min) r = r.filter((v) => rate(v) != null && rate(v) >= F.min / 100);
  if (F.grade) r = r.filter((v) => { const g = (gradeOf(v, b) || preGrade(v, b))?.[0][0]; return F.grade === 'x' ? g !== 'F' : g && 'ABC'.slice(0, F.grade === 'B' ? 2 : 3).includes(g); });
  const none = (v) => (v.best == null ? 1e6 : 0), key = { edge: (v) => none(v) - (v.edge ?? -9), grade: (v) => { const g = (gradeOf(v, b) || preGrade(v, b))?.[0], i = 'ABCDF'.indexOf(g?.[0]); return none(v) + (i < 0 ? 9 : i) * 100 - (v.priceEv ?? -9); }, hit: (v) => none(v) - (rate(v) ?? -1) * 1e3 - v[F.n][1], odds: (v) => -(v.best == null ? 0 : dec(v.best)), time: (v) => Date.parse(b.ev[v.p.e].t) }[F.sort];
  return r.map((v) => [key(v), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
}
const pill = (id, cur, opts, on, at = 'f') => `<label class="pill ${on ? 'on' : ''}"><span>${esc(opts.find(([k]) => String(k) === String(cur))?.[1] ?? opts[0][1])}</span>${ico(I.d)}<select data-${at}="${id}" aria-label="${{ n: 'Sample size', min: 'Minimum hit rate', market: 'Market', odds: 'Odds', game: 'Game', sort: 'Sort by', sport: 'Sport', side: 'Overs or unders' }[id]}">${opts.map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(cur) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
/* ---------- Filters: one panel for Props and Live ---------- */
const ctx = () => (tab === 'live' ? { live: 1, f: LV.f, d: LF0 } : { f: F, d: FD });
const isPast = () => date && etNow && date < etNow();
const NAMES = { grade: (x) => ({ B: 'B or better', C: 'C or better', x: 'No F grades' })[x], side: (x) => ({ over: 'Overs', under: 'Unders' })[x], gp: (x) => `${x}+ games`, min: (x, f) => `${x}%+ ${NS[f.n].toLowerCase()}`, edge: (x) => `${x}%+ edge`, when: (x) => (x === 'up' ? 'Open bets' : x === 'on' ? 'Started or final' : 'Started games too'), market: (x) => x, game: (x) => (board().ev[x] ? `${code(board().ev[x], false)} at ${code(board().ev[x], true)}` : 'Game'), sport: (x) => (x === 'all' ? '' : meta.sports[x]) };
/** Filters switched on, as [key, label]. */
const active = ({ f, live }) => [...(ranged(f) ? [['odds', oddsText(f)]] : []), ...(f.gp !== 5 ? [['gp', f.gp ? NAMES.gp(f.gp) : 'Any number of games']] : []), ...(G && !live ? [] : mks(f).map((m) => ['mk:' + m, m])), ...['side', 'min', 'edge', ...(live ? ['sport'] : ['grade', 'game'])].filter((k) => f[k] && f[k] !== 'all').map((k) => [k, NAMES[k](f[k], f)]), ...(!live && f.when !== 'up' ? [['when', NAMES.when(f.when)]] : [])];
const activeRow = (c) => { const x = active(c); return x.length ? `<div class="on">${x.map(([k, n]) => `<button data-fx="${k}" aria-label="Remove ${esc(n)}">${esc(n)}${ico(I.x)}</button>`).join('')}<button class="clear" data-act="freset">Clear all</button></div>` : ''; };
const tools = (c, id, ph) => { const n = active(c).length; return `<div class="tools"><div class="find">${ico(I.s)}<input type="search" id="${id}" placeholder="${ph}" aria-label="${ph}" value="${esc(c.f.q)}" enterkeyhint="search"></div><button class="fbtn ${n ? 'lit' : ''}" data-act="filters" aria-label="Filters${n ? `, ${n} on` : ''}">${ico(I.f)}${n ? `<b>${n}</b>` : 'Filter'}</button></div>`; };
const keep = () => { if (G) return; const { gp, side, n, min, edge, lo, hi, when, grade, sort } = F; store.set('filters', { gp, side, n, min, edge, lo, hi, when, grade, sort }); };
const sameView = (v) => Object.keys(FD).filter((k) => k !== 'game' && k !== 'market').every((k) => F[k] === (v[k] ?? FD[k]));
const viewRow = () => `<div class="scroll slim">${[...VIEWS.map((v, i) => [...v, 'b' + i]), ...mine.map((v, i) => [...v, 'm' + i])].map(([n, v, id]) => `<button class="chip view" data-view="${id}" aria-pressed="${sameView(v)}">${esc(n)}</button>`).join('')}</div>`;
const liveMarkets = () => { const ids = new Set(liveOn().map(([k]) => k)); return LB().props.filter((p) => ids.has(p.e) && LIVE[p.k]?.m[p.m]?.[1] && canLive(p) && (!LV.f.sport || p.k === LV.f.sport) && !(toScore(p.k, p.m) && p.l !== 0.5)); };
let openL = null, only = false;
function gamesPart(b, live) {
  const by = {}; for (const [id, e] of Object.entries(b.ev)) if (!live || LIVE[e.k]) (by[e.k] ??= []).push([id, e]);
  const sw = (key, v, on, name) => `<button class="sw" role="switch" aria-checked="${on}" data-${key}="${esc(v)}" aria-label="${esc(name)}"></button>`;
  return Object.keys(meta.sports).filter((k) => by[k]).map((k) => { const xs = by[k].sort((x, y) => (x[1].t < y[1].t ? -1 : 1)), on = xs.filter(([id, e]) => !isOff(id, e)).length, lgOn = !cfg.offL.includes(k), open = openL === k;
    return `<div class="lgr"><div class="lgh"><button data-lgo="${k}" aria-expanded="${open}"><b>${esc(meta.sports[k])}</b><small>${!lgOn ? 'Off every day' : on === xs.length ? `${xs.length} game${xs.length > 1 ? 's' : ''}` : `${on} of ${xs.length} on`}</small>${ico(I.d)}</button>${sw('hk', k, lgOn, `Show ${meta.sports[k]}`)}</div>${open ? xs.map(([id, e]) => `<div class="gm ${isOff(id, e) ? 'gone' : ''}"><span>${game(e)}<small>${when(e)}</small></span>${live || only || isOff(id, e) ? '' : `<button class="solo" data-solo="${esc(id)}" aria-pressed="${F.game === id}">Only this</button>`}${lgOn ? sw('hg', id, !isOff(id, e), `Show ${code(e, false)} at ${code(e, true)}`) : ''}</div>`).join('') : ''}</div>`; }).join('');
}
function drawFilters() {
  const c = ctx(), { f, live } = c, b = live ? LB() : board(), box = $('#filters'), y = box.scrollTop, opt = (k, xs) => `<div class="opts ${k === 'min' ? 'tight' : ''}">${xs.map(([v, n]) => `<button class="opt" data-ff="${k}" data-v="${esc(v ?? '')}" aria-pressed="${String(f[k] ?? '') === String(v ?? '')}">${esc(n)}</button>`).join('')}</div>`;
  const cnt = {}; for (const p of live ? liveMarkets() : b.props) if (live || F.sport === 'all' || p.k === F.sport) { const m = lab(p.k, p.m); cnt[m] = (cnt[m] || 0) + 1; }
  let mk = Object.entries(cnt).sort((x, y) => y[1] - x[1]).map(([m]) => m); const many = mk.length > 14 && !allMk; if (many) mk = mk.slice(0, 12); mk.unshift(...mks(f).filter((m) => !mk.includes(m)));
  const lo = f.lo == null ? 0 : ODDS.indexOf(f.lo), hi = f.hi == null ? TOP : ODDS.indexOf(f.hi), sp = [...new Set(liveOn().map(([, e]) => e.k))];
  const gp = gamesPart(b, live), gnote = '<p class="dim sm" style="margin-top:10px">Tap a league to see its games. Anything you turn off is hidden everywhere in the app. A league stays off until you turn it back on.</p>';
  if (only) { box.innerHTML = `<div class="bar"><span class="grab"></span><button data-act="allon">All on</button><b>Games</b><button data-act="fclose">Done</button></div><div class="in fin">${gp}${gnote}</div>`; box.scrollTop = y; return; }
  box.innerHTML = `<div class="bar"><span class="grab"></span><button data-act="freset">Reset</button><b>Filters</b><button data-act="fclose">Done</button></div><div class="in fin">
  ${live ? '' : `<h3>Grade</h3>${opt('grade', [['', 'Any'], ['B', 'B or better'], ['C', 'C or better'], ['x', 'Hide F']])}`}
  <h3>Odds <span id="olab">${esc(oddsText(f))}</span></h3><div class="dual" style="--a:${lo / TOP};--b:${hi / TOP}"><i></i><input type="range" min="0" max="${TOP}" value="${lo}" data-r="lo" aria-label="Shortest odds" aria-valuetext="${f.lo ?? 'Any'}"><input type="range" min="0" max="${TOP}" value="${hi}" data-r="hi" aria-label="Longest odds" aria-valuetext="${f.hi ?? 'Any'}"></div>
  <div class="opts">${RANGES.map(([a, z], i) => `<button class="opt" data-range="${i}" aria-pressed="${f.lo === a && f.hi === z}">${esc(oddsText({ lo: a, hi: z }).replace(' and longer', '+'))}</button>`).join('')}</div>${live ? '<p class="dim sm" style="margin-top:8px">On Live this is the odds to hold out for, at set lines.</p>' : ''}
  <h3>Side</h3>${opt('side', [['', 'Both'], ['over', 'Overs'], ['under', 'Unders']])}
  <h3>Games played at least</h3>${opt('gp', [[0, 'Any'], ...[5, 10, 15, 20].map((x) => [x, String(x)])])}
  <h3>Hit rate at least</h3>${opt('min', [[0, 'Any'], ...[50, 60, 70, 80, 90].map((x) => [x, x + '%'])])}<h3>Counting</h3>${opt('n', Object.entries(NS))}
  ${live ? '' : `<h3>Edge at least</h3>${opt('edge', [[0, 'Any'], [1, '1%'], [2, '2%'], [4, '4%'], [6, '6%']])}<h3>Show</h3>${opt('when', [['up', 'Open bets only'], ['on', 'Started or final'], ['', 'Everything']])}`}
  <h3>Leagues and games</h3><div class="lgs">${gp}</div>${gnote}
  ${live && sp.length > 1 ? `<h3>Sport</h3>${opt('sport', [['', 'All'], ...sp.map((k) => [k, meta.sports[k]])])}` : ''}
  <h3>Market</h3><p class="dim sm" style="margin-bottom:10px">Pick as many as you like.</p><div class="opts">${[['', 'All'], ...mk.map((m) => [m, m])].map(([v, n]) => `<button class="opt" data-ff="market" data-v="${esc(v)}" aria-pressed="${v ? mks(f).includes(v) : !f.market}">${esc(n)}</button>`).join('')}</div>${many ? '<button class="see" data-act="fmk">Show every market</button>' : ''}
  <h3>Sort by</h3>${opt('sort', live ? LSORTS : SORTS)}
  ${live ? '' : `<h3>More</h3><div class="opts"><button class="opt" data-act="no" aria-pressed="${!!cfg.no}">Include “No” scorer bets</button><button class="opt" data-act="copy">Copy top 10</button><button class="opt" data-act="csv">Save CSV</button></div><h3>Your views</h3><div class="opts">${mine.map(([n], i) => `<button class="opt" data-vdel="${i}" aria-label="Delete ${esc(n)}">${esc(n)}${ico(I.x)}</button>`).join('')}<button class="opt" data-act="vsave">Save these filters</button></div>`}
  </div><div class="dock"><button class="btn" data-act="fclose" id="fgo">${go(c)}</button></div>`;
  box.scrollTop = y;
}
const go = (c) => { if (c.live) return 'Show plays'; const n = propRows().length; return n ? `Show ${n.toLocaleString()} bet${n > 1 ? 's' : ''}` : 'No bets match'; };
/** Redraw whatever is behind the panel. */
function refilter() { if (tab === 'live') { LV.more = 8; drawLive(true); } else { shown = 40; keep(); draw(); } }
function setF(k, v) { const { f, live } = ctx(); if (k === 'market' && v) { const x = mks(f); v = (x.includes(v) ? x.filter((m) => m !== v) : [...x, v]).join('|'); } f[k] = ['min', 'edge', 'gp'].includes(k) ? +v : v; if (live && k !== 'n' && k !== 'sort') LV.typed = {}; if (k === 'sport') f.market = ''; }
function clearF(k) { if (k.startsWith('mk:')) { const { f } = ctx(); f.market = mks(f).filter((m) => m !== k.slice(3)).join('|'); LV.typed = {}; return; } const { f, d } = ctx(); if (k === 'odds') f.lo = f.hi = null; else f[k] = d[k]; if (tab === 'live') LV.typed = {}; }

/* ---------- Game lines: spread, moneyline, total ---------- */
let gm = store.get('mode', 'players');
const setMode = (m) => { gm = m; store.set('mode', m); };
const modeSeg = () => seg('mode', gm, [['players', 'Players'], ['lines', 'Game lines']]);
const gLines = (b) => (b.lines || []).filter((x) => b.ev[x.e] && !isOff(x.e, b.ev[x.e]));
const pts = (l) => (l === 0 ? 'PK' : (l > 0 ? '+' : '') + l), sideLine = (m, l, s) => (m === 'spreads' && s ? -l || 0 : l);
const lineText = (e, m, l, s) => (m === 'totals' ? `${s ? 'Under' : 'Over'} ${l} ${/^(basketball|football)/.test(e.k) ? 'points' : /^baseball/.test(e.k) ? 'runs' : 'goals'}` : s === 2 ? 'Draw' : `${s ? e.a : e.h} ${m === 'h2h' ? 'to win' : pts(sideLine(m, l, s))}`);
/** The number most books are using, that your books also have. */
const mainLine = (xs, m) => { const r = xs.filter((x) => x.m === m), has = r.filter((x) => myBooks().some((k) => x.bk[k]?.some((p) => p != null))); return (has.length ? has : r).sort((x, y) => y.mn - x.mn || Object.keys(y.bk).length - Object.keys(x.bk).length)[0]; };
const formOf = (b, e, s) => b.tf?.[`${e.k}|${s ? e.a : e.h}`] || [];
/** How often this bet would have won in a team's last ten games, at today's number. */
function formRate(g, m, l, s) {
  const xs = g.slice(0, 10).map(([, , us, them]) => (m === 'totals' ? (us + them - l) * (s ? -1 : 1) : us - them + (m === 'spreads' ? sideLine(m, l, s) : 0))).filter((x) => x !== 0 || m === 'h2h'); return [xs.filter((x) => x > 0).length, xs.length];
}
const lineRes = (e, x, s) => (e.sc ? gradeLine(x.m, x.l, s, e.sc) : null), resWord = { win: 'Won', loss: 'Lost', push: 'Push' };
const lineRow = (v, b) => { const e = b.ev[v.x.e], r = lineRes(e, v.x, v.s); return `<button class="item" data-gl="${esc(v.x.i)}" data-side="${v.s}"><span><span class="name">${esc(lineText(e, v.x.m, v.x.l, v.s))}</span><span class="m">${esc(meta.sports[e.k])} · ${game(e)} · ${r ? `<b class="${r === 'win' ? 'go' : r === 'loss' ? 'no' : ''}">${resWord[r]}</b>` : when(e)}</span><span class="m">Fair price ${am(fairOdds(v.fair))}</span>${r || begun(e) ? '' : gtag(grade(v.ev, dec(v.best), { books: v.x.nb, list: true, proven: false }))}</span><span class="hit"><b>${am(v.best)}</b><small>${esc(meta.books[v.book])}</small></span></button>`; };
const fairOdds = (p) => (p > 0.502 ? -Math.round((100 * p) / (1 - p)) : Math.round((100 * (1 - p)) / p));
const counted = new WeakMap(), propCount = (b) => { let c = counted.get(b.props); if (!c) { c = new Map(); for (const p of b.props) if (!p.off) c.set(p.e, (c.get(p.e) || 0) + 1); counted.set(b.props, c); } return c; };
function gameCard(id, xs, b) {
  const pc = G ? 0 : (propCount(b).get(id) || 0), e = b.ev[id], ms = ['spreads', 'h2h', 'totals'].map((m) => { const x = mainLine(xs, m); return x && lineView(x, { books: myBooks() }); }), draw = ms[1]?.sides.length === 3;
  const cell = (v, s) => { const y = v?.sides[s]; if (!y || y.best == null) return '<span class="cell none">–</span>'; const x = v.x, r = lineRes(e, x, s), good = !begun(e) && goodLine(x, y);
    return `<button class="cell ${r === 'win' || (!r && good) ? 'good' : r === 'loss' ? 'lost' : ''}" data-gl="${esc(x.i)}" data-side="${s}" aria-label="${esc(lineText(e, x.m, x.l, s))} ${am(y.best)}">${x.m === 'h2h' ? '' : `<b>${x.m === 'totals' ? (s ? 'U ' : 'O ') + x.l : pts(sideLine('spreads', x.l, s))}</b>`}<span>${am(y.best)}</span></button>`; };
  const team = (s) => { const t = `${esc(s === 2 ? 'Draw' : s ? e.a : e.h)}${e.sc && s < 2 ? ` <b class="num">${e.sc[s ? 1 : 0]}</b>` : ''}`; return G || s === 2 ? `<span class="tm">${t}</span>` : `<button class="tm" data-game="${esc(id)}">${t}</button>`; };
  const line = (s) => team(s) + (s === 2 ? '<span></span>' + cell(ms[1], 2) + '<span></span>' : cell(ms[0], s) + cell(ms[1], s) + cell(ms[2], s ? 0 : 1)); // away row carries the over, like the books do
  return `<section class="card lines"><div class="lhead dim sm"><span>${esc(meta.sports[e.k])} · ${e.sc ? 'Final' : when(e)}</span><span>Spread</span><span>Win</span><span>Total</span></div><div class="grid">${line(1)}${line(0)}${draw ? line(2) : ''}</div>${G ? '' : `<button class="gall" data-game="${esc(id)}"><span>Everything on this game</span><span class="dim">${pc ? `${pc.toLocaleString()} props` : ''}${ico(I.r)}</span></button>`}</section>`;
}
function drawLines() {
  const b = board(), q = F.q.trim().toLowerCase(), all = gLines(b), by = new Map();
  for (const x of all) { const e = b.ev[x.e]; if ((F.game && x.e !== F.game) || (F.sport !== 'all' && e.k !== F.sport) || (q && !`${e.h} ${e.a}`.toLowerCase().includes(q))) continue; if (!by.has(x.e)) by.set(x.e, []); by.get(x.e).push(x); }
  const games = [...by].sort((x, y) => (b.ev[x[0]].t < b.ev[y[0]].t ? -1 : 1)), up = games.filter(([id]) => !begun(b.ev[id]) && !b.ev[id].st), done = games.filter(([id]) => begun(b.ev[id]) || b.ev[id].st), c = { books: myBooks() };
  const top = pickLines(up.flatMap(([, xs]) => xs), c).slice(0, 5), show = (xs) => xs.slice(0, shown).map(([id, x]) => gameCard(id, x, b)).join('') + (xs.length > shown ? '<button class="btn alt" data-act="gmore">Show more games</button>' : '');
  watch?.disconnect();
  $('#list').innerHTML = (F.game ? `<div class="on"><button data-fx="game" aria-label="Show every game">${esc(NAMES.game(F.game))}${ico(I.x)}</button></div>` : '') + (!games.length ? empty(all.length ? 'No games match' : 'No game lines yet', all.length ? 'Try another team or sport.' : 'Spreads, moneylines and totals show up here as books post them.') :
    (up.length ? `${top.length ? `<h2>Best prices right now</h2><p class="dim sm" style="margin-bottom:10px">One of your books pays more than the market's fair price.</p>${recBox('lines')}<div class="card">${top.map((v) => lineRow(v, b)).join('')}</div>` : ''}<h2>All games</h2><p class="dim sm" style="margin-bottom:10px">Tap a game for its props, news and form. Tap a number to compare books.${top.length ? '' : ' No line beats the fair price right now.'}</p>${show(up)}` : '') +
    (done.length ? `<h2>${date === etNow() ? 'Already started' : 'How they did'}</h2><p class="dim sm" style="margin-bottom:10px">Last lines before the start. Green won.</p>${show(done)}` : ''));
}
let gsel = null;
/** Who is hurt and who played last night, for a game line. */
function teamNews(e) {
  const list = hurt[e.k]; const cap = (s) => s.replace(/(^|[\s-])\w/g, (c) => c.toUpperCase()), day = new Date(Date.parse(e.t) - 29 * 36e5).toISOString().slice(5, 10);
  const one = (t) => { const xs = !list ? [] : Object.entries(list).filter(([k]) => k.endsWith('|' + plain(t))).map(([k, v]) => [cap(k.split('|')[0]), v[0]]), out = xs.filter((x) => /^(out|doubtful|ir|injured)/i.test(x[1])), q = xs.filter((x) => /question|day/i.test(x[1])), tired = /basketball|hockey/.test(e.k) && (board().tf?.[`${e.k}|${t}`] || [])[0]?.[0] === day;
    return `<h3>${esc(t)}</h3><p class="dim sm">${!list ? 'Injuries are not tracked for this league, so check the news.' : `${out.length ? `Out: ${esc(out.map((x) => x[0]).join(', '))}.` : 'No one listed as out.'}${q.length ? ` Questionable: ${esc(q.map((x) => x[0]).join(', '))}.` : ''}`}${tired ? ' Played yesterday.' : ''}</p>`; };
  return `<h2>Team news</h2>${list ? one(e.a) + one(e.h) : '<p class="dim sm">Injuries aren\'t tracked for this league, so check the news before betting.</p>'}`;
}
/** Each book's own main number for a spread or total: the one it lists as main, or else the one priced closest to even. */
function bookLines(b, x) {
  const o = {}, off = (p) => (p[0] == null || p[1] == null ? 9 : Math.abs(1 / dec(p[0]) - 1 / dec(p[1])));
  for (const z of gLines(b)) if (z.e === x.e && z.m === x.m) for (const [k, p] of Object.entries(z.bk)) { const c = { x: z, p, rank: (z.mb?.includes(k) ? 0 : 10) + off(p) }; if (!o[k] || c.rank < o[k].rank) o[k] = c; }
  return o;
}
/** Books side by side with the number each one is offering, so odds on different numbers are never mixed up. */
function lineCompare(b, x, s, y) {
  const mine = myBooks(), num = (l) => (x.m === 'totals' ? `${s ? 'Under' : 'Over'} ${l}` : pts(sideLine('spreads', l, s))), good = (l) => (x.m === 'totals' ? (s ? l : -l) : s ? -l : l), tag = (k) => (mine.includes(k) ? '' : '<small>compare only</small>');
  const sort = (xs) => xs.sort((p, q) => mine.includes(q.k) - mine.includes(p.k) || good(q.l) - good(p.l) || dec(q.a) - dec(p.a));
  const tbl = (xs, hl) => `<table class="cmp"><thead><tr><th>Book</th>${x.m === 'h2h' ? '' : '<th>Line</th>'}<th>Odds</th></tr></thead><tbody>${xs.map((z) => `<tr class="${hl(z) ? 'top' : ''}"><td>${esc(meta.books[z.k] || z.k)}${tag(z.k)}</td>${x.m === 'h2h' ? '' : `<td><b>${num(z.l)}</b></td>`}<td><b>${am(z.a)}</b></td></tr>`).join('')}</tbody></table>`;
  if (x.m === 'h2h') return `<h2>Every book</h2>${tbl(sort(Object.entries(x.bk).filter(([, p]) => p[s] != null).map(([k, p]) => ({ k, l: 0, a: p[s] }))), (z) => z.k === y.book)}`;
  const own = bookLines(b, x), main = sort(Object.entries(own).filter(([, o]) => o.p[s] != null).map(([k, o]) => ({ k, l: o.x.l, a: o.p[s] }))), alt = sort(Object.entries(x.bk).filter(([k, p]) => p[s] != null && own[k]?.x.l !== x.l).map(([k, p]) => ({ k, l: x.l, a: p[s] })));
  return `<h2>Each book's line</h2><p class="dim sm" style="margin-bottom:8px">The main number at every book, so check the line as well as the odds.</p>${tbl(main, (z) => z.k === y.book && z.l === x.l)}${alt.length ? `<h2>${num(x.l)} at other books</h2><p class="dim sm" style="margin-bottom:8px">Alternate lines. Same number as this bet, so these odds compare directly.</p>${tbl(alt, (z) => z.k === y.book)}` : ''}`;
}
function openLine(id, s, top) {
  const b = board(), x = (b.lines || []).find((y) => y.i === id); if (!x) return; gsel = { x, s, top };
  const e = b.ev[x.e], v = lineView(x, { books: myBooks() }), y = v.sides[s], good = goodLine(x, y), r = lineRes(e, x, s), open = !begun(e) && !e.st;
  const other = x.m === 'h2h' ? [] : gLines(b).filter((z) => z.e === x.e && z.m === x.m && z.i !== id).map((z) => ({ x: z, ...lineView(z, { books: myBooks() }).sides[s] })).filter((z) => z.best != null).sort((p, q) => p.x.l - q.x.l);
  const form = (t) => { const g = formOf(b, e, t), nm = t ? e.a : e.h; if (!g.length) return ''; const w = g.slice(0, 10).filter((z) => z[2] > z[3]).length, n = Math.min(10, g.length), f = x.m === 'totals' ? formRate(g, 'totals', x.l, s) : formRate(g, x.m, x.l, t), txt = x.m === 'totals' ? `${s ? 'Under' : 'Over'} ${x.l} in ${f[0]} of ${f[1]}` : x.m === 'spreads' ? `Beat ${pts(sideLine('spreads', x.l, t))} in ${f[0]} of ${f[1]}` : `Won ${w} of ${n}`;
    return `<h3>${esc(nm)}</h3><p class="dim sm">Last ${n}: ${w} win${w === 1 ? '' : 's'}${x.m === 'h2h' ? '' : ` · ${txt}`} · scores ${(g.slice(0, 10).reduce((a, z) => a + z[2], 0) / n).toFixed(1)}, allows ${(g.slice(0, 10).reduce((a, z) => a + z[3], 0) / n).toFixed(1)}</p><div class="scroll slim">${g.slice(0, 10).map((z) => `<span class="gm"><b class="${z[2] > z[3] ? 'go' : z[2] < z[3] ? 'no' : ''}">${z[2]}-${z[3]}</b><small>${z[4] ? 'v' : 'at'} ${esc(z[1])}</small></span>`).join('')}</div>`; };
  const f = formOf(b, e, 0).length + formOf(b, e, 1).length;
  $('#sheet').innerHTML = `${topBar()}<div class="in"><p class="dim sm">${esc(meta.sports[e.k])} · ${esc(e.a)} at ${esc(e.h)} · ${e.sc ? `Final ${e.sc[1]}-${e.sc[0]}` : when(e)}</p>
  <p class="bet" style="margin-top:4px">${esc(lineText(e, x.m, x.l, s))}</p>
  <div class="seg">${v.sides.map((z) => `<button data-gs="${z.s}" aria-pressed="${z.s === s}">${esc(x.m === 'totals' ? (z.s ? 'Under' : 'Over') : z.s === 2 ? 'Draw' : code(e, !z.s))}</button>`).join('')}</div>
  ${r ? `<span class="tag ${r === 'win' ? 'g' : r === 'loss' ? 'r' : ''}">${resWord[r]}</span>` : ''}
  ${y.best == null ? '' : `<div class="card stats" style="box-shadow:none;background:var(--fill)"><div><b class="num">${am(y.best)}</b>${esc(meta.books[y.book])}${x.m === 'h2h' ? '' : ` at ${x.m === 'totals' ? x.l : pts(sideLine('spreads', x.l, s))}`}</div><div><b class="num">${y.fair == null ? '–' : am(fairOdds(y.fair))}</b>Fair price</div><div><b class="num">${pct(y.fair)}</b>Chance</div></div>`}
  ${top ? verdict(top) : !open || y.best == null ? '' : `<div class="verdict ${good ? 'go' : y.ev == null || x.nb < 4 || y.ev > 0.08 ? '' : 'no'}"><b>${good ? 'Good price' : y.ev == null || x.nb < 4 ? 'Not enough books' : y.ev > 0.08 ? 'Check first' : 'Pass'}</b><span>${good ? `Pays ${sg(y.ev)} over the long run if the market is right. Pass if it drops below ${am(fairOdds(y.fair / 1.01))}.` : y.ev == null || x.nb < 4 ? 'Too few books have both sides of this number to know the fair price.' : y.ev > 0.08 ? 'This is far better than every other book, which usually means an old price.' : `You'd want ${am(fairOdds(y.fair / 1.01))} or better.`}</span></div>`}
  ${tookBox(x.i, s, x.l)}${open && y.best != null ? `${took(x.i, s, x.l)?.[0] === 2 ? '' : goBook(top ? top.bk : y.book, x.e, x.i, x.l, s, top ? top.price : y.best)}<form id="gbet"><div class="two" style="margin-top:14px"><label style="flex:1" class="sm dim">Your odds<input id="gp" inputmode="text" autocomplete="off" value="${am(top ? top.price : y.best)}"></label><label style="flex:1" class="sm dim">Units<input id="gu" inputmode="decimal" autocomplete="off" value="0.25"></label></div><button class="btn">${took(x.i, s, x.l)?.[0] === 2 ? 'Add again' : 'Add to My bets'}</button></form>` : ''}
  ${lineCompare(b, x, s, y)}
  ${other.length ? `<h2>Other numbers</h2><div class="scroll slim">${other.map((z) => `<button class="chip ${goodLine(z.x, z) ? 'good' : ''}" data-gl="${esc(z.x.i)}" data-side="${s}">${x.m === 'totals' ? z.x.l : pts(sideLine('spreads', z.x.l, s))} at ${am(z.best)} · ${esc(meta.books[z.book])}</button>`).join('')}</div>` : ''}
  <button class="btn alt" data-game="${esc(x.e)}">Everything on this game</button>${open ? teamNews(e) : ''}
  ${f ? `<h2>Recent games</h2>${form(1)}${form(0)}${x.m === 'h2h' ? '' : '<p class="dim sm" style="margin-top:10px">Counts use today\'s number, not the line each game had.</p>'}` : ''}</div>`;
  const d = $('#sheet'); show(d); d.scrollTop = 0;
}
/** One page for a game: lines, the best bets in it, news, form and every prop. */
function gamePage() {
  const b = board(), id = G.id, e = b.ev[id], xs = gLines(b).filter((x) => x.e === id), ps = b.props.filter((p) => p.e === id && !p.off), up = !begun(e) && !e.st, at = Math.max(0, ...ps.map((p) => Date.parse(p.at) || 0), ...xs.map((x) => Date.parse(x.at) || 0));
  const tp = up ? topsFor(b).filter((x) => x.e === id) : [], bl = up ? bestList(b, ps, { books: myBooks(), steps: sig.steps, skip: (p) => !!yn(p.k, p.m, p.l) }) : [], key = (i, sd) => i.replace(/~.*$/, '') + sd, seen = new Set();
  tops = tp; const topRow = (x, i) => { seen.add(key(x.id, x.s)); return `<button class="item" data-top="${i}"><span><span class="name">${esc(x.p ? x.p.p : 'Game line')}</span><span class="l">${esc(betText(x, e))}</span>${gtag(topGrade(x))}</span><span class="hit"><b class="num">${am(x.price)}</b><small>${esc(meta.books[x.bk])}</small></span></button>`; };
  const bestRow = ({ v, good, bad, strong }) => `<button class="item" data-open="${esc(v.p.i)}" data-side="${v.side}"><span><span class="name">${esc(v.p.p)}${strong ? '<span class="strong">Strong</span>' : ''}</span><span class="l">${esc(pickText(v.p.m, v.p.k, v.side, v.p.l))}</span><span class="m">${good} for, ${bad} against</span>${priceTag(v, e)}</span><span class="hit"><b class="num">${am(v.best)}</b><small>${esc(meta.books[v.book])}</small></span></button>`;
  const rowsTop = tp.slice(0, 5).map(topRow).join(''), rowsBest = bl.filter(({ v }) => v.priceEv > -0.015 && !seen.has(key(v.p.i, v.side))).slice(0, 4).map(bestRow).join('');
  const form = (t) => { const g = formOf(b, e, t).slice(0, 10), nm = t ? e.a : e.h; if (!g.length) return ''; const sp = mainLine(xs, 'spreads'), to = mainLine(xs, 'totals'), avg = (i) => (g.reduce((a, z) => a + z[i], 0) / g.length).toFixed(1), w = g.filter((z) => z[2] > z[3]).length, c = sp && formRate(g, 'spreads', sp.l, t), o = to && formRate(g, 'totals', to.l, 0);
    return `<h3>${esc(nm)}</h3><p class="dim sm">Won ${w} of ${g.length} · scores ${avg(2)}, allows ${avg(3)}${c ? ` · beat ${pts(sideLine('spreads', sp.l, t))} in ${c[0]} of ${c[1]}` : ''}${o ? ` · over ${to.l} in ${o[0]} of ${o[1]}` : ''}</p><div class="scroll slim">${g.map((z) => `<span class="gm"><b class="${z[2] > z[3] ? 'go' : z[2] < z[3] ? 'no' : ''}">${z[2]}-${z[3]}</b><small>${z[4] ? 'v' : 'at'} ${esc(z[1])}</small></span>`).join('')}</div>`; };
  const fm = form(1) + form(0), mkc = {}; for (const p of ps) { const m = lab(p.k, p.m); mkc[m] = (mkc[m] || 0) + 1; }
  const mk = Object.entries(mkc).sort((x, y) => y[1] - x[1]).map(([m]) => m), tms = [e.a, e.h].filter((t) => ps.some((p) => p.tm === t));
  $('#main').innerHTML = `<button class="back" data-act="gback">${ico(I.l)}Back</button><h2 style="margin:4px 0 2px">${esc(e.a)} at ${esc(e.h)}</h2><p class="dim sm" style="margin-bottom:12px">${esc(meta.sports[e.k])} · ${e.sc ? `Final ${e.sc[1]}-${e.sc[0]}` : begun(e) ? 'Started' : when(e)}${up && at ? ` · odds checked ${ago(new Date(at))}` : ''}</p>
  ${xs.length ? gameCard(id, xs, b) : ''}${ps.length ? `<button class="btn alt" data-act="gjump">Jump to all ${ps.length.toLocaleString()} props</button>` : ''}
  ${up ? `<h2>Best bets in this game</h2><div class="card">${rowsTop + rowsBest || empty('Nothing stands out', 'No price or matchup here is good enough yet.')}</div>` : ''}
  ${up ? teamNews(e) : ''}${fm ? `<h2>Last 10 games</h2>${fm}` : ''}
  <h2 id="gprops">All props</h2>${ps.length ? `${tools({ f: F }, 'q', 'Player')}${ckRow()}${tms.length > 1 ? `<div class="scroll slim">${[['', 'Both teams'], ...tms.map((t) => [t, t])].map(([v, n]) => `<button class="chip" data-gtm="${esc(v)}" aria-pressed="${G.tm === v}">${esc(n)}</button>`).join('')}</div>` : ''}<div class="scroll slim" id="gmk"></div><div id="list"></div>` : `<div class="card">${empty('No props yet', 'They show up here as the books post them.')}</div>`}`;
  G.mk = mk; if (ps.length) { gameMk(); drawList(); }
}
const gameMk = () => { const el = $('#gmk'); if (!el) return; const x = el.scrollLeft; el.innerHTML = [['', 'All'], ...G.mk.map((m) => [m, m])].map(([v, n]) => `<button class="chip view" data-gmk="${esc(v)}" aria-pressed="${v ? mks(F).includes(v) : !F.market}">${esc(n)}</button>`).join(''); el.scrollLeft = x; };
function drawProps() {
  const b = board(); if (G && !b.ev[G.id]) leaveGame(); if (G) return gamePage();
  if (gm === 'lines') {
    const ks = Object.keys(meta.sports).filter((k) => gLines(b).some((x) => b.ev[x.e].k === k)); if (F.sport !== 'all' && !ks.includes(F.sport)) F.sport = 'all';
    $('#main').innerHTML = `${modeSeg()}<div class="tools"><div class="find">${ico(I.s)}<input type="search" id="q" placeholder="Team" aria-label="Team" value="${esc(F.q)}" enterkeyhint="search"></div><button class="fbtn" data-act="games">Games</button></div>${chips(b, ks)}<div id="list"></div>`; return drawList();
  }
  $('#main').innerHTML = `${modeSeg()}${tools({ f: F }, 'q', 'Player or team')}${chips(b)}${ckRow()}${viewRow()}<div id="list"></div>`; drawList();
}
let watch = null;
function drawList() {
  if (gm === 'lines' && !G) return drawLines();
  const b = board(), r = (rowsNow = propRows()); watch?.disconnect();
  $('#list').innerHTML = ([...VIEWS, ...mine].some(([, v]) => ranged(v) && sameView(v)) && !F.market && !F.game ? '' : activeRow({ f: F })) + // a lit view already says what is on
     (!r.length ? empty(b.props.length ? 'No props match' : every(b).length ? 'Every game is off' : 'No props yet', b.props.length ? 'Remove a filter or widen the odds.' : every(b).length ? 'Tap Filter to turn games back on.' : 'Lines show up here as the books post them.') :
    `<div class="count dim sm"><span>${r.length.toLocaleString()} bet${r.length > 1 ? 's' : ''}${offCount(b) ? ` · ${offCount(b)} game${offCount(b) > 1 ? 's' : ''} off` : ''} · ${NS[F.n].toLowerCase()}${F.gp ? ` · ${F.gp}+ games` : ''}</span>${pill('sort', F.sort, SORTS)}</div><div class="card" id="rows">${r.slice(0, shown).map((v) => row(v, b, F.n)).join('')}</div><div id="end"></div>`);
  if (r.length > shown) { watch = new IntersectionObserver((x) => { if (!x[0].isIntersecting) return; const from = shown; shown += 40; $('#rows').insertAdjacentHTML('beforeend', rowsNow.slice(from, shown).map((v) => row(v, b, F.n)).join('')); if (shown >= rowsNow.length) watch.disconnect(); else { watch.unobserve(x[0].target); watch.observe(x[0].target); } }, { rootMargin: '900px' }); watch.observe($('#end')); }
}

const steady = (p) => (p.sd == null ? '–' : `${p.sd <= Math.max(1, 0.3 * p.av) ? 'Steady' : p.sd <= Math.max(1.5, 0.55 * p.av) ? 'Average' : 'Swingy'}, give or take ${p.sd.toFixed(1)}`);
const range = ([h, n]) => { if (!n) return '–'; const z = 1.645, q = h / n, d = 1 + (z * z) / n, c = (q + (z * z) / 2 / n) / d, m = (z * Math.sqrt((q * (1 - q)) / n + (z * z) / 4 / n / n)) / d; return `${pct(Math.max(0, c - m))} to ${pct(Math.min(1, c + m))}`; };
function show(s) { if (!s.open) { s.tabIndex = -1; s.showModal(); s.focus({ preventScroll: true }); if (!history.state?.sheet) history.pushState({ sheet: 1 }, ''); } }
function openSheet(id, side, top) { const p = every(board()).find((x) => x.i === id); if (!p) return; sheet = { p, n: sheet?.n || 10, side: side ?? view(p).side, top }; drawSheet(); const s = $('#sheet'); show(s); s.scrollTop = 0; if (!top && !begun(board().ev[p.e]) && Date.now() - Date.parse(meta.updated) > 6 * 6e4) freshen(); }
/** The bets on screen, in order, so the detail page can step through them. */
function line(b) {
  if (tab === 'props') { seq = rowsNow.map((v) => [v.p.i, v.side]); at = seq.findIndex(([i]) => i === b.dataset.open); return; }
  const xs = [...document.querySelectorAll('#main [data-open]')]; seq = xs.map((x) => [x.dataset.open, x.dataset.side == null ? undefined : +x.dataset.side]); at = xs.indexOf(b);
}
function step(d) { const x = seq[at + d]; if (!x) return; at += d; openSheet(...x); const i = $('#sheet .in'); i.classList.add(d > 0 ? 'fromr' : 'froml'); }
const topBar = (nav) => `<div class="bar"><span class="grab"></span>${nav && seq.length > 1 && at >= 0 ? `<button class="x" data-step="-1" aria-label="Previous bet" ${at ? '' : 'disabled'}>${ico(I.l)}</button><b class="dim">${(at + 1).toLocaleString()} of ${seq.length.toLocaleString()}</b><button class="x" data-step="1" aria-label="Next bet" ${at < seq.length - 1 ? '' : 'disabled'}>${ico(I.r)}</button>` : '<b></b>'}<button class="x" data-act="close" aria-label="Close">${ico(I.x)}</button></div>`;
/** One row per book at the line it is really posting, his books first. Alternate lines sit in their own table. */
function prices(v, row) {
  const p = v.p, s = v.side, mine = myBooks(), alt = new Set(p.xa || p.ol.map((x) => x[0])), up = !begun(board().ev[p.e]), old = up && Date.now() - Date.parse(p.at) > 30 * 6e4;
  const val = (x) => (x[s] == null ? 0 : dec(x[s])), all = Object.entries(p.bk).filter(([, x]) => x[0] != null || x[1] != null).map(([k, x]) => [k, p.l, x]), rank = (x, y) => mine.includes(y[0]) - mine.includes(x[0]) || (s ? y[1] - x[1] : x[1] - y[1]) || val(y[2]) - val(x[2]);
  const main = [...all.filter(([k]) => !alt.has(k)), ...p.ol.map((x) => [x[0], x[1], [x[2], x[3]]])].sort(rank), extra = all.filter(([k]) => alt.has(k)).sort(rank), head = `<thead><tr><th>Book</th><th>Line</th><th>${sideName(0, p.k, p.m, p.l)}</th><th>${sideName(1, p.k, p.m, p.l)}</th></tr></thead>`;
  const table = (xs) => `<table>${head}<tbody>${xs.map(([k, l, x]) => row(k, l, x, k === v.book && l === p.l)).join('')}</tbody></table>`;
  return `<div class="ghead"><h2>Compare prices</h2>${up ? '<button class="see" data-act="fresh">Refresh</button>' : ''}</div>${up ? `<p class="sm ${old ? 'warnt' : 'dim'}" style="margin-bottom:8px">Odds checked ${ago(p.at)}.${old ? ' They may have moved, so check your book.' : ''}</p>` : ''}${main.length ? table(main) : ''}${extra.length ? `<h3 style="margin:18px 0 6px">Also offered at ${p.l}</h3><p class="dim sm" style="margin-bottom:6px">Alternate lines. Look under Alternates in the book's app.</p>${table(extra)}` : ''}`;
}
/** Get newer odds while a bet page is open. */
async function freshen(say) {
  try {
    const m = await get('meta.json'); if (m.updated === meta.updated) { if (say) toast('These are the newest odds'); return; }
    meta = m; await load1(date, true); const s = $('#sheet'); if (!s.open || !sheet?.p) return; const p = every(board()).find((x) => x.i === sheet.p.i); if (!p) return;
    const y = s.scrollTop; sheet.p = p; drawSheet(); s.scrollTop = y; if (say) toast('Odds updated');
  } catch { if (say) toast('Could not reach the site'); }
}
/** Everything known before the game: chart, hit rates, prices, value, form, matchup and game log. */
function details(v, n, form = '') {
  const p = v.p, e = board().ev[p.e], g = p.g.slice(0, n).reverse(), mx = Math.max(p.l * 1.25, ...g.map((x) => x[2])) || 1, s = v.side, sp = (x) => (x && x[1] ? `${s ? x[1] - x[0] : x[0]} of ${x[1]}` : '–'), o = p.op;
  const val = (x) => (x[s] == null ? 0 : dec(x[s])), bk = Object.entries(p.bk).filter(([, x]) => x[0] != null || x[1] != null).sort((x, y) => val(y[1]) - val(x[1])), fact = (a, c) => `<div class="fact"><span>${a}</span><span>${c}</span></div>`;
  const row = (k, l, x, top) => `<tr><td>${esc(meta.books[k] || k)}</td><td>${l}</td><td class="${top && !s ? 'top' : ''}">${am(x[0])}</td><td class="${top && s ? 'top' : ''}">${am(x[1])}</td></tr>`;
  return `${g.length ? `<div class="chart" role="img" aria-label="Last ${g.length} games, oldest first: ${g.map((x) => x[2]).join(', ')}">${g.map((x) => `<i class="${x[2] === p.l ? 'p' : x[2] > p.l === !s ? 'h' : ''}" style="height:${Math.max(0, (x[2] / mx) * 100)}%"></i>`).join('')}<u style="bottom:${(p.l / mx) * 100}%"></u></div><div class="under">${g.map((x) => `<span><b>${x[2]}</b>${n === 5 ? x[0].replace('-', '/') : ''}</span>`).join('')}</div>${seg('n', String(n), [['5', 'Last 5'], ['10', 'Last 10'], ['15', 'Last 15']])}` : '<p class="note">No past games collected for this player yet.</p>'}
  <div class="stats">${[['Last 5', v.l5], ['Last 10', v.l10], ['Season', v.season]].map(([t, x]) => `<div><b class="num">${x[1] ? pct(x[0] / x[1]) : '–'}</b>${t}, ${x[0]} of ${x[1]}</div>`).join('')}</div>
  ${form}
${prices(v, row)}
  <h2>Value</h2>${fact('Edge over fair price', v.edge == null ? '–' : sg(v.edge))}${fact('Estimated chance', pct(v.prob, 1))}${fact(p.fe ? 'Fair chance, rough estimate' : 'Fair chance, vig removed', v.fair == null ? '–' : `${pct(v.fair, 1)}, ${p.nb} book${p.nb > 1 ? 's' : ''}`)}${fact('Expected return', v.ev == null ? '–' : sg(v.ev))}${fact('Return from price alone', v.priceEv == null ? '–' : sg(v.priceEv))}${fact('Suggested stake', v.units >= 0.05 ? `${v.units.toFixed(2)}u, $${((v.units * cfg.bankroll * cfg.unitPct) / 100).toFixed(2)}` : 'Pass')}
  <h2>Form</h2>${fact('Average, last 10', p.av == null ? '–' : p.av.toFixed(1))}${fact('Consistency', steady(p))}${fact('Streak', v.streak ? `${v.streak > 0 ? 'Hit' : 'Missed'} ${Math.abs(v.streak)} straight` : '–')}${fact('Likely range of true hit rate', range(v.season))}${fact('Sample', `${p.n} games, ${p.n < 10 ? 'low' : p.n < 20 ? 'medium' : 'solid'}`)}
  ${p.lu || p.to || p.mn ? `<h2>Role</h2>${p.lu ? fact('Lineup', { starter: p.lu[1] ? 'Confirmed starter' : 'Expected starter', bench: 'Bench', active: 'Active', inactive: 'Not playing' }[p.lu[0]] || '–') : ''}${p.mn ? fact('Minutes, last 5', `${p.mn[0].toFixed(0)}, season ${p.mn[1].toFixed(0)}`) : ''}${(p.to || []).map((x) => fact(`<span data-mt="${esc(x[0])}">Without ${esc(x[0])}</span>`, x[2] ? `${s ? x[2] - x[1] : x[1]} of ${x[2]}, average ${x[3].toFixed(1)}${x[4] == null ? '' : ` vs ${x[4].toFixed(1)}`}` : 'No games yet')).join('')}` : ''}
  <div id="mates"></div>
  <h2>Matchup</h2>${fact('Home' + (p.hm === true ? ' (this game)' : ''), sp(p.sp?.h))}${fact('Away' + (p.hm === false ? ' (this game)' : ''), sp(p.sp?.a))}${fact('Opponent allows', o ? `${o.v.toFixed(1)} a game, average is ${o.avg.toFixed(1)}` : '–')}${fact('Opponent rank', o ? `${o.r} of ${o.of} (1 allows the fewest)` : '–')}${fact('Injury report', p.inj ? esc(p.inj.filter(Boolean).join(', ')) : /soccer|ncaab/.test(p.k) ? 'Not tracked' : 'Not listed')}
  ${p.g.length ? `<h2>Game log</h2><table><thead><tr><th>Date</th><th>Opponent</th><th>${esc(lab(p.k, p.m))}</th></tr></thead><tbody>${p.g.map((x) => `<tr><td>${x[0].replace('-', '/')}</td><td>${x[3] === 0 ? 'at ' : ''}${esc(x[1] || '–')}</td><td class="${x[2] === p.l ? '' : x[2] > p.l === !s ? 'go' : 'no'}"><b>${x[2]}</b></td></tr>`).join('')}</tbody></table>` : ''}
  <p class="dim sm" style="margin-top:12px">Prices from ${new Date(p.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}${inGame(p) ? ', taken after the game started' : e.late ? '. This game was added late, using the last pregame prices books left up' : begun(e) ? ', the last check before the game' : ''}.</p>`;
}
/** With and without each main teammate. The numbers live in their own file, loaded when a player is opened. */
const mateFiles = {};
async function fillMates(p, s) {
  const d = date; let m; try { m = await (mateFiles[d] ??= get(`mates/${d}.json`)); } catch { delete mateFiles[d]; return; }
  const box = $('#mates'), x = m[bare(p.i)]; if (!box || sheet?.p?.i !== p.i || !x || x[0] !== p.l || !x[1].length) return;
  const cell = (o, n, a) => `<td><b>${s ? n - o : o} of ${n}</b><small>${a.toFixed(1)} avg</small></td>`;
  box.innerHTML = `<h2>With and without teammates</h2><table class="mates"><thead><tr><th>Teammate</th><th>With</th><th>Without</th></tr></thead><tbody>${x[1].map(([nm, a, b, c, e, g, h, out]) => `<tr><td>${esc(nm)}${out ? '<small class="warnt">Out this game</small>' : ''}</td>${cell(a, b, c)}${cell(e, g, h)}</tr>`).join('')}</tbody></table><p class="dim sm" style="margin-top:8px">Times this bet hit, this season. Good to know, but not a reason to bet by itself. In past games, bets that hit 70% or more without the missing teammate still lost about 3%. The odds usually count it already.</p>`;
  document.querySelectorAll('#sheet [data-mt]').forEach((y) => { if (x[1].some((z) => z[0] === y.dataset.mt)) y.closest('.fact').remove(); });
}
const flags = (p) => `${p.inj && p.res == null ? `<span class="tag r">${esc(p.inj.filter(Boolean).join(', '))}. Check status</span>` : ''}${p.fe ? '<span class="tag">Books post one side only, so fair price is a rough estimate</span>' : ''}${inGame(p) && !p.np ? '<span class="tag r">Prices taken during the game</span>' : ''}${p.off && p.res == null ? '<span class="tag r">Line taken down</span>' : ''}${p.n < 10 ? `<span class="tag">Small sample, ${p.n} games</span>` : ''}`;
/* ---------- Bets he already took ---------- */
const bare = (i) => String(i).replace(/~.*$/, ''), who1 = (i) => (i.startsWith('gl:') ? '' : bare(i).replace(/:[^:]*$/, '')); // the same player in the same game
/** Every open bet and parlay leg he logged. */
const mineNow = () => bets.filter((x) => !x.done).flatMap((x) => (x.legs ? x.legs.map((l) => ({ id: bare(l.i), s: l.s, l: l.l, t: `${l.t.split(', ').slice(1).join(', ')} in a parlay`, price: l.price })) : [{ id: bare(x.id), s: x.side, l: x.line, t: x.gl ? x.t : pickText(x.m, x.k, x.side, x.line), price: x.price, book: x.book, units: x.units }]));
/** [how close, bet]: 2 is this exact bet, 1 the same stat or line at another number or side, 0 another bet on the same player. */
function took(id, s, l, mine = mineNow()) {
  let best = null; const i = bare(id), w = who1(id), glk = (x) => x.replace(/:[^:]*$/, '');
  for (const x of mine) { const n = x.id === i ? (x.s === s && x.l === l ? 2 : 1) : i.startsWith('gl:') ? (x.id.startsWith('gl:') && glk(x.id) === glk(i) ? 1 : -1) : w && who1(x.id) === w ? 0 : -1; if (n >= 0 && (!best || n > best[0])) best = [n, x]; }
  return best;
}
const tookSay = ([n, x]) => (n === 2 ? `You took this${x.price ? `, ${am(x.price)}` : ''}${x.book ? ` ${meta.books[x.book]}` : ''}` : n ? `You already took ${x.t}` : `You have ${x.t} on this player`);
const tookBox = (id, s, l) => { const t = took(id, s, l); return t ? `<div class="card pad tookb ${t[0] === 2 ? 'same' : ''}"><b>${ico(I.ok)}${esc(tookSay(t))}</b><span class="dim sm">${t[0] === 2 ? `${t[1].units ? `${t[1].units}u. ` : ''}It is in My bets.` : t[0] ? 'Both bets would be on the same number.' : 'Bets on the same player often win or lose together.'}</span></div>` : ''; };
/** Mark his bets on whatever list is showing. Runs after every redraw, so no list can miss it. */
function markTaken() {
  if (!meta || !['best', 'props', 'live'].includes(tab)) return; const mine = mineNow(); document.querySelectorAll('.tookt').forEach((x) => x.remove()); document.querySelectorAll('.took').forEach((x) => x.classList.remove('took')); if (!mine.length) return;
  const b = tab === 'live' ? LB() : board(), ids = new Set(mine.map((x) => x.id)), ws = new Set(mine.map((x) => who1(x.id)).filter(Boolean)), gls = new Set(mine.filter((x) => x.id.startsWith('gl:')).map((x) => x.id.replace(/:[^:]*$/, '')));
  for (const x of document.querySelectorAll('#main [data-open], #main [data-gl], #main [data-top], #main [data-lp], #sheet [data-bon]')) {
    const d = x.dataset, y = d.top != null ? tops[+d.top] : d.bon != null ? boosts[+d.bon]?.legs[0] : null, id = y ? y.id : d.open || d.gl || d.lp; if (!id || (d.lp && d.line == null) || (d.bon != null && boosts[+d.bon].legs.length > 1)) continue;
    if (!ids.has(bare(id)) && !ws.has(who1(id)) && !(d.gl || y ? gls.has(id.replace(/:[^:]*$/, '')) : false)) continue;
    const p = !y && !id.startsWith('gl:') ? every(b).find((z) => z.i === id) : null, side = y ? y.s : d.side != null ? +d.side : p ? view(p).side : 0, l = y ? y.l : d.line != null ? +d.line : p ? p.l : gLines(b).find((z) => z.i === id)?.l, t = took(id, side, l, mine); if (!t) continue;
    if (x.classList.contains('cell')) { if (t[0] === 2) x.classList.add('took'); continue; }
    if (t[0] === 2) x.classList.add('took'); const el = document.createElement('span'); el.className = `tookt ${t[0] === 2 ? 'same' : ''}`; el.innerHTML = `${ico(I.ok)}${esc(tookSay(t))}`;
    (x.classList.contains('pick') ? x : x.querySelector('.name')?.parentElement || x).prepend(el);
  }
}
let markT; const markSoon = () => { cancelAnimationFrame(markT); markT = requestAnimationFrame(markTaken); };
for (const id of ['#main', '#sheet']) new MutationObserver((xs) => { if (xs.some((m) => [...m.addedNodes, ...m.removedNodes].some((n) => n.nodeType === 1 && !n.classList.contains('tookt')))) markSoon(); }).observe($(id), { childList: true, subtree: true });
/* ---------- Open the bet at the book ---------- */
const STATES = 'AZ CO CT DC DE IA IL IN KS KY LA MA MD ME MI MO MS NC NH NJ NV NY OH OR PA TN VA VT WV WY'.split(' '), links = {};
const slipKey = (id, e, l) => (id.startsWith('gl:') ? `gl:${id.slice(4 + e.length)}` : `${id.slice(e.length + 1).replace(/~.*$/, '')}:${l}`);
const linkFile = (e) => { const n = e.replace(/[^\w-]/g, '_'), x = links[n]; if (!x || Date.now() - x.at > 3e5) links[n] = { at: Date.now(), p: get(`links/${n}.json`).catch(() => null) }; return links[n].p; };
/** [address, true when it loads the bet itself] for one book, or null when the feed has no link. */
function slipLink(f, bk, key, s) {
  const id = f?.b?.[key]?.[bk]?.[s], [ev, page] = f?.ev?.[bk] || [], st = (cfg.st || '').toLowerCase(), q = encodeURIComponent;
  if (id && bk === 'fanduel' && /^[\d.]+:\d+$/.test(id)) { const [m, x] = id.split(':'); return [`https://sportsbook.fanduel.com/addToBetslip?marketId=${m}&selectionId=${x}`, true]; }
  if (id && bk === 'draftkings') return [`https://sportsbook.draftkings.com/?outcomes=${q(id)}`, true];
  if (id && bk === 'betmgm' && /:/.test(ev || '') && /^\d+:\d+$/.test(id)) return [`https://sports.${st}.betmgm.com/en/sports?options=${q(ev).replace('%3A', ':')}-${id.replace(':', '-')}&type=Single`, true];
  if (id && ev && bk === 'betrivers' && /^\d+$/.test(id)) return [`https://${st}.betrivers.com/?page=sportsbook#event/${q(ev)}?coupon=single|${id}`, true];
  if (!page || !/^https:\/\/([\w-]+\.)*(fanduel|draftkings|betmgm|betrivers)\.com\//.test(page)) return null;
  return [page.replace(/^https:\/\/sports\.\w\w\.betmgm/, `https://sports.${st}.betmgm`).replace(/^https:\/\/\w\w\.betrivers/, `https://${st}.betrivers`), false];
}
const goBook = (bk, e, id, l, s, price) => (['fanduel', 'draftkings', 'betmgm', 'betrivers'].includes(bk) && board().ev[e] && !begun(board().ev[e]) ? `<div class="gobk" data-gobk="${bk}" data-e="${esc(e)}" data-k="${esc(slipKey(id, e, l))}" data-s="${s}" data-price="${am(price)}"></div>` : '');
/** Fill in the buttons once the game's links are here. Kept as real links so the phone can hand them to the book's app. */
async function fillBooks() {
  for (const x of document.querySelectorAll('[data-gobk]:empty')) {
    const { gobk: bk, e, k, s: side, price } = x.dataset, f = await linkFile(e); if (!x.isConnected || x.firstChild) continue;
    const y = slipLink(f, bk, k, +side), local = bk === 'betmgm' || bk === 'betrivers', name = esc(meta.books[bk]); if (!y) continue;
    const pick = (t) => `<label class="pick1">${t}<select data-st="1" aria-label="State you bet in"><option value="">Choose</option>${STATES.map((z) => `<option ${cfg.st === z ? 'selected' : ''}>${z}</option>`).join('')}</select></label>`;
    x.innerHTML = local && !cfg.st ? `<div class="card pad stask"><b>Which state are you betting in?</b><span class="dim sm">${name} has a separate site for each one.</span>${pick('')}</div>`
      : `<a class="btn book" href="${esc(y[0])}" target="_blank" rel="noopener noreferrer">Open in ${name} <b class="num">${price}</b></a><p class="dim sm">${y[1] ? 'Opens with this bet on your slip. Check the line and odds before you place it.' : `Opens the game. Find this bet there.`}${local ? ` <button class="see" data-act="restate">${cfg.st} site, change</button>` : ''}</p>`;
  }
}
new MutationObserver(() => fillBooks()).observe($('#sheet'), { childList: true });
document.addEventListener('click', (ev) => { const a = ev.target.closest('a.book'); if (a) setTimeout(() => { const p = a.nextElementSibling; if (p) p.outerHTML = '<button class="btn placed" data-act="placed">I placed it, add to My bets</button>'; }, 700); });
function drawSheet() {
  const { p, n } = sheet, v = view(p, sheet.side), e = board().ev[p.e], s = v.side, x = sheet.top?.s === s ? sheet.top : null;
  $('#sheet').innerHTML = `${topBar(1)}<div class="in"><div class="head">${av(p, e)}<span><span class="name">${esc(p.p)}</span><span class="dim sm">${game(e)} · ${when(e)}</span></span>${v.best == null || x ? '' : `<span class="odds"><b class="num">${am(v.best)}</b><small>${esc(meta.books[v.book])}</small></span>`}</div>
  ${x ? verdict(x) + (x.l !== p.l ? `<p class="dim sm" style="margin-top:14px">Everything below is for ${p.l}, the number most books use.</p>` : '') : ''}<p class="bet" ${x && x.l === p.l ? 'hidden' : ''}>${esc(pickText(p.m, p.k, s, p.l))}</p>${yn(p.k, p.m, p.l) && !p.fe && Object.values(p.bk).some((x) => x[1] != null) ? seg('side', String(s), [['0', 'Yes'], ['1', 'No']]) : ''}${v.prob != null && v.need != null ? meter(v) : `<p class="dim sm">${p.np ? 'Books had closed this bet before the board first saw the game, so there are no odds to show. Season history only.</p>' : inGame(p) ? 'This game started before the board was running, so only in-game prices were left. Those move with the score, so no edge is shown.</p>' : 'No fair price for this one, because no book posts both sides or there is no history yet. Hit rate only.</p>'}`}
  ${shut(e) ? `<div class="verdict shutb"><b>This bet is closed</b><span>${e.st === 'x' ? 'The game was not played.' : when(e) === 'Final' ? 'The game is over.' : 'The game has started, so these odds are gone.'}${(() => { const g = preGrade(v); return g && g[0] !== '–' ? ` It was graded ${g[0]} before the start.` : ''; })()}</span></div>` : ''}
  ${(() => { const g = shut(e) ? null : x ? topGrade(x) : gradeOf(v); return g ? `<button class="card gline" data-act="grades"><span class="gd big g${/[?–]/.test(g[0]) ? 'x' : g[0][0]}"><b>${g[0]}</b></span><span><b>${esc(g[1])}</b><small>${GR.find((y) => y[0] === g[0])?.[1].split('. ')[0] || (/^Old/.test(g[1]) ? 'It gets a grade once newer odds come in' : g[0] === '–' ? 'There is no reliable fair price, so treat it as a guess' : 'These odds are far from every other book, so they may be old')}. Tap for what grades mean.</small></span></button>` : ''; })()}
  ${tookBox(p.i, s, x ? x.l : p.l)}${took(p.i, s, x ? x.l : p.l)?.[0] === 2 ? '' : x ? goBook(x.bk, p.e, p.i, x.l, s, x.price) : v.best == null ? '' : goBook(v.book, p.e, p.i, p.l, s, v.best)}
  ${resTag(p, s)}${flags(p)}
  ${know(v, board())}
  ${details(v, n)}
  <button class="btn alt" data-game="${esc(p.e)}">Everything on ${game(e)}</button><button class="btn alt" data-player="${esc(p.p)}">All ${esc(p.p)} props</button>${isOff(p.e, e) ? '' : `<button class="btn alt" data-gone="${esc(p.e)}">Turn off ${game(e)}</button>`}</div>${begun(e) || v.best == null ? '' : `<form id="bet" class="dock"><label class="sm dim">Odds<input id="bp" inputmode="text" autocomplete="off" value="${am(x ? x.price : v.best)}"></label><label class="sm dim">Units<input id="bu" inputmode="decimal" autocomplete="off" value="${x ? x.units : v.units >= 0.05 ? v.units.toFixed(2) : '0.25'}"></label><button class="btn">${took(p.i, s, x ? x.l : p.l)?.[0] === 2 ? 'Add again' : 'Add to My bets'}</button></form>`}`;
  fillMates(p, s);
}

/* Bets grade themselves from the board. */
async function settle() {
  let ch = false, cc = false;
  for (const d of new Set(checks.filter((x) => !x.r).map((x) => x.date))) { let bd; try { bd = await load1(d); } catch { continue; }
    for (const x of checks) { if (x.date !== d || x.r) continue; const p = every(bd).find((y) => y.i === x.id); if (p?.res != null) { x.r = p.res === 'dnp' ? 'void' : p.res === x.line ? 'push' : p.res > x.line === !x.side ? 'win' : 'loss'; cc = true; } else if (Date.now() - x.at > 40 * 864e5) { x.r = 'void'; cc = true; } } }
  if (cc) store.set('checks', checks);
  for (const d of new Set(bets.filter((b) => !b.done).map((b) => b.date))) {
    const bd = await load1(d);
    for (const b of bets) { if (b.date !== d || b.done) continue;
      if (b.legs) { const map = new Map(every(bd).map((x) => [x.i, x.res])), g = gradePlay(b, (i) => map.get(i)); if (g) { b.r = g.r === 'push' ? 'dnp' : g.r; b.done = 1; if (g.r === 'win' && b.legs.some((x) => { const r = map.get(x.i); return r === 'dnp' || r === x.l; })) b.short = g.profit; ch = true; } continue; }
      if (b.gl) { const e = bd.ev[b.e]; if (!e) continue;
        if (begun(e) && b.cl == null) { const xs = (bd.lines || []).filter((x) => x.e === b.e), x = xs.find((y) => y.i === b.id), mn = mainLine(xs, b.m); if (mn) { b.cl = b.m === 'h2h' || mn.l === b.line ? b.line : mn.l; b.cf = x?.f?.[b.side] ?? null; ch = true; } }
        if (e.sc) { b.r = gradeLine(b.m, b.line, b.side, e.sc); b.done = 1; ch = true; } else if (e.st === 'x') { b.r = 'dnp'; b.done = 1; ch = true; } continue; }
      const p = every(bd).find((x) => x.i === b.id), e = p && bd.ev[p.e]; if (!p) continue;
      if (begun(e) && b.cl == null && !b.live) { b.cl = p.l; const m = p.l === b.line ? null : market(quotes(p), p.k, p.m, b.line, null, sig.steps); b.cx = m ? 1 : 0; b.cf = m ? (b.side ? 1 - m.p : m.p) : p.f == null ? null : b.side ? 1 - p.f : p.f; ch = true; }
      if (p.res != null) { b.res = p.res; b.r = result(p.res, b.line, b.side); b.done = 1; ch = true; } else if (e.st === 'x') { b.r = 'dnp'; b.done = 1; ch = true; } }
  }
  if (ch) store.set('bets', bets);
}
const clv = (b) => (b.boost ? null : (b.cl === b.line || b.cx) && b.cf != null ? b.cf * dec(b.price) - 1 : null), profit = (b) => (b.r === 'win' ? b.units * (b.short ?? dec(b.price) - 1) : b.r === 'loss' ? -b.units : 0);
const rec = (x) => { const p = x.reduce((s, b) => s + profit(b), 0), w = x.filter((b) => b.r === 'win').length; return `${w}-${x.length - w}, ${p > 0 ? '+' : ''}${p.toFixed(2)}u`; };
/* Add any bet by hand, before or after the start, or fix one already saved. */
let AF = null;
const dollarUnits = (x) => Math.round((x / (cfg.bankroll * cfg.unitPct / 100)) * 1000) / 1000;
function openAdd(i = null) {
  const b = i == null ? null : bets[i], day = b?.date || (boards[etNow()] ? etNow() : date); if (b?.gl || b?.live) { AF = { i, fixed: 1, legs: [], t: b.gl ? b.t : pickText(b.m, b.k, b.side, b.line), who: b.player }; } else AF = { i, legs: b ? betParts(b).map((x) => { const p = every(boards[b.date] || {props: []}).find((y) => y.i === x.id); return { i: x.id, m: x.m, k: p?.k || b.k, who: x.who, s: x.s, l: x.l, price: b.legs?.find((y) => y.i === x.id)?.price }; }) : [] };
  Object.assign(AF, { day, q: '', book: b?.book || myBooks()[0], boost: b?.boost || 0, odds: b ? (b.boost ? Math.round(american(1 + (dec(b.price) - 1) / (1 + b.boost / 100))) : b.price) : '', amt: b ? Math.round(b.units * cfg.bankroll * cfg.unitPct) / 100 : '' });
  drawAdd(); const s = $('#sheet'); if (!s.open) show(s); s.scrollTop = 0;
}
const addPay = () => { const o = parseInt(String(AF.odds).replace(/[^\d-]/g, ''), 10); return Math.abs(o) >= 100 ? boosted(dec(o), +AF.boost) : null; };
function addSay() {
  const pay = addPay(), a = +String(AF.amt).replace(/[^\d.]/g, ''); if (!pay || !(a > 0)) return 'Type the odds and amount from your bet slip.';
  return `<b>$${a % 1 ? a.toFixed(2) : a} wins $${(a * (pay - 1)).toFixed(2)}</b>${+AF.boost ? ` with the ${AF.boost}% boost, or ${am(american(pay))}` : ''}. Check that it matches your slip.`;
}
function addFound() {
  const q = plain(AF.q); if (q.length < 2) return ''; const b = boards[AF.day] || { props: [], ev: {} }, seen = new Set(), xs = every(b).filter((p) => !p.alt && !AF.legs.some((x) => x.i === p.i) && q.split(' ').every((w) => plain(p.p + ' ' + lab(p.k, p.m)).includes(w)) && !seen.has(p.i) && seen.add(p.i)).slice(0, 30);
  return xs.length ? xs.map((p) => { const y = yn(p.k, p.m, p.l); return `<div class="afr"><span><b>${esc(p.p)}</b><span class="dim sm">${esc(lab(p.k, p.m))}${y ? '' : ` ${p.l}`} · ${b.ev[p.e] ? game(b.ev[p.e]) : ''}</span></span><span class="afb"><button data-afadd="${esc(p.i)}" data-s="1">${y ? 'No' : 'Under'}</button><button data-afadd="${esc(p.i)}" data-s="0">${y ? 'Yes' : 'Over'}</button></span></div>`; }).join('') : '<p class="dim sm" style="margin:10px 0">No match. Try the last name.</p>';
}
function drawAdd() {
  const f = AF, legs = f.legs.map((x, n) => { const y = yn(x.k, x.m, x.l); return `<div class="afr"><span><b>${esc(x.who)}</b><span class="dim sm">${y ? `${x.s ? 'No' : 'Yes'}: ${esc(lab(x.k, x.m))}` : `${x.s ? 'Under' : 'Over'} ${esc(low(lab(x.k, x.m)))}`}</span></span><span class="afb">${y ? '' : `<input inputmode="decimal" data-afl="${n}" value="${x.l}" aria-label="Line for ${esc(x.who)}">`}<button data-afdel="${n}" aria-label="Remove ${esc(x.who)}">✕</button></span></div>`; }).join('');
  $('#sheet').innerHTML = `${topBar()}<div class="in af"><h2 class="big">${f.i == null ? 'Add a bet' : 'Edit bet'}</h2>
  ${f.fixed ? `<p><b>${esc(f.who)}</b><br>${esc(f.t)}</p>` : `<h3>1. What did you bet?</h3>${legs ? `<div class="card pad">${legs}</div>` : ''}<input class="afq" type="search" data-afq value="${esc(f.q)}" placeholder="${f.legs.length ? 'Add another leg' : 'Player name'}" aria-label="Find a player" autocomplete="off"><div id="affound">${addFound()}</div>`}
  <h3>${f.fixed ? '' : '2. '}Which book?</h3><div class="seg">${myBooks().map((k) => `<button data-afbk="${k}" aria-pressed="${f.book === k}">${esc(meta.books[k])}</button>`).join('')}</div>
  <h3>${f.fixed ? '' : '3. '}Did you use a boost?</h3><div class="seg">${[...new Set([0, 20, 25, 30, 50, +f.boost])].sort((x, y) => x - y).map((n) => `<button data-afbo="${n}" aria-pressed="${+f.boost === n}">${n ? n + '%' : 'No'}</button>`).join('')}</div>
  <h3>${f.fixed ? '' : '4. '}Odds and amount</h3><div class="bo4"><label class="sgl">${+f.boost ? 'Odds before the boost' : 'Odds'}<input inputmode="numeric" data-afo value="${esc(typeof f.odds === 'number' ? am(f.odds) : f.odds)}" placeholder="+350"></label><label class="sgl">Amount<input inputmode="decimal" data-afa value="${esc(f.amt)}" placeholder="$10"></label></div>
  <p class="sm sgv" id="afsay">${addSay()}</p><button class="btn" data-act="afsave">${f.i == null ? 'Save to My bets' : 'Save changes'}</button></div>`;
}
document.addEventListener('input', (e) => { const d = e.target.dataset; if (!AF || !d) return; if ('afq' in d) { AF.q = e.target.value; $('#affound').innerHTML = addFound(); } else if ('afo' in d) { AF.odds = e.target.value; $('#afsay').innerHTML = addSay(); } else if ('afa' in d) { AF.amt = e.target.value; $('#afsay').innerHTML = addSay(); } else if ('afl' in d) { const v = parseFloat(e.target.value); if (Number.isFinite(v)) AF.legs[+d.afl].l = v; } });
function saveAdd() {
  const f = AF, pay = addPay(), a = +String(f.amt).replace(/[^\d.]/g, ''); if (!f.fixed && !f.legs.length) return toast('Pick a player first'); if (!pay) return toast('Type the odds from your slip'); if (!(a > 0)) return toast('Type how much you bet');
  const old = f.i == null ? {} : { ...bets[f.i] }, base = { book: f.book, price: Math.round(american(pay)), units: dollarUnits(a) }, L1 = f.legs[0]; let b;
  if (+f.boost) base.boost = +f.boost; else delete old.boost;
  if (f.fixed) b = { ...old, ...base };
  else { for (const k of ['legs', 'swing']) delete old[k]; const moved = f.legs.length !== 1 || old.id !== L1.i || old.line !== L1.l || old.side !== L1.s; if (moved) for (const k of ['cl', 'cf', 'cx', 'r', 'res', 'done', 'short', 'kind']) delete old[k];
    b = { ...old, ...base, date: f.day, at: old.at || Date.now(), k: L1.k, m: L1.m, side: L1.s, line: L1.l, ...(f.legs.length === 1 ? { id: L1.i, player: L1.who } : { id: 'parlay:' + (old.at || Date.now()), player: `${f.legs.length}-leg ${new Set(f.legs.map((x) => evId(x.i))).size === 1 ? 'same game' : 'parlay'}`, legs: f.legs.map((x) => ({ i: x.i, l: x.l, s: x.s, price: x.price ?? -110, t: `${x.who}, ${pickText(x.m, x.k, x.s, x.l)}` })) }) }; }
  if (f.i == null) bets.push(b); else bets[f.i] = b;
  if (store.set('bets', bets)) { AF = null; $('#sheet').close(); toast(f.i == null ? 'Added to My bets' : 'Saved'); if (tab === 'bets') drawBets(); settle().then(() => { if (tab === 'bets') drawBets(); }); }
}
/* Where each bet stands: not started, live with his stat so far, or over and waiting to be graded. */
const evId = (id) => String(id).split(':').slice(0, 2).join(':'), betParts = (b) => (b.legs ? b.legs.map((x) => ({ id: x.i, e: evId(x.i), s: x.s, l: x.l, m: String(x.i).split(':').find((y) => /^(player|goalie)_/.test(y)), who: x.t.split(', ')[0], t: x.t })) : [{ id: b.id, e: b.e || evId(b.id), s: b.side, l: b.line, m: b.m, who: b.player, gl: b.gl }]);
const betGames = () => bets.filter((b) => !b.done && b.date === etNow()).flatMap((b) => betParts(b).map((x) => x.e));
function betState(date, x) {
  const bd = boards[date], e = bd?.ev[x.e], g = date === etNow() ? LV.games[x.e] : null; if (!e) return { o: 1, t: 9e15, head: date === etNow() ? 'Waiting for the schedule' : 'Waiting for the result' };
  const t = Date.parse(e.t), p = every(bd).find((y) => y.i === x.id), k = e.k, mt = LIVE[k]?.m[x.m], over = e.st || g?.state === 'post' || (!g && Date.now() - t > 5 * 36e5), on = !over && (g ? g.state === 'in' : begun(e)), out = { o: over ? 2 : on ? 0 : 1, t, e, game: game(e) };
  const day = new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) === etNow() ? '' : new Date(t).toLocaleDateString([], { weekday: 'short' }) + ' ', mins = (t - Date.now()) / 6e4;
  if (!over && !on) return { ...out, head: `Starts ${day}${new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`, sub: mins < 0 ? 'About to start' : mins < 90 ? `In ${Math.max(1, Math.round(mins))} min` : '' };
  const sc = g ? `${g.away.a} ${g.away.s}, ${g.home.a} ${g.home.s}` : '', box = LV.box[x.e], who = box && mt && findPlayer(box, p || { p: x.who }), done = over && (!g || box?.game.state === 'post');
  out.head = over ? 'Final' : g ? `Live, ${clock(g)}` : 'Started'; out.sub = sc;
  if (typeof p?.res === 'number') out.cur = p.res; else if (who && mt) out.cur = mt[0](who.s);
  if (out.cur != null && !x.gl) { const c = out.cur, past = c > x.l; out.w = past ? (x.s ? -1 : 1) : done ? (c === x.l ? 0 : x.s ? 1 : -1) : 0; out.say = `<b class="num">${c}</b> ${done ? 'final' : 'so far'}. ${out.w ? (out.w > 0 ? (done ? 'Won' : 'Already hit') : done ? 'Lost' : 'Already lost') : done ? 'Push' : x.s ? `Loses at ${Math.floor(x.l) + 1}` : `Needs ${Math.floor(x.l) + 1}`}`; }
  else if (over) out.say = 'Waiting for the result';
  else if (box && mt && !who) out.say = 'No stats yet';
  return out;
}
function drawBets() {
  const g = bets.filter((b) => b.r === 'win' || b.r === 'loss'), pl = g.reduce((s, b) => s + profit(b), 0), lv = g.filter((b) => b.live), c = bets.map(clv).filter((x) => x != null), w = g.filter((b) => b.r === 'win').length;
  const one = ([b, i]) => { const v = clv(b); return `<div class="card pick"><div class="head"><span><span class="name">${esc(b.player)}</span></span><span></span><span class="odds"><b class="num">${am(b.price)}</b></span></div>${b.legs && !b.done ? '' : `<p style="font-weight:600">${b.legs ? b.legs.map((g) => esc(g.t)).join('<br>') : esc(b.gl ? b.t : pickText(b.m, b.k, b.side, b.line))}</p>`}${b.done ? '' : stand(b)}<p class="dim sm">${b.done ? new Date(b.date + 'T12:00').toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' · ' : ''}${usd(b.units)}${b.boost ? ` · ${b.boost}% boost` : ''}${b.book ? ' · ' + esc(meta.books[b.book]) : ''}</p>${!b.done && betNews(b) ? `<p class="warnbox"><b>${esc(betNews(b)[0])}</b>${esc(betNews(b)[1])}</p>` : ''}${b.done ? `<span class="tag ${b.r === 'win' ? 'g' : b.r === 'loss' ? 'r' : ''}">${{ win: 'Won', loss: 'Lost', push: 'Push', dnp: 'Void' }[b.r]}${typeof b.res === 'number' ? ', finished with ' + b.res : ''}</span>` : ''}${b.live ? `<span class="tag">Live, ${esc(b.live)}</span>` : ''}${v != null ? `<span class="tag">CLV ${sg(v)}</span>` : b.cl != null && b.cl !== b.line ? `<span class="tag">Closed at ${b.gl && b.m === 'spreads' ? pts(sideLine('spreads', b.cl, b.side)) : b.cl}</span>` : ''}<button class="tag" data-edit="${i}">Edit</button><button class="tag" data-del="${i}">Remove</button></div>`; };
  const line = (b, x) => { const s = betState(b.date, x), c = s.w > 0 ? 'go' : s.w < 0 ? 'no' : ''; return `<div class="st ${s.o === 0 ? 'on' : ''}">${x.t ? `<b class="stl">${esc(x.t)}</b>` : ''}<span class="sth">${s.o === 0 ? '<i class="dot"></i>' : ''}<b>${esc(s.head)}</b>${s.sub ? ` · ${esc(s.sub)}` : ''}</span>${s.game && !(s.sub && s.o !== 1) ? `<span class="dim">${esc(s.game)}</span>` : ''}${s.say ? `<span class="${c}">${s.say}</span>` : ''}</div>`; }, stand = (b) => betParts(b).map((x) => line(b, x)).join('');
  const rank = (b) => { const ss = betParts(b).map((x) => betState(b.date, x)); return ss.some((s) => s.o === 0) ? 0 : ss.every((s) => s.o === 2) ? 2 : ss.some((s) => s.o === 2) ? 0 : 1; }, first = (b) => Math.min(...betParts(b).map((x) => betState(b.date, x)).filter((s) => s.o === 1).map((s) => s.t), 9e15);
  const xs = bets.map((b, i) => [b, i]).sort((x, y) => y[0].at - x[0].at), op = xs.filter(([b]) => !b.done), dn = xs.filter(([b]) => b.done);
  $('#main').innerHTML = `<div class="card stats"><div><b class="num">${w}-${g.length - w}</b>Record</div><div><b class="num ${pl >= 0 ? 'go' : 'no'}">${pl > 0 ? '+' : ''}${pl.toFixed(2)}u</b>Profit${pl ? ` (${pl < 0 ? '-' : ''}${usd(Math.abs(pl))})` : ''}</div><div><b class="num">${c.length ? sg(c.reduce((a, b) => a + b, 0) / c.length) : '–'}</b>Average CLV</div></div>${lv.length ? `<p class="dim sm" style="margin-bottom:12px">Pregame: ${rec(g.filter((b) => !b.live))}. Live: ${rec(lv)}.</p>` : ''}<button class="btn" data-act="addbet" style="margin:14px 0 4px">Add a bet</button>${!bets.length ? empty('No bets yet', 'Tap Add a bet, or open any pick and tap Add to My bets. It grades itself after the game.') : ''}${[[0, 'Live now'], [1, 'Coming up'], [2, 'Waiting to be graded']].map(([r, t]) => { const ys = op.filter(([b]) => rank(b) === r).sort((x, y) => first(x[0]) - first(y[0])); return ys.length ? `<div class="ghead"><h2>${t}</h2><span class="dim sm">${ys.length} bet${ys.length > 1 ? 's' : ''}, ${usd(ys.reduce((a, [b]) => a + b.units, 0))}</span></div>${ys.map(one).join('')}` : ''; }).join('')}${dn.length ? '<h2>Settled</h2>' + dn.map(one).join('') : ''}
  ${bets.length ? '<p class="dim sm">CLV compares your odds with the fair price at the last check before the game. Staying above zero over many bets is the best sign you are beating the market.</p>' : ''}<h2>Backup</h2><p class="dim sm">Bets are saved only in this browser.</p><button class="btn alt" data-act="backup">Copy backup</button><textarea id="restore" rows="2" aria-label="Paste a backup" placeholder="Paste a backup" style="margin-top:12px"></textarea><button class="btn alt" data-act="restore">Restore</button>`;
  if (op.length && Date.now() - LV.at > 20e3) setTimeout(() => pollLive(true), 50); // scores and stats keep themselves up to date while this is open
}

function earlyTable() {
  const S = {}; for (const d of Object.values(report)) for (const [k, x] of Object.entries(d.early || {})) { S[k] ??= [0, 0, 0, 0, 0]; x.forEach((n, i) => (S[k][i] += n)); }
  const rows = Object.entries(S).filter(([, x]) => x[0]).sort((x, y) => y[1][0] - x[1][0]);
  if (!rows.length) return '<p class="dim">Each night at 9pm the board notes tomorrow\'s prices, then compares them with the last price before the game. The first results show up after the next slate.</p>';
  const say = (x) => (x[0] < 200 ? ['', 'Too soon'] : (x[1] - x[2]) / x[0] > 0.08 ? ['go', 'Bet early'] : (x[1] - x[2]) / x[0] < -0.08 ? ['no', 'Wait'] : ['', 'Even']);
  return `<p class="dim sm" style="margin-bottom:10px">How often the 9pm price was better or worse than the last price, on props the board leaned on.</p><div class="card pad"><table><thead><tr><th></th><th>Props</th><th>Better</th><th>Worse</th><th></th></tr></thead><tbody>${rows.map(([k, x]) => { const [c, t] = say(x); return `<tr><td>${esc(k)}</td><td>${x[0]}</td><td>${pct(x[1] / x[0])}</td><td>${pct(x[2] / x[0])}</td><td class="${c}">${t}</td></tr>`; }).join('')}</tbody></table></div>`;
}
function learned() {
  const x = Object.entries(tune).filter(([, v]) => v.n >= 100).sort((a, b) => a[1].t - b[1].t);
  if (!x.length) return '<p class="dim">Nothing yet. As props are graded, it works out how much of the edge really shows up in each sport and bet type, then trusts the weak ones less on its own.</p>';
  const nm = (g) => { const [s, m] = g.split('|'), k = Object.keys(meta.sports).find((k) => meta.sports[k] === s); return s + (m === 'long' ? ' longshots' : m ? ' ' + low(lab(k, m)) : ', all'); };
  return `<p class="dim sm" style="margin-bottom:10px">Trust is how much of each edge it keeps. It starts at 100% and drops when results fall short.</p><div class="card pad"><table><thead><tr><th></th><th>Props</th><th>Trust</th></tr></thead><tbody>${x.slice(0, 20).map(([g, v]) => `<tr><td>${esc(nm(g))}</td><td>${v.n}</td><td class="${v.t < 0.7 ? 'no' : 'go'}">${pct(v.t)}</td></tr>`).join('')}</tbody></table></div>`;
}
let more = '';
/** How each kind of play and each book is doing against the closing price. */
/** Every list side by side, best against the market first. */
const plain4 = (x) => { if (!x?.[0]) return null; const [n, w, need, p] = x, l = n - w, win = w ? (p + l) / w : 0; return [0, 0, 0, 0, n, w, need, p, w * win * win + l]; }, plus = (...xs) => xs.filter(Boolean).reduce((a, x) => (a ? a.map((v, i) => v + x[i]) : [...x]), null);
const boostRec = (r) => Object.entries(r.cuts?.grade || {}).filter(([k]) => /boost/.test(k)).reduce((a, [, [n, w, need, p]]) => plus(a, [n, w, need, p]), null);
function listSums(keep) {
  const o = {}; for (const [d, r] of Object.entries(report)) if (keep(d)) { const L = r.longs || {}, H = r.hits || {};
    for (const [k, t] of Object.entries({ ...r.sb, big: plain4(plus(L.t10, L.t5)), lines: plain4(r.lines), card: plain4(r.card), live: plain4(plus(...Object.values(r.live || {}))), pulled: plain4(r.pulled), boost: plain4(boostRec(r)), swing: plain4(r.swing), duo: plain4(r.duo), first: plain4(r.first), mis: plain4(r.mis), lf: plain4(r.lf), top: plain4(r.top), wind: plain4(r.wind), p5: plain4(r.p5), dud: plain4(r.leads?.dud), cold: plain4(r.leads?.cold), easy: plain4(r.leads?.easy), hitsany: plain4(H.any), hitsplus: plain4(H.plus), t10: plain4(L.t10), t5: plain4(L.t5), r10: plain4(L.r10), r5: plain4(L.r5) })) { if (!t) continue; o[k] ??= Array(9).fill(0); t.forEach((x, i) => (o[k][i] += x)); } }
  return o;
}
const findCard = ({ w, t, x }) => `<button class="recb find ${w > 0 ? 'up' : 'down'}" data-act="score"><b>${esc(t)}</b><span>${esc(x)}</span></button>`;
let recM = {};
/** The same small record box under every section's title: the clean test first, then what came before it. */
function recBox(k) {
  if (recM.r !== report) recM = { r: report, now: listSums((d) => d >= LOCKED), was: listSums((d) => d < LOCKED) };
  const a = recM.now[k], b = recM.was[k], day = new Date(LOCKED + 'T12:00').toLocaleDateString([], { month: 'short', day: 'numeric' }), [w, say] = a?.[4] ? listVerdict(a) : [0, 'No results yet'];
  const line = (n, t) => `<span>${n}</span><b class="num">${t?.[4] ? `${t[5]}-${t[4] - t[5]}` : '–'}</b><b class="num ${t?.[4] ? (t[7] >= 0 ? 'go' : 'no') : ''}">${t?.[4] ? `${t[7] > 0 ? '+' : ''}${t[7].toFixed(1)}u` : '–'}</b>`;
  return `<button class="recb" data-act="score"><span class="rh"><span><b>Track record</b> <span class="dim">at 1u a bet</span></span><span class="${w > 0 ? 'go' : w < 0 ? 'no' : 'dim'}">${say}</span></span><span class="rg">${a?.[4] || !b?.[4] ? line('Since ' + day, a) : ''}${b?.[4] ? line('Before ' + day, b) : ''}</span></button>`;
}
function boardTable() {
  const add = listSums;
  const cards = (o) => { const xs = Object.entries(LISTS).filter(([k]) => o[k] && (o[k][0] || o[k][4])).sort((x, y) => { const m = ([k]) => (o[k][0] ? o[k][1] / o[k][0] : -9); return m(y) - m(x) || o[y[0]][7] - o[x[0]][7]; }); return xs.length ? `<div class="card">${xs.map(([k, n]) => { const t = o[k], [w, say] = listVerdict(t); return `<div class="sbrow"><div class="ghead"><span class="name">${n}</span><span class="sm ${w > 0 ? 'go' : w < 0 ? 'no' : 'dim'}">${say}</span></div><div class="stats"><div><b class="num ${t[1] >= 0 ? 'go' : 'no'}">${t[0] ? sg(t[1] / t[0]) : '–'}</b>Against close</div><div><b class="num">${t[4] ? `${t[5]}-${t[4] - t[5]}` : '–'}</b>Record</div><div><b class="num ${t[7] >= 0 ? 'go' : 'no'}">${t[4] ? `${t[7] > 0 ? '+' : ''}${t[7].toFixed(1)}u` : '–'}</b>At 1u each</div></div></div>`; }).join('')}</div>` : ''; };
  const now = cards(add((d) => d >= LOCKED)), was = cards(add((d) => d < LOCKED));
  return `<p class="dim sm" style="margin-bottom:12px">Every pick each list showed, at the odds when it first showed. Beating the closing odds is the earliest sign a list works. It takes about 100 picks for a first answer, and 500 graded for a real one.</p>${(() => { const f = findings(report); return `<h2>What's clear so far</h2>${f.length ? f.map(([, w, t, x]) => findCard({ w, t, x })).join('') : '<p class="dim sm" style="margin-bottom:12px">Nothing has been proven or ruled out since Dec 30. When something is, it shows up here and on Best bets, and your phone gets a message.</p>'}<h2>Every list</h2>`; })()}${now || `<div class="card">${empty('The test starts Dec 30', 'The pick rules are locked from that day, so the numbers here will be a fair test.')}</div>`}${was ? `<h2>Before the test</h2><p class="dim sm" style="margin-bottom:10px">Rules were still changing. Don't lean on these.</p>${was}` : ''}`;
}
/** Every finished prop, grouped, best return first. */
let pastT = null; fetch('past.json').then((r) => r.json()).then((j) => { pastT = j; }).catch(() => {});
/** The same groups on past NBA and NHL games with real closing odds, bought once and tested once. */
function pastTable() {
  if (!pastT) return ''; const sure = ([n, , , m, e]) => (n < 300 ? [0, 'Small sample'] : m - 2.5 * e > 0 ? [1, 'Winning'] : m + 2 * e < 0 ? [-1, 'Losing'] : [0, m > 0 ? 'Ahead, not proven' : 'Behind, not proven']);
  const card = (g, from = pastT.groups) => `<div class="card">${Object.entries(from?.[g] || {}).sort((x, y) => y[1][3] - x[1][3]).map(([k, t]) => { const [w, say] = sure(t); return `<button class="wrow" data-lab="${g}:${esc(k)}"><span><span class="name">${esc(k)}</span><span class="m">${t[0].toLocaleString()} bets · won ${t[1].toFixed(0)}%, needed ${t[2].toFixed(0)}% · give or take ${t[4].toFixed(0)}%</span></span><span class="hit"><b class="num ${t[3] >= 0 ? 'go' : 'no'}">${t[3] > 0 ? '+' : ''}${t[3].toFixed(1)}%</b><small class="${w > 0 ? 'go' : w < 0 ? 'no' : ''}">${say}</small></span></button>`; }).join('')}</div>`;
  const jan = pastT.jan ? `<h2 style="margin-top:14px">Newest test: 368 games nobody had looked at</h2><p class="dim sm" style="margin-bottom:10px">181 NBA, 119 NHL and 68 NFL games, tested Dec 31 with rules fixed beforehand. To pass, a rule had to make at least twice what luck alone could explain.</p><div class="card">${pastT.jan.map(([n, w, c, m, e, s, say]) => `<div class="item hrow2"><span><span class="name">${n}</span><span class="m full">Won ${w.toLocaleString()} of ${c.toLocaleString()}, give or take ${e}%</span></span><span class="hit"><b class="num ${m >= 0 ? 'go' : 'no'}">${m > 0 ? '+' : ''}${m}%</b><small class="${s > 0 ? 'go' : s < 0 ? 'no' : ''}">${say}</small></span></div>`).join('')}</div>` : '';
  return `${jan}<h2 style="margin-top:14px">Tested on ${pastT.games} past games</h2><p class="dim sm" style="margin-bottom:10px">NBA and NHL, ${pastT.span}, with the odds from about 20 minutes before each game. No formula has proven it wins. Paying a bad price is what loses the most.</p><h3>The twelve formulas</h3>${card('race')}<h3>By price</h3>${card('price')}<h3>By score</h3>${card('score')}<h3>By hit rate</h3>${card('hit')}${pastT.early ? `<h2 style="margin-top:14px">Same games, five hours earlier</h2><p class="dim sm" style="margin-bottom:10px">Prices 2% or more better than fair rarely last: about 3 in 4 were gone 20 minutes before the game. No formula proved itself here either.</p><h3>The twelve formulas</h3>${card('race', pastT.early)}<h3>By price</h3>${card('price', pastT.early)}` : ''}`;
}
const gname = (s, k) => (s === 'sport' ? `${meta.sports[k.split('|')[0]]} ${+k.split('|')[1] ? 'unders' : 'overs'}` : s === 'type' ? `${meta.sports[k.split('|')[0]]} ${+k.split('|')[2] ? 'under' : 'over'} ${low(k.split('|')[1])}` : k);
function winTable() {
  const S = {}; let n = 0; for (const r of Object.values(report)) for (const [s, g] of Object.entries(r.cuts || {})) for (const [k, t] of Object.entries(g)) { const a = ((S[s] ??= {})[k] ??= [0, 0, 0, 0, 0]); t.forEach((x, i) => (a[i] += x)); if (s === 'side') n += t[0]; }
  if (!n) return `<div class="card">${empty('Nothing graded yet', 'This fills in the morning after the first games.')}</div>`;
  const all = Object.values(S.side).reduce((a, t) => a + t[3], 0) / n;
  const block = ([s, title, note, min = 1, top = 99]) => { const xs = Object.entries(S[s] || {}).filter(([, t]) => t[0] >= min).sort((x, y) => y[1][3] / y[1][0] - x[1][3] / x[1][0]); if (!xs.length) return ''; const cut = xs.length > top * 2 ? [...xs.slice(0, top), null, ...xs.slice(-top)] : xs;
    return `<h2>${title}</h2>${note ? `<p class="dim sm" style="margin-bottom:10px">${note}</p>` : ''}<div class="card">${cut.map((x) => { if (!x) return '<div class="wrow dim sm">Worst</div>'; const [k, t] = x, [w, say] = groupSay(t), m = t[3] / t[0]; return `<button class="wrow" data-lab="${esc(s + ':' + k)}"><span><span class="name">${esc(gname(s, k))}</span><span class="m">${t[1]}-${t[0] - t[1]} · won ${pct(t[1] / t[0])}, needed ${pct(t[2] / t[0])}</span></span><span class="hit"><b class="num ${m >= 0 ? 'go' : 'no'}">${sg(m)}</b><small class="${w > 0 ? 'go' : w < 0 ? 'no' : ''}">${say}</small></span></button>`; }).join('')}</div>`; };
  const sum = (keep, k) => Object.entries(report).filter(([d]) => keep(d)).reduce((a, [, r]) => { const t = r.cuts?.race?.[k]; return t ? a.map((x, i) => x + t[i]) : a; }, [0, 0, 0, 0, 0]);
  const race = Object.keys(RACE).map((k) => [k, sum((d) => d >= LOCKED, k), sum((d) => d < LOCKED, k)]).sort((x, y) => { const m = (t) => (t[0] ? t[3] / t[0] : -9); return m(y[1]) - m(x[1]) || m(y[2]) - m(x[2]); });
  const raceCard = `<h2 style="margin-top:14px">Formula race</h2><p class="dim sm" style="margin-bottom:10px">Twelve formulas, fixed on Dec 29. Only games from Dec 30 on count. The first to prove itself over 300 bets is the one to follow. Tap one to see today's matches.</p><div class="card">${race.map(([k, t, o]) => { const [w, say] = groupSay(t), m = t[0] ? t[3] / t[0] : null; return `<button class="wrow" data-lab="race:${esc(k)}"><span><span class="name">${esc(k)}</span><span class="m">${t[0] ? `${t[1]}-${t[0] - t[1]} · won ${pct(t[1] / t[0])}, needed ${pct(t[2] / t[0])}` : 'No results yet'}${o[0] ? `<br>Before the race: ${sg(o[3] / o[0])} on ${o[0]}` : ''}</span></span><span class="hit"><b class="num ${m == null ? '' : m >= 0 ? 'go' : 'no'}">${m == null ? '–' : sg(m)}</b><small class="${w > 0 ? 'go' : w < 0 ? 'no' : ''}">${t[0] ? say : 'Waiting'}</small></span></button>`; }).join('')}</div><h2>Everything else</h2>`;
  return raceCard.replace('<h2>Everything else</h2>', '') + pastTable() + '<h2>Every finished prop since Dec 26</h2>' + `<p class="dim sm" style="margin-bottom:4px">${n.toLocaleString()} bets checked: both sides of every finished prop from -200 to +150, at the best odds before the game. Betting all of them returned ${sg(all)}, so look for groups that beat zero. A group needs 300 bets before it means much. Tap any row to see the open bets in it.</p>` + [['lead', 'The best lead so far', 'Player props where one of your books has an easier number and the odds are still fair. In the NBA this made about 12% on 329 past bets, then only 4% on 249 from 181 new games. That is too close to even to call proven, so it stays a test.'], ['gap', 'Better lines', 'Best prices picks where one book had an easier number than the rest, and what happens when the stats agree.'], ['grade', 'By grade', 'The site\'s own grades, checked every night.'], ['mix', 'Stats and price together', 'Does a hot player still win when the price is bad?'], ['price', 'By price'], ['score', 'By score'], ['hit', 'By hit rate'], ['side', 'Overs or unders'], ['odds', 'By odds', 'Every price, longshots included.'], ['sport', 'By sport'], ['type', 'By bet type', 'Types with 30 or more bets.', 30, 6]].map(block).join('');
}
const LEADTXT = { wind: 'The under when 10 mph or more of wind is forecast at an outdoor NFL stadium. No boost needed. Won 1,034 of 1,882 since 1999, +6%, and +10% on 674 at 15 mph or more. Since 2024 it is 63 of 124, about -3%, so books may have caught up.', p5: 'Hit in all of his last 5 games and still pays -115 to +119. The five longest odds in the NBA, NHL and NFL each day. Won 215 of 383 on saved games, about +13%. Found by testing many lists, so part of it may be luck. Its record counts from Jan 1.', top: 'The one NBA and one NHL prop at each book, -125 to +125, with the best price against the other books. No boost needed. Won 191 of 343 on past games, about +13%, then 21 of 41 on Dec 26 to 31, about +4%. The best lead so far, but not proven. Its record counts from Jan 1.', dud: 'Unders at -105 to +124 when his last game was under half the line. On new games it made 9% on 411 NBA bets but lost 7% on 243 NHL bets, about +3% together. Not proven, so paper only.', cold: 'Good season, cold lately, at home, with his minutes going up. Lost 8% on 377 bets in 181 new NBA games.', easy: 'Hits 60%+ this season, easy opponent, minutes going up. Lost 4% on 346 bets in 181 new NBA games.', first: 'First basket, goal or touchdown on players who score first far more often than the odds say. On past games: first basket lost 12% on 272. First touchdown hit 6 of 57, which made money but is far too few to trust.', mis: 'Player stats at +250 or longer that a sharp book says should pay less. Broke even on 805 bets on Dec 26 to 30, give or take 11%, while similar bets that were not mispriced lost about 28%.', lf: 'Bets at +200 to +300 with more facts for them than against. Its record counts from Jan 1.' };
/** Lost money on the new games bought Jan 1, so they are off the list. Their records keep running. */
const FAILED = ['cold', 'easy'];
const labAll = () => { const s = listSums((d) => d >= LOCKED); return [...Object.keys(LEADTXT).map((k) => ({ k, name: LISTS[k], txt: LEADTXT[k], t: LEADS[k], n: s[k]?.[4] ? s[k].slice(4, 8) : [0, 0, 0, 0], ...(FAILED.includes(k) ? { out: true, say: [-1, 'Failed'] } : { say: s[k]?.[4] ? listVerdict(s[k]) : [0, 'Waiting'] }) })), ...(meta.lab?.rules || []).map((r) => ({ k: 'x' + r.t.join(' + '), name: r.t.map((x) => (x.startsWith('book:') ? 'best odds at ' + (meta.books[x.slice(5)] || x.slice(5)) : x.replace(/^stat:/, '').replace(/_/g, ' '))).join(', '), txt: `Found ${new Date(r.d + 'T12:00').toLocaleDateString([], { month: 'short', day: 'numeric' })}. ${sg(r.was[1])} on ${r.was[0]} bets in the search, before its test began.`, t: r.t, n: r.n || [0, 0, 0, 0], say: r.st === 'won' ? [1, 'Passed'] : r.st === 'out' ? [-1, 'Dropped'] : [0, 'Testing'], out: r.st === 'out' }))]; };
/** Patterns under test. The weekly search adds and drops them by itself. */
function labPage() {
  const xs = labAll(), row = (r) => { const [n, w, , p] = r.n; return `<button class="item hrow2" ${r.out ? 'disabled' : `data-lab="${esc(r.k)}"`}><span><span class="name">${esc(r.name[0].toUpperCase() + r.name.slice(1))}</span><span class="m full">${esc(r.txt)}</span></span><span class="hit"><b class="num ${n ? (p >= 0 ? 'go' : 'no') : ''}">${n ? `${w}-${n - w}` : '–'}</b><small class="${r.say[0] > 0 ? 'go' : r.say[0] < 0 ? 'no' : ''}">${n ? `${sg(p / n)} · ` : ''}${r.say[1]}</small></span></button>`; }, on = xs.filter((r) => !r.out), off = xs.filter((r) => r.out);
  return `<p class="dim sm" style="margin-bottom:12px">Patterns that looked good on past games and now have to prove it on new ones. Paper only until one says Making money or Passed. Tap one to see today's matches.</p><div class="card">${on.map(row).join('')}</div>${off.length ? `<h2>Dropped</h2><div class="card">${off.map(row).join('')}</div>` : ''}<p class="dim sm" style="margin-top:14px">Every Monday the site searches all its saved games for new patterns and adds up to three. ${meta.lab?.last ? `Last search: ${meta.lab.last.n.toLocaleString()} bets, ${meta.lab.last.add} added.` : 'The first search is Monday, Jan 4.'} Those are dropped if they are behind after 150 new bets, and pass after 300 if they are ahead by three times the noise.</p>`;
}
const SECS = ['race', 'lead', 'gap', 'grade', 'mix', 'price', 'score', 'hit', 'side', 'odds', 'sport', 'type'], GAPS = { 'Better line': (g) => g > 0, 'Better line and strong stats': (g, n) => g > 0 && n >= 3, 'Same line, better odds': (g) => !(g > 0), 'Better odds and strong stats': (g, n) => !(g > 0) && n >= 3 };
/** The open bets behind any row on Pattern lab or What's winning, with how that row has done. */
function dayTable(k, sec, key) {
  const from = k === 'lf' || k === 'top' || k === 'wind' || k === 'p5' ? '2027-01-01' : LISTS[k] ? '2026-12-31' : sec === 'race' ? LOCKED : '', ds = Object.keys(report).sort().map((d) => [d, sec ? report[d].cuts?.[sec]?.[key] : LISTS[k] ? report[d].hist?.[k] : report[d].lab?.[k.slice(1)]]).filter(([, t]) => t?.[0]); if (!ds.length) return '';
  let run = 0; const rows = ds.map(([d, t]) => { run += t[3]; return [d, t, run]; }), u = (x) => `<b class="num ${x >= 0 ? 'go' : 'no'}">${x > 0 ? '+' : ''}${x.toFixed(1)}u</b>`, tot = ds.reduce((a, [, t]) => [a[0] + t[0], a[1] + t[1], a[2] + t[3]], [0, 0, 0]);
  return `<details class="more1 days"><summary>Day by day: ${tot[1]}-${tot[0] - tot[1]}, ${sg(tot[2] / tot[0])}</summary><div class="dgrid"><span>Day</span><span>Record</span><span>Units</span><span>Total</span>${rows.slice(-21).reverse().map(([d, t, r]) => `<span class="${from && d < from ? 'dim' : ''}">${new Date(d + 'T12:00').toLocaleDateString([], { month: 'short', day: 'numeric' })}${from && d < from ? '*' : ''}</span><span class="num">${t[1]}-${t[0] - t[1]}</span>${u(t[3])}${u(r)}`).join('')}</div>${from && ds[0][0] < from ? `<p class="dim sm">* Before the test began. The idea came from these days, so they flatter it.</p>` : ''}</details>`;
}
function openLab(k) {
  if (/^grade:.*boost$/.test(k)) return openBoost();
  const b = board(), i = k.indexOf(':'), sec = SECS.includes(k.slice(0, i)) && k.slice(0, i), key = k.slice(i + 1), up = (p) => b.ev[p.e] && !begun(b.ev[p.e]) && !b.ev[p.e].st && !isOff(p.e, b.ev[p.e]), open = { ...b, props: b.props.filter(up) }; let r;
  if (sec) { const since = sec === 'race' ? LOCKED : '', t = Object.entries(report).filter(([d]) => d >= since).reduce((a, [, x]) => x.cuts?.[sec]?.[key]?.map((v, j) => v + a[j]) || a, [0, 0, 0, 0, 0]), pr = [pastT?.groups?.[sec]?.[key], pastT?.early?.[sec]?.[key]].map((x, j) => x && `${x[3] > 0 ? '+' : ''}${x[3]}% on ${x[0].toLocaleString()} bets ${j ? 'five hours before' : 'just before the game'}`).filter(Boolean), nm = gname(sec, key);
    r = { name: sec === 'grade' ? 'Grade ' + key : nm, say: groupSay(t), txt: t[0] ? `${t[1]}-${t[0] - t[1]}${since ? ' since Dec 30' : ' so far'} (${sg(t[3] / t[0])}).` : 'No results yet.', past: pr.length ? `On ${pastT.games} past NBA and NHL games: ${pr.join(', ')}.` : '' }; }
  else r = labAll().find((x) => x.k === k); if (!r) return;
  const o = { books: myBooks(), skip: (p) => !!yn(p.k, p.m, p.l), name: (p) => lab(p.k, p.m) }, mk = (p, s, price, bk, ev) => ({ id: p.i, p, e: p.e, m: p.m, k: p.k, s, l: p.l, main: p.l, price, bk, ev });
  const xs = sec === 'gap' ? topsFor(b).filter((x) => !isOff(x.e, b.ev[x.e]) && (x.p || !/stats/.test(key)) && GAPS[key](lineGap(x), x.p ? betScore(b, view(x.p, x.s), sig.steps)?.net : null)) : sec ? groupNow(open, sec, key, o) : k === 'lf' ? longFor(open, myBooks()).map((x) => ({ ...mk(x.p, x.s, x.price, x.bk, x.ev), tag: `${x.good} for, ${x.bad} against` })) : k === 'wind' ? windy({ ...open, ev: Object.fromEntries(Object.entries(b.ev).filter(([e, v]) => !begun(v) && !v.st && !isOff(e, v))) }, myBooks()).map((x) => ({ ...x, tag: `Wind ${x.w} mph` })) : k === 'p5' ? perfect5(open, myBooks(), (p) => !!yn(p.k, p.m, p.l)).map((x) => mk(x.p, x.s, x.price, x.bk, x.ev)) : k === 'top' ? topPrice(open, myBooks()).map((x) => mk(x.p, x.s, x.price, x.bk, x.ev)) : k === 'mis' ? misLong(open, myBooks()).map((x) => mk(x.p, 0, x.price, x.bk, x.ev)) : k === 'first' ? firstLead(open, myBooks()).map((x) => mk(x.p, 0, x.price, x.bk, dec(x.price) * x.p.f)) : open.props.flatMap((p) => [0, 1].map((s) => { const x = tagBet(p, s, date, { books: myBooks(), steps: sig.steps, re: LEADS[k] ? /basketball_nba|hockey_nhl/ : /./ }); return x && r.t.every((t) => x.tags.includes(t)) ? mk(p, s, x.v.best, x.v.book, x.v.priceEv) : null; }).filter(Boolean)); xs.sort((x, y) => y.ev - x.ev);
  const own = sec === 'gap' || sec === 'lead' || k === 'wind'; if (own) tops = xs; // these can sit at a different line than most books use, so they open at that exact line
  const warn = r.say[0] > 0 ? '' : r.say[0] < 0 ? '<b class="no">This group loses. Skip these.</b>' : '<b>Not proven, so paper only.</b>';
  const row = (x, n) => { const e = b.ev[x.e]; return `<button class="item" ${own ? `data-top="${n}"` : `data-open="${esc(x.id)}" data-side="${x.s}"`}><span><span class="name">${esc(x.p ? x.p.p : `${e.a} at ${e.h}`)}</span><span class="l">${esc(betText(x, e))}</span><span class="m">${x.tag ? `<b class="bkn">${x.tag}</b> · ` : ''}${when(e)} · ${game(e)}</span>${own && lineGap(x) > 0 ? `<span class="m go">Most books: ${esc(x.m === 'spreads' ? pts(sideLine('spreads', x.main, x.s)) : x.main)}</span>` : ''}</span><span class="hit"><b class="num">${am(x.price)}</b><small>${esc(meta.books[x.bk])}</small></span></button>`; };
  $('#sheet').innerHTML = `${topBar()}<div class="in"><h2 class="big">${esc(r.name[0].toUpperCase() + r.name.slice(1))}</h2><p class="dim sm" style="margin-bottom:12px">${esc(r.txt)} ${warn}</p>${r.past ? `<p class="dim sm" style="margin-bottom:12px">${esc(r.past)}</p>` : ''}${LISTS[k] ? recBox(k) : ''}${dayTable(k, sec, key)}<div class="card blist">${xs.length ? xs.slice(0, 25).map(row).join('') : empty('No matches right now', 'Odds and lineups fill in closer to the games.')}</div>${xs.length ? `<p class="dim sm">${xs.length.toLocaleString()} match${xs.length > 1 ? 'es' : ''}, best price first${xs.length > 25 ? '. Showing 25' : ''}. Final matches are set by the last odds before each game.</p>` : ''}</div>`;
  const s = $('#sheet'); if (!s.open) show(s); s.scrollTop = 0;
}
function playTable() {
  const row = ([k, n]) => { const [c, s, , beat, g, w, p] = sumPlays(k), held = sig.kinds?.[k]?.off; return `<tr><td>${esc(n)}${held ? ' <span class="no">paused</span>' : ''}</td><td>${c}</td><td>${c ? pct(beat / c) : '–'}</td><td class="${s >= 0 ? 'go' : 'no'}">${c ? sg(s / c) : '–'}</td><td>${g ? `${w}-${g - w}` : '–'}</td></tr>`; };
  const tb = (a) => `<div class="card pad"><table><thead><tr><th></th><th>Plays</th><th>Beat close</th><th>Average</th><th>Record</th></tr></thead><tbody>${a.map(row).join('')}</tbody></table></div>`;
  const kinds = Object.entries(KIND).filter(([k]) => sumPlays(k)[0] + sumPlays(k)[4]), bk = Object.entries(meta.books).filter(([k]) => sumPlays('book ' + k)[0] + sumPlays('book ' + k)[4]).map(([k, n]) => ['book ' + k, n]), sp = Object.entries(sig.speed || {}).filter(([, x]) => x[0] >= 20).sort((x, y) => y[1][1] / y[1][0] - x[1][1] / x[1][0]);
  return (kinds.length ? `<p class="dim sm" style="margin-bottom:10px">Beating the closing price is the earliest sign that a type of play works. A type that keeps losing to it after 100 plays is paused, and comes back if it recovers.</p>${tb(kinds)}<h2>By book</h2>${tb(bk)}` : `<div class="card">${empty('Nothing graded yet', 'Every top play is checked against the last price before its game. Results build up from Dec 28.')}</div>`) +
    `<h2>Slowest books</h2>${sp.length ? `<p class="dim sm" style="margin-bottom:10px">How often a book had not moved yet when the rest of the market had.</p><div class="card pad"><table><thead><tr><th></th><th>Moves</th><th>Late</th></tr></thead><tbody>${sp.map(([k, x]) => `<tr><td>${esc(meta.books[k])}</td><td>${x[0]}</td><td>${pct(x[1] / x[0])}</td></tr>`).join('')}</tbody></table></div>` : '<p class="dim sm">Shows up once each book has been through 20 market moves.</p>'}`;
}
function drawMore() {
  const E = {}, S = {}, add = (o, k, x) => { o[k] ??= [0, 0, 0, 0]; x.forEach((n, i) => (o[k][i] += n)); };
  for (const d of Object.values(report)) { for (const k in d.edge) add(E, k, d.edge[k]); for (const k in d.sport) add(S, k, d.sport[k]); if (d.both?.[0]) add(S, 'Price agrees too', d.both); if (d.best?.[0]) add(S, 'Top 5 each day', d.best); if (d.long?.[0]) add(S, 'Top 10 longshots', d.long); if (d.steady?.[0]) add(S, 'Steady bets', d.steady); if (d.card?.[0]) add(S, 'Your daily alerts', d.card); if (d.big?.single) add(S, 'Big plays', d.big.single); if (d.big?.parlay) add(S, 'Parlays', d.big.parlay); }
  const tb = (r) => `<div class="card pad"><table><thead><tr><th></th><th>Props</th><th>Hit</th><th>Fair</th><th>Return</th></tr></thead><tbody>${r.map(([n, x]) => `<tr><td>${esc(n)}</td><td>${x[0]}</td><td>${pct(x[1] / x[0])}</td><td>${pct(x[2] / x[0])}</td><td class="${x[3] >= 0 ? 'go' : 'no'}">${sg(x[3] / x[0])}</td></tr>`).join('')}</tbody></table></div>`;
  const fld = (k, l, h) => `<div class="field"><label>${l}<input data-cfg="${k}" inputmode="${/Odds/.test(k) ? 'text' : 'decimal'}" value="${cfg[k]}"></label>${h ? `<p>${h}</p>` : ''}</div>`;
  const pages = {
    score: ['Scoreboard', 'Which list is really working', () => boardTable()],
    play: ['Daily playbook', 'What to do, in order', () => playbook()],
    stats: ['Best by stats', 'Highest scores. Research only', () => bestNow(board())],
    lab: ['Pattern lab', 'New ideas, tested on new games', () => labPage()],
    wins: ["What's winning", 'The formula race, plus every group', () => winTable()],
    plays: ['Best prices results', 'Closing price, by type and by book', () => playTable()],
    live: ['Live record', 'Live calls and the lines you checked', () => drawRecord()],
    props: ['Prop results', 'Every graded prop, by edge and sport', () => `${Object.keys(E).length ? `<p class="dim sm" style="margin-bottom:10px">Every graded prop, bet or not. Hit should beat Fair, and by more in the bigger edge rows. If it doesn't, the edge is noise. Give it a few thousand props.</p>${tb(['0-3', '3-5', '5-8', '8+'].filter((k) => E[k]).map((k) => [k + '% edge', E[k]]))}<p class="dim sm" style="margin:16px 0 10px">Props with an edge of 3% or more, by sport</p>${tb(Object.entries(S))}` : '<p class="dim">Results start the morning after the first slate.</p>'}`],
    early: ['Bet early or wait', 'Night before against game time', () => `${earlyTable()}`],
    trust: ['What it has learned', 'How far each bet type is trusted', () => `${learned()}`],
    bank: ['Bankroll and limits', `${cfg.unitPct}% a unit, up to ${cfg.cap}u a bet`, () => `<div class="card pad">${fld('bankroll', 'Bankroll, $')}${fld('unitPct', 'One unit, % of bankroll')}${fld('cap', 'Most units on one bet')}${fld('kelly', 'Kelly fraction, %', '25 means quarter Kelly.')}${fld('minOdds', 'Heaviest favorite')}${fld('maxOdds', 'Longest odds')}${fld('liveCap', 'Live bets per day, units', 'The Live tab stops logging bets once you reach this.')}</div><p class="dim sm">Odds limits apply to Best bets. Saved only in this browser.</p>`],
    books: ['Your books', `${myBooks().length} on`, () => `<div class="card pad">${Object.entries(meta.books).map(([k, n]) => `<div class="field"><label>${esc(n)}<input type="checkbox" data-book="${k}" ${myBooks().includes(k) ? 'checked' : ''}></label></div>`).join('')}</div><p class="dim sm">Best odds only come from these.</p>`],
    alerts: ['Phone alerts', 'One card a day, plus pulled picks', () => `<p class="dim">One message a day with up to three bets worth making, one big play and one parlay at +300 or longer, plus how the last card did. Football picks come at 9pm the night before. Other days come from 11am ET on weekends and 4:30pm on weekdays, once lines and lineups are out. No strong picks, no message. You also hear when a top pick is pulled, four times a day at most.</p><ol class="dim steps"><li>Install the free <b>ntfy</b> app.</li><li>In it, tap + and subscribe to a topic with a long name nobody would guess.</li><li>Add that same name as a secret called NTFY_TOPIC in <a href="https://github.com/jaep2st/slate-board/settings/secrets/actions/new">GitHub</a>.</li></ol>`],
    how: ['How picks are chosen', 'The rules behind each list', () => `<h2 style="margin-top:6px">Top plays</h2><p class="dim">The app compares each of your books with the rest of the market, leaving that book out. When a book uses a different number, the odds are converted first, so 24.5 and 25.5 can be compared fairly. A play needs a price at least ${RULES.ev * 100}% better than the market, four or more other books, sharp books on the same side, and past games that don't disagree. Anything over ${RULES.max * 100}% is treated as an old price. No more than two plays come from one game.</p><h2>Value</h2><p class="dim" style="margin-bottom:10px"><b>Worth betting</b> means all of these: at least 5% expected return, odds clearly better than the fair price, 4 or more books agreeing, 10 or more games of history, and no main teammate out. Anything short of that is a <b>Lean</b>.</p><p class="dim">Each pick needs 8 or more games of history, prices from at least 3 books, no injury listing, and odds better than the fair price with the vig removed. The estimated chance blends the player's hit rate with that fair price, so a hot streak alone never makes the list. Basketball hit rates are also adjusted for recent minutes. When a main teammate is out, only half the edge counts, and basketball unders are skipped.</p><p class="dim" style="margin-top:10px">Best value ranks by how much you'd expect to gain for the risk. Most likely ranks the same picks by chance of winning. No more than two picks come from one game.</p><p class="dim" style="margin-top:10px">Longshots are plays at +200 or longer that have hit at least twice this season. Books usually post only one side of these, so the fair price is a rougher estimate and suggested stakes stop at 0.25u.</p>`],
  }, groups = [['Every day', ['play']], ['Results', ['score', 'lab', 'wins', 'plays', 'live', 'props', 'early', 'trust', 'stats']], ['Settings', ['bank', 'books', 'alerts']], ['About', ['how']]];
  if (pages[more]) { $('#title').textContent = 'More'; $('#main').innerHTML = `<button class="back" data-more="">${ico(I.l)}More</button><h2 class="big">${pages[more][0]}</h2>${pages[more][2]()}`; return; }
  more = ''; $('#main').innerHTML = groups.map(([n, ks]) => `<h2 class="sect">${n}</h2><div class="card">${ks.map((k) => `<button class="item" data-more="${k}"><span><span class="name">${pages[k][0]}</span><span class="m">${esc(pages[k][1])}</span></span>${ico(I.r)}</button>`).join('')}${n === 'Settings' ? `<button class="item" data-act="games"><span><span class="name">Leagues and games</span><span class="m">${cfg.offL.length ? `${cfg.offL.length} league${cfg.offL.length > 1 ? 's' : ''} off` : 'All leagues on'}</span></span>${ico(I.r)}</button>` : ''}</div>`).join('') + `<p class="dim sm" style="margin-top:4px">Updated ${ago(meta.updated)}. ${meta.remaining == null ? '' : `${meta.remaining.toLocaleString()} of 1,000 free odds requests left until 7pm. `}${meta.backlog > 25 ? `Still collecting ${meta.backlog.toLocaleString()} past games, so some hit rates are short. ` : ''}Bets and settings are saved only on this phone.</p>`;
}

/* Live tab: scores and box scores come straight from ESPN to this page, so nothing here uses the odds feed. */
const LV = { full: false, top: 3, typed: {}, typedAt: {}, rows: new Map(), games: {}, box: {}, boxAt: {}, tab: null, pick: '', f: { gp: 5, edge: 0, lo: null, hi: null, side: '', q: '', sport: '', n: 'season', min: 0, odds: 0, market: '', sort: 'edge' }, more: 8, game: null, view: 'open', cat: '', wide: {}, q: '', shown: 15, form: null, at: 0, err: 0 };
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
const LB = () => boards[etNow()] || { ev: {}, props: [] };
const liveAll = () => Object.entries(LB().ev).filter(([, e]) => LIVE[e.k]), liveEv = () => liveAll().filter(([id, e]) => !isOff(id, e));
const canLive = (p) => !p.alt && !p.np && LIVE[p.k]?.m[p.m];
const openLiveBets = () => bets.filter((b) => !b.done && !b.legs && b.date === etNow() && LIVE[b.k]?.m[b.m]);
const livePicks = () => pickBest(LB().props.filter((p) => !p.off && !p.lv && canLive(p)).map((p) => mkView(p, C())), C()).slice(0, 6);
const liveUsed = () => bets.filter((b) => b.live && b.date === etNow()).reduce((s, b) => s + b.units, 0);

async function pollLive(now) {
  clearTimeout(pollLive.t);
  if (!['live', 'bets'].includes(tab) || document.hidden || !meta) return;
  if (!now && Date.now() - LV.at < 12e3) { pollLive.t = setTimeout(pollLive, 12e3); return; }
  LV.at = Date.now();
  const grab = async (u) => { const r = await fetch(ESPN + u, { signal: AbortSignal.timeout(12e3) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  try {
    await load1(etNow());
    const evs = liveAll(), sports = [...new Set(evs.map(([, e]) => e.k))], ymd = etNow().replace(/-/g, '');
    await Promise.all(sports.map(async (k) => {
      const j = await grab(`${LIVE[k].path}/scoreboard?limit=200&dates=${ymd}${LIVE[k].q || ''}`);
      for (const x of j.events || []) { const g = { ...gameState(k, x.competitions[0], x.status), id: x.id }, m = evs.find(([, e]) => e.k === k && sameGame(g, e)); if (m) LV.games[m[0]] = g; }
    }));
    const first = !LV.ok; if (first) { LV.ok = Date.now(); if (tab === 'live' && !$('#sheet').open) drawLive(); }
    const due = (e) => e && LV.games[e] && LV.games[e].state !== 'pre' && !(LV.games[e].state === 'post' && LV.box[e]?.game.state === 'post');
    const must = [...new Set(tab === 'bets' ? betGames() : [LV.game, LV.pick, ...(liveTab() === 'now' ? [...LV.rows.values()].slice(0, 3).map((x) => x.v.p.e) : []), LV.form?.p.e, ...openLiveBets().map((b) => every(LB()).find((p) => p.i === b.id)?.e), ...(liveTab() === 'track' ? livePicks().map((v) => v.p.e) : [])])].filter(due);
    const rest = tab === 'live' && liveTab() === 'now' ? evs.map(([e]) => e).filter((e) => due(e) && LV.games[e].state === 'in' && !isOff(e, LB().ev[e]) && !must.includes(e)).sort((x, y) => (LV.boxAt[x] || 0) - (LV.boxAt[y] || 0)) : [], fresh = rest.filter((e) => !LV.boxAt[e]).length;
    const got = await Promise.allSettled([...must, ...rest.slice(0, Math.max(3, fresh))].slice(0, 14).map(async (e) => { const k = LB().ev[e].k, b = readSummary(k, await grab(`${LIVE[k].path}/summary?event=${LV.games[e].id}`)); if (b) { LV.box[e] = b; LV.boxAt[e] = Date.now(); } }));
    if (got.length && got.every((x) => x.status === 'rejected')) throw got[0].reason;
    LV.err = 0; LV.ok = Date.now();
  } catch (x) { LV.err++; console.warn('Live update failed', x); }
  if (tab === 'bets' && !$('#sheet').open && !['TEXTAREA', 'INPUT'].includes(document.activeElement?.tagName)) { const y = scrollY; drawBets(); scrollTo(0, y); }
  if (tab === 'live') { if ($('#sheet').open && LV.form) showCheck(); else if (document.activeElement?.id === 'lq') drawLiveRows(); else drawLive(); }
  clearTimeout(pollLive.t); pollLive.t = setTimeout(pollLive, 25e3);
}

/** What a player has right now, plus the live chance at a line. */
const nowFor = (p, line = p.l) => nowOf(p, line, LV.games[p.e], LV.box[p.e], () => every(LB()));
const clock = (g) => (g.state === 'post' ? 'Final' : g.state === 'pre' ? 'Not started' : g.detail), score = (g) => `${g.away.a} ${g.away.s}, ${g.home.a} ${g.home.s}`;
function needs(n, line, side) {
  if (n.g.state === 'post') return n.cur === line ? 'Push' : n.cur > line === !side ? 'Hit' : 'Missed';
  if (!side) return n.cur > line ? 'Already there' : `Needs ${Math.floor(line) + 1 - n.cur} more`;
  return n.cur > line ? 'Went over' : Math.floor(line) - n.cur ? `${Math.floor(line) - n.cur} to spare` : 'One more loses it';
}
function track(p, side, line, extra = '') {
  const n = nowFor(p, line), e = LB().ev[p.e]; if (!n) return '';
  const pr = n.c && (side ? n.c.under : n.c.over), full = Math.min(100, (n.cur / Math.max(line, n.cur, 0.5)) * 100);
  return `<article class="card"><button class="pick" data-lp="${esc(p.i)}"><span class="head">${av(p, e)}<span><span class="name">${esc(p.p)}</span><span class="dim sm">${esc(score(n.g))} · ${esc(clock(n.g))}</span></span><span class="odds"><b class="num">${n.ready ? n.cur : '–'}</b><small>now</small></span></span>
  <span class="bet" style="font-size:20px">${esc(pickText(p.m, p.k, side, line))}</span><span class="meter" aria-hidden="true"><i style="width:${n.ready ? full : 0}%"></i></span><span class="legend"><span>${n.ready ? needs(n, line, side) : 'Loading'}</span>${pr != null && n.ready && n.g.state === 'in' ? `<span><b class="num ${pr >= 0.5 ? 'go' : 'no'}">${pct(pr)}</b> chance now</span>` : ''}</span>${extra}${n.warn.map(([c, t]) => `<span class="tag ${c}">${esc(t)}</span>`).join('')}</button></article>`;
}
/** Pregame: the shortest odds worth taking at today's line, for picks and near misses. */
function targets() {
  const up = LB().props.filter((p) => !p.off && canLive(p) && p.f != null && !p.fe && !begun(LB().ev[p.e])).map((p) => mkView(p, C())), seen = new Set();
  return [...pickBest(up, C()), ...pickBest(up, C(), 'value', true)].filter((v) => !seen.has(v.p.p) && seen.add(v.p.p)).slice(0, 8).map((v) => { const d = Math.max(dec(price(v.prob, 0, -110).need), 1.005 / v.fair) - 1; return { v, need: d >= 0.9999 ? Math.ceil(d * 100 - 1e-6) : -Math.floor(100 / d) }; }); // a 5% cushion, and better than the fair price too
}
const liveOn = () => liveEv().filter(([k]) => LV.games[k]?.state === 'in');
const liveTab = () => LV.tab || ((LV.ok ? liveOn().length : liveEv().some(([, e]) => begun(e) && e.st !== 'f')) ? 'now' : 'next');
/** The live line that still leaves a 5% cushion at -110: the highest one for an over, the lowest for an under. */
const lineFor = (p, side) => lineToTake((l) => nowFor(p, l).c, nowFor(p).cur, side);
/**
 * Plays to look for right now. Books build live lines from their pregame number, so a side they priced too cheaply
 * before the game is where a live edge is most likely. Skips anyone hurt, not playing, or in a game that is out of hand.
 */
const LSORTS = [['edge', 'Biggest edge'], ['hit', 'Highest hit rate'], ['odds', 'Longest odds'], ['time', 'Most time left']];
const LF0 = { gp: 5, edge: 0, lo: null, hi: null, side: '', q: '', sport: '', n: 'season', min: 0, odds: 0, market: '', sort: 'edge' };
const filtered = () => LV.full && !!(LV.f.q.trim() || LV.f.min || LV.f.edge || ranged(LV.f) || LV.f.market); // someone looking for something specific sees every prop, not just the ones with an edge
/** Past results against the line being shown, not the pregame one: [hits, games]. */
const liveHits = (v, line) => {
  if (line == null || (line === v.p.l && LV.f.n === 'season')) return v[LV.f.n];
  const xs = (v.p.vs || v.p.g.map((g) => g[2])).slice(0, { l5: 5, l10: 10 }[LV.f.n] || 99).filter((x) => x !== line); return [xs.filter((x) => (v.side ? x < line : x > line)).length, xs.length];
};
const share = (x) => (x[1] ? x[0] / x[1] : null);
function plays() {
  const on = new Set(liveOn().map(([k]) => k)), out = [], f = LV.f, q = f.q.trim().toLowerCase(), all = filtered();
  for (const p of LB().props) {
    const spec = LIVE[p.k]?.m[p.m]; if (!on.has(p.e) || !spec?.[1] || p.lv || p.off || !p.tm || !(canLive(p) || (p.alt && ranged(f)))) continue;
    if ((LV.pick && p.e !== LV.pick) || (f.sport && p.k !== f.sport) || !inMk(f, p) || (q && ![p.p, LB().ev[p.e].h, LB().ev[p.e].a].some((x) => x.toLowerCase().includes(q)))) continue;
    if (!all && (p.inj || p.n < 8 || p.fe || (p.nb || 0) < 3)) continue;
    const td = toScore(p.k, p.m); if (td && p.l !== 0.5) continue;
    if (f.side === 'under' && (td || p.alt)) continue;
    const v = mkView(p, { ...C(), ...(td || p.alt ? { side: 0 } : f.side ? { side: +(f.side === 'under') } : {}) });
    if (!all && (!(v.edge >= 0.01) || (v.side && p.to && p.k.startsWith('basketball')))) continue;
    if (!LV.full && !bestRule(v)) continue;
    if (p.n < f.gp || (f.edge && !(v.edge >= f.edge / 100))) continue;
    out.push(v);
  }
  const key = { edge: (v) => -(v.edge ?? -9), hit: () => 0, odds: (v) => -(v.best == null ? 0 : dec(v.best)), time: (v) => -LV.games[v.p.e].left }[f.sort];
  return out.map((v) => [key(v), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
}
function playable(v) {
  if (!ranged(LV.f)) return livePlay(v, nowFor);
  const n = nowFor(v.p); if (!inPlay(v.p.k, n)) return null;
  { // a fixed bet, so show the odds it needs instead of a line
    const c = v.side ? n.c.under : n.c.over; if (n.cur > v.p.l || !(c > 0.03)) return null;
    const odds = price(c, 0, -110).need; return odds == null || odds > 3000 || !inOdds(LV.f, odds) ? null : { v, n, odds };
  }
}
function drawNow() {
  const on = liveOn(), mine = openLiveBets(), f = LV.f; if (LV.pick && !on.some(([k]) => k === LV.pick)) LV.pick = '';
  if (!on.length) { const nx = liveEv().filter(([k, e]) => !begun(e) && LV.games[k]?.state !== 'post').sort((x, y) => (x[1].t < y[1].t ? -1 : 1))[0]; const other = Object.entries(LB().ev).filter(([id, e]) => !LIVE[e.k] && begun(e) && !e.st && !e.sc && Date.now() - Date.parse(e.t) < 3 * 36e5 && !isOff(id, e)); if (other.length && LV.ok) return empty('No live stats for these yet', `${other.length} ${meta.sports[other[0][1].k]} game${other.length > 1 ? 's are' : ' is'} on now, but Live doesn't cover that league. Pregame lines are under Props.`);
    return LV.ok ? empty('Nothing live right now', nx ? `Next is ${game(nx[1])} at ${when(nx[1])}.` : 'No more NBA or NFL games today.') : empty('Loading', 'Getting live scores.'); }
  const sports = [...new Set(on.map(([, e]) => e.k))]; if (f.sport && !sports.includes(f.sport)) f.sport = '';
  const bet = mine.map((b) => { const p = every(LB()).find((x) => x.i === b.id), n = p && nowFor(p, b.line); if (!n) return ''; const c = n.c && n.g.state === 'in' ? (b.side ? n.c.under : n.c.over) : null; return `<button class="item" data-lp="${esc(p.i)}">${av(p, LB().ev[p.e])}<span><span class="name">${esc(p.p)}</span><span class="l">${esc(pickText(p.m, p.k, b.side, b.line))}</span><span class="m">Has <b>${n.ready ? n.cur : '–'}</b> · ${n.ready ? needs(n, b.line, b.side) : 'Loading'} · ${esc(clock(n.g))}</span></span><span class="hit"><b class="num ${c == null ? '' : c >= 0.5 ? 'go' : 'no'}">${c == null ? '' : pct(c)}</b><small>${c == null ? '' : 'chance'}</small></span></button>`; }).join('');
  if (!LV.full) return `${bet ? `<h2>Your bets</h2><div class="card">${bet}</div>` : ''}<div style="margin-top:14px">${seg('lside', f.side, [['', 'Both'], ['over', 'Overs'], ['under', 'Unders']])}</div><div id="llist">${nowSimple()}</div>`;
  return `${bet ? `<h2>Your bets</h2><div class="card">${bet}</div>` : ''}
  <button class="back" data-act="lfull">${ico(I.l)}Best live chances</button>
  ${tools({ live: 1, f }, 'lfq', 'Player or team')}
  <div class="scroll">${[['', 'All live games'], ...on.map(([k]) => [k, score(LV.games[k])])].map(([k, n]) => `<button class="chip" data-lpick="${esc(k)}" aria-pressed="${LV.pick === k}">${esc(n)}</button>`).join('')}</div>
  <div id="llist">${nowList()}</div>`;
}
/** The middle of the range for where he ends up: as likely to finish above it as below. */
function finish(p) {
  const cur = Math.floor(nowFor(p).cur), more = (i) => nowFor(p, cur + i + 0.5).c.over >= 0.5; if (!more(0)) return cur;
  let lo = 0, hi = 512; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (more(m)) lo = m; else hi = m; } return cur + lo + 1;
}
/* Every line or price checked against the app is kept on this phone and graded later. It waits until typing stops. */
let checks = store.get('checks', []), noteT = 0;
function note(p, side, line, odds, win, good, n) {
  clearTimeout(noteT); const x = { id: p.i, date: etNow(), k: p.k, m: p.m, player: p.p, side, line, odds, c: Math.round(win * 1000) / 1000, good: good ? 1 : 0, left: Math.round(n.g.left * 100) / 100, had: n.cur };
  noteT = setTimeout(() => {
    const now = Date.now(), i = checks.findIndex((y) => y.id === x.id && y.side === side && !y.r && (now - y.at < 18e4 || (y.line === line && y.odds === odds)));
    if (i >= 0) { if (checks[i].line === line && checks[i].odds === odds) return; checks.splice(i, 1); } // the same check again, or a number typed over
    checks.push({ ...x, at: now }); checks = checks.slice(-600); store.set('checks', checks);
  }, 3500);
}
const calls = () => Object.values(report).reduce((o, d) => { for (const [k, x] of Object.entries(d.live || {})) { o[k] ??= [0, 0, 0, 0]; x.forEach((v, i) => (o[k][i] += v)); } return o; }, {});
function liveLine() {
  const c = calls(), l = Object.entries(c).filter(([k]) => k !== 'td' && k !== 'goal').reduce((a, [, x]) => a.map((v, i) => v + x[i]), [0, 0, 0, 0]);
  return l[0] ? `Lines to look for: ${l[1]}-${l[0] - l[1]}, ${pct(l[1] / l[0])} won, ${pct(l[2] / l[0])} expected.` : 'Starts with tonight\'s games';
}
function drawRecord() {
  const c = calls(), n = Object.values(c).reduce((a, x) => a + x[0], 0), row = (nm, x) => `<tr><td>${nm}</td><td>${x[1]}-${x[0] - x[1]}</td><td>${pct(x[1] / x[0])}</td><td>${pct(x[2] / x[0])}</td><td class="${x[3] >= 0 ? 'go' : 'no'}">${x[3] > 0 ? '+' : ''}${x[3].toFixed(1)}u</td></tr>`;
  const head = '<thead><tr><th></th><th>Record</th><th>Won</th><th>Expected</th><th>At 1u</th></tr></thead>', done = checks.filter((x) => x.r === 'win' || x.r === 'loss'), open = checks.filter((x) => !x.r).length;
  const mine = (g) => done.filter((x) => x.good === g).reduce((a, x) => [a[0] + 1, a[1] + (x.r === 'win'), a[2] + x.c, a[3] + (x.r === 'win' ? dec(x.odds ?? -110) - 1 : -1)], [0, 0, 0, 0]), G = mine(1), P = mine(0);
  return `<h2 style="margin-top:6px">The app's calls</h2><p class="dim sm" style="margin-bottom:10px">Best live chances, written down automatically during NBA, NFL and NHL games, even with the app closed. Each counts once, the first time it shows.</p>
  ${n ? `<div class="card pad"><table>${head}<tbody>${Object.entries(c).map(([k, x]) => row(k === 'td' ? 'Touchdowns' : k === 'goal' ? 'Goals' : `${esc(meta.sports[k])} lines`, x)).join('')}</tbody></table></div>` : `<div class="card">${empty('Nothing graded yet', 'The first calls come from tonight\'s games.')}</div>`}
  <p class="dim sm">Each call is priced at the worst odds the app said to take. It can't know whether your book offered them, so it shows if the chances are right, not what you would have made.</p>
  <h2>Lines you checked</h2><p class="dim sm" style="margin-bottom:10px">Each number you type on the Live tab is graded after the game, whether you bet it or not. This uses your book's real line, so it is the better test.</p>
  ${done.length ? `<div class="card pad"><table>${head}<tbody>${G[0] ? row('Good bet', G) : ''}${P[0] ? row('Pass', P) : ''}</tbody></table></div>` : ''}${open ? `<p class="dim sm">${open} waiting for a final.</p>` : done.length ? '' : `<div class="card">${empty('No checks yet', 'Type your book\'s line into the box on a live chance.')}</div>`}
  <p class="dim sm">"Good bet" should win more often than "Pass" and end up ahead. If it doesn't after 100 or so, the live math needs work. Saved only on this phone.</p>`;
}
/** Yes or no for the line (at about -110) or odds typed on a row. */
function say(x, typed) {
  const raw = parseFloat(String(typed).replace('+', '')); if (!Number.isFinite(raw)) return '';
  const { v, odds } = x, byOdds = odds != null; if (byOdds && Math.abs(raw) < 100) return '';
  const n = nowFor(v.p, byOdds ? v.p.l : raw); if (!n?.c || raw < 0 && !byOdds) return ''; if (!byOdds && n.cur > raw) return `<b>${v.side ? 'Already over' : 'Already hit'}</b>`;
  const win = v.side ? n.c.under : n.c.over, at = byOdds ? raw : -110, need = price(win, n.c.push, at).need;
  if (win - 1 / dec(at) <= 0.15) note(v.p, v.side, byOdds ? v.p.l : raw, byOdds ? raw : null, win, price(win, n.c.push, at).ev >= 0.05 - 1e-9, n);
  const gd = gtag([liveGrade(price(win, n.c.push, at).ev, win - 1 / dec(at))[0], '']);
  if (win - 1 / dec(at) > 0.15) return gd + '<b class="wa">Check first.</b> Looks too good';
  if (byOdds) return gd + (price(win, n.c.push, at).ev >= 0.05 ? '<b class="go">Good bet</b>' : `<b class="no">Pass.</b> Needs ${am(need)}`);
  return gd + (need == null || need > 200 ? '<b class="no">Pass</b>' : dec(need) <= dec(-110) ? `<b class="go">Good bet</b> at ${am(need)} or better` : `<b class="no">Pass</b> unless it pays ${am(need)}`);
}
/** The default view: the three best chances right now, one box each, one answer. */
/** Every game being played, with its score. Tap for all players. */
const liveGames = () => { const on = liveOn(); return on.length ? `<h2>Live games</h2><div class="card">${on.map(([k, e]) => `<button class="item" data-lg="${esc(k)}"><span class="dot"></span><span><span class="name">${esc(score(LV.games[k]))}</span><span class="m">${esc(meta.sports[e.k])} · ${esc(clock(LV.games[k]))}${LB().props.some((p) => p.e === k && canLive(p)) ? '' : ' · score only'}</span></span>${ico(I.r)}</button>`).join('')}</div>` : ''; };
function nowSimple() {
  const list = [], waiting = liveOn().some(([k]) => !LV.box[k]); let extra = 0;
  for (const i in LV.typed) if (Date.now() - LV.typedAt[i] > 18e4) delete LV.typed[i];
  for (const x of bestLive(plays(), nowFor, playable)) { if (list.length >= LV.top) { extra = 1; break; } list.push(x); }
  LV.rows = new Map(list.map((x) => [x.v.p.i, x]));
  const one = (x) => { const { v, n, line, odds } = x, p = v.p, byOdds = odds != null, typed = LV.typed[p.i] ?? '', c = byOdds ? null : nowFor(p, line).c, need = byOdds ? odds : price(v.side ? c.under : c.over, c.push, -110).need;
    return `<div class="live snipe"><button class="item" data-lp="${esc(p.i)}" data-side="${v.side}" data-line="${line ?? p.l}">${av(p, LB().ev[p.e])}<span><span class="name">${esc(p.p)}</span><span class="big">${esc(pickText(p.m, p.k, v.side, line ?? p.l))}</span><span class="m">${byOdds ? '' : `or ${v.side ? 'higher' : 'lower'} · `}has <b>${n.cur}</b> · ${esc(clock(n.g))}</span>${v.best == null ? '' : `<span class="m">Pregame ${byOdds ? '' : `${p.l}, `}<b>${am(v.best)}</b> ${esc(meta.books[v.book])}</span>`}${gtag(['B', 'At these odds or better'])}</span><span class="hit"><b class="num go">${am(need)}</b><small>or better</small></span></button>
    <div class="more"><div class="ask"><label for="t-${esc(p.i)}">Book's ${byOdds ? 'odds' : 'line'}</label><input id="t-${esc(p.i)}" data-typed="${esc(p.i)}" inputmode="${byOdds && odds < 0 ? 'text' : 'decimal'}" autocomplete="off" placeholder="${byOdds ? am(odds) : line}" value="${esc(typed)}"></div><div class="say" data-say="${esc(p.i)}">${say(x, typed)}</div></div></div>`; };
  return `<div class="ghead" style="margin-top:6px"><h2>Best live chances</h2><button class="see" data-act="lfull">All plays and filters</button></div>
  ${list.length ? `<p class="dim sm" style="margin-bottom:10px">Take it if your book pays the odds on the right or better. If its line is different, type it in.</p><div class="card">${list.map(one).join('')}</div>${extra ? '<button class="btn alt" data-act="ltop">Show 3 more</button>' : ''}` : `<div class="card">${waiting ? empty('Loading', 'Getting player stats.') : empty('Nothing good enough right now', LV.f.side ? 'Try Both, or check back as games move.' : 'Passing is the right play. This updates as games move.')}</div>`}
  ${liveGames()}
  <button class="item card recrow" data-act="liverec"><span><span class="name">Live record</span><span class="m">${liveLine()}</span></span>${ico(I.r)}</button>
  <p class="dim sm" style="margin:12px 0">Check the score first, since stats can run a little behind. Live bets today: ${liveUsed().toFixed(2)} of ${cfg.liveCap}u.</p>`;
}
function nowList() {
  if (!LV.full) return nowSimple();
  const f = LV.f, on = liveOn(), seen = new Set(), waiting = on.some(([k]) => (!LV.pick || k === LV.pick) && !LV.box[k]), all = filtered(), changed = all || f.side || f.sport || f.sort !== 'edge' || f.n !== 'season' || LV.pick; let list = [], extra = 0;
  const lazy = !(ranged(f) && f.sort === 'odds') && f.sort !== 'hit';
  for (const v of plays()) {
    const who = v.p.e + v.p.p; if (!all && seen.has(who)) continue; // best one per player until something is filtered
    const x = playable(v) || (f.q.trim() && !v.p.alt && !ranged(f) ? { v, n: nowFor(v.p), pass: 1 } : null); if (!x?.n) continue; x.h = liveHits(v, x.line); if (f.min && !(share(x.h) >= f.min / 100)) continue; if (!(f.sort === 'hit' && !all)) seen.add(who);
    if (lazy && list.length >= LV.more) { extra = 1; break; } list.push(x);
  }
  if (!lazy) { list.sort(f.sort === 'hit' ? (a, b) => (share(b.h) ?? -1) - (share(a.h) ?? -1) || b.h[1] - a.h[1] : (a, b) => b.odds - a.odds); if (!all) { const s = new Set(); list = list.filter((x) => { const w = x.v.p.e + x.v.p.p; return !s.has(w) && s.add(w); }); } extra = list.length > LV.more; list = list.slice(0, LV.more); }
  for (const i in LV.typed) if (Date.now() - LV.typedAt[i] > 18e4) delete LV.typed[i]; // live lines move, so an old one shouldn't keep saying yes
  LV.rows = new Map(list.map((x) => [x.v.p.i, x]));
  const one = (x) => {
    const { v, n, line, odds, pass, h } = x, p = v.p, lit = !pass && v.edge >= 0.01 ? 'go' : '', c = pass ? null : (line == null ? n.c : nowFor(p, line).c), ch = c && (v.side ? c.under : c.over), fin = n.td || !n.c ? null : finish(p), byOdds = odds != null, typed = LV.typed[p.i] ?? '';
    const want = pass ? 'no good line right now' : byOdds ? `at ${am(odds)} or better` : `or ${v.side ? 'higher' : 'lower'}`;
    return `<div class="live"><button class="item" data-lp="${esc(p.i)}" data-side="${v.side}" data-line="${line ?? p.l}">${av(p, LB().ev[p.e])}<span><span class="name">${esc(p.p)}</span><span class="l"><b class="${lit}">${esc(pass ? lab(p.k, p.m) : pickText(p.m, p.k, v.side, line ?? p.l))}</b></span><span class="m">${esc(want)}</span>${pass ? '' : gtag(['B', byOdds ? 'At these odds or better' : 'At this line, about -110'])}</span><span class="hit"><b class="num ${lit}">${ch != null ? pct(ch) : '–'}</b><small>${ch != null ? 'chance now' : ''}</small></span></button>
    <div class="more"><p>Has <b>${n.ready ? n.cur : '–'}</b>${fin == null ? '' : `, likely finish <b>${fin}</b>`} · ${esc(clock(n.g))}</p>
    ${pass ? '' : `<div class="ask"><label for="t-${esc(p.i)}">Book's ${byOdds ? 'odds' : 'line'}</label><input id="t-${esc(p.i)}" data-typed="${esc(p.i)}" inputmode="${byOdds && odds < 0 ? 'text' : 'decimal'}" autocomplete="off" placeholder="${byOdds ? am(odds) : line}" value="${esc(typed)}"><span data-say="${esc(p.i)}">${say(x, typed)}</span></div>`}
    <p class="dim">${n.td ? '' : `Pregame line ${p.l} · `}${h?.[1] ? `hit ${pct(share(h))}, ${h[0]} of ${h[1]}` : 'no history'}</p></div></div>`;
  };
  return `${activeRow({ live: 1, f })}<div class="ghead" style="margin-top:6px"><h2>Look for these</h2></div>
  <p class="dim sm" style="margin-bottom:10px">${ranged(f) ? 'Type the odds your book pays to get a yes or no.' : 'Type the line your book has now to get a yes or no. It clears after 3 minutes, since lines move.'}${all ? ' Green means we see an edge.' : ''}</p>
  ${list.length ? `<div class="card">${list.map(one).join('')}</div>${extra ? '<button class="btn alt" data-act="lplays">Show more</button>' : ''}` : `<div class="card">${waiting ? empty('Loading', 'Getting player stats.') : empty(changed ? 'No live plays match' : 'Nothing worth chasing here', changed ? 'Try fewer filters.' : 'Waiting is a good play. This changes as games move.')}</div>`}
  ${LV.pick ? `<button class="btn alt" data-lg="${esc(LV.pick)}">Every player in this game</button>` : ''}
  <p class="dim sm" style="margin:12px 0">The app cannot see live odds, only what would be a good one. Stats can be up to a minute behind, so check the score first. Live bets today: ${liveUsed().toFixed(2)} of ${cfg.liveCap}u.</p>`;
}
function drawNext() {
  const T = targets().map((x) => ({ ...x, ok: dec(x.v.best) >= dec(x.need) })), soon = liveEv().filter(([k, e]) => !begun(e) && !e.st && (LV.games[k]?.state ?? 'pre') === 'pre').sort((x, y) => (x[1].t < y[1].t ? -1 : 1));
  const one = ({ v, need: n, ok }) => `<button class="item" data-open="${esc(v.p.i)}" data-live="1">${av(v.p, LB().ev[v.p.e])}<span><span class="name">${esc(v.p.p)}</span><span class="l">${esc(pickText(v.p.m, v.p.k, v.side, v.p.l))}</span><span class="m">${when(LB().ev[v.p.e])} · ${ok ? `good to ${am(n)}` : `now ${am(v.best)} ${esc(meta.books[v.book])}`}</span></span><span class="hit"><b class="num ${ok ? 'go' : ''}">${am(ok ? v.best : n)}</b><small>${ok ? esc(meta.books[v.book]) : 'or better'}</small></span></button>`;
  const group = (t, s, xs) => (xs.length ? `<h2>${t}</h2><p class="dim sm" style="margin-bottom:10px">${s}</p><div class="card">${xs.map(one).join('')}</div>` : '');
  return (group('Good price now', 'Before the game starts, at the book shown.', T.filter((x) => x.ok)) + group('Wait for these', 'Close, but the price is a little short. Bet only at the odds shown or better.', T.filter((x) => !x.ok)) || empty('Nothing close yet', 'Prices to watch show up here before games.')) +
    (soon.length ? `<h2>Coming up</h2><div class="card">${soon.map(([k, e]) => `<button class="item" data-lg="${esc(k)}"><span class="dot"></span><span><span class="name">${game(e)}</span><span class="m">${esc(meta.sports[e.k])} · ${when(e)}</span></span>${ico(I.r)}</button>`).join('')}</div>` : '');
}
function drawTrack() {
  const mine = openLiveBets(), picks = livePicks().filter((v) => ['in', 'post'].includes(LV.games[v.p.e]?.state) && !mine.some((b) => b.id === v.p.i)), done = liveEv().filter(([k]) => LV.games[k]?.state === 'post');
  return `${mine.length ? `<h2>Your bets</h2>${mine.map((b) => { const p = every(LB()).find((x) => x.i === b.id); return p ? track(p, b.side, b.line, `<span class="tag">${am(b.price)}, ${b.units}u${b.live ? ', live' : ''}</span>`) : ''; }).join('')}` : ''}
  ${picks.length ? `<h2>Today's picks</h2>${picks.map((v) => track(v.p, v.side, v.p.l)).join('')}` : ''}${!mine.length && !picks.length ? empty('Nothing to track yet', 'Your bets and today\'s picks show up here once their games start.') : ''}
  ${done.length ? `<h2>Finished</h2><div class="card">${done.map(([k, e]) => `<button class="item" data-lg="${esc(k)}"><span class="dot"></span><span><span class="name">${esc(score(LV.games[k]))}</span><span class="m">${esc(meta.sports[e.k])} · Final</span></span>${ico(I.r)}</button>`).join('')}</div>` : ''}`;
}
function drawLive(force) {
  if (LV.game && LB().ev[LV.game]) { const x = [...document.querySelectorAll('#main .scroll')].map((s) => s.scrollLeft); drawGame(); [...document.querySelectorAll('#main .scroll')].forEach((s, i) => (s.scrollLeft = x[i] || 0)); return; }
  const tb = liveTab(), busy = document.activeElement;
  if (!force && tb === 'now' && busy?.dataset?.typed) { for (const x of LV.rows.values()) { const s = document.querySelector(`[data-say="${CSS.escape(x.v.p.i)}"]`); if (s) s.innerHTML = say(x, LV.typed[x.v.p.i] ?? ''); } return; }
  if (!force && tb === 'now' && $('#llist') && liveOn().length && (busy?.id === 'lfq' || busy?.dataset?.lf)) { $('#llist').innerHTML = nowList(); return; } // don't close a menu or the keyboard mid-use
  const at = [...document.querySelectorAll('#main .scroll')].map((s) => s.scrollLeft);
  $('#main').innerHTML = `${seg('ltab', tb, [['now', 'Right now'], ['next', 'Next up'], ['track', 'Tracking']])}${LV.err > 1 ? '<p class="dim sm" style="margin-top:12px">Live scores are not loading. Trying again.</p>' : ''}${!liveEv().length ? empty('No games to follow today', 'Live covers the NBA, NFL, NHL and college football and basketball.') : { now: drawNow, next: drawNext, track: drawTrack }[tb]()}`;
  [...document.querySelectorAll('#main .scroll')].forEach((s, i) => (s.scrollLeft = at[i] || 0));
}
/* One game: what is still undecided, or every player by team with their stats side by side. */
const SHORT = { 'Pts+Reb+Ast': 'P+R+A', 'Pts+Reb': 'P+R', 'Pts+Ast': 'P+A', 'Reb+Ast': 'R+A', 'Blk+Stl': 'Blk+Stl', 'Receiving yards': 'Rec yds', 'Rush yards': 'Rush yds', 'Pass yards': 'Pass yds', 'Rush attempts': 'Carries', 'Pass attempts': 'Attempts', 'Rush+Rec yards': 'Rush+Rec', 'Pass+Rush yards': 'Pass+Rush', Receptions: 'Catches', Interceptions: 'INTs', '3-pointers': '3s', Turnovers: 'TOs', 'Anytime TD': 'Any TD', 'Shots on goal': 'Shots', 'Anytime goal': 'Goal', 'Blocked shots': 'Blocks' };
const FIRST = ['player_shots_on_goal', 'goalie_saves', 'player_points', 'player_rebounds', 'player_assists', 'player_threes', 'player_pass_yds', 'player_rush_yds', 'player_reception_yds', 'player_receptions', 'player_anytime_td', 'player_pass_tds', 'player_pass_completions', 'player_rush_attempts'];
const rankOf = (m) => (FIRST.indexOf(m) + 1 || 99);
const CATS = {
  basketball_nba: [['Points', ['player_points']], ['Rebounds', ['player_rebounds']], ['Assists', ['player_assists']], ['3-pointers', ['player_threes']], ['Combos', ['player_points_rebounds_assists', 'player_points_rebounds', 'player_points_assists', 'player_rebounds_assists']], ['Defense', ['player_steals', 'player_blocks', 'player_blocks_steals', 'player_turnovers']]],
  hockey_nhl: [['Shots', ['player_shots_on_goal']], ['Goals', ['player_goals', 'player_goals_2plus', 'player_goals_3plus']], ['Points', ['player_points']], ['Assists', ['player_assists']], ['Saves', ['goalie_saves']], ['Blocks', ['player_blocked_shots']]],
  football_nfl: [['Touchdowns', ['player_anytime_td', 'player_2plus_td', 'player_3plus_td']], ['Receiving', ['player_reception_yds', 'player_receptions']], ['Rushing', ['player_rush_yds', 'player_rush_attempts']], ['Passing', ['player_pass_yds', 'player_pass_completions', 'player_pass_attempts', 'player_pass_tds', 'player_pass_interceptions']], ['Combos', ['player_rush_reception_yds', 'player_pass_rush_yds']]],
};
CATS.football_ncaaf = CATS.football_nfl; CATS.basketball_ncaab = CATS.basketball_nba;
const catOf = (p) => CATS[p.k].find(([, ms]) => ms.includes(p.m))?.[0];
/** Hit, or the chance of the over and which way it leans. */
function lean(p, n) {
  if (!n?.ready) return ['', '–'];
  if (n.cur > p.l) return ['go', 'Hit'];
  if (n.g.state === 'post') return ['no', n.cur === p.l ? 'Push' : 'Missed'];
  if (n.g.state !== 'in' || !n.c) return ['', ''];
  const o = n.c.over; return [n.td ? '' : o >= 0.6 ? 'go' : o <= 0.4 ? 'no' : 'wa', pct(o)];
}
const tile = ([p, n]) => { const [c, t] = lean(p, n); return `<button class="tile ${t === 'Hit' ? 'done' : ''}" data-lp="${esc(p.i)}"><span>${esc(SHORT[lab(p.k, p.m)] || lab(p.k, p.m))}</span><b class="num">${n?.ready ? n.cur : '–'}<i>/${p.l}</i></b><small class="${c}">${t || '&nbsp;'}</small></button>`; };
function drawGame() {
  const e = LB().ev[LV.game], g = LV.games[LV.game], going = g && g.state !== 'pre', W = going ? warnings(e.k, g, null) : [];
  $('#main').innerHTML = `<button class="back" data-lback="1">${ico(I.l)}Live</button>
  <div class="card scorebox"><div><b class="num">${going ? g.away.s : ''}</b>${esc(g?.away.a || code(e, false))}</div><div class="dim sm">${going ? esc(clock(g)) : when(e)}</div><div><b class="num">${going ? g.home.s : ''}</b>${esc(g?.home.a || code(e, true))}</div></div>
  ${W.map(([c, t]) => `<span class="tag ${c}" style="margin:0 0 10px">${esc(t)}</span>`).join('')}
  ${seg('lview', LV.view, [['open', 'In play'], ['away', esc(g?.away.a || code(e, false))], ['home', esc(g?.home.a || code(e, true))]])}
  <div class="scroll" style="padding-bottom:0">${['', ...CATS[e.k].map(([n]) => n)].map((n) => `<button class="chip" data-lcat="${esc(n)}" aria-pressed="${LV.cat === n}">${n || 'All'}</button>`).join('')}</div>
  <div class="find" style="margin:12px 0">${ico(I.s)}<input type="search" id="lq" placeholder="Find a player" aria-label="Find a player" value="${esc(LV.q)}"></div><div id="lrows"></div>`;
  drawLiveRows();
}
function drawLiveRows() {
  const box = $('#lrows'); if (!box) return;
  const q = plain(LV.q), all = LB().props.filter((p) => p.e === LV.game && canLive(p) && (!LV.cat || catOf(p) === LV.cat) && (!q || plain(p.p).includes(q))).map((p) => [p, nowFor(p)]), g = LV.games[LV.game], loading = g?.state !== 'pre' && !LV.box[LV.game];
  if (!all.length) return void (box.innerHTML = empty(q ? 'No players found' : `No ${LV.cat.toLowerCase()} props`, q ? 'Try another name.' : 'Books did not post any for this game.'));
  if (LV.view === 'open' && !q) {
    const live = all.filter(([, n]) => n?.ready && n.g.state === 'in'), open = live.filter(([p, n]) => n.c && n.cur <= p.l && n.c.over > 0.05 && n.c.over < 0.95), near = (xs) => [...xs].sort((x, y) => Math.abs(x[1].c.over - 0.5) - Math.abs(y[1].c.over - 0.5));
    const line = ([p, n]) => { const [c, t] = lean(p, n); return `<button class="item" data-lp="${esc(p.i)}">${av(p, LB().ev[p.e])}<span><span class="name">${esc(p.p)}</span><span class="m">${n.td ? `${esc(lab(p.k, p.m))}, ${n.cur ? `<b>${n.cur}</b> so far` : 'none yet'}` : `<b>${n.cur}</b> of ${p.l} ${esc(low(lab(p.k, p.m)))}${n.cur > p.l ? '' : `, ${needs(n, p.l, 0).toLowerCase()}`}`}</span></span><span class="hit"><b class="num ${c}">${t}</b><small>${!n.c || t === 'Hit' ? '' : n.td ? 'to score' : 'over'}</small></span></button>`; };
    const group = (t, xs, more = '') => (xs.length ? `<div class="ghead"><h2>${t}</h2>${more}</div><div class="card">${xs.map(line).join('')}</div>` : '');
    let html = '';
    if (!LV.cat) html = CATS[LB().ev[LV.game].k].map(([n]) => { const xs = near(open.filter(([p]) => catOf(p) === n)); return group(n, xs.slice(0, 3), xs.length > 3 ? `<button class="see" data-lcat="${esc(n)}">See all ${xs.length}</button>` : ''); }).join('');
    else {
      const by = (f, dir) => open.filter(([, n]) => f(n.c.over)).sort((x, y) => dir * (x[1].c.over - y[1].c.over));
      const td = open[0]?.[1].td;
      html = td ? group('Most likely to score', by(() => true, -1)) : group('Leaning over', by((o) => o >= 0.6, -1)) + group('Toss-ups', near(open.filter(([, n]) => n.c.over > 0.4 && n.c.over < 0.6))) + group('Leaning under', by((o) => o <= 0.4, 1));
      html += group('Tracking only', live.filter(([p, n]) => !n.c && n.cur <= p.l).sort((x, y) => y[1].cur / y[0].l - x[1].cur / x[0].l)) + group('Already hit', live.filter(([p, n]) => n.cur > p.l));
    }
    box.innerHTML = html ? `<p class="dim sm">${LV.cat === 'Touchdowns' ? 'Tested on 230 games this season. These do not know where the ball is right now.' : LV.cat ? 'The chance is for the over at the pregame line.' : 'Closest calls in each category.'}</p>${html}` : empty(loading ? 'Loading' : g?.state === 'in' ? 'Nothing left in play here' : g?.state === 'post' ? 'Game over' : 'Not started yet', g?.state === 'pre' || !g ? 'Players and pregame lines are under each team.' : 'See every player under each team.'); if (!html && !loading && g?.state === 'in' && LB().ev[LV.game].k.includes('ncaa')) box.innerHTML = empty('Stats only for college games', 'Tap a team above to see every player against his pregame line.');
    return;
  }
  const by = new Map();
  for (const x of all) { const home = x[1]?.who ? x[1].who.home : x[0].hm; if (!q && home != null && home !== (LV.view === 'home')) continue; const k = plain(x[0].p); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const use = (xs) => { const s = xs[0][1]?.who?.s; return !s ? -1 : s.min ?? (s.passyd || 0) / 4 + (s.rushyd || 0) + (s.recyd || 0) + 5 * (s.rec || 0) + 0.1; };
  const ps = [...by.values()].sort((x, y) => use(y) - use(x) || y.length - x.length);
  box.innerHTML = ps.length ? ps.map((xs) => {
    xs.sort((x, y) => rankOf(x[0].m) - rankOf(y[0].m)); const p = xs[0][0], n = xs[0][1], w = n?.who, key = plain(p.p), more = xs.length > 4 && !LV.wide[key] && !q, warn = (n?.warn || []).filter(([, t]) => !/Blowout|passing/.test(t));
    return `<section class="card player"><button class="phead" data-lp="${esc(p.i)}"><b class="name">${esc(p.p)}</b><span class="dim sm">${w?.s.min != null ? `${w.s.min} min` : "See all stats"}</span></button>${warn.map(([c, t]) => `<span class="tag ${c}" style="margin:0 6px 8px 0">${esc(t)}</span>`).join('')}<div class="tiles">${xs.slice(0, more ? 4 : 99).map(tile).join('')}</div>${more ? `<button class="morebtn" data-lx="${esc(key)}">${xs.length - 4} more</button>` : ''}</section>`;
  }).join('') + '<p class="dim sm" style="margin:12px 0">Each box shows the stat now, the pregame line, and the chance of the over. Tap one to check your book\'s live price.</p>' : empty('No props for this team', 'Try the other team.');
}

/* The live price check. */
function openLive(id, side, at) {
  const p = every(LB()).find((x) => x.i === id); if (!p) return;
  const mine = openLiveBets().find((b) => b.id === id), v = mkView(p, C());
  date = etNow(); LV.form = { n: 10, p, side: toScore(p.k, p.m) ? 0 : side ?? (mine ? mine.side : v.side), line: String(at ?? p.l), odds: '', units: '0.25' };
  drawCheck(); const s = $('#sheet'); show(s); s.scrollTop = 0; pollLive(true);
}
function drawCheck() {
  const v = view(LV.form.p, LV.form.side);
  const { p, side, line, odds, units } = LV.form, e = LB().ev[p.e], td = toScore(p.k, p.m), inp = (id, l, v, ph) => `<label style="flex:1" class="sm dim">${l}<input id="${id}" inputmode="${id === 'lo' ? 'text' : 'decimal'}" autocomplete="off" ${ph ? `placeholder="${ph}"` : ''} value="${esc(v)}"></label>`;
  $('#sheet').innerHTML = `${topBar()}<div class="in"><div class="head">${av(p, e)}<span><span class="name">${esc(p.p)}</span><span class="dim sm" id="lclock"></span></span></div>
  <p class="bet">${esc(lab(p.k, p.m))}</p><div class="card stats" id="lnow" style="box-shadow:none;background:var(--fill)"></div><div id="lwarn"></div>
  <form id="lcheck">${td ? '' : `<div class="seg"><button type="button" data-ls="0" aria-pressed="${!side}">Over</button><button type="button" data-ls="1" aria-pressed="${!!side}">Under</button></div>`}
  <div class="two" style="margin-top:14px">${td ? '' : inp('ll', 'Live line', line)}${inp('lo', 'Live odds', odds, 'Type odds')}${inp('lu', 'Units', units)}</div>
  <div id="lres" aria-live="polite"></div><div id="lbooks"></div><button class="btn" id="ladd">Log live bet</button></form>
  <h2>All stats this game</h2><div class="tiles" id="ltiles"></div>
  <h2>Before the game</h2><p class="bet" style="font-size:20px">${esc(pickText(p.m, p.k, v.side, p.l))}${v.best == null ? '' : ` <span class="dim">${am(v.best)}</span>`}</p>${v.prob != null && v.need != null ? meter(v) : ''}${flags(p)}${know(v, LB())}<div id="ldet">${details(v, LV.form.n)}</div></div>`;
  showCheck();
}
function showCheck() {
  if (!LV.form || !$('#lres')) return;
  const { p, side } = LV.form, line = parseFloat(LV.form.line), odds = parseInt(String(LV.form.odds).replace('+', '')), n = nowFor(p, Number.isFinite(line) ? line : p.l), nba = p.k === 'basketball_nba', okOdds = Math.abs(odds) >= 100;
  $('#lclock').textContent = n ? `${score(n.g)} · ${clock(n.g)}` : 'Waiting for the live score';
  $('#lnow').innerHTML = `<div><b class="num">${n?.ready ? n.cur : '–'}</b>Now</div><div><b class="num">${p.l}</b>${p.lv ? 'Line' : 'Pregame line'}</div><div><b class="num">${nba ? n?.who?.s.min ?? '–' : p.av == null ? '–' : p.av.toFixed(1)}</b>${nba ? 'Minutes' : 'Average'}</div>`;
  $('#ltiles').innerHTML = every(LB()).filter((x) => x.e === p.e && x.p === p.p && canLive(x)).sort((x, y) => rankOf(x.m) - rankOf(y.m)).map((x) => tile([x, nowFor(x)])).join('');
  $('#lwarn').innerHTML = (n?.warn || []).map(([c, t]) => `<span class="tag ${c}">${esc(t)}</span>`).join('');
  const can = n?.ready && n.g.state === 'in' && Number.isFinite(line) && n.cur <= line; $('#ladd').disabled = !can; $('#ladd').textContent = !can || okOdds ? 'Log live bet' : 'Type the live odds to log it'; if ($('#lbooks') && !$('#lbooks').dataset.e) liveBooks(p.e);
  const box = (c, h, t, g) => { $('#lres').innerHTML = `<div class="verdict ${c}">${g ? `<span class="gd big g${g[0][0] === '?' ? 'x' : g[0][0]}" style="float:right;margin-left:12px"><b>${g[0]}</b></span>` : ''}<b>${h}</b><span>${t}</span></div>`; };
  if (n?.g.state === 'pre') return box('', 'Game has not started', 'Come back after it starts.');
  if (!n?.ready) return box('', 'Waiting for the box score', 'This takes a few seconds.');
  if (n.g.state === 'post') return box('', 'Game over', `Finished with ${n.cur}.`);
  if (!Number.isFinite(line)) return box('', 'Enter the line', 'Use the number your book shows.');
  if (n.cur > line) return box('', side ? 'Already lost' : 'Already hit', `${esc(p.p)} is past ${line}.`);
  if (!n.c) return box('', 'Tracking only', p.k.includes('ncaa') ? 'College games show live stats and scores. The live math has not been tested on them, so there is no price check.' : LIVE[p.k].m[p.m][1] ? 'There was no pregame price to work from, so there is no price check.' : 'The live math has not been tested on this stat, so there is no price check.');
  if (n.who?.gone || n.who?.hurt) return box('no', 'Pass', 'Check the player is still in the game. The estimate assumes a normal role.');
  const win = side ? n.c.under : n.c.over, rough = n.td && p.k.startsWith('football') ? ' This does not know where the ball is, so it runs low when his team is near the goal line.' : '';
  if (!okOdds) { const t = price(win, n.c.push, -110).need; return box('', `${pct(win)} chance`, (t == null || t > 3000 ? 'Not worth taking at any likely odds.' : `Good at ${am(t)} or better. Enter your odds to check.`) + rough); }
  const r = price(win, n.c.push, odds), book = 1 / dec(odds); if (win - book <= 0.15) note(p, side, line, odds, win, r.ev >= 0.05, n);
  const lg = liveGrade(r.ev, win - book);
  if (win - book > 0.15) return box('wa', 'Too good, check first', `We say ${pct(win)}, the odds say ${pct(book)}. A gap this big usually means the book knows something, like an injury, or our score is behind.`, lg);
  if (r.ev >= 0.05) return box('go', 'Good price', `${pct(win)} chance, needs ${pct(book)}. Expected return ${sg(r.ev)}.${rough}`, lg);
  box('no', 'Pass', `${pct(win)} chance, needs ${pct(book)}.${r.need == null || r.need > 3000 ? '' : ` You'd want ${am(r.need)} or better.`}${rough}`, lg);
}
/** Straight to this game at each of his books. Books make new bets once a game starts, so the exact live bet can't be linked. */
async function liveBooks(e) {
  const x = $('#lbooks'); x.dataset.e = e; const f = await linkFile(e); if (!x.isConnected || !f) return;
  const ok = myBooks().map((k) => [k, slipLink(f, k, '', 0)]).filter(([k, y]) => y && (cfg.st || !/betmgm|betrivers/.test(k))); if (!ok.length && cfg.st) return;
  x.innerHTML = `<p class="dim sm">Open this game at your book, then find the bet there.</p><div class="lbk">${ok.map(([k, y]) => `<a href="${esc(y[0])}" target="_blank" rel="noopener noreferrer">${esc(meta.books[k])}</a>`).join('')}</div>${cfg.st ? '' : `<label class="sm dim">BetMGM and BetRivers need your state<span class="pick1"><select data-st="1"><option value="">Choose</option>${STATES.map((z) => `<option>${z}</option>`).join('')}</select></span></label>`}`;
}
function addLive() {
  const f = LV.form, line = parseFloat(f.line), odds = parseInt(String(f.odds).replace('+', '')), units = parseFloat(f.units), n = nowFor(f.p, line);
  if (n?.g.state !== 'in') return toast('This game is not live');
  if (!(Math.abs(odds) >= 100)) { $('#lo')?.focus(); return toast('Type the odds your book shows'); }
  if (!(units > 0)) return toast('Enter how many units');
  if (liveUsed() + units > cfg.liveCap + 1e-9) return toast(`That passes your ${cfg.liveCap}u live limit for today`);
  bets.push({ id: f.p.i, date: etNow(), player: f.p.p, k: f.p.k, m: f.p.m, side: f.side, line, price: odds, units, book: null, at: Date.now(), live: n.g.detail, had: n.cur, lp: n.c ? (f.side ? n.c.under : n.c.over) : null });
  if (store.set('bets', bets)) { LV.form = null; $('#sheet').close(); toast('Live bet logged'); markSoon(); drawLive(); }
}

let shutWas = ''; // which games were open when the page was last drawn
function draw() {
  if (meta && date) shutWas = date + shutKey();
  const main = $('#main'); if (main.dataset.screen !== tab) { main.dataset.screen = tab; main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); }
  $('#title').textContent = { live: 'Live', best: 'Best bets', props: 'Props', bets: 'My bets', more: 'More' }[tab];
  $('#nav').innerHTML = [['best', 'Best bets'], ['live', 'Live'], ['props', 'Props'], ['bets', 'My bets'], ['more', 'More']].map(([k, n]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}>${ico(I[k])}${n}</button>`).join('');
  const ds = meta?.dates || [], prev = ds.filter((d) => d < date).pop(), next = ds.find((d) => d > date);
  $('#dates').innerHTML = (tab === 'best' || tab === 'props') && meta ? `<div class="dates"><button data-date="${prev || ''}" ${prev ? '' : 'disabled'} aria-label="Earlier slate">${ico(I.l)}</button><span>${date === etNow() ? 'Today' : new Date(date + 'T12:00').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</span><button data-date="${next || ''}" ${next ? '' : 'disabled'} aria-label="Later slate">${ico(I.r)}</button></div>` : '';
  if (!meta) { $('#main').innerHTML = empty('Waiting for the first update', 'The board fills in after the first scheduled run.'); return; }
  ({ live: drawLive, best: drawBest, props: drawProps, bets: drawBets, more: drawMore })[tab]();
}
/* Phones keep an old copy of the page for a while. Compare with what is published and move to the new one. */
const BUILD = '9771b5d95db3';
async function refreshApp() {
  if (BUILD === 'dev' || $('#sheet').open || $('#filters').open) return;
  try {
    const v = (await (await fetch(`version.txt?t=${Date.now()}`, { cache: 'no-store' })).text()).trim();
    if (!/^[0-9a-f]{7,40}$/.test(v) || v === BUILD || new URLSearchParams(location.search).get('u') === v) return;
    try { sessionStorage.setItem('tab', tab); } catch {}
    location.replace(`${location.pathname}?u=${v}`);
  } catch {}
}
async function load() {
  day = etNow(); try { meta = await get('meta.json'); } catch {}
  date ??= day;
  if (meta) await Promise.all([load1(date, true), get('report.json').then((r) => (report = r)).catch(() => {}), get('tune.json').then((r) => (tune = r)).catch(() => {}), get('signals.json').then((r) => (sig = r)).catch(() => {}), get('injuries.json').then((r) => (hurt = r)).catch(() => {})]);
  if (meta && date === day && !jumped && (!every(boards[date]).length || nightOver(boards[date]))) { jumped = true; const n = meta.dates.find((d) => d > day); if (n) { date = n; await load1(n); } }
  draw(); if (meta && (bets.some((b) => !b.done) || checks.some((x) => !x.r))) { await settle(); if (tab === 'bets') drawBets(); }
}
async function copy(t, m) { try { await navigator.clipboard.writeText(t); toast(m); } catch { toast('The browser blocked copying'); } }

document.addEventListener('click', async (ev) => {
  if (ev.target === $('#sheet') || ev.target === $('#filters')) return ev.target.close();
  const b = ev.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.ho) { HO.odds = d.ho; store.set('hits', HO); hitsN = 20; return draw(); } if (d.act === 'hgood') { HO.good = !HO.good; store.set('hits', HO); hitsN = 20; return draw(); } if (d.act === 'score') { if ($('#sheet').open) $('#sheet').close(); more = 'score'; tab = 'more'; draw(); scrollTo(0, 0); return; } if (d.ck) { CK[d.ck] = !CK[d.ck]; store.set('quick', CK); const y = scrollY; draw(); scrollTo(0, y); return; } if (d.act === 'ckall') { Object.assign(F, FD, { q: '', lo: -200, hi: 150, when: 'up', sort: 'hit' }); keep(); gm = 'players'; tab = 'props'; shown = 40; draw(); scrollTo(0, 0); return; } if (d.act === 'fresh') return freshen(true); if (d.act === 'tmore') { topN = 99; return draw(); } if (d.act === 'bmore') { bestN += 20; return draw(); } if (d.act === 'hmore') { hitsN += 40; return draw(); }
  if (d.act === 'play') { tab = 'more'; more = 'play'; draw(); scrollTo(0, 0); return; } if (d.act === 'grades') return openGrades(); if (d.act === 'placed') { const f = $('#bet') || $('#gbet'); return f ? f.requestSubmit() : b.closest('.bbody')?.querySelector('[data-boost]')?.click(); } if (d.act === 'restate') { cfg.st = ''; store.set('cfg2', cfg); document.querySelectorAll('[data-gobk]').forEach((x) => { x.innerHTML = ''; }); return fillBooks(); } if (d.bobig) { BO.big = +d.bobig; BO.on = 0; return drawBoost(); } if (d.boleg) { BO.legs = +d.boleg; BO.on = 0; BO.open = 0; return drawBoost(); }
  if (d.act === 'lock') return openLock(); if (d.lkon) { LK.on = +d.lkon === LK.on ? -1 : +d.lkon; return drawLock(); } if (d.lk) { LK[d.lk] = ['kind', 'book'].includes(d.lk) ? d.v : +d.v; LK.on = 0; store.set('lock', LK); return drawLock(); }
  if (d.bopct) { BO.pct = +d.bopct; BO.on = 0; BO.open = 0; store.set('boost', BO); return drawBoost(); } if (d.bon) { BO.on = +d.bon === BO.on ? -1 : +d.bon; return drawBoost(); } if (d.act === 'boost') return openBoost(+d.legs || 1); if (d.act === 'tfil') { topF = !topF; return draw(); } if (d.act === 'swing') return openSwing(); if (d.act === 'addbet') return openAdd(); if (d.edit) return openAdd(+d.edit); if (d.act === 'afsave') return saveAdd(); if (d.afbk) { AF.book = d.afbk; return drawAdd(); } if (d.afbo) { AF.boost = +d.afbo; return drawAdd(); } if (d.afdel) { AF.legs.splice(+d.afdel, 1); return drawAdd(); } if (d.afadd) { const p = every(boards[AF.day]).find((x) => x.i === d.afadd); AF.legs.push({ i: p.i, k: p.k, m: p.m, who: p.p, s: +d.s, l: p.l, price: p.bk[AF.book]?.[+d.s] ?? undefined }); AF.q = ''; return drawAdd(); } if (d.lab) return openLab(d.lab); if (d.act === 'addswing') return addSwing(); if (d.boost) return addBoost(+d.boost, +d.units);
  if (d.top) openTop(+d.top); else if (d.more != null) { more = d.more; draw(); scrollTo(0, 0); }
  else if (d.game) openGame(d.game); else if (d.act === 'gback') { const g = G; leaveGame(); tab = g.from; draw(); scrollTo(0, g.y); }
  else if (d.act === 'gjump') scrollTo({ top: $('#gprops').getBoundingClientRect().top + scrollY - 76, behavior: 'smooth' });
  else if (d.gtm != null) { G.tm = d.gtm; document.querySelectorAll('[data-gtm]').forEach((x) => x.setAttribute('aria-pressed', x === b)); shown = 40; drawList(); }
  else if (d.gmk != null) { setF('market', d.gmk); shown = 40; gameMk(); drawList(); }
  else if (d.gl) openLine(d.gl, +d.side); else if (d.gs) openLine(gsel.x.i, +d.gs);
  else if (d.mode) { setMode(d.mode); F.q = ''; shown = 40; draw(); }
  else if (d.act === 'liverec') { tab = 'more'; more = 'live'; draw(); scrollTo(0, 0); }
  else if (d.act === 'gmore') { shown += 40; drawList(); }
  else if (d.ff) { const v = d.v; setF(d.ff, v === '' && ['min', 'edge', 'gp'].includes(d.ff) ? 0 : v); drawFilters(); dirty = 1; }
  else if (d.range) { const [lo, hi] = RANGES[+d.range]; Object.assign(ctx().f, { lo, hi }); LV.typed = {}; drawFilters(); dirty = 1; }
  else if (d.fx) { clearF(d.fx); refilter(); }
  else if (d.act === 'freset') { const c = ctx(); Object.assign(c.f, c.d, c.live ? {} : { q: '' }); LV.typed = {}; if ($('#filters').open) { drawFilters(); dirty = 1; } else refilter(); }
  else if (d.act === 'filters' || d.act === 'games') { only = d.act === 'games'; openL = null; allMk = false; drawFilters(); show($('#filters')); $('#filters').scrollTop = 0; }
  else if (d.lgo) { openL = openL === d.lgo ? null : d.lgo; drawFilters(); }
  else if (d.hk) { cfg.offL = cfg.offL.includes(d.hk) ? cfg.offL.filter((k) => k !== d.hk) : [...cfg.offL, d.hk]; saveOff(); drawFilters(); dirty = 1; }
  else if (d.hg) { if (cfg.offG[d.hg]) delete cfg.offG[d.hg]; else cfg.offG[d.hg] = Date.now(); saveOff(); drawFilters(); dirty = 1; }
  else if (d.solo) { F.game = F.game === d.solo ? '' : d.solo; drawFilters(); dirty = 1; }
  else if (d.act === 'allon') { cfg.offL = []; cfg.offG = {}; saveOff(); drawFilters(); dirty = 1; }
  else if (d.gone) { const e = board().ev[d.gone]; cfg.offG[d.gone] = Date.now(); saveOff(); $('#sheet').close(); draw(); toast(`${code(e, false)} at ${code(e, true)} is off`); }
  else if (d.act === 'fclose') $('#filters').close();
  else if (d.act === 'fmk') { allMk = true; drawFilters(); }
  else if (d.view) { const v = (d.view[0] === 'b' ? VIEWS : mine)[+d.view.slice(1)][1], x = b.parentElement.scrollLeft; Object.assign(F, FD, sameView(v) ? {} : v); refilter(); $('.slim').scrollLeft = x; scrollTo(0, 0); }
  else if (d.act === 'vsave') { const n = (prompt('Name this view') || '').trim().slice(0, 24); if (!n) return; const { gp, side, n: s, min, edge, lo, hi, when, grade, sort } = F; mine.push([n, { gp, side, n: s, min, edge, lo, hi, when, grade, sort }]); const ok = store.set('views', mine); drawFilters(); dirty = 1; if (ok) toast('Saved'); }
  else if (d.vdel) { if (confirm('Delete this view?')) { mine.splice(+d.vdel, 1); store.set('views', mine); drawFilters(); dirty = 1; } }
  else if (d.step) step(+d.step);
  else if (d.tab) { if (G) { const same = d.tab === 'props'; leaveGame(); if (same) { draw(); return scrollTo(0, 0); } } if (d.tab === 'more' && more) { more = ''; if (tab === 'more') { draw(); return scrollTo(0, 0); } } if (b.hasAttribute('aria-current') && !(tab === 'live' && LV.game)) return scrollTo({ top: 0, behavior: 'smooth' }); place[tab] = scrollY; tab = d.tab; shown = Math.max(40, shown); draw(); scrollTo(0, place[tab] || 0); if (tab === 'live') { if (b.hasAttribute('aria-current')) { LV.game = null; draw(); } pollLive(true); } if (tab === 'bets') { await settle(); if (tab === 'bets') drawBets(); } }
  else if (d.date) { leaveGame(); date = d.date; F.game = F.market = ''; F.sport = 'all'; shown = 40; await load1(date); draw(); scrollTo(0, 0); }
  else if (d.lg != null) { Object.assign(LV, { game: d.lg, cat: '', view: LV.games[d.lg]?.state === 'in' ? 'open' : 'away', q: '', shown: 15, wide: {}, y: scrollY }); drawLive(); scrollTo(0, 0); pollLive(true); }
  else if (d.lback) { LV.game = null; drawLive(); scrollTo(0, LV.y || 0); }
  else if (d.lview) { LV.view = d.lview; LV.shown = 15; LV.q = ''; drawLive(); }
  else if (d.lcat != null) { const x = b.closest('.scroll')?.scrollLeft; LV.cat = d.lcat; drawLive(); const c = $('[data-lcat][aria-pressed=true]'); if (x != null) c.parentElement.scrollLeft = x; else { c.scrollIntoView({ block: 'nearest', inline: 'center' }); scrollTo(0, 0); } }
  else if (d.lx) { LV.wide[d.lx] = 1; drawLiveRows(); }
  else if (d.lp) { const x = b.closest('.live') && LV.rows.get(d.lp), y = parseFloat(LV.typed[d.lp]); openLive(d.lp, d.side == null ? undefined : +d.side, x && x.odds == null && Number.isFinite(y) ? y : d.line); if (x?.odds != null && Math.abs(y) >= 100) { LV.form.odds = am(y); $('#lo').value = am(y); showCheck(); } }
  else if (d.ltab) { LV.tab = d.ltab; drawLive(); scrollTo(0, 0); pollLive(true); }
  else if (d.lpick != null) { LV.pick = d.lpick; LV.more = 8; drawLive(); pollLive(true); }
  else if (d.act === 'lfull') { LV.full = !LV.full; Object.assign(LV.f, LF0, { side: LV.f.side }); LV.pick = ''; LV.more = 8; LV.top = 3; LV.typed = {}; drawLive(true); scrollTo(0, 0); pollLive(true); }
  else if (d.lside != null) { LV.f.side = d.lside; LV.top = 3; drawLive(true); pollLive(true); }
  else if (d.act === 'ltop') { LV.top += 3; drawLive(true); }
  else if (d.act === 'lplays') { LV.more += 12; drawLive(); }
  else if (d.ls != null) { LV.form.side = +d.ls; drawCheck(); }
  else if (d.act === 'lmore') { LV.shown += 40; drawLiveRows(); }
  else if (d.live) { date = etNow(); LV.form = null; line(b); openSheet(d.open); }
  else if (d.sport) { const x = document.querySelector('.scroll').scrollLeft; F.sport = d.sport; F.game = F.market = ''; shown = 40; draw(); document.querySelector('.scroll').scrollLeft = x; }
  else if (d.ln) { LO.n = +d.ln; store.set('longs', LO); longN = 10; draw(); }
  else if (d.act === 'longmore') { longN += 20; draw(); }
  else if (d.by) { F.by = d.by; draw(); }
  else if (d.open) { line(b); openSheet(d.open, d.side == null ? undefined : +d.side); }
  else if (d.side != null) { sheet.side = +d.side; const y = $('#sheet').scrollTop; drawSheet(); $('#sheet').scrollTop = y; }
  else if (d.n && LV.form && $('#ldet')) { LV.form.n = +d.n; const y = $('#sheet').scrollTop; $('#ldet').innerHTML = details(view(LV.form.p, LV.form.side), LV.form.n); $('#sheet').scrollTop = y; }
  else if (d.n) { sheet.n = +d.n; const y = $('#sheet').scrollTop; drawSheet(); $('#sheet').scrollTop = y; }
  else if (d.player) { $('#sheet').close(); leaveGame(); setMode('players'); Object.assign(F, FD, { gp: 0, q: d.player, sport: 'all' }); place[tab] = scrollY; tab = 'props'; shown = 40; draw(); scrollTo(0, 0); }
  else if (d.del) { if (confirm('Remove this bet?')) { bets.splice(+d.del, 1); store.set('bets', bets); drawBets(); } }
  else if (d.act === 'long') { setMode('players'); Object.assign(F, FD, { lo: +d.lo || 200, q: '', market: F.lm, n: 'season', sort: F.lm && !d.lo ? 'hit' : 'edge' }); tab = 'props'; shown = 40; draw(); scrollTo(0, 0); }
  else if (d.act === 'close') $('#sheet').close();
  else if (d.act === 'no') { cfg.no = !cfg.no; store.set('cfg2', cfg); drawFilters(); dirty = 1; }
  else if (d.act === 'backup') copy(JSON.stringify(bets), 'Backup copied');
  else if (d.act === 'restore') { try { const x = JSON.parse($('#restore').value); if (!Array.isArray(x) || x.some((y) => !y.id || !y.date || !Number.isFinite(y.price) || !Number.isFinite(y.units) || !/^\d{4}-\d\d-\d\d$/.test(y.date))) throw 0; const have = new Set(bets.map((y) => y.id + y.at)); bets.push(...x.filter((y) => !have.has(y.id + y.at))); store.set('bets', bets); drawBets(); toast('Restored'); } catch { toast('That is not a backup from this page'); } }
  else if (d.act === 'copy') { copy(`The Slate, ${date}\n` + propRows().slice(0, 10).map((v, i) => `${i + 1}. ${v.p.p} ${pickText(v.p.m, v.p.k, v.side, v.p.l)} ${am(v.best)}${v.book ? ' ' + meta.books[v.book] : ''}, ${NS[F.n].toLowerCase()} ${v[F.n].join(' of ')}, edge ${v.edge == null ? 'n/a' : sg(v.edge)}`).join('\n'), 'Copied'); }
  else if (d.act === 'csv') {
    const c = (x) => (x == null ? '' : (x * 100).toFixed(1)), q = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`, bd = board();
    const t = [['Sport', 'Game', 'Player', 'Pick', 'Odds', 'Book', 'Edge %', 'Chance %', 'Fair %', 'Last 5', 'Last 10', 'Season', 'Return %', 'Units', 'Result'], ...propRows().map((v) => { const e = bd.ev[v.p.e]; return [meta.sports[v.p.k], `${e.a} at ${e.h}`, v.p.p, pickText(v.p.m, v.p.k, v.side, v.p.l), v.best, meta.books[v.book], c(v.edge), c(v.prob), c(v.fair), v.l5.join(' of '), v.l10.join(' of '), v.season.join(' of '), c(v.ev), v.units, v.p.res]; })].map((r) => r.map(q).join(',')).join('\n');
    const file = new File([t], `slate-${date}.csv`, { type: 'text/csv' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch {} } else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); }
  }
});
document.addEventListener('submit', (ev) => {
  if (ev.target.id === 'gbet') { ev.preventDefault();
    const { x, s } = gsel, e = board().ev[x.e], price = parseInt($('#gp').value.replace('+', '')), units = parseFloat($('#gu').value), y = lineView(x, { books: myBooks() }).sides[s];
    if (!(Math.abs(price) >= 100)) return toast('Enter odds like -110'); if (!(units > 0)) return toast('Enter how many units'); if (begun(e)) return toast('This game has started');
    bets.push({ id: x.i, gl: 1, e: x.e, date, player: `${e.a} at ${e.h}`, t: lineText(e, x.m, x.l, s), k: e.k, m: x.m, side: s, line: x.l, price, units, book: price === y.best ? y.book : null, at: Date.now() });
    if (store.set('bets', bets)) { $('#sheet').close(); toast('Added to My bets'); markSoon(); } return; }
  if (ev.target.id === 'lcheck') { ev.preventDefault(); return addLive(); }
  if (ev.target.id !== 'bet') return; ev.preventDefault();
  const v = view(sheet.p, sheet.side), p = v.p, price = parseInt($('#bp').value.replace('+', '')), units = parseFloat($('#bu').value);
  if (!(Math.abs(price) >= 100)) return toast('Enter odds like -110'); if (!(units > 0)) return toast('Enter how many units');
  const x = sheet.top?.s === v.side ? sheet.top : null;
  bets.push({ id: p.i, date, player: p.p, k: p.k, m: p.m, side: v.side, line: x ? x.l : p.l, price, units, book: x ? (price === x.price ? x.bk : null) : price === v.best ? v.book : null, at: Date.now(), ...(x ? { kind: x.kind } : {}) });
  if (store.set('bets', bets)) { $('#sheet').close(); toast('Added to My bets'); markSoon(); }
});
document.addEventListener('input', (e) => {
  if (e.target.dataset.r) { // the two ends of the odds slider can't cross
    const f = ctx().f, two = document.querySelectorAll('[data-r]'), lo = two[0], hi = two[1], me = e.target; if (+lo.value >= +hi.value) me.value = me === lo ? +hi.value - 1 : +lo.value + 1;
    f.lo = ODDS[+lo.value]; f.hi = ODDS[+hi.value]; me.parentElement.style.setProperty('--a', lo.value / TOP); me.parentElement.style.setProperty('--b', hi.value / TOP); me.setAttribute('aria-valuetext', ODDS[+me.value] ?? 'Any'); $('#olab').textContent = oddsText(f); LV.typed = {}; dirty = 1; cancelAnimationFrame(goT); goT = requestAnimationFrame(() => { $('#fgo').textContent = go(ctx()); }); return;
  }
  const fld = { ll: 'line', lo: 'odds', lu: 'units' }[e.target.id];
  if (fld) { LV.form[fld] = e.target.value; return showCheck(); }
  if (e.target.dataset.typed) { const i = e.target.dataset.typed; LV.typed[i] = e.target.value; LV.typedAt[i] = Date.now(); e.target.closest('.more').querySelector('[data-say]').innerHTML = say(LV.rows.get(i), e.target.value); return; }
  if (e.target.id === 'lfq') { LV.f.q = e.target.value; LV.more = 8; $('#llist').innerHTML = nowList(); return; }
  if (e.target.id === 'lq') { LV.q = e.target.value; LV.shown = 15; return drawLiveRows(); }
  if (e.target.id === 'q') { F.q = e.target.value; shown = 40; clearTimeout(qT); qT = setTimeout(drawList, 60); } });
document.addEventListener('change', (e) => {
  const t = e.target, d = t.dataset;
  if (d.st) { cfg.st = t.value; store.set('cfg2', cfg); document.querySelectorAll('[data-gobk]').forEach((x) => { x.innerHTML = ''; }); fillBooks(); const l = $('#lbooks'); if (l) { const e = l.dataset.e; l.innerHTML = ''; liveBooks(e); } return; }
  if (d.lt != null) { F.lm = t.value; longN = 10; draw(); return; }
  if (d.bo) { BO[d.bo] = ['book', 'sport', 'game'].includes(d.bo) ? t.value : +t.value; BO.on = 0; if (!sgpOn()) BO.open = 1; store.set('boost', BO); const y = $('#sheet').scrollTop; drawBoost(); $('#sheet').scrollTop = y; return; }
  if (d.r) { drawFilters(); return; }
  if (d.f) { F[d.f] = t.value; shown = 40; keep(); drawList(); }
  else if (d.cfg) { const x = parseFloat(t.value.replace('+', '')); if (!(/Odds/.test(d.cfg) ? Math.abs(x) >= 100 : x > 0)) { t.value = cfg[d.cfg]; return toast('That value will not work'); } cfg[d.cfg] = x; if (store.set('cfg2', cfg)) toast('Saved'); }
  else if (d.book) { cfg.books = [...document.querySelectorAll('[data-book]:checked')].map((x) => x.dataset.book); if (store.set('cfg2', cfg)) toast('Saved'); }
});
let dirty = 0, goT = 0, qT = 0;
/* Panels behave like an app: back closes them, a pull down closes them, a sideways swipe steps to the next bet. */
for (const s of [$('#sheet'), $('#filters')]) {
  s.addEventListener('close', () => { s.style.transform = ''; if (history.state?.sheet) history.back(); if (s.id === 'filters' && dirty) { dirty = 0; refilter(); scrollTo(0, 0); } });
  let x0, y0, dy = 0, mode = '';
  s.addEventListener('touchstart', (e) => { const t = e.touches[0]; mode = e.touches.length > 1 || e.target.closest('input,textarea,select,.chart') ? 'no' : ''; x0 = t.clientX; y0 = t.clientY; dy = 0; }, { passive: true });
  s.addEventListener('touchmove', (e) => {
    if (mode === 'no') return; const t = e.touches[0], dx = t.clientX - x0, d = t.clientY - y0;
    if (!mode) { if (Math.abs(dx) < 8 && Math.abs(d) < 8) return; mode = Math.abs(dx) > Math.abs(d) * 1.5 ? 'side' : d > 0 && s.scrollTop <= 0 ? 'pull' : 'no'; if (mode === 'pull') s.classList.add('drag'); }
    if (mode === 'pull') { e.preventDefault(); dy = Math.max(0, d); s.style.transform = `translateY(${dy}px)`; }
  }, { passive: false });
  s.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - x0; s.classList.remove('drag');
    if (mode === 'pull') { if (dy > 110) s.close(); else s.style.transform = ''; }
    else if (mode === 'side' && s.id === 'sheet' && !LV.form && x0 > 28 && Math.abs(dx) > 60) step(dx < 0 ? 1 : -1);
    mode = '';
  }, { passive: true });
}
addEventListener('popstate', () => { for (const s of [$('#sheet'), $('#filters')]) if (s.open) s.close(); });
history.scrollRestoration = 'manual'; if (history.state?.sheet) history.replaceState(null, '');
/* Notice games starting and ending while the page is open: the clock for the start, ESPN's public scoreboard for live and final. */
const shutKey = () => { const b = boards[date]; return b ? Object.entries(b.ev).map(([k, e]) => k + (e.st || '') + (e.now?.[0] || '') + begun(e)).join() : ''; };
let scoreAt = 0;
async function watchGames() {
  if (document.hidden || !meta || !['best', 'props'].includes(tab)) return;
  const b = boards[date]; if (!b) return; const evs = Object.entries(b.ev).filter(([, e]) => LIVE[e.k] && !e.st && Date.parse(e.t) < Date.now() + 9e5);
  if (evs.length && date === etNow() && Date.now() - scoreAt > 55e3) { scoreAt = Date.now();
    await Promise.allSettled([...new Set(evs.map(([, e]) => e.k))].map(async (k) => { const q = await fetch(`${ESPN}${LIVE[k].path}/scoreboard?limit=200&dates=${etNow().replace(/-/g, '')}${LIVE[k].q || ''}`, { signal: AbortSignal.timeout(12e3) }); if (!q.ok) return;
      for (const x of (await q.json()).events || []) { const g = gameState(k, x.competitions[0], x.status), m = evs.find(([, e]) => e.k === k && sameGame(g, e)); if (m) m[1].now = [g.state, clock(g)]; } })); }
  if (date + shutKey() === shutWas || $('#filters').open || document.activeElement?.tagName === 'INPUT') return;
  if ($('#sheet').open) { const e = sheet?.p && board().ev[sheet.p.e]; if (e && shut(e) && !$('#sheet .shutb')) { const y = $('#sheet').scrollTop; drawSheet(); $('#sheet').scrollTop = y; } return; } // the list behind it catches up when he closes it
  const y = scrollY; draw(); scrollTo(0, y);
}
setInterval(watchGames, 15e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(watchGames, 400); }); setTimeout(watchGames, 2500);
/* New odds land about every 10 minutes before games, so an open page picks them up by itself. */
setInterval(async () => {
  if (document.hidden || !meta || !['best', 'props'].includes(tab) || $('#sheet').open || $('#filters').open || document.activeElement?.tagName === 'INPUT' || Date.now() - Date.parse(meta.updated) < 9 * 6e4) return;
  try { const m = await get('meta.json'); if (m.updated === meta.updated) return; const y = scrollY; await load(); scrollTo(0, y); } catch {}
}, 9e4);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshApp(); if ($('#sheet').open && tab !== 'live' && meta && sheet?.p && !sheet.top && Date.now() - Date.parse(meta.updated) > 6 * 6e4) freshen(); } if (tab === 'live' || tab === 'bets') { if (!document.hidden) pollLive(true); if (tab === 'live') return; } if (document.hidden || !day || $('#sheet').open || tab === 'more') return; if (day !== etNow()) { date = null; load(); } else if (!meta || Date.now() - Date.parse(meta.updated) > 18e5) load(); });
for (const g in cfg.offG) if (Date.now() - cfg.offG[g] > 6048e5) delete cfg.offG[g]; // forget old games after a week
try { tab = sessionStorage.getItem('tab') || tab; sessionStorage.removeItem('tab'); } catch {}
refreshApp();
load().then(() => { if (tab === 'live') pollLive(true); });
