// One-time data pull: ESPN's public hockey play-by-play, to test live chances on past games.
import fs from 'node:fs';import zlib from 'node:zlib';
const B='https://site.api.espn.com/apis/site/v2/sports/',J=async u=>{for(let i=0;i<3;i++){try{const r=await fetch(B+u,{signal:AbortSignal.timeout(20000)});if(r.ok)return await r.json()}catch{}await new Promise(r=>setTimeout(r,700))}return null};
const out={raw:{},games:[]};
const pool=async(xs,n,f)=>{let i=0;await Promise.all(Array(n).fill(0).map(async()=>{while(i<xs.length)await f(xs[i++])}))};
const today='20261228';
for(const p of ['hockey/nhl','football/college-football','basketball/mens-college-basketball']){const j=await J(`${p}/scoreboard?limit=200&dates=${today}${/college-f/.test(p)?'&groups=80':/mens/.test(p)?'&groups=50':''}`);out.raw[p]=(j?.events||[]).map(e=>({id:e.id,n:e.name,st:e.status,c:e.competitions[0].competitors.map(c=>[c.homeAway,c.team.displayName,c.team.abbreviation,c.score])}));
 const live=(j?.events||[]).find(e=>e.status.type.state==='in');if(live&&!/mens/.test(p)){const s=await J(`${p}/summary?event=${live.id}`);out.raw[p+' live']={status:s?.header?.competitions?.[0]?.status,box:s?.boxscore?.players,plays:(s?.plays||[]).slice(-6),first:(s?.plays||[]).slice(0,6)}}}
const ids=[];const days=[];for(let d=Date.parse('2026-10-05T12:00Z');d<Date.parse('2026-12-28T00:00Z');d+=864e5)days.push(new Date(d).toISOString().slice(0,10).replace(/-/g,''));
await pool(days,5,async d=>{const j=await J(`hockey/nhl/scoreboard?limit=100&dates=${d}`);for(const e of j?.events||[])if(e.status.type.completed&&e.season?.type!==1)ids.push([e.id,e.date])});
await pool(ids,6,async([id,t])=>{const s=await J(`hockey/nhl/summary?event=${id}`),c=s?.header?.competitions?.[0];if(!c||!s.plays?.length)return;const H=c.competitors.find(x=>x.homeAway==='home');
 const pl={};for(const T of s.boxscore?.players||[])for(const g of T.statistics||[])for(const a of g.athletes||[]){const v={};(g.keys||[]).forEach((k,i)=>v[k]=a.stats?.[i]);pl[a.athlete.id]=[a.athlete.displayName,String(T.team.id)===String(H.team.id)?1:0,g.name,v.shotsTotal??null,v.goals??null,v.assists??null,v.saves??null,v.timeOnIce??null,v.blockedShots??null]}
 out.games.push({id,t,h:H.team.id,pl,p:s.plays.map(x=>[x.period?.number,x.clock?.displayValue,x.type?.text,x.team?.id===H.team.id?1:0,(x.participants||[]).map(q=>[q.athlete?.id,q.playerType||q.type||'']),x.homeScore,x.awayScore]).filter(x=>/shot|goal|period|save|pull|block/i.test(x[2]||''))})});
console.log(ids.length,out.games.length);fs.writeFileSync('probe/data.json.gz',zlib.gzipSync(JSON.stringify(out)));
