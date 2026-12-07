/* Carnet d'entraînement — logique de l'app */
{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const dstr=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>dstr(new Date());
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const r2=x=>Math.round(x*100)/100;
const num=v=>+String(v??'').replace(',','.')||0;
const fmtT=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const parseT=v=>{v=String(v||'').trim().replace(',','.');if(!v)return null;if(v.includes(':')){const[a,b]=v.split(':');return (+a||0)*60+(+b||0)}return Math.round(+v*60)};
const fmtD=d=>new Date(d+'T12:00').toLocaleDateString('fr-CH',{weekday:'short',day:'numeric',month:'short'});
const fmtDs=d=>new Date(d+'T12:00').toLocaleDateString('fr-CH',{day:'numeric',month:'short'});
const kg=x=>(Math.round((+x||0)*100)/100).toString().replace('.',',');
const isMuscu=s=>s.type==='muscu',isCardio=s=>s.type==='course'||s.type==='nage';
const APP_V=7;
const SB_URL='https://npknnrdiftonuvhswvcz.supabase.co',SB_KEY='sb_publishable_yUfE-yz8BdhrnhdbB-zpnQ_tgx8b6rr';

/* ---------- État ---------- */
let allRecs=false,db=null,P={},S=[],pid=LS.get('pid')||'p1',tab=LS.get('tab')||'seance',seg='muscu',act=null,tmr=null,tick=null,pending=false,progEx=null,metric='e1',cmp=false,gT='pompes',mealDay=today(),mealSlot='midi',online=navigator.onLine,authed=!!LS.get('authed'),loginEmail=LS.get('loginEmail')||'',status='';
const CH={};
const prof=()=>P[pid];
const actKey=()=>'act_'+pid;
const loadAct=()=>{act=LS.get(actKey())};
const saveAct=()=>LS.set(actKey(),act);

/* ---------- Stockage : cache local + file d'attente hors-ligne ---------- */
let outbox=LS.get('outbox')||[],flushing=false;
const persist=()=>LS.set('cache',{P,S});
function queue(op){
  if(op.op==='upP')outbox=outbox.filter(o=>!(o.op==='upP'&&o.id===op.id));
  if(op.op==='upS'||op.op==='delS')outbox=outbox.filter(o=>!((o.op==='upS'&&o.row.id===op.id)||(o.op==='delS'&&o.id===op.id)));
  outbox.push(op);LS.set('outbox',outbox);persist();flush();
}
async function flush(){
  if(!db||flushing||!outbox.length||!navigator.onLine)return;flushing=true;
  try{
    while(outbox.length){const o=outbox[0];let r;
      if(o.op==='upP')r=await db.from('profiles').upsert({id:o.id,data:o.data,updated_at:new Date().toISOString()});
      else if(o.op==='upS')r=await db.from('sessions').upsert(o.row);
      else if(o.op==='delS')r=await db.from('sessions').delete().eq('id',o.id);
      if(r.error)throw r.error;
      outbox.shift();LS.set('outbox',outbox)}
    status='';
  }catch(e){console.warn('sync',e);status='pending'}
  flushing=false;renderChrome();
}
const deb={};
function saveProfile(p){P[p.id]=p;persist();clearTimeout(deb[p.id]);deb[p.id]=setTimeout(()=>queue({op:'upP',id:p.id,data:JSON.parse(JSON.stringify(P[p.id]))}),400)}
function addSession(s){S=[s,...S.filter(x=>x.id!==s.id)].sort((a,b)=>b.ts-a.ts);queue({op:'upS',id:s.id,row:{id:s.id,pid:s.pid,ts:s.ts,data:s}})}
function delSession(id){S=S.filter(x=>x.id!==id);queue({op:'delS',id})}
function newProfile(id,name){return {id,name,sex:'H',age:null,h:null,kg:null,level:'intermediaire',goal:'masse',days:3,program:null,rest:{},weights:[],setup:{}}}
function applyOutbox(){for(const o of outbox){if(o.op==='upP')P[o.id]=o.data;if(o.op==='upS')S=[o.row.data,...S.filter(x=>x.id!==o.id)];if(o.op==='delS')S=S.filter(x=>x.id!==o.id)}S.sort((a,b)=>b.ts-a.ts)}

/* ---------- Programme et charges ---------- */
function genProgram(p){const d=+p.days>=3?3:2;return {days:TPL[d].map(day=>({name:day.name,items:day.items.map(([ex,sets,rmin,rmax])=>{
  let s=sets,a=rmin,b=rmax;if(p.level==='debutant')s=Math.min(s,3);
  if(EX[ex].k!=='temps'&&ex!=='boxjump'){if(p.goal==='force'&&EX[ex].k==='barre'){a=4;b=6}if(p.goal==='endurance'||p.goal==='seche'){a=Math.max(a,10);b=Math.max(b,15)}}
  return {ex,sets:s,rmin:a,rmax:b}})}))}}
const sharing=p=>p.shareProg!==false&&!!(P.shared&&P.shared.program);
const prog=p=>sharing(p)?P.shared.program:(p.program||genProgram(p));
const effSets=(p,n)=>p.level==='debutant'?Math.min(n,3):n;
function nextDay(p){const pr=prog(p);const last=S.find(s=>s.pid===p.id&&isMuscu(s)&&pr.days.some(d=>d.name===s.name));if(!last)return 0;const i=pr.days.findIndex(d=>d.name===last.name);return (i+1)%pr.days.length}
const BAR=20,PL=[25,20,15,10,5,2.5,1.25,0.75];
function plates(w){const side=(w-BAR)/2;if(side<=0)return {list:[],got:BAR};const U=Math.round(side*4),v=PL.map(p=>Math.round(p*4)),dp=Array(U+1).fill(Infinity),pk=Array(U+1).fill(-1);dp[0]=0;
  for(let x=1;x<=U;x++)for(let i=0;i<v.length;i++)if(v[i]<=x&&dp[x-v[i]]+1<dp[x]){dp[x]=dp[x-v[i]]+1;pk[x]=i}
  let x=U;while(x>0&&dp[x]===Infinity)x--;const got=BAR+2*x/4,list=[];while(x>0){list.push(PL[pk[x]]);x-=v[pk[x]]}return {list,got}}
function step(ex,w){const k=EX[ex].k;if(k==='halt')return w<10?1:2.5;if(k==='barre'||k==='mach')return LOWER.has(ex)?5:2.5;if(k==='pdc')return 2.5;return 5}
const work=sets=>sets.filter(x=>!x.wu);
function hist(p,ex,n){const out=[];for(const s of S){if(s.pid!==p.id||!isMuscu(s))continue;const it=(s.items||[]).find(i=>i.ex===ex);if(it&&it.sets&&work(it.sets).length){out.push({s,it});if(out.length>=n)break}}return out}
function sugg(p,item){
  const e=EX[item.ex],H=hist(p,item.ex,2);
  if(!H.length)return {w:e.k==='pdc'?0:null,r:item.rmin,cls:'',msg:e.k==='temps'?'Première fois : tiens '+item.rmin+' s, propre.':'Première fois : prends une charge où il te reste 2-3 rép. en réserve.'};
  const L=H[0],sets=work(L.it.sets),w=Math.max(...sets.map(x=>+x.w||0)),top=sets.filter(x=>(+x.w||0)===w),maxr=Math.max(...top.map(x=>+x.r||0));
  const allTop=top.length>=Math.min(2,item.sets)&&top.every(x=>+x.r>=item.rmax);
  const pain=L.it.disc==='douleur'?' ⚠ Douleur signalée la dernière fois : reste prudent.':'';
  if(e.k==='temps')return allTop?{w:0,r:maxr+5,cls:'up',msg:'Objectif atteint → +5 s par série.'+pain}:{w:0,r:maxr,cls:'',msg:'Même durée, vise le haut de la fourchette.'+pain};
  if(e.k==='pdc'){if(allTop)return {w:w>0?w+2.5:w,r:w>0?item.rmin:maxr+1,cls:'up',msg:(w>0?'Haut de fourchette atteint → +2,5 kg de lest.':'Haut de fourchette atteint → ajoute du lest ou vise +1 rép.')+pain};return {w,r:Math.min(item.rmax,maxr),cls:'',msg:'Même charge, vise +1 rép. sur une série.'+pain}}
  if(allTop){let nw=w+step(item.ex,w);if(e.k==='barre')nw=plates(nw).got;nw=r2(nw);return {w:nw,r:item.rmin,cls:'up',msg:`Haut de fourchette atteint → +${kg(nw-w)} kg.`+pain}}
  const avg=top.reduce((a,x)=>a+(+x.r||0),0)/top.length;
  if(avg<item.rmin&&H[1]){const s2=work(H[1].it.sets),w2=Math.max(...s2.map(x=>+x.w||0)),t2=s2.filter(x=>(+x.w||0)===w2),avg2=t2.reduce((a,x)=>a+(+x.r||0),0)/t2.length;if(avg2<item.rmin&&w2>=w){let nw=w*0.9;nw=e.k==='barre'?plates(Math.floor(nw/2.5)*2.5).got:Math.round(nw/2.5)*2.5;return {w:r2(nw),r:item.rmax,cls:'warn',msg:'Deux séances sous la fourchette → décharge à −10 %, puis on remonte.'+pain}}}
  return {w,r:Math.min(item.rmax,maxr+1),cls:pain?'warn':'',msg:'Même charge, vise +1 rép. sur au moins une série.'+pain};
}
const e1=(w,r)=>w*(1+Math.min(r,15)/30);
const restFor=(p,ex)=>Math.max(30,(EX[ex]?.rest||90)+((p.rest||{})[ex]||0));
const EFN={x:'Facile',e:'Presque échec',E:'Échec',f:'Forme dégradée'};
const fmtSet=x=>`${x.wu?'<span class="mut">':''}${kg(x.w)}×${x.r}${x.e&&x.e!=='x'?`<sup>${esc(x.e)}</sup>`:''}${(x.d||[]).map(d=>` → ${kg(d.w)}×${d.r}`).join('')}${x.wu?'</span>':''}`;
const fmtSets=sets=>sets.map(fmtSet).join(' · ');
const volOf=items=>Math.round(items.reduce((a,it)=>a+(EX[it.ex]?.k==='temps'?0:work(it.sets).reduce((b,s)=>b+s.w*s.r+(s.d||[]).reduce((c,d)=>c+d.w*d.r,0),0)),0));

/* ---------- Petits composants ---------- */
function toast(m){const t=$('#toast');t.innerHTML='<div class="toast"></div>';t.firstChild.textContent=m;clearTimeout(toast.t);toast.t=setTimeout(()=>t.innerHTML='',2600)}
function sheet(html){$('#sheetIn').innerHTML=html;$('#sheet').classList.add('open');$('#sheetIn').scrollTop=0}
function closeSheet(){$('#sheet').classList.remove('open')}
const IC={seance:'<path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',progres:'<path d="M4 19h16M6 15l4-4 3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',repas:'<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1-3 4-3 7h3v11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',activite:'<circle cx="8" cy="9" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="10" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 19c0-3 2.5-5 5-5s5 2 5 5M14 19c0-2 1.5-4 3-4s4 1.5 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',profil:'<circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 20c1-4 4.5-6 8-6s7 2 8 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'};
const TABS=[['seance','Séance'],['progres','Progrès'],['repas','Repas'],['activite','Activité'],['profil','Profil']];
function renderChrome(){
  $('#who').innerHTML=authed?['p1','p2'].filter(id=>P[id]).map(id=>`<button data-a="who" data-id="${id}" class="${id===pid?'on':''}">${esc(P[id].name)}</button>`).join(''):'';
  $('#nav').innerHTML=authed?TABS.map(([id,n])=>`<button data-a="tab" data-id="${id}" class="${tab===id?'on':''}"><svg viewBox="0 0 24 24">${IC[id]}</svg>${n}</button>`).join(''):'';
  $('#ban').innerHTML=!authed?'':!online?'<div class="banner">Hors ligne : tout est enregistré sur le téléphone et sera synchronisé au retour du réseau.</div>':outbox.length&&status==='pending'?`<div class="banner">${outbox.length} modification(s) en attente de synchronisation…</div>`:'';
}
function render(anim){
  if(!authed)return;
  if(document.activeElement&&document.activeElement.matches('#view input,#view select,#view textarea')){pending=true;return}
  pending=false;renderChrome();const p=prof();
  if(!p){$('#view').innerHTML='<div class="card"><p class="mut">Chargement…</p></div>';return}
  const v=$('#view');v.classList.toggle('fade',!!anim);
  v.innerHTML=({seance:vSeance,progres:vProgres,repas:vRepas,activite:vAct,profil:vProfil}[tab]||vSeance)(p);
  drawCharts();renderTimer();
}

/* ---------- Muscles et fiches d'exercice ---------- */
function bodyMap(ex){const [pr,se]=(MUS[ex]||['','']).map(s=>s.split(' ').filter(Boolean)),col=k=>pr.includes(k)?'var(--red)':se.includes(k)?'var(--sec)':'var(--nb)';
  const half=L=>L.map(([k,t])=>t.replace('/>',` fill="${col(k)}"/>`)).join(''),fig=(L,x,lab)=>`<g transform="translate(${x} 0)"><g fill="var(--nb)">${NEU}</g>${half(L)}<g transform="matrix(-1 0 0 1 100 0)">${half(L)}</g><text x="50" y="205" text-anchor="middle" font-size="11" fill="var(--mut)">${lab}</text></g>`;
  return `<div class="body"><svg viewBox="0 0 210 210" role="img" aria-label="Muscles sollicités">${fig(FR,0,'Avant')}${fig(BK,110,'Arrière')}</svg>
  <div class="leg"><p class="sm mut" style="margin:0 0 4px">Muscles travaillés</p>${pr.map(k=>`<span><i style="background:var(--red)"></i><b>${MN[k]}</b></span>`).join('')}${se.map(k=>`<span><i style="background:var(--sec)"></i>${MN[k]}</span>`).join('')}<p class="sm mut" style="margin:6px 0 0">Rouge : principal · rose : secondaire</p></div></div>`}
function exInfo(ex){const e=EX[ex];return `<p class="mut">${esc(e.m)}</p><h2>${esc(e.n)}</h2>
  <div class="pics"><figure><img src="${SRC(ex,0)}" alt="${esc(e.n)}, départ"><figcaption>${(CAP[ex]||['Départ'])[0]}</figcaption></figure><figure><img src="${SRC(ex,1)}" alt="${esc(e.n)}, arrivée"><figcaption>${(CAP[ex]||[0,'Arrivée'])[1]}</figcaption></figure></div>
  ${bodyMap(ex)}<h3 style="margin-top:12px">Points clés</h3><ul class="list">${e.cues.map(c=>`<li>• ${esc(c)}</li>`).join('')}</ul>`}
function varGrid(ex,attrs){const alts=EX[ex].alt;if(!alts.length)return '';return `<h3 style="margin-top:16px">Changer pour une variante</h3><div class="vars">${alts.map(a=>`<button data-a="var" data-ex="${a}" ${attrs}><img src="${SRC(a,0)}" alt="" loading="lazy">${esc(EX[a].n)}</button>`).join('')}</div>`}
function exPicker(attrs){const L=Object.values(EX).sort((a,b)=>a.m.localeCompare(b.m)||a.n.localeCompare(b.n));
  sheet(`<h2>Ajouter un exercice</h2><input id="exQ" placeholder="Rechercher (ex. curl, squat, poulie…)" style="margin:10px 0" autocomplete="off"><div class="res" id="exRes">${exList(L,attrs)}</div><button class="btn ghost big" data-a="close" style="margin-top:10px">Fermer</button>`);
  $('#exQ').oninput=ev=>{const q=ev.target.value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');$('#exRes').innerHTML=exList(L.filter(e=>(e.n+' '+e.m).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').includes(q)),attrs)}}
const exList=(L,attrs)=>L.slice(0,80).map(e=>`<button data-a="pickEx" data-ex="${e.id}" ${attrs}><b>${esc(e.n)}</b> <span class="mut">· ${esc(e.m)}</span></button>`).join('')||'<p class="mut">Aucun exercice trouvé.</p>';

/* ---------- Vue Séance ---------- */
function vSeance(p){
  if(act&&act.pid===p.id)return vActive(p);
  const pr=prog(p),rec=nextDay(p),ni=Math.min(seance.day??rec,pr.days.length-1),day=pr.days[ni];
  const wk=S.filter(s=>s.pid===p.id&&s.ts>=wk0(Date.now()));
  const lastOf=id=>S.find(s=>s.pid===id&&isMuscu(s)),mine=lastOf(p.id),oid=['p1','p2'].find(x=>x!==p.id),theirs=P[oid]?lastOf(oid):null;
  const todayDone=mine&&mine.date===today(),yest=new Date();yest.setDate(yest.getDate()-1);const yDone=mine&&mine.date===dstr(yest);
  return `<div class="card"><p class="mut">${ni===rec?'★ Recommandée pour toi':'Séance choisie · recommandée : '+esc(pr.days[rec].name)}</p><h2 style="font-size:32px">${esc(day.name)}</h2>
  ${todayDone?'<p class="sugg up" style="margin:8px 0 0">Tu t’es déjà entraîné aujourd’hui : repos conseillé, ou cardio léger.</p>':yDone&&mine.name===day.name?'<p class="sugg" style="margin:8px 0 0">Tu as fait cette séance hier : les mêmes muscles récupèrent mieux avec 48 h de repos.</p>':''}
  <div class="row" style="margin:10px 0 4px">${pr.days.map((d,i)=>`<button class="chip ${i===ni?'on':''}" data-a="pickday" data-i="${i}">${i===rec?'★ ':''}${esc(d.name)}</button>`).join('')}</div>
  <p class="mut sm" style="margin:4px 0 0">${mine?`Ta dernière : ${esc(mine.name)} (${fmtD(mine.date)})`:'Pas encore de séance'}${theirs?` · ${esc(P[oid].name)} : ${esc(theirs.name)} (${fmtD(theirs.date)})`:''}</p>
  <ul class="list">${day.items.map((it,ii)=>{const e=EX[it.ex],s=sugg(p,it);return `<li><button class="li-btn" data-a="info" data-d="${ni}" data-i="${ii}"><img class="thumb" src="${SRC(it.ex,0)}" alt="" loading="lazy"><span class="sp"><b>${esc(e.n)}</b><br><span class="mut">${effSets(p,it.sets)} × ${it.rmin}${it.rmax!==it.rmin?'–'+it.rmax:''}${e.k==='temps'?' s':''}</span></span><span class="tag ${s.cls==='up'?'ok':''}">${s.w!=null&&e.k!=='temps'?(e.k==='pdc'?(s.w?'+'+kg(s.w)+' kg':'PDC'):kg(s.w)+' kg'):'—'}</span></button></li>`}).join('')}</ul>
  <button class="btn pri big" data-a="start" data-i="${ni}" style="margin-top:12px">Commencer ${esc(day.name)}</button>
  <button class="btn ghost big" data-a="startFree" style="margin-top:8px">Séance libre</button></div>
  <div class="grid3"><button class="btn" data-a="cardio" data-t="course">+ Course</button><button class="btn" data-a="cardio" data-t="nage">+ Nage</button><button class="btn" data-a="test">+ Test</button></div>
  <div class="card" style="margin-top:12px"><h3>Cette semaine</h3><p class="mut" style="margin:4px 0 0">${wk.length?`${wk.filter(isMuscu).length} muscu · ${kg(wk.filter(s=>s.type==='course').reduce((a,s)=>a+(+s.dist||0),0))} km de course · ${wk.filter(s=>s.type==='nage').reduce((a,s)=>a+(+s.dist||0),0)} m de nage`:'Rien encore cette semaine. La première séance est la plus dure à lancer.'}</p></div>`;
}
const seance={day:null};
function mkItem(p,it){const s=sugg(p,it),last=hist(p,it.ex,1)[0],lw=last?work(last.it.sets):[];
  return {ex:it.ex,sets:it.sets,rmin:it.rmin,rmax:it.rmax,msg:s.msg,cls:s.cls,disc:null,rows:Array.from({length:it.sets},(_,j)=>{const ls=lw[j]||lw[lw.length-1];
    return {w:s.w??'',r:s.cls==='up'?s.r:(ls?+ls.r:s.r),done:false,e:'x',d:ls&&ls.d?ls.d.map(d=>({...d})):[]}})}}
function startSession(i){const p=prof(),day=prog(p).days[i];
  act={pid:p.id,day:i,name:day.name,start:Date.now(),open:0,items:day.items.map(it=>mkItem(p,{...it,sets:effSets(p,it.sets)}))};seance.day=null;saveAct();render(true);window.scrollTo(0,0)}
function vActive(p){
  const done=act.items.reduce((a,it)=>a+it.rows.filter(r=>r.done).length,0),tot=act.items.reduce((a,it)=>a+it.rows.length,0);
  return `<div class="sbar"><div class="sp"><b style="font-size:18px">${esc(act.name)}</b><div class="prog"><i style="width:${tot?100*done/tot:0}%"></i></div><span class="mut sm">${done}/${tot} séries</span></div><span class="num" id="chrono">${fmtT((Date.now()-act.start)/1000)}</span><button class="btn pri" data-a="finish" style="min-height:44px">Terminer</button></div>`+
  act.items.map((it,i)=>vItem(p,it,i)).join('')+
  `<div class="grid2" style="margin-bottom:12px"><button class="btn" data-a="addEx">+ Exercice</button><button class="btn ghost" data-a="cancel">Annuler la séance</button></div>`;
}
function vItem(p,it,i){const e=EX[it.ex],u=KU[e.k],open=act.open===i,nd=it.rows.filter(r=>r.done).length,allDone=nd===it.rows.length&&nd>0;
  const head=`<button class="hd" data-a="open" data-i="${i}"><span class="ck0">${allDone?'✓':''}</span><img class="thumb" src="${SRC(it.ex,0)}" alt=""><span class="sp"><h3>${esc(e.n)}</h3><span class="st">${nd}/${it.rows.length} séries · ${it.rmin}${it.rmax!==it.rmin?'–'+it.rmax:''}${e.k==='temps'?' s':' rép.'}</span></span></button>`;
  if(!open)return `<div class="card ex ${allDone?'done':''}">${head}</div>`;
  const last=hist(p,it.ex,1)[0],setup=(p.setup||{})[it.ex];
  return `<div class="card ex">${head}<div class="bd">
   <div class="row" style="margin-bottom:6px"><span class="sp mut sm">${esc(e.m)} · repos ${fmtT(restFor(p,it.ex))}</span><button class="ib" data-a="tech" data-i="${i}" aria-label="Technique et variantes">?</button><button class="ib" data-a="disc" data-i="${i}" aria-label="Gêne ou douleur" style="color:var(--red)">!</button></div>
   <div class="setup">⚙ <button data-a="setup" data-i="${i}">${setup?esc(setup):'Ajouter un réglage machine'}</button></div>
   ${last?`<div class="last">Dernière fois (${fmtDs(last.s.date)}) : <b>${fmtSets(last.it.sets)}</b></div>`:''}
   <div class="sugg ${it.cls}">${esc(it.msg)}${it.disc?` <b>· ${it.disc==='douleur'?'Douleur':'Gêne'} signalée</b>`:''}</div>
   ${it.rows.map((r,j)=>`<div class="set ${r.done?'done':''}"><button class="n" data-a="effRow" data-i="${i}" data-j="${j}" aria-label="Effort et dégressive">${j+1}${r.done&&r.e!=='x'?`<small>${esc(r.e)}</small>`:''}</button>
     ${e.k==='temps'?'<span></span>':`<div class="stp"><button data-a="w-" data-i="${i}" data-j="${j}" aria-label="moins">−</button><input inputmode="decimal" data-f="w" data-i="${i}" data-j="${j}" value="${esc(r.w)}" placeholder="–" aria-label="Charge"><small>${u}</small><button data-a="w+" data-i="${i}" data-j="${j}" aria-label="plus">+</button></div>`}
     <div class="stp"><button data-a="r-" data-i="${i}" data-j="${j}" aria-label="moins">−</button><input inputmode="numeric" data-f="r" data-i="${i}" data-j="${j}" value="${esc(r.r)}" aria-label="Répétitions"><small>${e.k==='temps'?'s':'rép'}</small><button data-a="r+" data-i="${i}" data-j="${j}" aria-label="plus">+</button></div>
     <button class="ck" data-a="done" data-i="${i}" data-j="${j}" aria-label="Série faite">✓</button></div>
     ${r.d.map((d,k)=>`<div class="drop"><span>↳</span><div class="stp"><button data-a="dw-" data-i="${i}" data-j="${j}" data-k="${k}">−</button><input inputmode="decimal" data-f="dw" data-i="${i}" data-j="${j}" data-k="${k}" value="${esc(d.w)}"><small>kg</small><button data-a="dw+" data-i="${i}" data-j="${j}" data-k="${k}">+</button></div><div class="stp"><button data-a="dr-" data-i="${i}" data-j="${j}" data-k="${k}">−</button><input inputmode="numeric" data-f="dr" data-i="${i}" data-j="${j}" data-k="${k}" value="${esc(d.r)}"><small>rép</small><button data-a="dr+" data-i="${i}" data-j="${j}" data-k="${k}">+</button></div><button class="ck" data-a="dDel" data-i="${i}" data-j="${j}" data-k="${k}" aria-label="Retirer la dégressive" style="font-size:16px">✕</button></div>`).join('')}
     ${act.eff===i+'-'+j?`<div class="eff">${Object.entries(EFN).map(([k,n])=>`<button class="chip ${r.e===k?'on '+k:''}" data-a="eff" data-i="${i}" data-j="${j}" data-v="${k}">${n}</button>`).join('')}<button class="chip" data-a="dAdd" data-i="${i}" data-j="${j}">+ Dégressive</button></div>`:''}`).join('')}
   <div class="row" style="margin-top:8px"><button class="chip" data-a="addset" data-i="${i}">+ Série</button>${it.rows.length>1?`<button class="chip" data-a="delset" data-i="${i}">− Série</button>`:''}<span class="sp"></span>${i<act.items.length-1?`<button class="chip on" data-a="next" data-i="${i}">Suivant →</button>`:''}</div>
   <p class="mut sm" style="margin:8px 0 0">Touche le numéro d’une série pour noter l’effort ou ajouter une dégressive.</p></div></div>`}
function startRest(ex){const p=prof(),t=restFor(p,ex);tmr={ex,end:Date.now()+t*1000,total:t,fb:false};clearInterval(tick);tick=setInterval(renderTimer,500);renderTimer();try{if(!window.AC)window.AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}
function beep(){try{const a=window.AC,o=a.createOscillator(),g=a.createGain();o.frequency.value=880;o.connect(g);g.connect(a.destination);g.gain.setValueAtTime(.2,a.currentTime);o.start();o.stop(a.currentTime+.35)}catch(e){}try{navigator.vibrate&&navigator.vibrate(300)}catch(e){}}
function renderTimer(){const el=$('#timer'),c=$('#chrono');if(c&&act)c.textContent=fmtT((Date.now()-act.start)/1000);
  if(!tmr||tab!=='seance'||!act){if(el.dataset.mode){el.innerHTML='';el.dataset.mode=''}return}
  const left=(tmr.end-Date.now())/1000;
  if(left<=0&&!tmr.fb){tmr.fb=true;clearInterval(tick);beep()}
  const mode=(tmr.fb?'fb':'run')+tmr.ex;
  if(el.dataset.mode!==mode){el.dataset.mode=mode;
    el.innerHTML=tmr.fb?`<div class="timer"><span class="sp" style="font-size:14px">Repos ${esc(EX[tmr.ex].n)} ?</span><button data-a="rfb" data-v="15">Trop court</button><button data-a="rfb" data-v="0">OK</button><button data-a="rfb" data-v="-15">Trop long</button></div>`
    :`<div class="timer"><span class="bar"></span><span class="num"></span><span class="sp" style="opacity:.7;font-size:14px">repos</span><button data-a="radd" data-v="-15">−15</button><button data-a="radd" data-v="15">+15</button><button data-a="rskip">Passer</button></div>`}
  if(!tmr.fb){el.querySelector('.num').textContent=fmtT(left);el.querySelector('.bar').style.width=Math.max(0,100*left/tmr.total)+'%'}}
setInterval(()=>{const c=$('#chrono');if(c&&act)c.textContent=fmtT((Date.now()-act.start)/1000)},1000);
function finish(){const p=prof(),items=act.items.map(it=>({ex:it.ex,disc:it.disc,sets:it.rows.filter(r=>r.done).map(r=>{const o={w:num(r.w),r:+r.r||0,e:r.e||'x'};const d=r.d.filter(x=>num(x.w)>0&&+x.r>0).map(x=>({w:num(x.w),r:+x.r}));if(d.length)o.d=d;return o})})).filter(it=>it.sets.length);
  if(!items.length){sheet(`<h2>Aucune série cochée</h2><p class="mut">Coche au moins une série (✓) ou annule la séance.</p><button class="btn big" data-a="close">OK</button>`);return}
  const prs=[];for(const it of items){if(EX[it.ex].k==='temps')continue;const prev=hist(p,it.ex,200).flatMap(h=>work(h.it.sets));const best=Math.max(0,...prev.map(s=>e1(s.w,s.r)));const top=it.sets.reduce((a,s)=>e1(s.w,s.r)>e1(a.w,a.r)?s:a,it.sets[0]);if(prev.length&&e1(top.w,top.r)>best+0.01&&top.w>0)prs.push({ex:it.ex,w:top.w,r:top.r})}
  const s={id:nid(),pid:p.id,ts:Date.now(),date:today(),type:'muscu',name:act.name,dur:Math.round((Date.now()-act.start)/6e4),items,vol:volOf(items),prs};
  addSession(s);act=null;LS.set(actKey(),null);tmr=null;clearInterval(tick);render(true);
  sheet(`<h2>Séance enregistrée</h2><p class="mut">${s.dur} min · ${items.reduce((a,it)=>a+it.sets.length,0)} séries · ${s.vol.toLocaleString('fr-CH')} kg soulevés</p>${prs.length?`<h3 style="margin-top:12px">Records 🏆</h3><ul class="list">${prs.map(x=>`<li><span class="sp">${esc(EX[x.ex].n)}</span><b>${kg(x.w)} kg × ${x.r}</b></li>`).join('')}</ul>`:''}<button class="btn pri big" data-a="close" style="margin-top:14px">Bien joué</button>`);
}

/* ---------- Feuilles ---------- */
function techSheet(i){const it=act.items[i],e=EX[it.ex],w=num(it.rows.find(r=>!r.done)?.w??it.rows[0].w);let extra='';
  if(e.k==='barre'&&w>BAR){const pl=plates(w);extra+=`<h3 style="margin-top:14px">Disques par côté pour ${kg(w)} kg</h3><p>${pl.list.length?pl.list.map(kg).join(' + ')+' kg':'Barre seule'}${Math.abs(pl.got-w)>.01?` <span class="mut">(≈ ${kg(pl.got)} kg possible)</span>`:''}</p>`}
  if(e.k==='barre'&&w>=40){const ws=[[0,10],[.5,8],[.7,4],[.85,2]].map(([f,r])=>[f?plates(Math.max(BAR,Math.round(w*f/2.5)*2.5)).got:BAR,r]);extra+=`<h3 style="margin-top:14px">Échauffement</h3><ul class="list">${ws.map(([x,r])=>`<li><span class="sp">${kg(x)} kg</span>× ${r}</li>`).join('')}</ul>`}
  sheet(exInfo(it.ex)+extra+varGrid(it.ex,`data-ctx="act" data-i="${i}"`)+`<label class="row" style="margin-top:10px;font-size:15px"><input type="checkbox" id="varProg" style="width:22px;min-height:22px"> Remplacer aussi dans mon programme</label><button class="btn big" data-a="close" style="margin-top:10px">Fermer</button>`)}
function infoSheet(d,ii){const it=prog(prof()).days[d].items[ii];sheet(exInfo(it.ex)+varGrid(it.ex,`data-ctx="prog" data-d="${d}" data-i="${ii}"`)+`<p class="mut sm" style="margin-top:6px">La variante remplace l’exercice dans ton programme.</p><button class="btn big" data-a="close" style="margin-top:12px">Fermer</button>`)}
function discSheet(i){const it=act.items[i],e=EX[it.ex];
  sheet(`<h2>${esc(e.n)} : ça coince ?</h2>
  <button class="btn big" data-a="gene" data-i="${i}" style="margin-top:12px">Gêne légère : je continue en allégeant</button>
  <p class="mut sm">Charge −10 % sur les séries restantes, tempo plus lent, amplitude confortable.</p>
  <h3 style="margin-top:14px">Douleur : remplacer par</h3><div class="row" style="margin-top:6px">${e.alt.map(a=>`<button class="chip" data-a="swap" data-i="${i}" data-ex="${a}">${esc(EX[a].n)}</button>`).join('')||'<span class="mut">Pas de variante : arrête cet exercice pour aujourd’hui.</span>'}</div>
  <label class="row" style="margin-top:10px;font-size:15px"><input type="checkbox" id="swapProg" style="width:22px;min-height:22px"> Remplacer aussi dans mon programme</label>
  <p class="sugg warn" style="margin-top:12px">Une douleur nette, qui revient ou dure plus de quelques jours : arrête l’exercice et consulte un physio ou un médecin. L’app ne pose pas de diagnostic.</p>
  <button class="btn ghost big" data-a="close">Annuler</button>`)}
function setupSheet(i){const it=act.items[i],p=prof();sheet(`<h2>Réglage machine</h2><p class="mut">${esc(EX[it.ex].n)} : hauteur, inclinaison, poulie, prise… Il s’affichera à chaque séance.</p><input id="setupIn" value="${esc((p.setup||{})[it.ex]||'')}" placeholder="ex. h5, banc i70, poulie noire" style="margin:10px 0"><button class="btn pri big" data-a="setupSave" data-ex="${it.ex}">Enregistrer</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`);setTimeout(()=>$('#setupIn')?.focus(),250)}
function cardioSheet(t){sheet(`<h2>${t==='course'?'Course':'Nage'}</h2><div class="grid2" style="margin-top:10px">
  <label><span class="lbl">Distance (${t==='course'?'km':'m'})</span><input id="cDist" inputmode="decimal"></label>
  <label><span class="lbl">Durée (mm:ss ou min)</span><input id="cDur" placeholder="45:00"></label>
  <label><span class="lbl">Ressenti 1-10</span><input id="cRpe" inputmode="numeric" placeholder="6"></label>
  <label><span class="lbl">Date</span><input id="cDate" type="date" value="${today()}"></label></div>
  <label style="display:block;margin-top:8px"><span class="lbl">Note</span><input id="cNote" placeholder="fractionné, sortie longue, crawl…"></label>
  <button class="btn pri big" data-a="saveCardio" data-t="${t}" style="margin-top:12px">Enregistrer</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`)}
function testSheet(){sheet(`<h2>Test grenadier</h2><p class="mut">Remplis seulement ce que tu as testé aujourd’hui.</p>${TESTS.map(t=>`<label style="display:block;margin-top:8px"><span class="lbl">${esc(t.n)}${t.time?' (mm:ss)':''}</span><input id="t_${t.id}" ${t.time?'placeholder="4:40"':'inputmode="numeric"'}></label>`).join('')}
  <button class="btn pri big" data-a="saveTest" style="margin-top:12px">Enregistrer</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`)}
function sessionSheet(id){const s=S.find(x=>x.id===id);if(!s)return;const who=P[s.pid]?.name||'?',mine=s.pid===pid;
  let body='';
  if(isMuscu(s))body=(s.items||[]).map((it,i)=>`<h3 style="margin-top:14px">${esc(EX[it.ex]?.n||it.ex)}</h3>${it.note?`<p class="mut sm" style="margin:2px 0">${esc(it.note)}</p>`:''}${it.sets.map((x,j)=>mine?`<div class="row" style="margin-top:6px;flex-wrap:nowrap"><span class="mut" style="width:22px">${j+1}</span><input data-ed="w" data-i="${i}" data-j="${j}" inputmode="decimal" value="${esc(x.w)}" style="flex:1"><span class="mut">kg ×</span><input data-ed="r" data-i="${i}" data-j="${j}" inputmode="numeric" value="${esc(x.r)}" style="flex:1"><span class="tag" style="min-width:34px;text-align:center">${x.wu?'é':esc(x.e&&x.e!=='x'?x.e:'·')}</span><button class="chip" data-a="edDel" data-id="${esc(id)}" data-i="${i}" data-j="${j}" aria-label="Supprimer la série">✕</button></div>${(x.d||[]).length?`<p class="mut sm" style="margin:2px 0 0 30px">Dégressive : ${x.d.map(d=>kg(d.w)+'×'+d.r).join(' → ')}</p>`:''}`:`<p style="margin:4px 0">${j+1}. ${fmtSet(x)}</p>`).join('')}`).join('')||'<p class="mut">Séance sans détail.</p>';
  else if(isCardio(s))body=`<p>${s.type==='course'?kg(s.dist)+' km':s.dist+' m'}${s.dur?' en '+fmtT(s.dur):''}${s.rpe?' · ressenti '+s.rpe+'/10':''}</p>`;
  else if(s.type==='test')body=Object.entries(s.res||{}).map(([k,v])=>{const t=TESTS.find(x=>x.id===k);return t?`<p>${esc(t.n)} : <b>${t.time?fmtT(v):v}</b></p>`:''}).join('');
  sheet(`<p class="mut">${esc(who)} · ${fmtD(s.date)}${s.dur&&isMuscu(s)?' · '+s.dur+' min':''}</p><h2>${esc(s.name||({course:'Course',nage:'Nage',test:'Test grenadier'}[s.type]||'Séance'))}</h2>${s.note?`<p class="mut sm">${esc(s.note)}</p>`:''}${body}
  ${mine&&isMuscu(s)?`<button class="btn pri big" data-a="edSave" data-id="${esc(id)}" style="margin-top:14px">Enregistrer les corrections</button>`:''}
  ${mine?`<button class="btn ghost big" data-a="delS" data-id="${esc(id)}" style="margin-top:8px">Supprimer cette entrée</button>`:''}<button class="btn ghost big" data-a="close" style="margin-top:8px">Fermer</button>`)}

/* ---------- Vue Progrès ---------- */
const COL=['var(--red)','var(--ink)'];
const wk0=t=>{const d=new Date(t);d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d.getTime()};
const fmtW=t=>new Date(t).toLocaleDateString('fr-CH',{day:'numeric',month:'short'});
function exSeries(id,ex,m){return S.filter(s=>s.pid===id&&isMuscu(s)).map(s=>{const it=(s.items||[]).find(i=>i.ex===ex);const ws=it?work(it.sets):[];if(!ws.length)return null;
  const v=m==='e1'?Math.max(...ws.map(x=>e1(x.w,x.r))):m==='w'?Math.max(...ws.map(x=>x.w)):ws.reduce((a,x)=>a+x.w*x.r+(x.d||[]).reduce((b,d)=>b+d.w*d.r,0),0);return {t:s.ts,v:r2(v)}}).filter(Boolean).reverse()}
function weekly(p,n=8){const now=wk0(Date.now()),W=[];for(let i=n-1;i>=0;i--)W.push({t:now-i*7*864e5,vol:0,km:0,m:0,n:0});
  for(const s of S){if(s.pid!==p.id||s.type==='repas')continue;const w=W.find(x=>x.t===wk0(s.ts));if(!w)continue;w.n++;if(isMuscu(s))w.vol+=s.vol||0;if(s.type==='course')w.km+=+s.dist||0;if(s.type==='nage')w.m+=+s.dist||0}return W}
function setsByMuscle(p){const c={};for(const s of S){if(s.pid!==p.id||!isMuscu(s)||Date.now()-s.ts>7*864e5)continue;
  for(const it of s.items||[]){const [pr,se]=(MUS[it.ex]||['','']).map(x=>x.split(' ').filter(Boolean)),n=work(it.sets).length;pr.forEach(k=>c[k]=(c[k]||0)+n);se.forEach(k=>c[k]=(c[k]||0)+n/2)}}return c}
function calendar(p){const mine=S.filter(s=>s.pid===p.id&&s.type!=='repas'),by={};for(const s of mine){const t=isMuscu(s)?'m':'c';if(by[s.date]!=='m')by[s.date]=t}
  const start=new Date(wk0(Date.now())-19*7*864e5),cells=[];for(let i=0;i<140;i++){const d=new Date(start);d.setDate(d.getDate()+i);const k=dstr(d);cells.push(d>new Date()?'<i style="opacity:0"></i>':`<i class="${by[k]||''} ${k===today()?'t':''}" title="${k}"></i>`)}
  let streak=0;const W=weekly(p,52);for(let i=W.length-1;i>=0;i--){if(W[i].n>=2)streak++;else if(i===W.length-1)continue;else break}
  const month=mine.filter(s=>s.date.slice(0,7)===today().slice(0,7)).length;
  return `<div class="card"><h2>Régularité</h2><div class="row" style="gap:18px;margin-top:6px"><div><span class="num big">${streak}</span><br><span class="mut sm">semaine(s) d’affilée à 2 séances ou plus</span></div><div><span class="num big">${month}</span><br><span class="mut sm">séances ce mois</span></div></div>
  <div class="cal">${cells.join('')}</div><div class="leg"><span><i style="background:var(--red)"></i>Muscu</span><span><i style="background:var(--sec)"></i>Course / nage</span><span class="mut sm">20 dernières semaines</span></div></div>`}
function vProgres(p){
  const segs=`<div class="seg">${[['muscu','Muscu'],['corps','Corps & cardio'],['gren','Grenadier']].map(([k,n])=>`<button class="${seg===k?'on':''}" data-a="seg" data-v="${k}">${n}</button>`).join('')}</div>`;
  if(seg==='corps')return segs+vCorps(p);if(seg==='gren')return segs+vGren(p);
  const mine=S.filter(s=>s.pid===p.id&&isMuscu(s)),other=['p1','p2'].find(x=>x!==p.id),on=P[other]?.name||'l’autre';
  const exs=[...new Set(mine.flatMap(s=>(s.items||[]).map(i=>i.ex)))].filter(x=>EX[x]&&EX[x].k!=='temps');
  if(!progEx||!exs.includes(progEx))progEx=exs[0]||null;
  const recs=exs.map(ex=>{let b=null,d=null;for(const s of mine)for(const it of s.items||[])if(it.ex===ex)for(const st of work(it.sets))if(!b||e1(st.w,st.r)>e1(b.w,b.r)||(st.w===b.w&&st.r>b.r)){b=st;d=s.date}return {ex,b,d}}).filter(x=>x.b).sort((a,b)=>e1(b.b.w,b.b.r)-e1(a.b.w,a.b.r));
  if(progEx){const ser=[{c:COL[0],pts:exSeries(p.id,progEx,metric)}];if(cmp)ser.push({c:COL[1],pts:exSeries(other,progEx,metric)});CH.ex={kind:'line',series:ser}}
  const W=weekly(p);CH.vol={kind:'bar',series:[{pts:W.map(w=>({t:w.t,v:w.vol}))}]};
  const sm=setsByMuscle(p),ML=['pecs','dorsaux','dos','epaules','arriere','biceps','triceps','quads','ischios','fessiers','mollets','abdos'];
  const first=progEx?exSeries(p.id,progEx,'e1'):[],gain=first.length>1?r2(first[first.length-1].v-first[0].v):null;
  return segs+calendar(p)+`<div class="card"><h2>Progression par exercice</h2>${exs.length?`<select data-a="progEx" style="margin:8px 0">${exs.sort((a,b)=>EX[a].n.localeCompare(EX[b].n)).map(x=>`<option value="${x}" ${x===progEx?'selected':''}>${esc(EX[x].n)}</option>`).join('')}</select>
  <div class="row">${[['e1','1RM estimé'],['w','Charge max'],['v','Volume']].map(([k,n])=>`<button class="chip ${metric===k?'on':''}" data-a="metric" data-v="${k}">${n}</button>`).join('')}<span class="sp"></span><button class="chip ${cmp?'on':''}" data-a="cmp">Comparer avec ${esc(on)}</button></div>
  ${gain!=null?`<p style="margin:10px 0 0"><span class="num" style="font-size:30px;color:${gain>=0?'var(--ok)':'var(--red)'}">${gain>=0?'+':''}${kg(gain)} kg</span> <span class="mut">de 1RM estimé depuis la première séance</span></p>`:''}
  <div class="fig" data-c="ex"><svg></svg></div>${cmp?`<div class="leg"><span><i style="background:${COL[0]}"></i>${esc(p.name)}</span><span><i style="background:${COL[1]}"></i>${esc(on)}</span></div>`:''}
  <p class="mut sm">${metric==='e1'?'1RM estimé (Epley) de la meilleure série, échauffements exclus.':metric==='w'?'Charge la plus lourde de chaque séance.':'Charge × répétitions, dégressives comprises.'}</p>`:'<p class="mut">Termine une séance pour voir tes courbes.</p>'}</div>
  <div class="card"><h2>Séries par muscle · 7 jours</h2><p class="mut sm">Repère prise de masse : environ 10 à 20 séries par muscle et par semaine (zone grise). Secondaire = ½ série.</p>
  ${ML.map(k=>{const v=sm[k]||0;return `<div class="row" style="margin-top:6px;flex-wrap:nowrap"><span style="width:118px;flex:none;font-size:14px">${MN[k].replace(' (avant/côté)','')}</span><div class="meter ${v>=10?'ok':''}" style="flex:1;height:14px;background:linear-gradient(90deg,var(--steel) 40%,var(--nb) 40% 80%,var(--steel) 80%)"><i style="width:${Math.min(100,v*4)}%"></i></div><span class="num" style="width:34px;text-align:right;font-size:18px">${kg(v)}</span></div>`}).join('')}</div>
  <div class="card"><h2>Volume par semaine</h2><div class="fig" data-c="vol"><svg></svg></div><p class="mut sm">Tonnage soulevé en muscu, 8 dernières semaines (échauffements exclus).</p></div>
  ${recs.length?`<div class="card"><h2>Records</h2><table><tr><th>Exercice</th><th class="r">Meilleure série</th><th class="r">1RM est.</th></tr>${recs.slice(0,allRecs?999:10).map(x=>{const pdc=EX[x.ex].k==='pdc';return `<tr><td>${esc(EX[x.ex].n)}<br><span class="mut sm">${fmtDs(x.d)}</span></td><td class="r">${pdc&&!x.b.w?x.b.r+' rép.':kg(x.b.w)+' × '+x.b.r}</td><td class="r">${pdc&&!x.b.w?'–':Math.round(e1(x.b.w,x.b.r))+' kg'}</td></tr>`}).join('')}</table>${recs.length>10?`<button class="btn ghost big" data-a="allRecs" style="margin-top:10px">${allRecs?'Voir moins':'Voir les '+recs.length+' records'}</button>`:''}</div>`:''}`}
function vCorps(p){const W=weekly(p);CH.km={kind:'bar',series:[{pts:W.map(w=>({t:w.t,v:r2(w.km)}))}]};CH.nage={kind:'bar',series:[{pts:W.map(w=>({t:w.t,v:w.m}))}]};
  CH.bw={kind:'line',series:[{c:COL[0],pts:(p.weights||[]).slice(-90).map(x=>({t:new Date(x.d+'T12:00').getTime(),v:x.kg}))}]};
  const runs=S.filter(s=>s.pid===p.id&&s.type==='course').slice(0,6);
  return `<div class="card"><h2>Poids de corps</h2><div class="row" style="margin:8px 0"><input id="bwIn" inputmode="decimal" placeholder="${esc(p.kg||'kg')}" style="flex:1"><button class="btn pri" data-a="addBw">Ajouter</button></div>
  ${CH.bw.series[0].pts.length>1?'<div class="fig" data-c="bw"><svg></svg></div>':''}<p class="mut sm">${bwTrend(p)}</p></div>
  <div class="card"><h2>Course par semaine</h2><div class="fig" data-c="km"><svg></svg></div><p class="mut sm">Kilomètres courus. Augmente d’environ 10 % par semaine au maximum pour éviter les blessures.</p>
  ${runs.length?`<table>${runs.map(s=>`<tr><td>${fmtD(s.date)}</td><td class="r">${kg(s.dist)} km</td><td class="r">${s.dur?fmtT(s.dur):'–'}</td><td class="r">${s.dist&&s.dur?fmtT(s.dur/s.dist)+'/km':''}</td></tr>`).join('')}</table>`:''}</div>
  <div class="card"><h2>Nage par semaine</h2><div class="fig" data-c="nage"><svg></svg></div><p class="mut sm">Mètres nagés.</p></div>`}
function bwTrend(p){const w=(p.weights||[]);if(w.length<2)return 'Pèse-toi le matin à jeun, 2-3 fois par semaine. En prise de masse, vise environ +0,25 à 0,5 % du poids par semaine.';
  const rec=w.filter(x=>Date.now()-new Date(x.d)<=56*864e5),a=(rec.length>1?rec:w)[0],b=w[w.length-1],days=(new Date(b.d)-new Date(a.d))/864e5||1,perW=(b.kg-a.kg)/days*7;
  return `Tendance sur 8 semaines : ${perW>=0?'+':''}${kg(r2(perW))} kg/semaine. Cible prise de masse : +${kg(r2(b.kg*.0025))} à +${kg(r2(b.kg*.005))} kg/semaine.`}
const ro=new ResizeObserver(()=>drawCharts());
const tk=(v,C)=>C&&C.time?fmtT(v):v>=10000?Math.round(v/1000)+'k':v>=100?String(Math.round(v)):String(Math.round(v*10)/10).replace('.',',');
function drawCharts(){document.querySelectorAll('.fig[data-c]').forEach(f=>{ro.observe(f);const s=f.querySelector('svg'),C=CH[f.dataset.c],W=s.clientWidth,H=s.clientHeight;
  const all=C?C.series.flatMap(x=>x.pts):[];
  if(!W||!H||!all.length||(C.kind==='bar'&&!all.some(x=>x.v))){s.innerHTML=W&&H?`<text x="${W/2}" y="${H/2}" text-anchor="middle" font-size="14" fill="var(--mut)">Pas encore de données</text>`:'';return}
  const L=44,R=12,T=14,B=24,bar=C.kind==='bar',vs=all.map(x=>x.v).concat(C.target!=null?[C.target]:[]);
  let lo=bar?0:Math.min(...vs),hi=Math.max(...vs);if(hi-lo<1){hi+=1;if(!bar)lo-=1}if(!bar){const pd=(hi-lo)*.12;lo-=pd;hi+=pd}else hi*=1.08;
  const n=C.series[0].pts.length,ts=all.map(x=>x.t),t0=Math.min(...ts),t1=Math.max(...ts);
  const X=bar?(i=>L+(i+.5)*(W-L-R)/n):(t=>t1===t0?L+(W-L-R)/2:L+(t-t0)*(W-L-R)/(t1-t0)),Y=v=>T+(hi-v)*(H-T-B)/(hi-lo);
  let o=[lo,(lo+hi)/2,hi].map(t=>`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${L-6}" y="${Y(t)+4}" text-anchor="end" font-size="12" fill="var(--mut)">${tk(t,C)}</text>`).join('');
  if(C.target!=null)o+=`<line x1="${L}" x2="${W-R}" y1="${Y(C.target)}" y2="${Y(C.target)}" stroke="var(--ok)" stroke-width="2" stroke-dasharray="6 5"/><text x="${W-R}" y="${Y(C.target)-6}" text-anchor="end" font-size="12" fill="var(--ok)">Objectif</text>`;
  if(bar){const bw=Math.max(4,(W-L-R)/n*.62),pts=C.series[0].pts;o+=pts.map((x,i)=>x.v?`<rect x="${X(i)-bw/2}" y="${Y(x.v)}" width="${bw}" height="${Math.max(0,Y(0)-Y(x.v))}" rx="4" fill="${i===n-1?'var(--red)':'var(--nb)'}"/>`:'').join('');
    o+=`<text x="${X(0)}" y="${H-6}" font-size="12" fill="var(--mut)" text-anchor="middle">${fmtW(pts[0].t)}</text><text x="${X(n-1)}" y="${H-6}" font-size="12" fill="var(--mut)" text-anchor="middle">Cette sem.</text>`}
  else{for(const se of C.series){if(!se.pts.length)continue;o+=`<polyline fill="none" stroke="${se.c}" stroke-width="2.5" stroke-linejoin="round" points="${se.pts.map(x=>X(x.t)+','+Y(x.v)).join(' ')}"/>`+(se.pts.length<60?se.pts.map(x=>`<circle cx="${X(x.t)}" cy="${Y(x.v)}" r="3.2" fill="${se.c}"/>`).join(''):'')}
    o+=`<text x="${L}" y="${H-6}" font-size="12" fill="var(--mut)">${fmtW(t0)}</text>${t1>t0?`<text x="${W-R}" y="${H-6}" font-size="12" fill="var(--mut)" text-anchor="end">${fmtW(t1)}</text>`:''}`}
  s.innerHTML=o})}
function vGren(p){const tests=S.filter(s=>s.pid===p.id&&s.type==='test');
  const rows=TESTS.map(t=>{const vals=tests.filter(s=>s.res&&s.res[t.id]!=null).map(s=>({d:s.date,v:+s.res[t.id]}));const last=vals[0],best=vals.length?vals.reduce((a,b)=>t.up?(b.v>a.v?b:a):(b.v<a.v?b:a)):null;
    const pct=best&&t.t?Math.min(100,t.up?100*best.v/t.t:100*t.t/best.v):0,ok=best&&t.t&&(t.up?best.v>=t.t:best.v<=t.t),f=v=>t.time?fmtT(v):v;
    return `<li style="display:block"><div class="row"><b class="sp">${esc(t.n)}</b><span class="num" style="font-size:22px">${best?f(best.v):'—'}</span><span class="mut sm">/ ${t.t?f(t.t):'suivi'}</span></div>${t.t?`<div class="meter ${ok?'ok':''}" style="margin-top:6px"><i style="width:${pct}%"></i></div>`:''}${last&&last!==best?`<span class="mut sm">Dernier : ${f(last.v)} (${fmtD(last.d)})</span>`:''}</li>`}).join('');
  const T=TESTS.find(x=>x.id===gT)||TESTS[0];CH.gt={kind:'line',time:!!T.time,target:T.t,series:[{c:COL[0],pts:tests.filter(s=>s.res&&s.res[T.id]!=null).map(s=>({t:s.ts,v:+s.res[T.id]})).reverse()}]};
  return `<div class="card"><p class="mut">Objectif 2030</p><h2>Prépa grenadier</h2><p class="mut sm" style="margin-top:6px">Repères indicatifs tirés du test de présélection d’un détachement des forces spéciales (dét. spéc. PM). Les critères grenadier exacts sont à confirmer au recrutement.</p>
  <ul class="list">${rows}</ul><button class="btn pri big" data-a="test" style="margin-top:10px">Saisir un test</button></div>
  <div class="card"><h2>Évolution des tests</h2><div class="row" style="margin:8px 0">${TESTS.map(t=>`<button class="chip ${t.id===T.id?'on':''}" data-a="gT" data-v="${t.id}">${esc(t.n.replace(' en 1 min','').replace(' (max)',''))}</button>`).join('')}</div>
  <div class="fig" data-c="gt"><svg></svg></div><p class="mut sm">${T.up?'Plus haut = mieux.':'Temps : plus bas = mieux.'}${T.t?' Ligne verte : repère à atteindre.':''}</p></div>
  <div class="card"><h3>Conseil</h3><p class="mut">Refais les tests toutes les 8 à 12 semaines, toujours dans les mêmes conditions (même heure, reposé, même ordre).</p></div>`}

/* ---------- Vue Repas ---------- */
const SLOTS={matin:'Petit-déj',midi:'Midi',soir:'Soir',snack:'Collation'};
const mealId=(p,d)=>`repas-${p.id}-${d}`;
const mealDoc=(p,d)=>S.find(s=>s.id===mealId(p,d));
function needs(p){if(!p.age||!p.h||!p.kg)return null;const bmr=10*p.kg+6.25*p.h-5*p.age+(p.sex==='F'?-161:5),tdee=bmr*(1.45+0.05*(+p.days||2)),add={masse:300,hybride:250,seche:-400}[p.goal]||0;return {kc:Math.round((tdee+add)/50)*50,tdee:Math.round(tdee/50)*50,add,pmin:Math.round(p.kg*1.6),pmax:Math.round(p.kg*2.2)}}
function vRepas(p){const n=needs(p),doc=mealDoc(p,mealDay),items=doc?doc.items:[],tk=items.reduce((a,x)=>a+(+x.kcal||0),0),tp=items.reduce((a,x)=>a+(+x.p||0),0);
  const recent={};for(const s of S)if(s.pid===p.id&&s.type==='repas')for(const x of s.items){const k=x.n.toLowerCase();recent[k]=recent[k]||{...x,c:0};recent[k].c++}
  const fav=Object.values(recent).sort((a,b)=>b.c-a.c).slice(0,10);vRepas.fav=fav;
  const wk=[];for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()-i);const m=mealDoc(p,dstr(d));if(m&&m.items.length)wk.push(m.items.reduce((a,x)=>a+(+x.kcal||0),0))}
  const bar=(v,t)=>`<div class="meter ${t&&v>=t*.95?'ok':''}" style="height:12px;margin:4px 0 8px"><i style="width:${t?Math.min(100,100*v/t):0}%"></i></div>`;
  return `<div class="card"><div class="row"><button class="chip" data-a="mDay" data-v="-1" aria-label="Jour précédent">◀</button><h2 class="sp" style="text-align:center;font-size:22px">${mealDay===today()?'Aujourd’hui':fmtD(mealDay)}</h2><button class="chip" data-a="mDay" data-v="1" aria-label="Jour suivant" ${mealDay===today()?'disabled style="opacity:.3"':''}>▶</button></div>
  ${n?`<div class="row" style="margin-top:10px"><span class="num big">${tk}</span><span class="mut">/ ${n.kc} kcal</span></div>${bar(tk,n.kc)}<div class="row"><span class="num" style="font-size:28px">${Math.round(tp)} g</span><span class="mut">de protéines · objectif ${n.pmin}–${n.pmax} g</span></div>${bar(tp,n.pmin)}`:'<p class="mut">Renseigne âge, taille et poids dans Profil pour voir tes objectifs.</p>'}
  ${wk.length>1?`<p class="mut sm">Moyenne des ${wk.length} derniers jours saisis : ${Math.round(wk.reduce((a,b)=>a+b,0)/wk.length)} kcal.</p>`:''}</div>
  <div class="card"><h3>Ajouter</h3><div class="row" style="margin:8px 0">${Object.entries(SLOTS).map(([k,v])=>`<button class="chip ${mealSlot===k?'on':''}" data-a="mSlot" data-v="${k}">${v}</button>`).join('')}</div>
  <div class="row" style="flex-wrap:nowrap"><input id="offQ" placeholder="Aliment (skyr, riz…)" autocomplete="off" enterkeyhint="search"><button class="btn" data-a="offSearch" style="flex:none">Chercher</button></div>
  <div class="res" id="offRes"></div>
  <details style="margin-top:10px"><summary class="mut" style="min-height:40px;padding-top:8px">Saisie rapide (nom, kcal, protéines)</summary>
  <div class="grid3" style="margin-top:8px"><input id="qN" placeholder="Nom"><input id="qK" inputmode="numeric" placeholder="kcal"><input id="qP" inputmode="decimal" placeholder="prot. (g)"></div><button class="btn pri big" data-a="qAdd" style="margin-top:8px">Ajouter</button></details>
  ${fav.length?`<p class="mut sm" style="margin:12px 0 4px">Tes habituels (un tap pour ajouter)</p><div class="row">${fav.map((x,i)=>`<button class="chip" data-a="favAdd" data-i="${i}">${esc(x.n)} · ${x.kcal}</button>`).join('')}</div>`:''}</div>
  <div class="card"><h3>Journal du jour</h3>${items.length?Object.entries(SLOTS).map(([k,v])=>{const L=items.map((x,i)=>({...x,i})).filter(x=>(x.slot||'midi')===k);return L.length?`<p class="mut sm" style="margin:10px 0 2px">${v}</p>`+L.map(x=>`<div class="meal"><span class="sp">${esc(x.n)}${x.g?` <span class="mut sm">${x.g} g</span>`:''}</span><span class="num" style="font-size:18px">${x.kcal}</span><span class="mut sm">kcal · ${kg(x.p)} g P</span><button class="chip" data-a="mDel" data-i="${x.i}" aria-label="Supprimer">✕</button></div>`).join(''):''}).join(''):'<p class="mut">Rien de noté pour ce jour.</p>'}</div>`;
}
function addMeal(x){const p=prof(),doc=mealDoc(p,mealDay)||{id:mealId(p,mealDay),pid:p.id,ts:new Date(mealDay+'T12:00').getTime(),date:mealDay,type:'repas',items:[]};
  const d={...doc,items:[...doc.items,{n:String(x.n).slice(0,60),kcal:Math.round(+x.kcal||0),p:r2(+x.p||0),g:x.g?Math.round(x.g):undefined,slot:mealSlot}]};addSession(d);render();toast('Ajouté')}
let offHits=[];
async function offSearch(){const q=$('#offQ').value.trim();if(!q)return;const res=$('#offRes');res.innerHTML='<p class="mut">Recherche…</p>';
  try{const r=await fetch('https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&json=1&page_size=12&fields=product_name,brands,nutriments&search_terms='+encodeURIComponent(q));const j=await r.json();
    offHits=(j.products||[]).filter(x=>x.product_name&&x.nutriments&&x.nutriments['energy-kcal_100g']!=null);
    res.innerHTML=offHits.length?offHits.map((x,i)=>`<button data-a="offPick" data-i="${i}"><b>${esc(x.product_name)}</b> <span class="mut sm">${esc(x.brands||'')} · ${Math.round(x.nutriments['energy-kcal_100g'])} kcal / ${kg(r2(x.nutriments.proteins_100g||0))} g P pour 100 g</span></button>`).join(''):'<p class="mut">Rien trouvé. Utilise la saisie rapide.</p>'}
  catch(e){res.innerHTML='<p class="mut">Recherche impossible (pas de réseau ?). Utilise la saisie rapide.</p>'}}

/* ---------- Vue Activité ---------- */
function vAct(){const ids=['p1','p2'].filter(id=>P[id]),w0=wk0(Date.now());
  const st=ids.map(id=>{const L=S.filter(s=>s.pid===id&&s.ts>=w0&&s.type!=='repas');return {id,n:L.length,vol:L.filter(isMuscu).reduce((a,s)=>a+(s.vol||0),0),km:L.filter(s=>s.type==='course').reduce((a,s)=>a+(+s.dist||0),0)}});
  const best=k=>{const m=Math.max(...st.map(x=>x[k]));return m>0?st.filter(x=>x[k]===m).map(x=>x.id):[]};
  const duo=(k,lab,f)=>{const b=best(k);return `<p class="mut sm" style="margin:10px 0 4px">${lab}</p><div class="duo">${st.map(x=>`<div class="${b.includes(x.id)&&b.length===1?'win':''}"><span class="mut sm">${esc(P[x.id].name)}</span><br><span class="num" style="font-size:26px">${f(x[k])}</span></div>`).join('')}</div>`};
  const feed=S.filter(s=>s.type!=='repas').slice(0,80);
  return `<div class="card"><h2>Défi de la semaine</h2><p class="mut sm">Depuis lundi. Le cadre rouge marque celui qui mène.</p>
  ${duo('n','Séances (muscu + cardio)',v=>v)}${duo('vol','Volume soulevé',v=>Math.round(v/100)/10+' t')}${duo('km','Kilomètres courus',v=>kg(r2(v)))}</div>
  <div class="card"><h2>Activité commune</h2>${feed.length?'<ul class="list">'+feed.map(s=>{const who=P[s.pid]?.name||'?';let d='';
   if(isMuscu(s))d=(s.items||[]).length?`${esc(s.name)} · ${s.items.reduce((a,i)=>a+work(i.sets).length,0)} séries · ${(s.vol||0).toLocaleString('fr-CH')} kg${s.prs&&s.prs.length?` · 🏆 ${s.prs.map(x=>esc(EX[x.ex]?.n)+' '+kg(x.w)+'×'+x.r).join(', ')}`:''}`:esc(s.name);
   else if(s.type==='course')d=`Course ${kg(s.dist)} km${s.dur?' en '+fmtT(s.dur):''}${s.dist&&s.dur?' ('+fmtT(s.dur/s.dist)+'/km)':''}`;
   else if(s.type==='nage')d=`Nage ${s.dist} m${s.dur?' en '+fmtT(s.dur):''}`;
   else d='Test grenadier';
   return `<li><button class="li-btn" data-a="openS" data-id="${esc(s.id)}"><span class="sp"><b>${esc(who)}</b> <span class="mut sm">${fmtD(s.date)}</span><br>${d}</span><span class="mut">›</span></button></li>`}).join('')+'</ul>':'<p class="mut">Les séances de vous deux apparaîtront ici.</p>'}</div>`}

/* ---------- Vue Profil ---------- */
function vProfil(p){const pr=prog(p),opts=Object.values(EX).sort((a,b)=>a.m.localeCompare(b.m)||a.n.localeCompare(b.n)),n=needs(p);
  const sel=(f,o,v)=>`<select data-pf="${f}">${Object.entries(o).map(([k,nm])=>`<option value="${k}" ${String(v)===k?'selected':''}>${esc(nm)}</option>`).join('')}</select>`;
  const inp=(f,l,t='text')=>`<label><span class="lbl">${l}</span><input data-pf="${f}" type="${t}" ${t==='number'?'inputmode="decimal"':''} value="${esc(p[f]??'')}"></label>`;
  return `<div class="card"><h2>Profil</h2><div class="grid2" style="margin-top:8px">${inp('name','Prénom')}<label><span class="lbl">Sexe</span>${sel('sex',{H:'Homme',F:'Femme'},p.sex)}</label>${inp('age','Âge','number')}${inp('h','Taille (cm)','number')}${inp('kg','Poids (kg)','number')}<label><span class="lbl">Niveau muscu</span>${sel('level',LEVELS,p.level)}</label><label><span class="lbl">Objectif</span>${sel('goal',GOALS,p.goal)}</label><label><span class="lbl">Séances muscu / sem.</span>${sel('days',{2:'2',3:'3'},p.days)}</label></div></div>
  <div class="card"><h2>Nutrition</h2>${n?`<div class="row"><span class="num big">${n.kc.toLocaleString('fr-CH')}</span><span class="mut">kcal / jour</span></div><p class="mut sm">Maintien estimé ${n.tdee} kcal (Mifflin-St Jeor × activité)${n.add?`, ${n.add>0?'+':''}${n.add} pour l’objectif`:''}. Protéines : ${n.pmin}–${n.pmax} g/jour. Si le poids ne bouge pas en 2 semaines, ajoute ~150 kcal.</p>`:'<p class="mut">Renseigne âge, taille et poids pour estimer tes besoins.</p>'}</div>
  <div class="card"><h2>${sharing(p)?'Programme commun':'Mon programme'}</h2>
  ${P.shared&&P.shared.program?`<label class="row" style="margin:6px 0;font-size:15px;flex-wrap:nowrap"><input type="checkbox" data-a="shareTgl" ${sharing(p)?'checked':''} style="width:24px;min-height:24px;flex:none"> <span>Même programme que ${esc(P[['p1','p2'].find(x=>x!==p.id)]?.name||'l’autre')} (chacun garde ses charges et sa séance recommandée)</span></label>`:''}
  <p class="mut sm">${sharing(p)?'Une modification ici change le programme pour vous deux.':'Change un exercice, ajuste séries et fourchettes. Tout est enregistré tout de suite.'}${p.level==='debutant'?' Niveau débutant : 3 séries maximum par exercice pour toi.':''}</p>
  ${pr.days.map((d,di)=>`<h3 style="margin-top:16px">${esc(d.name)}</h3>${d.items.map((it,ii)=>`<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row" style="flex-wrap:nowrap"><select data-pg="ex" data-d="${di}" data-i="${ii}" style="flex:1">${[it.ex,...EX[it.ex].alt.filter(a=>a!==it.ex),...opts.map(o=>o.id).filter(id=>id!==it.ex&&!EX[it.ex].alt.includes(id))].map(id=>`<option value="${id}" ${id===it.ex?'selected':''}>${esc(EX[id].n)}</option>`).join('')}</select><button class="chip" data-a="mvItem" data-d="${di}" data-i="${ii}" aria-label="Monter" ${ii?'':'disabled style="opacity:.3"'}>↑</button><button class="chip" data-a="rmItem" data-d="${di}" data-i="${ii}" aria-label="Retirer">✕</button></div>
   <div class="grid3" style="margin-top:6px"><label><span class="lbl">Séries</span><input data-pg="sets" data-d="${di}" data-i="${ii}" inputmode="numeric" value="${it.sets}"></label><label><span class="lbl">Min</span><input data-pg="rmin" data-d="${di}" data-i="${ii}" inputmode="numeric" value="${it.rmin}"></label><label><span class="lbl">Max</span><input data-pg="rmax" data-d="${di}" data-i="${ii}" inputmode="numeric" value="${it.rmax}"></label></div></div>`).join('')}
   <button class="chip" data-a="addItem" data-d="${di}" style="margin-top:6px">+ Ajouter un exercice</button>`).join('')}
  <button class="btn ghost big" data-a="regen" style="margin-top:14px">Régénérer un programme automatique</button>
  ${Object.keys(p.rest||{}).length?`<p class="mut sm" style="margin-top:12px">Repos ajustés selon ton ressenti sur ${Object.keys(p.rest).length} exercice(s). <button class="chip" data-a="resetRest">Réinitialiser</button></p>`:''}</div>
  <div class="card"><h2>Suppléments : ce qui est prouvé</h2><ul class="list">
  <li><span class="tag ok">Solide</span><span><b>Créatine monohydrate</b> 3-5 g/jour, tous les jours, à n’importe quelle heure.</span></li>
  <li><span class="tag ok">Solide</span><span><b>Protéines en poudre</b> seulement si l’alimentation n’atteint pas l’objectif.</span></li>
  <li><span class="tag">Utile</span><span><b>Caféine</b> 3-6 mg/kg ~1 h avant l’effort (pas le soir). Optionnel.</span></li>
  <li><span class="tag">Si carence</span><span><b>Vitamine D</b> en hiver : à vérifier par une prise de sang avant de supplémenter.</span></li>
  <li><span class="tag red">Inutile</span><span>BCAA (si protéines suffisantes), brûle-graisses, boosters de testostérone.</span></li></ul>
  <p class="mut sm" style="margin-top:8px">Repères tirés des prises de position de l’International Society of Sports Nutrition. Pas un avis médical.</p></div>
  <div class="card"><h2>Mes données</h2><p class="mut sm">Une copie de tout ton historique, à garder où tu veux.</p><div class="grid2" style="margin-top:8px"><button class="btn" data-a="exportCsv">Exporter (Excel / CSV)</button><button class="btn" data-a="exportJson">Sauvegarde complète</button></div></div>
  <button class="btn ghost big" data-a="lgOut" style="margin-bottom:8px">Se déconnecter</button><p class="mut sm" style="text-align:center;margin:0 0 12px">Version ${APP_V}</p>`}
function download(name,text,type){const b=new Blob([text],{type}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
function exportCsv(p){const q=v=>{v=String(v??'');return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};const L=[['date','type','seance','exercice','serie','poids_kg','reps','effort','echauffement','degressive','distance','duree_s'].join(';')];
  for(const s of [...S].reverse()){if(s.pid!==p.id)continue;
    if(isMuscu(s))(s.items||[]).forEach(it=>it.sets.forEach((x,j)=>L.push([s.date,'muscu',s.name,EX[it.ex]?.n||it.ex,j+1,String(x.w).replace('.',','),x.r,x.e||'',x.wu?'oui':'',(x.d||[]).map(d=>d.w+'x'+d.r).join(' '),'',''].map(q).join(';'))));
    else if(isCardio(s))L.push([s.date,s.type,'','','','','','','','',String(s.dist).replace('.',','),s.dur||''].map(q).join(';'))}
  for(const w of p.weights||[])L.push([w.d,'poids','','','',String(w.kg).replace('.',','),'','','','','',''].map(q).join(';'));
  download(`carnet-${p.name}-${today()}.csv`,'﻿'+L.join('\n'),'text/csv;charset=utf-8')}

/* ---------- Connexion ---------- */
function vLogin(step,msg,info){authed=false;renderChrome();const su=step==='signup';
  $('#view').innerHTML=`<div class="card" style="margin-top:20px"><h2 style="font-size:30px">${su?'Créer mon compte':'Connexion'}</h2>
   <p class="mut">${su?'Une seule fois : tu reçois un e-mail pour confirmer ton adresse, puis tu reviens ici te connecter.':'Une seule fois par appareil, ensuite tu restes connecté, même hors ligne.'}</p>
   <label style="display:block;margin-top:10px"><span class="lbl">E-mail</span><input id="lgEmail" type="email" autocomplete="email" value="${esc(loginEmail)}"></label>
   <label style="display:block;margin-top:8px"><span class="lbl">Mot de passe${su?' (8 caractères minimum)':''}</span><input id="lgPass" type="password" autocomplete="${su?'new-password':'current-password'}"></label>
   <button class="btn pri big" data-a="${su?'lgSignup':'lgLogin'}" style="margin-top:12px">${su?'Créer mon compte':'Se connecter'}</button>
   <button class="btn ghost big" data-a="${su?'lgToLogin':'lgToSignup'}" style="margin-top:8px">${su?'J’ai déjà un compte':'Première fois ? Créer mon compte'}</button>
   ${info?`<p class="sugg up" style="margin-top:10px">${esc(info)}</p>`:''}${msg?`<p class="sugg warn" style="margin-top:10px">${esc(msg)}</p>`:''}</div>`}

/* ---------- Événements ---------- */
function upd(f){const p=JSON.parse(JSON.stringify(prof()));f(p);saveProfile(p);render()}
function updProg(f){const p=prof();if(sharing(p)){const sh=JSON.parse(JSON.stringify(P.shared));f(sh.program);saveProfile(sh);render();return}upd(q=>{q.program=JSON.parse(JSON.stringify(prog(q)));f(q.program)})}
const A={};
A.who=b=>{pid=b.dataset.id;LS.set('pid',pid);loadAct();tmr=null;seance.day=null;render(true)};
A.tab=b=>{tab=b.dataset.id;LS.set('tab',tab);render(true);window.scrollTo(0,0)};
A.close=()=>closeSheet();
A.seg=b=>{seg=b.dataset.v;render(true)};
A.pickday=b=>{seance.day=+b.dataset.i;render()};
A.start=b=>startSession(+b.dataset.i);
A.startFree=()=>{act={pid:pid,day:-1,name:'Séance libre',start:Date.now(),open:0,items:[]};saveAct();render(true);exPicker('data-ctx="act"')};
A.info=b=>infoSheet(+b.dataset.d,+b.dataset.i);
A.open=b=>{const i=+b.dataset.i;act.open=act.open===i?-1:i;act.eff=null;saveAct();render();const el=document.querySelectorAll('.ex')[i];el&&el.scrollIntoView({block:'start',behavior:'smooth'})};
A.next=b=>{const i=+b.dataset.i;act.open=i+1;act.eff=null;saveAct();render();const el=document.querySelectorAll('.ex')[i+1];el&&el.scrollIntoView({block:'start',behavior:'smooth'})};
A.cancel=()=>sheet(`<h2>Annuler la séance ?</h2><p class="mut">Les séries saisies seront perdues.</p><button class="btn pri big" data-a="cancelOk" style="margin-top:10px">Oui, annuler</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Continuer la séance</button>`);
A.cancelOk=()=>{act=null;LS.set(actKey(),null);tmr=null;clearInterval(tick);closeSheet();render(true)};
const stepAct=(b,a)=>{const i=+b.dataset.i,j=+b.dataset.j,it=act.items[i],r=it.rows[j],e=EX[it.ex];
  if(a[0]==='w'){let w=num(r.w);const st=e.k==='barre'?2.5:e.k==='mach'?2.5:step(it.ex,a==='w-'?w-0.01:w);w=(e.k==='barre'&&w<BAR&&a==='w+')?BAR:Math.max(0,r2(w+(a==='w+'?st:-st)));r.w=w;for(let k=j+1;k<it.rows.length;k++)if(!it.rows[k].done)it.rows[k].w=w}
  else if(a[0]==='r'){const st=e.k==='temps'?5:1;r.r=Math.max(0,(+r.r||0)+(a==='r+'?st:-st))}
  else{const d=r.d[+b.dataset.k];if(a[1]==='w'){const st=e.k==='halt'&&num(d.w)<=10?1:2.5;d.w=Math.max(0,r2(num(d.w)+(a==='dw+'?st:-st)))}else d.r=Math.max(0,(+d.r||0)+(a==='dr+'?1:-1))}
  saveAct();render()};
['w-','w+','r-','r+','dw-','dw+','dr-','dr+'].forEach(a=>A[a]=b=>stepAct(b,a));
A.done=b=>{const i=+b.dataset.i,j=+b.dataset.j,it=act.items[i],r=it.rows[j];r.done=!r.done;act.eff=r.done?i+'-'+j:null;saveAct();if(r.done)startRest(it.ex);render()};
A.effRow=b=>{const k=b.dataset.i+'-'+b.dataset.j;act.eff=act.eff===k?null:k;saveAct();render()};
A.eff=b=>{const r=act.items[+b.dataset.i].rows[+b.dataset.j];r.e=b.dataset.v;saveAct();render()};
A.dAdd=b=>{const i=+b.dataset.i,it=act.items[i],r=it.rows[+b.dataset.j],base=r.d.length?num(r.d[r.d.length-1].w):num(r.w);let w=base*0.8;w=EX[it.ex].k==='halt'?Math.max(1,Math.round(w)):Math.round(w/2.5)*2.5;r.d.push({w,r:Math.max(4,+r.r||8)});saveAct();render()};
A.dDel=b=>{act.items[+b.dataset.i].rows[+b.dataset.j].d.splice(+b.dataset.k,1);saveAct();render()};
A.addset=b=>{const it=act.items[+b.dataset.i],l=it.rows[it.rows.length-1]||{w:'',r:it.rmin,d:[]};it.rows.push({w:l.w,r:l.r,done:false,e:'x',d:(l.d||[]).map(d=>({...d}))});saveAct();render()};
A.delset=b=>{act.items[+b.dataset.i].rows.pop();saveAct();render()};
A.tech=b=>techSheet(+b.dataset.i);
A.disc=b=>discSheet(+b.dataset.i);
A.setup=b=>setupSheet(+b.dataset.i);
A.setupSave=b=>{const v=$('#setupIn').value.trim().slice(0,80),ex=b.dataset.ex;upd(q=>{q.setup=q.setup||{};if(v)q.setup[ex]=v;else delete q.setup[ex]});closeSheet()};
A.gene=b=>{const it=act.items[+b.dataset.i];it.disc='gene';it.rows.forEach(r=>{if(!r.done&&r.w!==''){const w=num(r.w)*0.9;r.w=EX[it.ex].k==='barre'?plates(Math.round(w/2.5)*2.5).got:Math.round(w*2)/2}});it.msg='Gêne : charge −10 %, tempo lent (3 s à la descente), amplitude sans douleur.';it.cls='warn';saveAct();closeSheet();render()};
function replaceInAct(i,nx,why){const p=prof(),it=act.items[i],kept=it.rows.filter(r=>r.done),ni=mkItem(p,{ex:nx,sets:it.sets,rmin:it.rmin,rmax:it.rmax});
  if(why){ni.msg='Remplace '+EX[it.ex].n+' (douleur). '+ni.msg;ni.cls='warn'}
  if(kept.length)act.items.splice(i,1,{...it,rows:kept,sets:kept.length,disc:why?'douleur':it.disc},ni);else act.items[i]=ni;act.open=kept.length?i+1:i;saveAct()}
A.swap=b=>{const i=+b.dataset.i,old=act.items[i].ex,nx=b.dataset.ex,both=$('#swapProg')?.checked;replaceInAct(i,nx,true);if(both)updProg(pr=>pr.days.forEach(d=>d.items.forEach(x=>{if(x.ex===old)x.ex=nx})));closeSheet();render();toast(EX[nx].n+' ajouté à la séance')};
A.var=b=>{const nx=b.dataset.ex,i=+b.dataset.i;
  if(b.dataset.ctx==='prog'){const d=+b.dataset.d;updProg(pr=>{pr.days[d].items[i].ex=nx});closeSheet();toast('Programme : '+EX[nx].n);return}
  const old=act.items[i].ex,both=$('#varProg')?.checked;replaceInAct(i,nx,false);if(both)updProg(pr=>pr.days.forEach(d=>d.items.forEach(x=>{if(x.ex===old)x.ex=nx})));closeSheet();render();toast('Variante : '+EX[nx].n)};
A.addEx=()=>exPicker('data-ctx="act"');
A.pickEx=b=>{const ex=b.dataset.ex;
  if(b.dataset.ctx==='prog'){const d=+b.dataset.d;updProg(pr=>pr.days[d].items.push({ex,sets:3,rmin:8,rmax:12}));closeSheet();return}
  act.items.push(mkItem(prof(),{ex,sets:3,rmin:8,rmax:12}));act.open=act.items.length-1;saveAct();closeSheet();render();setTimeout(()=>{const el=document.querySelectorAll('.ex')[act.open];el&&el.scrollIntoView({block:'start',behavior:'smooth'})},50)};
A.finish=()=>finish();
A.radd=b=>{tmr.end+=(+b.dataset.v)*1000;tmr.total=Math.max(tmr.total,(tmr.end-Date.now())/1000);renderTimer()};
A.rskip=()=>{tmr.fb=true;clearInterval(tick);renderTimer()};
A.rfb=b=>{const v=+b.dataset.v,ex=tmr.ex;if(v){upd(q=>{q.rest=q.rest||{};q.rest[ex]=Math.max(-90,Math.min(120,(q.rest[ex]||0)+v))});toast(`Repos ${EX[ex].n} : ${fmtT(restFor(prof(),ex))} la prochaine fois`)}tmr=null;clearInterval(tick);renderTimer()};
A.cardio=b=>cardioSheet(b.dataset.t);
A.saveCardio=b=>{const p=prof(),t=b.dataset.t,dist=num($('#cDist').value),dur=parseT($('#cDur').value);if(!dist&&!dur){toast('Indique au moins la distance ou la durée');return}
  const d=$('#cDate').value||today();addSession({id:nid(),pid:p.id,ts:d===today()?Date.now():new Date(d+'T12:00').getTime(),date:d,type:t,dist,dur,rpe:+$('#cRpe').value||null,note:$('#cNote').value.slice(0,200)});closeSheet();render();toast('Enregistré')};
A.test=()=>testSheet();
A.saveTest=()=>{const res={};for(const t of TESTS){const v=$('#t_'+t.id).value.trim();if(v)res[t.id]=t.time?parseT(v):+v}if(!Object.keys(res).length){toast('Aucun résultat saisi');return}
  addSession({id:nid(),pid:pid,ts:Date.now(),date:today(),type:'test',res});closeSheet();render();toast('Test enregistré')};
A.openS=b=>sessionSheet(b.dataset.id);
A.edDel=b=>{const s=JSON.parse(JSON.stringify(S.find(x=>x.id===b.dataset.id)));s.items[+b.dataset.i].sets.splice(+b.dataset.j,1);s.items=s.items.filter(it=>it.sets.length);s.vol=volOf(s.items);addSession(s);sessionSheet(s.id);render()};
A.edSave=b=>{const s=JSON.parse(JSON.stringify(S.find(x=>x.id===b.dataset.id)));document.querySelectorAll('[data-ed]').forEach(el=>{const x=s.items[+el.dataset.i].sets[+el.dataset.j];if(el.dataset.ed==='w')x.w=num(el.value);else x.r=+el.value||0});s.vol=volOf(s.items);addSession(s);closeSheet();render();toast('Corrections enregistrées')};
A.delS=b=>sheet(`<h2>Supprimer cette entrée ?</h2><p class="mut">Action définitive.</p><button class="btn pri big" data-a="delOk" data-id="${esc(b.dataset.id)}" style="margin-top:10px">Supprimer</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`);
A.delOk=b=>{delSession(b.dataset.id);closeSheet();render()};
A.addBw=()=>{const v=num($('#bwIn').value);if(!(v>30&&v<250)){toast('Poids invalide');return}upd(q=>{q.weights=(q.weights||[]).filter(x=>x.d!==today());q.weights.push({d:today(),kg:v});q.weights=q.weights.slice(-400);q.kg=v});toast('Poids ajouté')};
A.regen=()=>sheet(`<h2>Régénérer le programme ?</h2><p class="mut">Ton programme actuel sera remplacé par un programme automatique selon ton profil. L’historique est conservé.</p><button class="btn pri big" data-a="regenOk" style="margin-top:10px">Régénérer</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`);
A.regenOk=()=>{const g=genProgram(prof());updProg(pr=>{pr.days=g.days});closeSheet();toast('Programme régénéré')};
A.rmItem=b=>updProg(pr=>pr.days[+b.dataset.d].items.splice(+b.dataset.i,1));
A.mvItem=b=>updProg(pr=>{const L=pr.days[+b.dataset.d].items,i=+b.dataset.i;if(i>0)[L[i-1],L[i]]=[L[i],L[i-1]]});
A.addItem=b=>exPicker(`data-ctx="prog" data-d="${b.dataset.d}"`);
A.resetRest=()=>upd(q=>{q.rest={}});
A.metric=b=>{metric=b.dataset.v;render()};
A.cmp=()=>{cmp=!cmp;render()};
A.allRecs=()=>{allRecs=!allRecs;render()};
A.gT=b=>{gT=b.dataset.v;render()};
A.mDay=b=>{const d=new Date(mealDay+'T12:00');d.setDate(d.getDate()+(+b.dataset.v));if(dstr(d)<=today()){mealDay=dstr(d);render()}};
A.mSlot=b=>{mealSlot=b.dataset.v;render()};
A.offSearch=()=>offSearch();
A.offPick=b=>{const x=offHits[+b.dataset.i],n=x.nutriments;sheet(`<h2>${esc(x.product_name)}</h2><p class="mut">${Math.round(n['energy-kcal_100g'])} kcal et ${kg(r2(n.proteins_100g||0))} g de protéines pour 100 g</p><label style="display:block;margin-top:10px"><span class="lbl">Quantité (g)</span><input id="offG" inputmode="numeric" value="100"></label><button class="btn pri big" data-a="offAdd" data-i="${b.dataset.i}" style="margin-top:10px">Ajouter</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`)};
A.offAdd=b=>{const x=offHits[+b.dataset.i],n=x.nutriments,g=num($('#offG').value)||100;addMeal({n:x.product_name,kcal:n['energy-kcal_100g']*g/100,p:(n.proteins_100g||0)*g/100,g});closeSheet()};
A.qAdd=()=>{const n=$('#qN').value.trim(),k=num($('#qK').value);if(!n||!k){toast('Nom et kcal nécessaires');return}addMeal({n,kcal:k,p:num($('#qP').value)})};
A.favAdd=b=>{const x=vRepas.fav[+b.dataset.i];addMeal(x)};
A.mDel=b=>{const p=prof(),doc=JSON.parse(JSON.stringify(mealDoc(p,mealDay)));doc.items.splice(+b.dataset.i,1);addSession(doc);render()};
A.exportCsv=()=>exportCsv(prof());
A.exportJson=()=>download(`carnet-sauvegarde-${today()}.json`,JSON.stringify({P,S},null,1),'application/json');
A.lgToLogin=()=>vLogin('login');A.lgToSignup=()=>vLogin('signup');
A.lgOut=async()=>{try{await db.auth.signOut()}catch(e){}LS.set('authed',false);LS.set('cache',null);location.reload()};
A.lgSignup=A.lgLogin=async(b)=>{const a=b.dataset.a;loginEmail=$('#lgEmail').value.trim().toLowerCase();const pw=$('#lgPass').value;LS.set('loginEmail',loginEmail);
  if(!loginEmail.includes('@')||pw.length<8){vLogin(a==='lgSignup'?'signup':'login','E-mail invalide ou mot de passe trop court (8 caractères minimum).');return}
  if(!db){vLogin('login','Pas de connexion internet pour l’instant.');return}
  b.disabled=true;b.textContent='Un instant…';
  if(a==='lgSignup'){const r=await db.auth.signUp({email:loginEmail,password:pw,options:{emailRedirectTo:location.origin+location.pathname}});
    if(r.error){vLogin('signup',/rate/i.test(r.error.message)?'Trop de demandes : attends quelques minutes.':/registered|exists/i.test(r.error.message)?'Ce compte existe déjà : connecte-toi.':'Erreur : '+r.error.message);return}
    if(r.data.session){start();return}
    vLogin('login','','Compte créé. Ouvre l’e-mail de confirmation (regarde aussi les spams), clique sur le lien, puis reviens ici te connecter.');return}
  const r=await db.auth.signInWithPassword({email:loginEmail,password:pw});
  if(r.error){vLogin('login',/confirm/i.test(r.error.message)?'Adresse pas encore confirmée : clique d’abord sur le lien reçu par e-mail.':'E-mail ou mot de passe incorrect.');return}
  start()};
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-a]');if(!b){if(ev.target.id==='sheet')closeSheet();return}if(b.tagName==='SELECT')return;const f=A[b.dataset.a];if(f)f(b)});
document.addEventListener('change',ev=>{const t=ev.target;
  if(t.dataset.f&&act){const it=act.items[+t.dataset.i],r=it.rows[+t.dataset.j];if(t.dataset.f==='w'){r.w=t.value.replace(',','.');for(let k=+t.dataset.j+1;k<it.rows.length;k++)if(!it.rows[k].done)it.rows[k].w=r.w}else if(t.dataset.f==='r')r.r=+t.value||0;else{const d=r.d[+t.dataset.k];if(t.dataset.f==='dw')d.w=t.value.replace(',','.');else d.r=+t.value||0}saveAct();return}
  if(t.dataset.pf){const f=t.dataset.pf;let v=t.value;if(['age','h','kg'].includes(f))v=num(v)||null;if(f==='days')v=+v;if(f==='name')v=v.trim().slice(0,20)||'Profil';upd(p=>{p[f]=v});return}
  if(t.dataset.pg){const f=t.dataset.pg,d=+t.dataset.d,i=+t.dataset.i;updProg(pr=>{const it=pr.days[d].items[i];if(f==='ex')it.ex=t.value;else it[f]=Math.max(1,Math.min(f==='sets'?10:300,+t.value||1))});return}
  if(t.dataset.a==='progEx'){progEx=t.value;render()}
  if(t.dataset.a==='shareTgl'){const on=t.checked;upd(p=>{p.shareProg=on;if(!on&&!p.program&&P.shared)p.program=JSON.parse(JSON.stringify(P.shared.program))});toast(on?'Programme commun activé':'Programme personnel')}});
document.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target.id==='offQ'){ev.preventDefault();offSearch()}});
document.addEventListener('focusout',()=>setTimeout(()=>{if(pending)render()},50));
window.addEventListener('online',()=>{online=true;renderChrome();flush();refresh()});
window.addEventListener('offline',()=>{online=false;renderChrome()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&db&&authed){flush();refresh()}});

/* ---------- Démarrage ---------- */
async function loadAll(){const [a,b]=await Promise.all([db.from('profiles').select('id,data'),db.from('sessions').select('data').order('ts',{ascending:false}).limit(3000)]);
  if(a.error||b.error)throw (a.error||b.error);
  if(!a.data.length&&!b.data.length)return 'denied';
  const n={};for(const r of a.data)n[r.id]=r.data;
  if(!n.p1)n.p1=P.p1||newProfile('p1','Titus');if(!n.p2)n.p2=P.p2||newProfile('p2','Ami');
  for(const k in n)if(deb[k]&&P[k])n[k]=P[k];
  P=n;S=b.data.map(r=>r.data).sort((x,y)=>y.ts-x.ts);applyOutbox();persist();return 'ok'}
let rt=null,rq=null,refreshing=false;
async function refresh(){if(!db||refreshing)return;refreshing=true;try{const r=await loadAll();if(r==='denied'){refreshing=false;vLogin('login','Cet e-mail n’est pas autorisé. Demande à Titus de l’ajouter.');return}}catch(e){console.warn(e)}refreshing=false;render()}
async function start(){authed=true;LS.set('authed',true);loadAct();render();await flush();await refresh();
  if(!rt&&db)rt=db.channel('carnet').on('postgres_changes',{event:'*',schema:'public',table:'sessions'},()=>{clearTimeout(rq);rq=setTimeout(refresh,800)}).on('postgres_changes',{event:'*',schema:'public',table:'profiles'},()=>{clearTimeout(rq);rq=setTimeout(refresh,800)}).subscribe()}
async function boot(){
  const c=LS.get('cache');if(c&&c.P){P=c.P;S=c.S||[];applyOutbox()}
  if(authed&&P.p1){loadAct();render(true)}
  if(!window.supabase){if(!(authed&&P.p1))vLogin('login','Impossible de charger l’app : vérifie ta connexion.');return}
  db=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
  let sess=null;try{const {data}=await db.auth.getSession();sess=data.session}catch(e){}
  if(sess){start();return}
  if(!navigator.onLine&&authed&&P.p1)return;
  vLogin('login');
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
async function checkUpdate(){try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});const j=await r.json();
  if(j.v>APP_V&&sessionStorage.getItem('upd')!==String(j.v)){sessionStorage.setItem('upd',String(j.v));const reg=await navigator.serviceWorker?.getRegistration();await reg?.update();const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)));location.reload()}}catch(e){}}
checkUpdate();document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()});
boot();
}
