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
