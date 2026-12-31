// Run by hand: how player stats move together in the same game, from this season's box scores. Writes site/corr.json for same-game parlays.
import fs from 'node:fs'; import zlib from 'node:zlib'; import { SPORTS } from './config.mjs'; import { statValue } from './lib.mjs';
const dir = process.argv[2], out = {};
for (const k of ['basketball_nba', 'hockey_nhl', 'football_nfl']) {
  const M = Object.entries(SPORTS[k].markets).filter(([m, s]) => !s.thr && !s.play && !/first|1st|last|double/.test(m)), ev = Object.values(JSON.parse(zlib.gunzipSync(fs.readFileSync(`${dir}/${k}.json.gz`))).ev).filter((e) => e.p?.length && !e.dup).sort((a, b) => (a.t < b.t ? -1 : 1)), H = new Map(), C = {}, min = k === 'football_nfl' ? 5 : 10;
  for (const e of ev) { const rows = [];
    for (const [id, , team, s] of e.p) { const h = H.get(id) || H.set(id, {}).get(id), z = {}; for (const [m, spec] of M) { const v = statValue(spec, s, new Set(Object.keys(s))); if (typeof v !== 'number') continue; const xs = (h[m] ||= []); if (xs.length >= min) { const a = xs.reduce((q, x) => q + x, 0) / xs.length, sd = Math.sqrt(xs.reduce((q, x) => q + (x - a) ** 2, 0) / xs.length); if (a > (/(points|goals|assists|rebounds|threes)$/.test(m) ? 0.3 : 0.5) && sd > 0) z[m] = Math.max(-3, Math.min(3, (v - a) / sd)); } xs.push(v); } rows.push({ team, z }); }
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) { const r = rows[i].team === rows[j].team ? 'm' : 'o'; for (const a in rows[i].z) for (const b in rows[j].z) { const x = rows[i].z[a], y = rows[j].z[b], key = r + '|' + [a, b].sort().join('|'), t = (C[key] ??= [0, 0, 0, 0, 0, 0]); t[0]++; t[1] += x * y; t[2] += x * x; t[3] += y * y; t[4] += x; t[5] += y; } } }
  const o = {}; for (const key in C) { const [n, xy, xx, yy, x, y] = C[key]; if (n < 400) continue; const r = (xy - (x * y) / n) / Math.sqrt((xx - x * x / n) * (yy - y * y / n)); if (Math.abs(r) >= 0.02) o[key.replaceAll('player_', '')] = Math.round(r * 1000) / 1000; }
  out[k] = o; console.log(k, ev.length, Object.keys(o).length, Object.entries(o).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 14).map((x) => x.join(' ')).join('; '));
}
fs.writeFileSync('site/corr.json', JSON.stringify(out)); console.log(fs.statSync('site/corr.json').size);
