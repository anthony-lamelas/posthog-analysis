// Build a self-contained single-screen dashboard.html from data/scores.json.
import { readFileSync, writeFileSync } from 'node:fs';
const S = JSON.parse(readFileSync('data/scores.json', 'utf8'));
const DATA = JSON.stringify(S);

const html = `<style>
:root{
  --bg:#f7f8fa; --panel:#ffffff; --ink:#0f172a; --muted:#64748b; --line:#e2e8f0; --chip:#f1f5f9;
  --ci:#3b82f6; --ao:#22c55e; --ri:#a855f7; --td:#14b8a6;
}
@media (prefers-color-scheme:dark){:root{--bg:#0b1120;--panel:#131c31;--ink:#e8edf7;--muted:#94a3b8;--line:#243049;--chip:#1c2740;}}
:root[data-theme=dark]{--bg:#0b1120;--panel:#131c31;--ink:#e8edf7;--muted:#94a3b8;--line:#243049;--chip:#1c2740;}
:root[data-theme=light]{--bg:#f7f8fa;--panel:#ffffff;--ink:#0f172a;--muted:#64748b;--line:#e2e8f0;--chip:#f1f5f9;}
*{box-sizing:border-box}
.wrap{font:13px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:var(--ink);background:var(--bg);
  height:100vh;max-height:100vh;padding:14px 18px;display:flex;flex-direction:column;gap:10px;overflow:hidden}
.head{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex:0 0 auto}
.head h1{font-size:19px;margin:0;letter-spacing:-.3px}
.head .sub{color:var(--muted);font-size:12px;margin-top:2px}
.head .stat{color:var(--muted);font-size:11.5px;text-align:right;white-space:nowrap}
.head .stat b{color:var(--ink)}
.grid{display:grid;grid-template-columns:minmax(440px,1.25fr) 1.05fr;gap:12px;flex:1 1 auto;min-height:0}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 12px;min-height:0;overflow:hidden;display:flex;flex-direction:column}
.card h2{font-size:11px;text-transform:uppercase;letter-spacing:.6px;color:var(--muted);margin:0 0 8px}
.board{overflow-y:auto;gap:4px;display:flex;flex-direction:column;padding-right:2px;flex:1 1 auto;min-height:0}
.row{display:grid;grid-template-columns:16px 22px 1fr auto;gap:7px;align-items:center;padding:4px 7px;border-radius:8px;cursor:pointer;border:1px solid transparent}
.row:hover{background:var(--chip)}
.row.sel{background:var(--chip);border-color:var(--line)}
.rank{color:var(--muted);font-weight:700;font-size:11px;text-align:center}
.av{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:9px;color:#fff}
.who{min-width:0}
.who .login{font-weight:650;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar{display:flex;height:5px;border-radius:3px;overflow:hidden;margin-top:3px;background:var(--line)}
.bar i{display:block;height:100%}
.score{font-weight:750;font-size:17px;font-variant-numeric:tabular-nums}
.score small{display:block;font-weight:500;font-size:9.5px;color:var(--muted);text-align:right;letter-spacing:.3px}
/* detail */
.detail{overflow-y:auto}
.dhead{display:flex;align-items:center;gap:11px;margin-bottom:4px}
.dhead .av{width:40px;height:40px;font-size:14px}
.dhead .login{font-size:17px;font-weight:700}
.dhead a{color:var(--muted);font-size:11.5px;text-decoration:none}
.dhead a:hover{color:var(--ink)}
.dhead .big{margin-left:auto;text-align:right}
.dhead .big b{font-size:24px;font-variant-numeric:tabular-nums}
.dhead .big span{display:block;font-size:10px;color:var(--muted)}
.pills{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:6px;flex:1 1 auto;grid-auto-rows:1fr;min-height:0}
.pill{border:1px solid var(--line);border-radius:10px;padding:9px 12px;border-left-width:4px;display:flex;flex-direction:column}
.pill .pt{display:flex;justify-content:space-between;align-items:baseline;gap:6px}
.pill .pt b{font-size:13px}
.pill .pt .pv{font-weight:750;font-variant-numeric:tabular-nums;font-size:15px}
.pill .pt .pw{font-size:9.5px;color:var(--muted)}
.pill .desc{color:var(--muted);font-size:11px;margin:4px 0 7px}
.pill .facts{font-size:11.5px;display:flex;flex-direction:column;gap:3px;margin-top:7px}
.pill .facts .f{display:flex;gap:6px}
.pill .facts .f b{font-variant-numeric:tabular-nums}
.ev{margin-top:5px;display:flex;flex-direction:column;gap:2px}
.ev a{font-size:10.5px;color:var(--muted);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}
.ev a:hover{color:var(--ink);text-decoration:underline}
.ev a b{color:var(--ink)}
.tag{display:inline-block;background:var(--chip);border-radius:5px;padding:0 5px;font-size:10px;color:var(--muted);margin:1px 2px 0 0}
.formula{font-size:12px;color:var(--muted);margin:4px 0 2px;font-variant-numeric:tabular-nums}
.formula b{color:var(--ink)}
.calc{font-size:11px;color:var(--muted);margin-top:auto;padding-top:7px;border-top:1px dashed var(--line);line-height:1.55}
.calc b{color:var(--ink);font-variant-numeric:tabular-nums}
.formulas{margin-top:auto;padding-top:9px;border-top:1px solid var(--line);flex:0 0 auto}
.formulas .ftitle{font-size:10.5px;text-transform:uppercase;letter-spacing:.5px;color:var(--muted);margin-bottom:7px;font-weight:650}
.formulas .frow{display:flex;align-items:baseline;gap:7px;margin-bottom:5px;flex-wrap:wrap}
.formulas .frow b{color:var(--ink);font-size:12px;white-space:nowrap}
.formulas .frow .feq{color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums}
.formulas .dot{width:8px;height:8px;border-radius:2px;flex:0 0 auto}
.formulas .gimpact{margin-top:6px;padding-top:6px;border-top:1px dashed var(--line)}
.glossary{padding-top:8px;margin-top:9px;border-top:1px solid var(--line);flex:0 0 auto}
.glossary .gtitle{font-size:10.5px;text-transform:uppercase;letter-spacing:.5px;color:var(--muted);margin-bottom:6px;font-weight:650}
.glossary .glist{display:grid;grid-template-columns:1fr 1fr;column-gap:16px;row-gap:3px}
.glossary .gi{font-size:10.5px;color:var(--muted);line-height:1.34}
.glossary .gi b{color:var(--ink);font-size:11px}
.foot{flex:0 0 auto;color:var(--muted);font-size:10.5px;display:flex;gap:14px;flex-wrap:wrap;align-items:center;border-top:1px solid var(--line);padding-top:7px}
.foot b{color:var(--ink)}
.leg{display:inline-flex;align-items:center;gap:4px}
.dot{width:8px;height:8px;border-radius:2px;display:inline-block}
</style>
<div class="wrap">
  <div class="head">
    <div>
      <h1>PostHog · Engineering Impact <span style="color:var(--muted);font-weight:500;font-size:14px">— last 90 days</span></h1>
    </div>
    <div class="stat"></div>
  </div>
  <div class="grid">
    <div class="card">
      <h2>Impact Ranking</h2>
      <div class="board" id="board"></div>
    </div>
    <div class="card detail" id="detail"></div>
  </div>
  <div class="foot" id="foot"></div>
</div>
<script>
const S=${DATA};
const PM={
 CI:{name:'Code Importance',color:'var(--ci)',w:29,desc:'Criticality-weighted contribution to core systems (query engine, API, models, Rust, ee) — big diffs in docs/tests score ~0.'},
 AO:{name:'Autonomy & Ownership',color:'var(--ao)',w:29,desc:'Primary owner of critical areas + share of hard PRs landed cleanly (≤1 change-request round).'},
 RI:{name:'Review Influence',color:'var(--ri)',w:24,desc:'Reviews that unblock others on important PRs — mentorship & collaboration reach.'},
 TD:{name:'Tech-Debt / Maintenance',color:'var(--td)',w:18,desc:'Refactors, cleanups, deprecations and net code removed.'}
};
const ORDER=['CI','AO','RI','TD'];
const COL={CI:'var(--ci)',AO:'var(--ao)',RI:'var(--ri)',TD:'var(--td)'};
function hue(l){let h=0;for(const c of l)h=(h*31+c.charCodeAt(0))%360;return h;}
function av(l,cls){return '<div class="'+(cls||'av')+'" style="background:hsl('+hue(l)+' 55% 45%)">'+l.slice(0,2).toUpperCase()+'</div>';}
function evlink(e){return '<a href="'+e.url+'" target="_blank">#'+e.n+' <b>'+esc(e.title).slice(0,64)+'</b></a>';}
function esc(s){return (s||'').replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]));}

const board=document.getElementById('board');
S.top.slice(0,5).forEach((t,i)=>{
  const segs=ORDER.map(k=>'<i title="'+PM[k].name+': '+t.contributions[k]+' pts" style="width:'+(t.contributions[k]/t.score*100)+'%;background:'+COL[k]+'"></i>').join('');
  const el=document.createElement('div');el.className='row'+(i===0?' sel':'');el.dataset.i=i;
  el.innerHTML='<div class="rank">'+(i+1)+'</div>'+av(t.login)+
    '<div class="who"><div class="login">'+t.login+'</div><div class="bar">'+segs+'</div></div>'+
    '<div class="score">'+t.score.toFixed(0)+'<small>IMPACT</small></div>';
  el.onclick=()=>sel(i);board.appendChild(el);
});
// formulas — how each pillar's 0-100 score is built
const fdef=[
  ['CI','Σ(criticality × size) across their merged PRs → ranked vs. all '+S.totals.engineersRanked+' engineers → percentile'],
  ['AO','avg( ownership percentile, autonomy percentile )'],
  ['RI','Σ(reviewed-PR criticality) × reach bonus → ranked → percentile'],
  ['TD','Σ(criticality × size) of maintenance PRs + net lines removed → ranked → percentile'],
];
const fbox=document.createElement('div');fbox.className='formulas';
fbox.innerHTML='<div class="ftitle">How each pillar score is derived</div>'+
  fdef.map(([k,f])=>'<div class="frow"><span class="dot" style="background:'+COL[k]+'"></span><b>'+PM[k].name+'</b><span class="feq">'+f+'</span></div>').join('')+
  '<div class="frow gimpact"><b>Impact score</b><span class="feq">29%×CI + 29%×AO + 24%×RI + 18%×TD</span></div>';
board.appendChild(fbox);

// glossary — short plain-English definition of every term, assuming zero prior context
const gdef=[
  ['Criticality','importance of the touched code: core ×3, product ×1.5, docs/tests ×0.3'],
  ['Size','lines changed, log-scaled so big PRs do not dominate'],
  ['Raw score','a pillar value before it is ranked'],
  ['Rank','position among '+S.totals.engineersRanked+' engineers (#1 = top)'],
  ['Percentile','rank on a 0–100 scale (100 = highest, 50 = middle)'],
  ['Ownership pct.','share of a core system a person mainly authors, ranked'],
  ['Autonomy pct.','share of hard PRs merged with ≤1 change-request, ranked'],
  ['Reach bonus','boost for reviewing many different people'],
  ['Maintenance PR','a refactor, cleanup, chore, or deprecation PR'],
  ['Net lines removed','deletions minus additions on maintenance PRs'],
];
const gbox=document.createElement('div');gbox.className='glossary';
gbox.innerHTML='<div class="gtitle">Glossary</div><div class="glist">'+
  gdef.map(([t,d])=>'<div class="gi"><b>'+t+'</b> — '+d+'</div>').join('')+'</div>';
board.appendChild(gbox);

function fact(label,val){return '<div class="f"><span style="color:var(--muted)">'+label+'</span> <b>'+val+'</b></div>';}
function sel(i){
  document.querySelectorAll('.row').forEach(r=>r.classList.toggle('sel',+r.dataset.i===i));
  const t=S.top[i],st=t.stats,N=t.totalEngineers,P=t.pillars,C=t.contributions;
  const facts={
    CI:fact('Merged PRs authored',st.authored)+fact('Merged PRs touching core systems',st.tier3PRs)+fact('Importance-weighted output Σ(criticality×size)',st.ciWeighted.toLocaleString()),
    AO:fact('Core systems they are top contributor to',st.ownedAreas.length)+fact('Hard PRs landed with ≤1 change-request',(st.autonomyCleanPct??'–')+'% of '+st.autonomySig),
    RI:fact('Reviews given to others',st.reviewsGiven)+fact('Distinct authors unblocked',st.reviewedAuthors)+fact('Reviews on important PRs',st.reviewedCritPRs),
    TD:fact('Maintenance / refactor PRs',st.maintCount)+fact('Net lines removed',st.netRemoved.toLocaleString())
  };
  const calc={
    CI:st.ciWeighted.toLocaleString()+' raw → rank <b>#'+t.rank.CI+'</b> of '+N+' → <b>'+P.CI.toFixed(1)+' pct</b> → 29% × '+P.CI.toFixed(1)+' = <b>'+C.CI.toFixed(1)+' pts</b>',
    AO:t.subPct.OWN.toFixed(1)+' pct ownership + '+t.subPct.AUTO.toFixed(1)+' pct autonomy → avg '+P.AO.toFixed(1)+' → 29% × '+P.AO.toFixed(1)+' = <b>'+C.AO.toFixed(1)+' pts</b>',
    RI:st.riRaw.toLocaleString()+' raw → rank <b>#'+t.rank.RI+'</b> of '+N+' → <b>'+P.RI.toFixed(1)+' pct</b> → 24% × '+P.RI.toFixed(1)+' = <b>'+C.RI.toFixed(1)+' pts</b>',
    TD:st.tdRaw.toLocaleString()+' raw → rank <b>#'+t.rank.TD+'</b> of '+N+' → <b>'+P.TD.toFixed(1)+' pct</b> → 18% × '+P.TD.toFixed(1)+' = <b>'+C.TD.toFixed(1)+' pts</b>'
  };
  const pills=ORDER.map(k=>
    '<div class="pill" style="border-left-color:'+COL[k]+'">'+
      '<div class="pt"><b>'+PM[k].name+'</b><span><span class="pv" style="color:'+COL[k]+'">'+P[k].toFixed(1)+'</span> <span class="pw">/100 · '+PM[k].w+'%</span></span></div>'+
      '<div class="facts">'+facts[k]+'</div>'+
      '<div class="calc">'+calc[k]+'</div>'+
    '</div>').join('');
  const formula=ORDER.map(k=>'<span style="color:'+COL[k]+'">'+C[k].toFixed(1)+'</span>').join(' + ');
  document.getElementById('detail').innerHTML=
    '<div class="dhead">'+av(t.login,'av')+'<div><div class="login">'+t.login+'</div><a href="https://github.com/'+t.login+'" target="_blank">github.com/'+t.login+' ↗</a></div>'+
    '<div class="big"><b>'+t.score.toFixed(0)+'</b><span>IMPACT / 100</span></div></div>'+
    '<div class="formula"><b>'+t.score.toFixed(0)+'</b> = '+formula+' &nbsp;<span style="opacity:.7">(sum of weighted pillar scores below)</span></div>'+
    '<div class="pills">'+pills+'</div>';
}
document.getElementById('detail').className='card detail';
document.querySelector('.head .stat').innerHTML='Window <b>Apr 12 – Jul 11 2026</b><br><b>'+S.totals.humanAuthoredPRs.toLocaleString()+'</b> human PRs · <b>'+S.totals.botPRs.toLocaleString()+'</b> bot PRs filtered<br><b>'+S.totals.engineersRanked+'</b> engineers ranked';
document.getElementById('foot').innerHTML='<b>Model:</b> impact = weighted percentile of 4 pillars &nbsp;'+ORDER.map(k=>'<span class="leg"><span class="dot" style="background:'+COL[k]+'"></span>'+PM[k].name+' '+PM[k].w+'%</span>').join(' ')+' &nbsp;|&nbsp; <b>Criticality</b>: core ×3 (hogql/clickhouse/api/models/rust/ee) · product ×1.5 · docs&tests ×0.3, modulated by review scrutiny. Bots excluded.';
sel(0);
</script>`;
writeFileSync('dashboard.html', html);
console.log('dashboard.html written (' + (html.length/1024).toFixed(0) + ' KB)');
