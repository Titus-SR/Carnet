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
const APP_V=16;
const SB_URL='https://npknnrdiftonuvhswvcz.supabase.co',SB_KEY='sb_publishable_yUfE-yz8BdhrnhdbB-zpnQ_tgx8b6rr';

/* ---------- État ---------- */
let allRecs=false,db=null,P={},S=[],pid=LS.get('pid')||'p1',tab=['auj','progres','repas','moi'].includes(LS.get('tab'))?LS.get('tab'):'auj',seg='force',page=null,focus=!!LS.get('focus'),histAll=false,act=null,tmr=null,tick=null,pending=false,progEx=null,metric='e1',cmp=false,gT='pompes',mealDay=today(),mealSlot=(()=>{const h=new Date().getHours()+new Date().getMinutes()/60;return h<10.5?'matin':h<14.5?'midi':h>=17.5&&h<22?'soir':'snack'})(),online=navigator.onLine,authed=!!LS.get('authed'),loginEmail=LS.get('loginEmail')||'',status='';
const CH={};
const PIDS=()=>Object.keys(P).filter(k=>k!=='shared'&&P[k]&&P[k].name!==undefined).sort();
const prof=()=>{if(!P[pid]||pid==='shared'){const f=PIDS()[0];if(f)pid=f}return P[pid]};
const otherId=id=>PIDS().find(x=>x!==id);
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

/* ---------- Icônes et composants ---------- */
const IP={home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',chart:'<path d="M4 19h16"/><path d="M6 15l4-4 3 3 5-6"/>',food:'<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 1-3 4-3 7h3v11"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4.5-6 8-6s7 2 8 6"/>',
play:'<path d="M7 4l13 8-13 8z"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',check:'<path d="M5 12l5 5 9-10"/>',chev:'<path d="M9 6l6 6-6 6"/>',back:'<path d="M15 6l-6 6 6 6"/>',right:'<path d="M5 12h14M13 6l6 6-6 6"/>',left:'<path d="M19 12H5M11 6l-6 6 6 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',
info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',run:'<circle cx="14" cy="4.5" r="1.8"/><path d="M8 21l3-6 3 2v5M6 12l3-4 4 1 2 3 3 1"/>',swim:'<path d="M2 18c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><circle cx="16" cy="7" r="2"/><path d="M5 14l4-5 4 2"/>',
shield:'<path d="M12 3l7 3v6c0 4-3 7.5-7 9-4-1.5-7-5-7-9V6z"/>',list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',pill:'<path d="M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7z"/><path d="M8.5 8.5l7 7"/>',history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
download:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',sliders:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',swap:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',alert:'<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.01"/>',
trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>',flame:'<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 2 1 3 3 3 3s0-4 0-7z"/>',dumbbell:'<path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12"/>',scale:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 10a4 4 0 0 1 6 0l-2 2"/>',barcode:'<path d="M4 6v12M7 6v12M11 6v12M14 6v12M18 6v12M20 6v12"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'};
const I=(n,c='i')=>`<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${IP[n]||''}</svg>`;
const HELP={
 progression:['Comment l’app choisit tes charges','Quand toutes tes séries atteignent le haut de la fourchette, l’app propose d’augmenter la charge au prochain palier disponible. Après deux séances sous la fourchette, elle propose une décharge de 10 %, puis on remonte. Le temps de repos s’ajuste selon tes réponses « trop court / trop long ».'],
 effort:['Effort et dégressives','Touche le numéro d’une série pour noter l’effort (facile, presque échec, échec, forme dégradée) ou ajouter une série dégressive. Conseil : garde l’échec pour la dernière série, et 1-2 répétitions en réserve sur les gros exercices.'],
 muscle:['Séries par muscle','Chaque série compte pour les muscles principaux, et une demi-série pour les secondaires. Pour la prise de masse, le repère est d’environ 10 à 20 séries par muscle et par semaine : plus de volume donne plus de croissance, avec des gains de plus en plus faibles.'],
 e1rm:['1RM estimé','La charge que tu pourrais soulever une seule fois, calculée à partir de ta meilleure série (formule d’Epley). Elle permet de comparer des séries à nombre de répétitions différent. Les échauffements sont exclus.'],
 grenadier:['D’où viennent ces repères ?','Ce sont les minimums du test de présélection d’un détachement des forces spéciales suisses (dét. spéc. PM). Les critères exacts pour grenadier sont à confirmer au recrutement. Refais les tests toutes les 8 à 12 semaines, dans les mêmes conditions.'],
 tfa:['Le test de recrutement','Cinq disciplines, 25 points chacune, 125 au maximum. Chaque fonction de l’armée exige un nombre minimum de points (non publié pour grenadier : à confirmer au recrutement). L’insigne sportif s’obtient dès 80 points pour les hommes et 55 pour les femmes, le diplôme dès 100 / 75, la distinction Macolin dès 110 / 85. Barème : Office fédéral du sport, édition 2025.'],
 main:['Estimer avec la main','Pas besoin de peser : ta main sert de mesure, et elle grandit avec toi. Une paume (épaisseur et taille de ta paume) de viande ou poisson ≈ 25 g de protéines. Un poing de féculents cuits ≈ 150 kcal. Un poing de légumes ≈ 30 kcal. Un pouce de gras (huile, beurre, fromage) ≈ 90 kcal. C’est approximatif, mais régulier : c’est l’évolution de ton poids qui dira s’il faut manger plus.'],
 nutri:['Calcul des calories','Besoins de base selon Mifflin-St Jeor (âge, taille, poids, sexe), multipliés par ton niveau d’activité, plus ou moins un ajustement selon l’objectif. C’est un point de départ : si ton poids ne bouge pas en 2 semaines, ajoute environ 150 kcal.']};
const help=k=>`<button class="ibtn" data-a="help" data-k="${k}" aria-label="Explication">${I('info')}</button>`;
function toast(m){const t=$('#toast');t.innerHTML='<div class="toast"></div>';t.firstChild.textContent=m;clearTimeout(toast.t);toast.t=setTimeout(()=>t.innerHTML='',2400)}
function sheet(html){$('#sheetIn').innerHTML=html;$('#sheet').classList.add('open');$('#sheetIn').scrollTop=0}
function closeSheet(){$('#sheet').classList.remove('open');if(typeof stopScan==='function')stopScan()}
const TABS=[['auj','Aujourd’hui','home'],['progres','Progrès','chart'],['repas','Repas','food'],['moi','Moi','user']];
const PAGES={profil:'Mon profil',programme:'Programme',grenadier:'Tests physiques',nutrition:'Nutrition et suppléments',historique:'Historique',reglages:'Réglages',donnees:'Mes données et compte'};
const inFocus=()=>!!(focus&&act&&act.pid===pid&&tab==='auj');
function renderChrome(){
  document.body.classList.toggle('focus',authed&&inFocus());
  const top=$('#top');
  if(authed&&tab==='moi'&&page)top.innerHTML=`<button class="back" data-a="pageBack">${I('back')}Moi</button><span class="ttl">${PAGES[page]}</span>`;
  else top.innerHTML=`<h1>CARNET<b>.</b></h1>${authed&&PIDS().length>1?'<div class="who">':''}${authed?(PIDS().length>1?PIDS():[]).map(id=>`<button data-a="who" data-id="${id}" class="${id===pid?'on':''}">${esc(P[id].name)}</button>`).join(''):''}${authed&&PIDS().length>1?'</div>':''}`;
  $('#nav').innerHTML=authed?TABS.map(([id,n,ic])=>`<button data-a="tab" data-id="${id}" class="${tab===id?'on':''}">${I(ic)}${n}</button>`).join(''):'';
  $('#ban').innerHTML=!authed||inFocus()?'':!online?'<div class="banner">Hors ligne : tout est gardé sur le téléphone et sera synchronisé plus tard.</div>':outbox.length&&status==='pending'?`<div class="banner">${outbox.length} modification(s) en attente de synchronisation…</div>`:'';
}
function render(anim){
  if(!authed)return;
  if(document.activeElement&&document.activeElement.matches('#view input,#view select')){pending=true;return}
  pending=false;renderChrome();const p=prof();
  if(!p){$('#view').innerHTML='<div class="card empty">Chargement…</div>';return}
  const v=$('#view');v.classList.toggle('fade',!!anim);
  v.innerHTML=inFocus()?vFocus(p):({auj:vAuj,progres:vProgres,repas:vRepas,moi:vMoi}[tab]||vAuj)(p);
  drawCharts();renderTimer();keepAwake(!!(act&&act.pid===pid));
}
let wl=null;
async function keepAwake(on){try{if(on&&!wl&&navigator.wakeLock&&LS.get('awake')!==false&&!document.hidden){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null})}else if(!on&&wl){const w=wl;wl=null;await w.release()}}catch(e){}}
/* ---------- Muscles et fiches d'exercice ---------- */
function bodyMap(ex){const [pr,se]=(MUS[ex]||['','']).map(s=>s.split(' ').filter(Boolean)),col=k=>pr.includes(k)?'var(--red)':se.includes(k)?'var(--sec)':'var(--nb)';
  const half=L=>L.map(([k,t])=>t.replace('/>',` fill="${col(k)}"/>`)).join(''),fig=(L,x,lab)=>`<g transform="translate(${x} 0)"><g fill="var(--nb)">${NEU}</g>${half(L)}<g transform="matrix(-1 0 0 1 100 0)">${half(L)}</g><text x="50" y="205" text-anchor="middle" font-size="11" fill="var(--mut)">${lab}</text></g>`;
  return `<div class="body"><svg viewBox="0 0 210 210" role="img" aria-label="Muscles sollicités">${fig(FR,0,'Avant')}${fig(BK,110,'Arrière')}</svg>
  <div class="leg"><p class="sm mut" style="margin:0 0 4px">Muscles travaillés</p>${pr.map(k=>`<span><i style="background:var(--red)"></i><b>${MN[k]}</b></span>`).join('')}${se.map(k=>`<span><i style="background:var(--sec)"></i>${MN[k]}</span>`).join('')}<p class="sm mut" style="margin:6px 0 0">Rouge : principal · rose : secondaire</p></div></div>`}
function exInfo(ex){const e=EX[ex];return `<p class="mut">${esc(e.m)}</p><h2>${esc(e.n)}</h2>
  <div class="pics"><figure><img src="${SRC(ex,0)}" alt="${esc(e.n)}, départ"><figcaption>${(CAP[ex]||['Départ'])[0]}</figcaption></figure><figure><img src="${SRC(ex,1)}" alt="${esc(e.n)}, arrivée"><figcaption>${(CAP[ex]||[0,'Arrivée'])[1]}</figcaption></figure></div>
  ${bodyMap(ex)}<h3 style="margin-top:12px">Points clés</h3><ul class="cues">${e.cues.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`}
function varGrid(ex,attrs){const alts=EX[ex].alt;if(!alts.length)return '';return `<h3 style="margin-top:16px">Changer pour une variante</h3><div class="vars">${alts.map(a=>`<button data-a="var" data-ex="${a}" ${attrs}><img src="${SRC(a,0)}" alt="" loading="lazy">${esc(EX[a].n)}</button>`).join('')}</div>`}
function exPicker(attrs){const L=Object.values(EX).sort((a,b)=>a.m.localeCompare(b.m)||a.n.localeCompare(b.n));
  sheet(`<h2>Ajouter un exercice</h2><input id="exQ" placeholder="Rechercher (ex. curl, squat, poulie…)" style="margin:10px 0" autocomplete="off"><div class="res" id="exRes">${exList(L,attrs)}</div><button class="btn ghost big" data-a="close" style="margin-top:10px">Fermer</button>`);
  $('#exQ').oninput=ev=>{const q=ev.target.value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');$('#exRes').innerHTML=exList(L.filter(e=>(e.n+' '+e.m).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').includes(q)),attrs)}}
const exList=(L,attrs)=>L.slice(0,80).map(e=>`<button data-a="pickEx" data-ex="${e.id}" ${attrs}><b>${esc(e.n)}</b> <span class="mut">· ${esc(e.m)}</span></button>`).join('')||'<p class="mut">Aucun exercice trouvé.</p>';

/* ---------- Aujourd'hui ---------- */
const seance={day:null};
const estMin=(p,day)=>Math.round(day.items.reduce((a,it)=>a+effSets(p,it.sets)*(45+restFor(p,it.ex)),0)/60/5)*5+5;
const initial=n=>esc(String(n||'?').trim().charAt(0).toUpperCase());
function feedLine(s){if(isMuscu(s))return (s.items||[]).length?`${esc(s.name)} · ${s.items.reduce((a,i)=>a+work(i.sets).length,0)} séries${s.prs&&s.prs.length?` · ${s.prs.length} record${s.prs.length>1?'s':''}`:''}`:esc(s.name);
  if(s.type==='tfa')return `Test de fitness de l’armée · ${s.total} pts`;if(s.type==='course')return `Course ${kg(s.dist)} km${s.dur?' · '+fmtT(s.dur):''}`;if(s.type==='nage')return `Nage ${s.dist} m${s.dur?' · '+fmtT(s.dur):''}`;return 'Test grenadier'}
const feedItem=s=>`<li><button class="li-btn" data-a="openS" data-id="${esc(s.id)}"><span class="avatar ${s.pid===pid?'me':''}">${initial(P[s.pid]?.name)}</span><span class="sp"><b>${esc(P[s.pid]?.name||'?')}</b> <span class="mut sm">· ${fmtD(s.date)}</span><br><span class="sm">${feedLine(s)}</span></span>${I('chev')}</button></li>`;
function vAuj(p){
  const pr=prog(p),rec=nextDay(p),ni=Math.min(seance.day??rec,pr.days.length-1),day=pr.days[ni];
  const mine=S.find(s=>s.pid===p.id&&isMuscu(s)),yest=new Date();yest.setDate(yest.getDate()-1);
  const todayDone=mine&&mine.date===today(),yDone=mine&&mine.date===dstr(yest)&&mine.name===day.name;
  const w0=wk0(Date.now()),wk=S.filter(s=>s.pid===p.id&&s.ts>=w0&&s.type!=='repas'),n=needs(p),md=mealDoc(p,today()),kc=md?md.items.reduce((a,x)=>a+(+x.kcal||0),0):0;
  let hero;
  if(act&&act.pid===p.id){const done=act.items.reduce((a,it)=>a+it.rows.filter(r=>r.done).length,0),tot=act.items.reduce((a,it)=>a+it.rows.length,0);
    hero=`<div class="hero"><div class="k">Séance en cours</div><h2>${esc(act.name)}</h2><div class="d">${done}/${tot} séries · commencée il y a ${Math.round((Date.now()-act.start)/6e4)} min</div><button class="btn pri big" data-a="resume">${I('play')} Reprendre</button></div>`}
  else hero=`<div class="hero"><div class="k">${ni===rec?'★ Recommandée pour toi':'Séance choisie'}</div><h2>${esc(day.name)}</h2><div class="d">${day.items.length} exercices · environ ${estMin(p,day)} min</div>
    ${todayDone?'<div class="note">Déjà entraîné aujourd’hui : repos ou cardio léger conseillé.</div>':yDone?'<div class="note">Séance faite hier : 48 h de repos conseillées pour ces muscles.</div>':''}
    <button class="btn pri big" data-a="start" data-i="${ni}">${I('play')} Commencer</button>
    <div class="chips">${pr.days.map((d,i)=>`<button class="${i===ni?'on':''}" data-a="pickday" data-i="${i}">${i===rec?'★ ':''}${esc(d.name)}</button>`).join('')}<button data-a="preview" data-i="${ni}">Voir le détail</button><button data-a="startFree">Séance libre</button></div></div>`;
  const ids=PIDS(),st=ids.map(id=>({id,n:S.filter(s=>s.pid===id&&s.ts>=w0&&s.type!=='repas').length}));const mx=Math.max(...st.map(x=>x.n));
  const feed=S.filter(s=>s.type!=='repas').slice(0,4);
  return hero+`<div class="quick"><button class="chip" data-a="cardio" data-t="course">${I('run')} Course</button><button class="chip" data-a="cardio" data-t="nage">${I('swim')} Nage</button><button class="chip" data-a="goRepas">${I('food')} Repas</button><button class="chip" data-a="weigh">${I('scale')} Pesée</button><button class="chip" data-a="test">${I('shield')} Test recrutement</button></div>
  <div class="grid2"><button class="tile" data-a="goProg"><div class="k">Cette semaine</div><div class="v">${wk.filter(isMuscu).length} / ${p.days||3}</div><div class="s">séances muscu${wk.filter(isCardio).length?` · ${wk.filter(isCardio).length} cardio`:''}</div></button>
  <button class="tile" data-a="goRepas"><div class="k">Aujourd’hui</div><div class="v">${n?kc.toLocaleString('fr-CH'):'—'}</div><div class="s">${n?'sur '+n.kc.toLocaleString('fr-CH')+' kcal':'renseigne ton profil'}</div></button></div>
  ${ids.length>1?`<div class="sec"><h2>Défi de la semaine</h2></div><div class="duo">${st.map(x=>`<div class="${x.n===mx&&mx>0&&st.filter(y=>y.n===mx).length===1?'win':''}"><span class="mut sm">${esc(P[x.id].name)}</span><br><span class="num" style="font-size:26px">${x.n}</span> <span class="mut sm">séance${x.n>1?'s':''}</span></div>`).join('')}</div>`:''}
  <div class="sec"><h2>Activité</h2><button class="link" data-a="goPage" data-p="historique">Tout voir</button></div>
  <div class="card" style="padding:4px 14px">${feed.length?`<ul class="list feed">${feed.map(feedItem).join('')}</ul>`:'<div class="empty"><b>Pas encore d’activité</b>Vos séances apparaîtront ici.</div>'}</div>`;
}
function previewSheet(i){const p=prof(),day=prog(p).days[i];sheet(`<h2>${esc(day.name)}</h2><p class="mut sm">Touche un exercice pour voir la technique ou choisir une variante.</p><ul class="list">${day.items.map((it,ii)=>{const e=EX[it.ex],s=sugg(p,it);return `<li><button class="li-btn" data-a="info" data-d="${i}" data-i="${ii}"><img class="thumb" src="${SRC(it.ex,0)}" alt="" loading="lazy"><span class="sp"><b>${esc(e.n)}</b><br><span class="mut sm">${effSets(p,it.sets)} × ${it.rmin}${it.rmax!==it.rmin?'–'+it.rmax:''}${e.k==='temps'?' s':''}</span></span><span class="tag ${s.cls==='up'?'ok':''}">${s.w!=null&&e.k!=='temps'?(e.k==='pdc'?(s.w?'+'+kg(s.w)+' kg':'PDC'):kg(s.w)+' kg'):'—'}</span></button></li>`}).join('')}</ul><button class="btn pri big" data-a="start" data-i="${i}" style="margin-top:12px">${I('play')} Commencer</button>`)}

/* ---------- Séance en cours (plein écran) ---------- */
function mkItem(p,it){const s=sugg(p,it),last=hist(p,it.ex,1)[0],lw=last?work(last.it.sets):[];
  return {ex:it.ex,sets:it.sets,rmin:it.rmin,rmax:it.rmax,msg:s.msg,cls:s.cls,disc:null,rows:Array.from({length:it.sets},(_,j)=>{const ls=lw[j]||lw[lw.length-1];
    return {w:s.w??'',r:s.cls==='up'?s.r:(ls?+ls.r:s.r),done:false,e:'x',d:ls&&ls.d?ls.d.map(d=>({...d})):[]}})}}
function startSession(i){const p=prof(),day=prog(p).days[i];closeSheet();
  act={pid:p.id,day:i,name:day.name,start:Date.now(),open:0,items:day.items.map(it=>mkItem(p,{...it,sets:effSets(p,it.sets)}))};seance.day=null;focus=true;tab='auj';saveAct();render(true);window.scrollTo(0,0)}
function vFocus(p){const it=act.items[act.open]||null,n=act.items.length;
  const done=act.items.reduce((a,x)=>a+x.rows.filter(r=>r.done).length,0),tot=act.items.reduce((a,x)=>a+x.rows.length,0);
  const bar=`<div class="fbar"><div class="row"><button class="btn ghost" data-a="leave" aria-label="Quitter la séance (elle reste en cours)" style="min-height:40px;padding:0 10px">${I('x')}</button><div class="mid">${n?`Exercice ${act.open+1} / ${n}`:esc(act.name)}<span class="num" id="chrono">${fmtT((Date.now()-act.start)/1000)}</span></div><button class="btn pri" data-a="finish" style="min-height:40px;padding:0 12px">Terminer</button></div>
   <div class="prog"><i style="width:${tot?100*done/tot:0}%"></i></div>
   <div class="dots">${act.items.map((x,i)=>{const d=x.rows.length&&x.rows.every(r=>r.done);return `<button class="${i===act.open?'on':d?'done':''}" data-a="goEx" data-i="${i}" aria-label="${esc(EX[x.ex].n)}">${d?'✓':i+1}</button>`}).join('')}<button data-a="addEx" aria-label="Ajouter un exercice">+</button></div></div>`;
  if(!it)return bar+`<div class="card empty" style="margin-top:14px"><b>Séance libre</b>Ajoute ton premier exercice.<br><button class="btn pri" data-a="addEx" style="margin-top:12px">${I('plus')} Ajouter un exercice</button></div>`;
  const i=act.open,e=EX[it.ex],u=KU[e.k],last=hist(p,it.ex,1)[0],setup=(p.setup||{})[it.ex],r0=it.rows.find(r=>!r.done)||it.rows[0];
  const goal=e.k==='temps'?`${r0?r0.r:it.rmin} s`:`${r0&&r0.w!==''?(e.k==='pdc'&&!num(r0.w)?'Poids du corps':kg(r0.w)+' kg'):'—'} × ${it.rmin}${it.rmax!==it.rmin?'–'+it.rmax:''}`;
  return bar+`<button class="exh" data-a="tech" data-i="${i}"><img src="${SRC(it.ex,0)}" alt=""><span class="sp"><h2>${esc(e.n)}</h2><span class="mut sm">${esc(e.m)} · repos ${fmtT(restFor(p,it.ex))}</span></span>${I('chev')}</button>
   <div class="meta"><button data-a="setup" data-i="${i}">${I('gear')}${setup?esc(setup):'Réglage machine'}</button><button data-a="tech" data-i="${i}">${I('swap')}Variante</button><button class="warn" data-a="disc" data-i="${i}">${I('alert')}Gêne</button></div>
   ${last?`<p class="last">Dernière fois · ${fmtDs(last.s.date)} : <b>${fmtSets(last.it.sets)}</b></p>`:''}
   <div class="goal ${it.cls}">Objectif : <b>${goal}</b>${it.cls?`<br><span class="sm">${esc(it.msg)}</span>`:''}${it.disc?` <span class="sm">· ${it.disc==='douleur'?'douleur':'gêne'} signalée</span>`:''}</div>
   ${it.rows.map((r,j)=>`<div class="set ${r.done?'done':''}"><button class="n" data-a="effRow" data-i="${i}" data-j="${j}" aria-label="Effort et dégressive">${j+1}${r.done&&r.e!=='x'?`<small>${esc(r.e)}</small>`:''}</button>
     ${e.k==='temps'?'<span></span>':`<div class="stp"><button data-a="w-" data-i="${i}" data-j="${j}" aria-label="moins">−</button><input inputmode="decimal" data-f="w" data-i="${i}" data-j="${j}" value="${esc(r.w)}" placeholder="–" aria-label="Charge"><small>${u}</small><button data-a="w+" data-i="${i}" data-j="${j}" aria-label="plus">+</button></div>`}
     <div class="stp"><button data-a="r-" data-i="${i}" data-j="${j}" aria-label="moins">−</button><input inputmode="numeric" data-f="r" data-i="${i}" data-j="${j}" value="${esc(r.r)}" aria-label="Répétitions"><small>${e.k==='temps'?'s':'rép'}</small><button data-a="r+" data-i="${i}" data-j="${j}" aria-label="plus">+</button></div>
     <button class="ck" data-a="done" data-i="${i}" data-j="${j}" aria-label="Série faite">${I('check')}</button></div>
     ${r.d.map((d,k)=>`<div class="drop"><span>↳</span><div class="stp"><button data-a="dw-" data-i="${i}" data-j="${j}" data-k="${k}">−</button><input inputmode="decimal" data-f="dw" data-i="${i}" data-j="${j}" data-k="${k}" value="${esc(d.w)}"><small>kg</small><button data-a="dw+" data-i="${i}" data-j="${j}" data-k="${k}">+</button></div><div class="stp"><button data-a="dr-" data-i="${i}" data-j="${j}" data-k="${k}">−</button><input inputmode="numeric" data-f="dr" data-i="${i}" data-j="${j}" data-k="${k}" value="${esc(d.r)}"><small>rép</small><button data-a="dr+" data-i="${i}" data-j="${j}" data-k="${k}">+</button></div><button class="ck" data-a="dDel" data-i="${i}" data-j="${j}" data-k="${k}" aria-label="Retirer la dégressive">${I('x')}</button></div>`).join('')}
     ${act.eff===i+'-'+j?`<div class="eff">${Object.entries(EFN).map(([k,nm])=>`<button class="chip ${r.e===k?'on '+k:''}" data-a="eff" data-i="${i}" data-j="${j}" data-v="${k}">${nm}</button>`).join('')}<button class="chip" data-a="dAdd" data-i="${i}" data-j="${j}">+ Dégressive</button></div>`:''}`).join('')}
   <div class="row" style="margin-top:8px"><button class="chip" data-a="addset" data-i="${i}">+ Série</button>${it.rows.length>1?`<button class="chip" data-a="delset" data-i="${i}">− Série</button>`:''}</div><div class="row" style="gap:14px;margin-top:2px"><button class="link" data-a="help" data-k="effort">Noter l’effort ?</button><button class="link" data-a="help" data-k="progression">Choix des charges ?</button></div>
   <div class="navx"><button class="btn ghost big" data-a="goEx" data-i="${Math.max(0,i-1)}" ${i?'':'style="visibility:hidden"'}>${I('left')} Préc.</button>${i<n-1?`<button class="btn dark big" data-a="goEx" data-i="${i+1}">Suivant ${I('right')}</button>`:`<button class="btn pri big" data-a="finish">${I('check')} Terminer</button>`}</div>
   <button class="link" data-a="cancel" style="margin:4px auto 0;display:flex">Annuler la séance</button>`;
}
function startRest(ex){const p=prof(),t=restFor(p,ex);if(LS.get('clock'))setTimeout(()=>{location.href='shortcuts://run-shortcut?name=Repos&input=text&text='+t},60);tmr={ex,end:Date.now()+t*1000,total:t,fb:false};clearInterval(tick);tick=setInterval(renderTimer,500);renderTimer();try{if(!window.AC)window.AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}
function beep(){try{const a=window.AC,o=a.createOscillator(),g=a.createGain();o.frequency.value=880;o.connect(g);g.connect(a.destination);g.gain.setValueAtTime(.2,a.currentTime);o.start();o.stop(a.currentTime+.35)}catch(e){}try{navigator.vibrate&&navigator.vibrate(300)}catch(e){}}
function renderTimer(){const el=$('#timer'),c=$('#chrono');if(c&&act)c.textContent=fmtT((Date.now()-act.start)/1000);
  if(!tmr||!inFocus()){if(el.dataset.mode){el.innerHTML='';el.dataset.mode=''}return}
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
  addSession(s);act=null;focus=false;LS.set('focus',false);LS.set(actKey(),null);tmr=null;clearInterval(tick);window.scrollTo(0,0);render(true);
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
  ${isMuscu(s)&&S.some(x=>x.id!==s.id&&x.pid===s.pid&&isMuscu(x)&&x.date===s.date)?`<button class="btn ghost big" data-a="mergeS" data-id="${esc(id)}" style="margin-top:8px">Fusionner avec l’autre séance du même jour</button>`:''}${otherId(s.pid)?`<button class="btn ghost big" data-a="moveS" data-id="${esc(id)}" style="margin-top:8px">C’était la séance de ${esc(P[otherId(s.pid)].name)} : la déplacer</button>`:''}${mine?`<button class="btn ghost big" data-a="delS" data-id="${esc(id)}" style="margin-top:8px">Supprimer cette entrée</button>`:''}<button class="btn ghost big" data-a="close" style="margin-top:8px">Fermer</button>`)}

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
const SLOTS={matin:'Déjeuner',midi:'Dîner',soir:'Souper',snack:'Collation'};
const AU=k=>k==='snack'?'à la collation':'au '+SLOTS[k].toLowerCase();
const HAND=[{k:'p',n:'Protéines',u:'paume',h:'viande, poisson, œufs, tofu',kc:130,pr:25},{k:'c',n:'Féculents',u:'poing',h:'pâtes, riz, pain, pommes de terre',kc:150,pr:4},{k:'v',n:'Légumes',u:'poing',h:'crus ou cuits',kc:30,pr:2},{k:'f',n:'Gras',u:'pouce',h:'huile, beurre, fromage, noix',kc:90,pr:1}];
let hand={p:0,c:0,v:0,f:0},snackH=null,foodQ='',foodCat=null;
const norm=t=>String(t).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
function foodList(){const q=norm(foodQ.trim());if(!q&&!foodCat)return '';
  const L=FOODS.filter(f=>q?norm(f.n+' '+f.c).includes(q):f.c===foodCat).slice(0,30);
  return L.map(f=>`<button data-a="food" data-i="${f.id}"><b>${esc(f.n)}</b> <span class="mut sm">· ${esc(f.u)} · ${f.kc} kcal</span></button>`).join('')+(q?`<button data-a="offSearch" style="color:var(--red);font-weight:600">${I('plus','i')} Chercher « ${esc(foodQ.trim())} » dans les produits emballés</button>`:'')+(q&&!L.length?'<p class="mut sm" style="margin:6px 0 0">Pas dans la liste des aliments courants.</p>':'')}
const frq=v=>v===.5?'½':v===1.5?'1½':v===2.5?'2½':String(v);
const SK='fill="#f2c9a8" stroke="#c48a64" stroke-width="2.5"';
const DRAW_HAND={
 p:`<svg viewBox="0 0 120 110" role="img" aria-label="Paume avec un morceau de viande"><rect x="33" y="6" width="12" height="40" rx="6" ${SK}/><rect x="47" y="2" width="12" height="44" rx="6" ${SK}/><rect x="61" y="4" width="12" height="42" rx="6" ${SK}/><rect x="75" y="10" width="11" height="36" rx="5.5" ${SK}/><rect x="10" y="52" width="14" height="36" rx="7" transform="rotate(-38 17 70)" ${SK}/><rect x="30" y="38" width="58" height="62" rx="20" ${SK}/><rect x="37" y="50" width="44" height="40" rx="12" fill="#b9473d"/><path d="M44 60c8 4 20 4 30 0M44 72c8 4 20 4 30 0" stroke="#e48a7f" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
 c:`<svg viewBox="0 0 120 110" role="img" aria-label="Poing à côté d’un tas de riz"><rect x="10" y="22" width="56" height="62" rx="24" ${SK}/><path d="M22 34h30M22 48h32M22 62h30" stroke="#c48a64" stroke-width="2.5" stroke-linecap="round"/><rect x="50" y="40" width="20" height="30" rx="10" ${SK}/><ellipse cx="92" cy="74" rx="24" ry="22" fill="#f3ecd9" stroke="#cbbd96" stroke-width="2.5"/><g fill="#d9cba3"><circle cx="84" cy="68" r="2"/><circle cx="94" cy="62" r="2"/><circle cx="100" cy="74" r="2"/><circle cx="88" cy="80" r="2"/><circle cx="96" cy="84" r="2"/></g></svg>`,
 v:`<svg viewBox="0 0 120 110" role="img" aria-label="Poing à côté de légumes"><rect x="10" y="22" width="56" height="62" rx="24" ${SK}/><path d="M22 34h30M22 48h32M22 62h30" stroke="#c48a64" stroke-width="2.5" stroke-linecap="round"/><rect x="50" y="40" width="20" height="30" rx="10" ${SK}/><circle cx="88" cy="56" r="13" fill="#4e9a4a"/><circle cx="100" cy="68" r="12" fill="#5fae58"/><circle cx="84" cy="74" r="12" fill="#3f8a3c"/><rect x="88" y="78" width="6" height="16" rx="3" fill="#7a5a3a"/></svg>`,
 f:`<svg viewBox="0 0 120 110" role="img" aria-label="Pouce à côté d’un morceau de beurre"><rect x="30" y="10" width="26" height="74" rx="13" ${SK}/><rect x="34" y="14" width="18" height="18" rx="7" fill="#fbe3d3" stroke="#c48a64" stroke-width="2"/><path d="M28 84c0 14 34 14 34 0" ${SK}/><rect x="72" y="46" width="34" height="26" rx="5" fill="#f7dc6f" stroke="#d1b448" stroke-width="2.5"/><path d="M72 54h34" stroke="#d1b448" stroke-width="2"/></svg>`};
function handSheet(){const p=prof(),n=needs(p),per=n?Math.round(n.kc/4/10)*10:null;
  sheet(`<h2>La technique de la main</h2><p class="mut" style="margin:6px 0 12px">Pas de balance : ta main sert de mesure. Elle est proportionnelle à ton corps, et tu l’as toujours avec toi.</p>
  <div class="grid2">${HAND.map(x=>`<div class="card" style="margin:0;padding:10px;background:var(--card2);box-shadow:none"><div style="background:#fff;border-radius:12px;padding:6px">${DRAW_HAND[x.k]}</div><b style="display:block;margin-top:6px">1 ${x.u} · ${x.n.toLowerCase()}</b><span class="xs mut">≈ ${x.kc} kcal${x.pr>=5?' · '+x.pr+' g prot.':''}</span><br><span class="xs">${x.h}</span></div>`).join('')}</div>
  <h3 style="margin-top:16px">Comment mesurer</h3><ul class="cues sm">
  <li><b>Paume</b> : la taille et l’épaisseur de ta paume, sans les doigts (un steak, un filet de poisson, 2-3 œufs).</li>
  <li><b>Poing</b> : le volume de ton poing fermé (une bonne portion de pâtes ou de riz cuits, une grosse pomme de terre).</li>
  <li><b>Pouce</b> : la taille de ton pouce entier (une cuillère à soupe d’huile, un morceau de fromage, une poignée de noix).</li>
  <li>Une portion plus petite ou plus grande ? Utilise les demi-portions.</li></ul>
  <h3 style="margin-top:14px">Exemple : une assiette de dîner</h3><p class="sm" style="margin:4px 0">1 paume de poulet + 1½ poing de riz + 1 poing de légumes + 1 pouce d’huile ≈ <b>${130+225+30+90} kcal</b>, 34 g de protéines.</p>
  ${per?(()=>{const pp=per>=700?2:1.5,ff=per>=700?1.5:1,cc=Math.max(1,Math.round((per-pp*130-30-ff*90)/150*2)/2),tot=pp*130+cc*150+30+ff*90,fr=v=>String(v).replace('.5','½').replace(/^0½/,'½');return `<p class="goal up sm">Pour ton objectif (≈ ${per} kcal par repas sur 4 repas) : <b>${fr(pp)} paume${pp>1?'s':''}</b> de protéines, <b>${fr(cc)} poing${cc>1?'s':''}</b> de féculents, 1 poing de légumes et <b>${fr(ff)} pouce${ff>1?'s':''}</b> de gras ≈ ${tot} kcal.</p>`})():''}
  <p class="mut xs">Valeurs moyennes pour un homme adulte : c’est une estimation (±20 %). L’évolution de ton poids dira s’il faut ajuster.</p>
  <button class="btn big" data-a="close" style="margin-top:6px">Compris</button>`)}
const nowHM=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const autoSlot=()=>{const h=new Date().getHours()+new Date().getMinutes()/60;return h<10.5?'matin':h<14.5?'midi':h>=17.5&&h<22?'soir':'snack'};
const handTot=()=>HAND.reduce((a,x)=>({kcal:a.kcal+hand[x.k]*x.kc,p:a.p+hand[x.k]*x.pr}),{kcal:0,p:0});
const mealId=(p,d)=>`repas-${p.id}-${d}`;
const mealDoc=(p,d)=>S.find(s=>s.id===mealId(p,d));
function needs(p){if(!p.age||!p.h||!p.kg)return null;const bmr=10*p.kg+6.25*p.h-5*p.age+(p.sex==='F'?-161:5),tdee=bmr*(1.45+0.05*(+p.days||2)),add={masse:300,hybride:250,seche:-400}[p.goal]||0;return {kc:Math.round((tdee+add)/50)*50,tdee:Math.round(tdee/50)*50,add,pmin:Math.round(p.kg*1.6),pmax:Math.round(p.kg*2.2)}}
function vRepas(p){const n=needs(p),doc=mealDoc(p,mealDay),items=doc?doc.items:[],tk=items.reduce((a,x)=>a+(+x.kcal||0),0),tp=items.reduce((a,x)=>a+(+x.p||0),0);
  const recent={};for(const s of S)if(s.pid===p.id&&s.type==='repas')for(const x of s.items){if(x.hand)continue;const k=x.n.toLowerCase();recent[k]=recent[k]||{...x,c:0};recent[k].c++}
  const fav=Object.values(recent).sort((a,b)=>b.c-a.c).slice(0,8);vRepas.fav=fav;
  const y=new Date(mealDay+'T12:00');y.setDate(y.getDate()-1);const yd=mealDoc(p,dstr(y)),ySlot=yd?yd.items.filter(x=>(x.slot||'midi')===mealSlot):[];
  const bar=(v,t)=>`<div class="meter ${t&&v>=t*.95?'ok':''}" style="height:10px;margin-top:6px"><i style="width:${t?Math.min(100,100*v/t):0}%"></i></div>`;
  const ht=handTot(),sl=SLOTS[mealSlot];
  const journal=Object.entries(SLOTS).map(([k,v])=>{const L=items.map((x,i)=>({...x,i})).filter(x=>(x.slot||'midi')===k).sort((a,b)=>(a.h||'').localeCompare(b.h||''));if(!L.length)return '';
    return `<div class="sec" style="margin-top:12px"><h2 style="font-size:18px">${v}</h2><span class="mut sm">${L.reduce((a,x)=>a+(+x.kcal||0),0)} kcal</span></div>`+L.map(x=>`<div class="meal"><span class="sp">${x.h?`<b class="num" style="font-size:16px">${esc(x.h)}</b> · `:''}${esc(x.n)}${x.g?` <span class="mut sm">${x.g} g</span>`:''}${x.hand?' <span class="tag">estimé</span>':''}</span><span class="num" style="font-size:18px">${x.kcal}</span><span class="mut xs">kcal<br>${kg(x.p)} g P</span><button class="chip" data-a="mDel" data-i="${x.i}" aria-label="Supprimer" style="min-height:34px;padding:0 10px">${I('x')}</button></div>`).join('')}).join('');
  return `<div class="row" style="margin:4px 0 10px;flex-wrap:nowrap"><button class="chip" data-a="mDay" data-v="-1" aria-label="Jour précédent">${I('back')}</button><h2 class="sp" style="text-align:center;font-size:24px">${mealDay===today()?'Aujourd’hui':fmtD(mealDay)}</h2><button class="chip" data-a="mDay" data-v="1" aria-label="Jour suivant" ${mealDay===today()?'style="visibility:hidden"':''}>${I('chev')}</button></div>
  ${n?`<div class="grid2"><div class="tile"><div class="k">Calories</div><div class="v">${tk.toLocaleString('fr-CH')}</div><div class="s">sur ${n.kc.toLocaleString('fr-CH')} kcal</div>${bar(tk,n.kc)}</div><div class="tile"><div class="k">Protéines</div><div class="v">${Math.round(tp)} g</div><div class="s">objectif ${n.pmin}–${n.pmax} g</div>${bar(tp,n.pmin)}</div></div>`:'<div class="card mut">Renseigne âge, taille et poids dans Moi → Mon profil pour voir tes objectifs.</div>'}
  <div class="seg" style="margin-top:14px">${Object.entries(SLOTS).map(([k,v])=>`<button class="${mealSlot===k?'on':''}" data-a="mSlot" data-v="${k}">${v}</button>`).join('')}</div>
  ${mealSlot==='snack'?`<div class="card row" style="flex-wrap:nowrap;padding:10px 14px"><span class="sp">Heure de la collation</span><input id="snackH" type="time" value="${snackH||nowHM()}" style="width:120px"></div>`:''}
  <div class="card"><div class="row"><h2 class="sp" style="font-size:21px">Ajouter un aliment</h2><button class="chip" data-a="scan">${I('barcode')} Scanner</button></div><p class="mut xs" style="margin:2px 0 8px">Fruit, plat, snack… compté à l’unité, sans peser.</p>
  <input id="fQ" placeholder="pomme, kebab, pizza, croissant…" autocomplete="off" enterkeyhint="search" value="${esc(foodQ)}">
  <div class="quick" style="margin-top:8px">${[...new Set(FOODS.map(f=>f.c))].map(c=>`<button class="chip ${foodCat===c?'on':''}" data-a="fCat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  <div class="res" id="fRes">${foodList()}</div><div class="res" id="offRes"></div></div>
  <div class="card"><div class="row"><h2 class="sp" style="font-size:21px">Estimer avec la main</h2><button class="chip" data-a="help" data-k="main">${I('info')} Comment ?</button></div>
  ${HAND.map(x=>`<div class="row" style="flex-wrap:nowrap;padding:8px 0;border-top:1px solid var(--line)"><span class="sp"><b>${x.n}</b> <span class="mut sm">· ${x.u}s</span><br><span class="mut xs">${x.h}</span></span><div class="stp" style="width:132px;height:46px;flex:none"><button data-a="hand" data-k="${x.k}" data-v="-0.5" style="height:46px" aria-label="moins">−</button><input value="${kg(hand[x.k])}" readonly tabindex="-1" aria-label="${x.n}" style="height:46px"><button data-a="hand" data-k="${x.k}" data-v="0.5" style="height:46px" aria-label="plus">+</button></div></div>`).join('')}
  <button class="btn pri big" data-a="handAdd" style="margin-top:10px" ${ht.kcal?'':'disabled'}>${ht.kcal?`Ajouter ${AU(mealSlot)} · ≈ ${ht.kcal} kcal`:`Compte tes portions ${mealSlot==='snack'?'de la collation':'du '+sl.toLowerCase()}`}</button></div>
  ${fav.length||ySlot.length?`<div class="card"><h3>En un tap</h3>${ySlot.length?`<button class="btn ghost big" data-a="copyY" style="margin-top:8px">Reprendre ${mealSlot==='snack'?'la collation':'le '+sl.toLowerCase()} d’hier · ${ySlot.reduce((a,x)=>a+(+x.kcal||0),0)} kcal</button>`:''}${fav.length?`<div class="row" style="margin-top:10px">${fav.map((x,i)=>`<button class="chip" data-a="favAdd" data-i="${i}">${esc(x.n)} · ${x.kcal}</button>`).join('')}</div>`:''}</div>`:''}
  <details class="card"><summary>${I('plus')} Saisie libre (kcal connues)</summary><div class="grid3" style="margin-top:8px"><input id="qN" placeholder="Nom"><input id="qK" inputmode="numeric" placeholder="kcal"><input id="qP" inputmode="decimal" placeholder="prot. g"></div><button class="btn big" data-a="qAdd" style="margin-top:8px">Ajouter</button></details>
  ${items.length?`<div class="card" style="padding:6px 14px 10px">${journal}</div>`:'<div class="card empty"><b>Rien de noté</b>Commence par ton prochain repas.</div>'}`;
}
function addMeal(x){const p=prof(),doc=mealDoc(p,mealDay)||{id:mealId(p,mealDay),pid:p.id,ts:new Date(mealDay+'T12:00').getTime(),date:mealDay,type:'repas',items:[]};
  const it={n:String(x.n).slice(0,60),kcal:Math.round(+x.kcal||0),p:r2(+x.p||0),slot:x.slot||mealSlot};if(x.g)it.g=Math.round(x.g);if(x.hand)it.hand=x.hand;
  if(it.slot==='snack')it.h=x.h||($('#snackH')?.value)||nowHM();
  addSession({...doc,items:[...doc.items,it]});render();toast('Ajouté '+AU(it.slot))}
let offHits=[];
async function offSearch(){const q=($('#fQ')||{}).value?.trim()||foodQ.trim();$('#fRes')&&($('#fRes').innerHTML='');if(!q)return;const res=$('#offRes');res.innerHTML='<p class="mut">Recherche…</p>';
  try{const r=await fetch('https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&json=1&page_size=12&fields=product_name,brands,nutriments,serving_quantity&search_terms='+encodeURIComponent(q));const j=await r.json();
    offHits=(j.products||[]).filter(x=>x.product_name&&x.nutriments&&x.nutriments['energy-kcal_100g']!=null);
    res.innerHTML=offHits.length?offHits.map((x,i)=>`<button data-a="offPick" data-i="${i}"><b>${esc(x.product_name)}</b> <span class="mut sm">${esc(x.brands||'')} · ${Math.round(x.nutriments['energy-kcal_100g'])} kcal / ${kg(r2(x.nutriments.proteins_100g||0))} g P pour 100 g</span></button>`).join(''):'<p class="mut">Rien trouvé. Utilise la saisie rapide.</p>'}
  catch(e){res.innerHTML='<p class="mut">Recherche impossible (pas de réseau ?). Utilise la saisie rapide.</p>'}}

/* ---------- Progrès ---------- */
function vProgres(p){
  const mine=S.filter(s=>s.pid===p.id&&isMuscu(s)),mo=today().slice(0,7),month=S.filter(s=>s.pid===p.id&&s.type!=='repas'&&s.date.slice(0,7)===mo);
  const prM=month.filter(isMuscu).reduce((a,s)=>a+(s.prs||[]).length,0),W=weekly(p,52);let streak=0;for(let i=W.length-1;i>=0;i--){if(W[i].n>=2)streak++;else if(i===W.length-1)continue;else break}
  const w=p.weights||[],lw=w[w.length-1],rec=w.filter(x=>Date.now()-new Date(x.d)<=56*864e5),tr=rec.length>1?(lw.kg-rec[0].kg)/(((new Date(lw.d)-new Date(rec[0].d))/864e5)||1)*7:null;
  const tiles=`<div class="grid2" style="margin-bottom:12px"><div class="tile"><div class="k">Séances ce mois</div><div class="v">${month.length}</div><div class="s">${month.filter(isMuscu).length} muscu · ${month.filter(isCardio).length} cardio</div></div>
  <div class="tile"><div class="k">Régularité</div><div class="v">${streak} sem.</div><div class="s">d’affilée à 2 séances ou plus</div></div>
  <div class="tile"><div class="k">Poids</div><div class="v">${lw?kg(lw.kg)+' kg':'—'}</div><div class="s">${tr!=null?(tr>=0?'+':'')+kg(r2(tr))+' kg / semaine':'pèse-toi 2-3 fois par semaine'}</div></div>
  <div class="tile"><div class="k">Records ce mois</div><div class="v">${prM}</div><div class="s">${prM?'bien joué':'le prochain arrive'}</div></div></div>`;
  const segs=`<div class="seg">${[['force','Force'],['volume','Volume'],['corps','Corps'],['tests','Tests']].map(([k,n])=>`<button class="${seg===k?'on':''}" data-a="seg" data-v="${k}">${n}</button>`).join('')}</div>`;
  let body='';
  if(seg==='volume'){const Wk=weekly(p);CH.vol={kind:'bar',series:[{pts:Wk.map(x=>({t:x.t,v:x.vol}))}]};const sm=setsByMuscle(p),ML=['pecs','dorsaux','dos','epaules','arriere','biceps','triceps','quads','ischios','fessiers','mollets','abdos'];
    body=calendar(p)+`<div class="card"><div class="row"><h2 class="sp" style="font-size:22px">Séries par muscle · 7 jours</h2>${help('muscle')}</div>
    ${ML.map(k=>{const v=sm[k]||0;return `<div class="row" style="margin-top:7px;flex-wrap:nowrap"><span style="width:112px;flex:none;font-size:14px">${MN[k].replace(' (avant/côté)','')}</span><div class="meter ${v>=10?'ok':''}" style="flex:1;height:12px;background:linear-gradient(90deg,var(--steel) 40%,var(--nb) 40% 80%,var(--steel) 80%)"><i style="width:${Math.min(100,v*4)}%"></i></div><span class="num" style="width:30px;text-align:right;font-size:18px">${kg(v)}</span></div>`}).join('')}
    <p class="mut xs" style="margin:8px 0 0">Zone grise : 10 à 20 séries, le repère pour la masse.</p></div>
    <div class="card"><h2 style="font-size:22px">Tonnage par semaine</h2><div class="fig" data-c="vol"><svg></svg></div></div>`}
  else if(seg==='corps')body=vCorps(p);
  else if(seg==='tests')body=tfaBlock(p)+vGren(p);
  else{const other=otherId(p.id),on=P[other]?.name||'l’autre';
    const exs=[...new Set(mine.flatMap(s=>(s.items||[]).map(i=>i.ex)))].filter(x=>EX[x]&&EX[x].k!=='temps');
    if(!progEx||!exs.includes(progEx))progEx=exs[0]||null;
    const recs=exs.map(ex=>{let b=null,d=null;for(const s of mine)for(const it of s.items||[])if(it.ex===ex)for(const st of work(it.sets))if(!b||e1(st.w,st.r)>e1(b.w,b.r)||(st.w===b.w&&st.r>b.r)){b=st;d=s.date}return {ex,b,d}}).filter(x=>x.b).sort((a,b)=>e1(b.b.w,b.b.r)-e1(a.b.w,a.b.r));
    if(progEx){const ser=[{c:COL[0],pts:exSeries(p.id,progEx,metric)}];if(cmp&&other)ser.push({c:COL[1],pts:exSeries(other,progEx,metric)});CH.ex={kind:'line',series:ser}}
    const first=progEx?exSeries(p.id,progEx,'e1'):[],gain=first.length>1?r2(first[first.length-1].v-first[0].v):null;
    body=exs.length?`<div class="card"><select data-a="progEx" aria-label="Exercice">${exs.sort((a,b)=>EX[a].n.localeCompare(EX[b].n)).map(x=>`<option value="${x}" ${x===progEx?'selected':''}>${esc(EX[x].n)}</option>`).join('')}</select>
     <div class="row" style="margin:10px 0 0">${[['e1','1RM estimé'],['w','Charge max'],['v','Volume']].map(([k,n])=>`<button class="chip ${metric===k?'on':''}" data-a="metric" data-v="${k}">${n}</button>`).join('')}</div>
     ${gain!=null?`<p style="margin:12px 0 0"><span class="num" style="font-size:32px;color:${gain>=0?'var(--ok)':'var(--red)'}">${gain>=0?'+':''}${kg(gain)} kg</span> <span class="mut sm">de 1RM estimé depuis le début</span></p>`:''}
     <div class="fig" data-c="ex"><svg></svg></div>
     <div class="row"><button class="link" data-a="help" data-k="e1rm">C’est quoi le 1RM ?</button><span class="sp"></span>${other?`<button class="chip ${cmp?'on':''}" data-a="cmp">Comparer avec ${esc(on)}</button>`:''}${cmp&&other?`<span class="leg"><span><i style="background:${COL[0]}"></i>${esc(p.name)}</span><span><i style="background:${COL[1]}"></i>${esc(on)}</span></span>`:''}</div></div>
     <div class="sec"><h2>Records</h2></div><div class="card" style="padding:6px 14px"><table><tr><th>Exercice</th><th class="r">Meilleure série</th></tr>${recs.slice(0,allRecs?999:8).map(x=>{const pdc=EX[x.ex].k==='pdc'&&!x.b.w;return `<tr><td>${esc(EX[x.ex].n)}<br><span class="mut xs">${fmtDs(x.d)}</span></td><td class="r"><b>${pdc?x.b.r+' rép.':kg(x.b.w)+' × '+x.b.r}</b>${pdc?'':`<br><span class="mut xs">1RM ≈ ${Math.round(e1(x.b.w,x.b.r))} kg</span>`}</td></tr>`}).join('')}</table>
     ${recs.length>8?`<button class="link" data-a="allRecs" style="margin:4px 0 6px">${allRecs?'Voir moins':'Voir les '+recs.length+' records'}</button>`:''}</div>`
     :'<div class="card empty"><b>Pas encore de courbe</b>Termine une séance pour suivre ta force.</div>'}
  return tiles+segs+body;
}

/* ---------- Moi ---------- */
function vMoi(p){if(page)return ({profil:pgProfil,programme:pgProgramme,grenadier:pgGren,nutrition:pgNutri,historique:pgHist,reglages:pgReglages,donnees:pgDonnees}[page]||(()=>''))(p);
  const pr=prog(p),n=needs(p),tests=new Set(S.filter(s=>s.pid===p.id&&s.type==='test').flatMap(s=>Object.keys(s.res||{}))),nb=S.filter(s=>s.pid===p.id&&s.type!=='repas').length;
  const mi=(pg,ic,t,d,red)=>`<button class="mi" data-a="goPage" data-p="${pg}"><span class="ic ${red?'red':''}">${I(ic)}</span><span class="t">${t}</span><span class="d">${d||''}</span>${I('chev')}</button>`;
  return `<div class="card row" style="gap:14px"><span class="avatar me" style="width:54px;height:54px;font-size:22px">${initial(p.name)}</span><span class="sp"><h2 style="font-size:26px">${esc(p.name)}</h2><span class="mut sm">${[p.h&&p.h+' cm',p.kg&&kg(p.kg)+' kg',LEVELS[p.level]].filter(Boolean).join(' · ')}</span></span></div>
  <div class="menu">${mi('profil','user','Mon profil',GOALS[p.goal]||'')}${mi('programme','list',sharing(p)?'Programme commun':'Programme',pr.days.length+' séances')}${mi('grenadier','shield','Tests physiques',(()=>{const t=S.find(s=>s.pid===p.id&&s.type==='tfa');return t?t.total+' / 125 pts':'TFA et grenadier'})(),true)}</div>
  <div class="menu">${mi('nutrition','pill','Nutrition et suppléments',n?n.kc.toLocaleString('fr-CH')+' kcal':'')}${mi('historique','history','Historique',nb+' entrées')}</div>
  <div class="menu">${mi('reglages','sliders','Réglages','')}${mi('donnees','download','Mes données et compte','')}</div>
  <p class="mut xs" style="text-align:center">Carnet · version ${APP_V}</p>`}
function pgProfil(p){const sel=(f,o,v)=>`<select data-pf="${f}">${Object.entries(o).map(([k,nm])=>`<option value="${k}" ${String(v)===k?'selected':''}>${esc(nm)}</option>`).join('')}</select>`;
  const inp=(f,l,t='text')=>`<label><span class="lbl">${l}</span><input data-pf="${f}" type="${t}" ${t==='number'?'inputmode="decimal"':''} value="${esc(p[f]??'')}"></label>`;
  return `<div class="card"><div class="grid2">${inp('name','Prénom')}<label><span class="lbl">Sexe</span>${sel('sex',{H:'Homme',F:'Femme'},p.sex)}</label>${inp('age','Âge','number')}${inp('h','Taille (cm)','number')}${inp('kg','Poids (kg)','number')}<label><span class="lbl">Niveau muscu</span>${sel('level',LEVELS,p.level)}</label></div></div>
  <div class="card"><div class="grid2"><label><span class="lbl">Objectif</span>${sel('goal',GOALS,p.goal)}</label><label><span class="lbl">Séances muscu / sem.</span>${sel('days',{2:'2',3:'3'},p.days)}</label></div><p class="mut xs" style="margin:8px 0 0">Enregistré automatiquement.</p></div>`}
function pgProgramme(p){const pr=prog(p),opts=Object.values(EX).sort((a,b)=>a.m.localeCompare(b.m)||a.n.localeCompare(b.n)),oth=P[otherId(p.id)]?.name||'l’autre';
  return `${P.shared&&P.shared.program?`<div class="card"><label class="switch"><input type="checkbox" data-a="shareTgl" ${sharing(p)?'checked':''}><span class="sp">Même programme que ${esc(oth)}</span></label><p class="mut xs" style="margin:0">${sharing(p)?'Une modification change le programme pour vous deux. Charges et séance recommandée restent personnelles.':'Ton programme est personnel.'}${p.level==='debutant'?' Débutant : 3 séries max par exercice.':''}</p></div>`:''}
  ${pr.days.map((d,di)=>`<div class="sec"><h2>${esc(d.name)}</h2><button class="link" data-a="addItem" data-d="${di}">+ Ajouter</button></div><div class="card" style="padding:4px 14px">${d.items.map((it,ii)=>`<div style="padding:10px 0;${ii?'border-top:1px solid var(--line)':''}"><div class="row" style="flex-wrap:nowrap"><select data-pg="ex" data-d="${di}" data-i="${ii}" style="flex:1">${[it.ex,...EX[it.ex].alt.filter(a=>a!==it.ex),...opts.map(o=>o.id).filter(id=>id!==it.ex&&!EX[it.ex].alt.includes(id))].map(id=>`<option value="${id}" ${id===it.ex?'selected':''}>${esc(EX[id].n)}</option>`).join('')}</select><button class="chip" data-a="mvItem" data-d="${di}" data-i="${ii}" aria-label="Monter" ${ii?'':'style="visibility:hidden"'}>↑</button><button class="chip" data-a="rmItem" data-d="${di}" data-i="${ii}" aria-label="Retirer">${I('x')}</button></div>
   <div class="grid3" style="margin-top:6px"><label><span class="lbl">Séries</span><input data-pg="sets" data-d="${di}" data-i="${ii}" inputmode="numeric" value="${it.sets}"></label><label><span class="lbl">Rép. min</span><input data-pg="rmin" data-d="${di}" data-i="${ii}" inputmode="numeric" value="${it.rmin}"></label><label><span class="lbl">Rép. max</span><input data-pg="rmax" data-d="${di}" data-i="${ii}" inputmode="numeric" value="${it.rmax}"></label></div></div>`).join('')}</div>`).join('')}
  <button class="btn ghost big" data-a="regen" style="margin-top:6px">Régénérer un programme automatique</button>`}
const tsec=v=>{const[a,b]=String(v).split(':');return (+a||0)*60+(+b||0)};
function tfaPts(d,v,mode){if(v==null||v==='')return null;const t=d.id==='course'?d.t[mode||'piste'].map(tsec):d.t,x=d.id==='course'?(typeof v==='number'?v:parseT(v)):num(v);for(let i=0;i<25;i++)if(x>=t[i]-1e-9)return 25-i;return 0}
function tfaBlock(p){const L=S.filter(s=>s.pid===p.id&&s.type==='tfa'),last=L[0],dist=TFA_DIST[p.sex==='F'?'F':'H'],goal=p.tfaGoal||dist[1][0];
  CH.tfa={kind:'line',target:goal,series:[{c:COL[0],pts:L.map(s=>({t:s.ts,v:s.total})).reverse()}]};
  return `<div class="card"><div class="row"><span class="sp"><span class="mut sm">Recrutement</span><h2 style="font-size:24px">Test de fitness de l’armée</h2></span>${help('tfa')}</div>
  ${last?`<div class="row" style="margin:8px 0 4px;align-items:baseline"><span class="num" style="font-size:48px">${last.total}</span><span class="mut">/ 125 points · ${fmtD(last.date)}</span></div>
   <div class="meter ${last.total>=goal?'ok':''}" style="height:12px"><i style="width:${Math.min(100,100*last.total/125)}%"></i></div>
   <p class="sm" style="margin:6px 0 0">${last.total>=goal?'Objectif atteint 🎯':`Encore <b>${goal-last.total} points</b> pour ton objectif de ${goal}.`} ${dist.filter(d=>last.total>=d[0]).map(d=>`<span class="tag ok">${d[1]}</span>`).join(' ')}</p>
   <ul class="list" style="margin-top:8px">${TFA.map(d=>{const pt=last.pts[d.id];return `<li><span class="sp">${esc(d.n)}<br><span class="mut xs">${d.id==='course'?esc(last.res.course||'—')+' ('+(last.res.mode==='navette'?'navette':'piste')+')':esc(String(last.res[d.id]??'—').replace('.',','))+' '+d.u}</span></span><span class="num" style="font-size:22px">${pt??'—'}</span><span class="mut xs">/25</span></li>`}).join('')}</ul>
   ${L.length>1?'<div class="fig" data-c="tfa" style="min-height:160px"><svg></svg></div>':''}`:'<p class="mut" style="margin:6px 0 10px">Fais le test (ou un test blanc à l’entraînement) pour voir tes points.</p>'}
  <div class="row" style="margin-top:10px;flex-wrap:nowrap"><button class="btn pri big" data-a="tfaNew" style="flex:1">Saisir un test</button></div>
  <div class="row" style="margin-top:10px;flex-wrap:nowrap"><span class="sp sm">Mon objectif de points</span><input data-pf="tfaGoal" type="number" inputmode="numeric" value="${esc(goal)}" style="width:90px"></div></div>`}
function tfaSheet(){const p=prof();sheet(`<h2>Test de fitness de l’armée</h2><p class="mut sm">Les points se calculent pendant que tu saisis (barème officiel, 25 points max par discipline).</p>
  ${TFA.map(d=>`<label style="display:block;margin-top:12px"><span class="lbl"><b style="color:var(--ink)">${esc(d.n)}</b> · ${d.u==='temps'?'min:s':d.u}</span>
   ${d.id==='course'?`<div class="seg" style="margin:4px 0 6px"><button class="on" data-a="tfaMode" data-v="piste">Piste</button><button data-a="tfaMode" data-v="navette">Navette 20 m</button></div>`:''}
   <div class="row" style="flex-wrap:nowrap"><input id="tfa_${d.id}" data-tfa="${d.id}" ${d.u==='temps'?'':'inputmode="decimal"'} placeholder="${d.ph}"><span class="num" id="tfp_${d.id}" style="width:64px;text-align:right;font-size:22px">—</span></div><span class="mut xs">${esc(d.h)}</span></label>`).join('')}
  <div class="row" style="margin:14px 0 4px;align-items:baseline"><span class="sp">Total</span><span class="num" id="tfaTot" style="font-size:36px">0</span><span class="mut">/ 125</span></div>
  <button class="btn pri big" data-a="tfaSave">Enregistrer</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`);tfaMode='piste'}
let tfaMode='piste';
function tfaCalc(){let tot=0;const out={};for(const d of TFA){const el=$('#tfa_'+d.id);if(!el)return null;const v=el.value.trim(),pt=v?tfaPts(d,d.id==='course'?parseT(v):v,tfaMode):null;out[d.id]=pt;tot+=pt||0;const o=$('#tfp_'+d.id);if(o)o.textContent=pt==null?'—':pt+' pts'}const t=$('#tfaTot');if(t)t.textContent=tot;return {pts:out,total:tot}}
function pgGren(p){return tfaBlock(p)+vGren(p)}
function pgNutri(p){const n=needs(p);return `<div class="card"><div class="row"><h2 class="sp" style="font-size:22px">Besoins du jour</h2>${help('nutri')}</div>${n?`<div class="grid2" style="margin-top:8px"><div><span class="num" style="font-size:34px">${n.kc.toLocaleString('fr-CH')}</span><br><span class="mut sm">kcal / jour</span></div><div><span class="num" style="font-size:34px">${n.pmin}–${n.pmax} g</span><br><span class="mut sm">protéines / jour</span></div></div><p class="mut xs" style="margin:8px 0 0">Maintien ≈ ${n.tdee.toLocaleString('fr-CH')} kcal${n.add?`, ${n.add>0?'+':''}${n.add} pour ton objectif`:''}.</p>`:'<p class="mut">Renseigne âge, taille et poids dans Mon profil.</p>'}</div>
  <div class="sec"><h2>Suppléments</h2></div><div class="card" style="padding:4px 14px"><ul class="list">
  <li><span class="tag ok">Prouvé</span><span><b>Créatine monohydrate</b><br><span class="mut sm">3-5 g par jour, tous les jours</span></span></li>
  <li><span class="tag ok">Prouvé</span><span><b>Protéines en poudre</b><br><span class="mut sm">seulement si l’assiette ne suffit pas</span></span></li>
  <li><span class="tag">Utile</span><span><b>Caféine</b><br><span class="mut sm">3-6 mg/kg, 1 h avant, jamais le soir</span></span></li>
  <li><span class="tag">Si carence</span><span><b>Vitamine D</b><br><span class="mut sm">en hiver, après une prise de sang</span></span></li>
  <li><span class="tag red">Inutile</span><span><b>BCAA, brûle-graisses, boosters</b></span></li></ul></div>
  <p class="mut xs">Repères de l’International Society of Sports Nutrition. Pas un avis médical.</p>`}
function pgHist(p){const L=S.filter(s=>s.type!=='repas'&&(histAll||s.pid===p.id));let cur='',out='';
  for(const s of L.slice(0,150)){const m=new Date(s.date+'T12:00').toLocaleDateString('fr-CH',{month:'long',year:'numeric'});if(m!==cur){if(cur)out+='</ul></div>';cur=m;out+=`<div class="sec"><h2 style="text-transform:capitalize">${m}</h2></div><div class="card" style="padding:4px 14px"><ul class="list">`}out+=feedItem(s)}
  if(cur)out+='</ul></div>';
  return `<div class="seg"><button class="${histAll?'':'on'}" data-a="histAll" data-v="0">Moi</button><button class="${histAll?'on':''}" data-a="histAll" data-v="1">Nous deux</button></div>${out||'<div class="card empty"><b>Rien pour l’instant</b>Tes séances apparaîtront ici.</div>'}`}
function pgReglages(){return `<div class="card"><label class="switch"><input type="checkbox" data-a="optAwake" ${LS.get('awake')!==false?'checked':''}><span class="sp">Garder l’écran allumé pendant la séance</span></label><p class="mut xs" style="margin:0">L’iPhone ne se verrouille pas tant qu’une séance est en cours (iOS 18.4 ou plus récent).</p></div>
  <div class="card"><label class="switch"><input type="checkbox" data-a="optClock" ${LS.get('clock')?'checked':''}><span class="sp">Lancer aussi le minuteur Horloge</span></label><p class="mut xs" style="margin:0 0 8px">Affiche le repos sur l’écran verrouillé, via l’app Raccourcis. L’iPhone bascule une seconde vers Raccourcis à chaque série.</p>
  <details><summary>${I('info')} Créer le raccourci « Repos » (une seule fois)</summary><ol class="sm mut" style="margin:6px 0 0;padding-left:18px"><li>Ouvre l’app Raccourcis, touche +.</li><li>Ajoute l’action « Démarrer le minuteur ».</li><li>Durée : touche le champ, choisis « Entrée du raccourci », unité « secondes ».</li><li>Nomme le raccourci exactement « Repos ».</li></ol></details></div>`}
function pgDonnees(p){return `<div class="card"><h2 style="font-size:22px">Exporter</h2><p class="mut sm" style="margin:4px 0 10px">Une copie de ton historique, à garder où tu veux.</p><div class="grid2"><button class="btn" data-a="exportCsv">${I('download')} Excel / CSV</button><button class="btn" data-a="exportJson">${I('download')} Sauvegarde</button></div></div>
  <div class="card"><h2 style="font-size:22px">Compte</h2><p class="mut sm" style="margin:4px 0 10px">Connecté avec ${esc(loginEmail||'ton e-mail')}.</p><button class="btn ghost big" data-a="lgOut">Se déconnecter</button></div>
  <p class="mut xs" style="text-align:center">Carnet · version ${APP_V}</p>`}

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
A.iAm=b=>{pid=b.dataset.id;LS.set('pid',pid);LS.set('pidSet',true);closeSheet();loadAct();render(true);toast('Profil : '+P[pid].name)};
A.who=b=>{pid=b.dataset.id;LS.set('pid',pid);loadAct();tmr=null;seance.day=null;focus=false;render(true)};
A.tab=b=>{tab=b.dataset.id;page=tab===('moi')&&tab===LS.get('tab')?null:page;if(tab!=='moi')page=null;LS.set('tab',tab);render(true);window.scrollTo(0,0)};
A.close=()=>closeSheet();
A.seg=b=>{seg=b.dataset.v;render(true)};
A.help=b=>{if(b.dataset.k==='main'){handSheet();return}const h=HELP[b.dataset.k];sheet(`<h2>${h[0]}</h2><p style="margin:10px 0 16px">${h[1]}</p><button class="btn big" data-a="close">Compris</button>`)};
A.goPage=b=>{tab='moi';page=b.dataset.p;LS.set('tab',tab);render(true);window.scrollTo(0,0)};
A.pageBack=()=>{page=null;render(true);window.scrollTo(0,0)};
A.goRepas=()=>{tab='repas';LS.set('tab',tab);render(true);window.scrollTo(0,0)};
A.goProg=()=>{tab='progres';LS.set('tab',tab);render(true);window.scrollTo(0,0)};
A.histAll=b=>{histAll=b.dataset.v==='1';render()};
A.preview=b=>previewSheet(+b.dataset.i);
A.resume=()=>{focus=true;LS.set('focus',true);render(true);window.scrollTo(0,0)};
A.leave=()=>{focus=false;LS.set('focus',false);tmr=null;clearInterval(tick);render(true);toast('Séance en pause : reprends-la depuis Aujourd’hui')};
A.goEx=b=>{act.open=+b.dataset.i;act.eff=null;saveAct();render();window.scrollTo(0,0)};
A.weigh=()=>sheet(`<h2>Pesée du jour</h2><p class="mut sm">Le matin à jeun, c’est le plus fiable.</p><input id="bwIn" inputmode="decimal" placeholder="${esc(prof().kg||'kg')}" style="margin:10px 0"><button class="btn pri big" data-a="addBw">Enregistrer</button>`);
A.pickday=b=>{seance.day=+b.dataset.i;render()};
A.start=b=>startSession(+b.dataset.i);
A.startFree=()=>{act={pid:pid,day:-1,name:'Séance libre',start:Date.now(),open:0,items:[]};focus=true;LS.set('focus',true);saveAct();render(true);exPicker('data-ctx="act"')};
A.info=b=>infoSheet(+b.dataset.d,+b.dataset.i);
A._open=b=>{const i=+b.dataset.i;act.open=act.open===i?-1:i;act.eff=null;saveAct();render();const el=document.querySelectorAll('.ex')[i];el&&el.scrollIntoView({block:'start',behavior:'smooth'})};
A._next=b=>{const i=+b.dataset.i;act.open=i+1;act.eff=null;saveAct();render();const el=document.querySelectorAll('.ex')[i+1];el&&el.scrollIntoView({block:'start',behavior:'smooth'})};
A.cancel=()=>sheet(`<h2>Annuler la séance ?</h2><p class="mut">Les séries saisies seront perdues.</p><button class="btn pri big" data-a="cancelOk" style="margin-top:10px">Oui, annuler</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Continuer la séance</button>`);
A.cancelOk=()=>{act=null;focus=false;LS.set('focus',false);LS.set(actKey(),null);tmr=null;clearInterval(tick);closeSheet();render(true)};
const stepAct=(b,a)=>{const i=+b.dataset.i,j=+b.dataset.j,it=act.items[i],r=it.rows[j],e=EX[it.ex];
  if(a[0]==='w'){let w=num(r.w);const st=e.k==='barre'?2.5:e.k==='mach'?2.5:step(it.ex,a==='w-'?w-0.01:w);w=(e.k==='barre'&&w<BAR&&a==='w+')?BAR:Math.max(0,r2(w+(a==='w+'?st:-st)));r.w=w;for(let k=j+1;k<it.rows.length;k++)if(!it.rows[k].done)it.rows[k].w=w}
  else if(a[0]==='r'){const st=e.k==='temps'?5:1;r.r=Math.max(0,(+r.r||0)+(a==='r+'?st:-st))}
  else{const d=r.d[+b.dataset.k];if(a[1]==='w'){const st=e.k==='halt'&&num(d.w)<=10?1:2.5;d.w=Math.max(0,r2(num(d.w)+(a==='dw+'?st:-st)))}else d.r=Math.max(0,(+d.r||0)+(a==='dr+'?1:-1))}
  saveAct();render()};
['w-','w+','r-','r+','dw-','dw+','dr-','dr+'].forEach(a=>A[a]=b=>stepAct(b,a));
A.done=b=>{const i=+b.dataset.i,j=+b.dataset.j,it=act.items[i],r=it.rows[j];r.done=!r.done;act.eff=r.done?i+'-'+j:null;saveAct();if(r.done)startRest(it.ex);render();if(r.done&&it.rows.every(x=>x.done)&&i<act.items.length-1)toast('Exercice terminé · Suivant quand tu es prêt')};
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
  act.items.push(mkItem(prof(),{ex,sets:3,rmin:8,rmax:12}));act.open=act.items.length-1;saveAct();closeSheet();render();window.scrollTo(0,0)};
A.finish=()=>{const left=act.items.reduce((a,it)=>a+it.rows.filter(r=>!r.done).length,0),done=act.items.reduce((a,it)=>a+it.rows.filter(r=>r.done).length,0);
  if(!left){finish();return}
  sheet(`<h2>Terminer la séance ?</h2><p class="mut">${done} série${done>1?'s':''} cochée${done>1?'s':''}, <b>${left} non cochée${left>1?'s':''}</b> : celles-ci ne seront pas enregistrées.</p><button class="btn dark big" data-a="close" style="margin-top:12px">Continuer la séance</button><button class="btn ghost big" data-a="finishOk" style="margin-top:8px">Terminer quand même</button>`)};
A.finishOk=()=>{closeSheet();finish()};
A.radd=b=>{tmr.end+=(+b.dataset.v)*1000;tmr.total=Math.max(tmr.total,(tmr.end-Date.now())/1000);renderTimer()};
A.rskip=()=>{tmr.fb=true;clearInterval(tick);renderTimer()};
A.rfb=b=>{const v=+b.dataset.v,ex=tmr.ex;if(v){upd(q=>{q.rest=q.rest||{};q.rest[ex]=Math.max(-90,Math.min(120,(q.rest[ex]||0)+v))});toast(`Repos ${EX[ex].n} : ${fmtT(restFor(prof(),ex))} la prochaine fois`)}tmr=null;clearInterval(tick);renderTimer()};
A.cardio=b=>cardioSheet(b.dataset.t);
A.saveCardio=b=>{const p=prof(),t=b.dataset.t,dist=num($('#cDist').value),dur=parseT($('#cDur').value);if(!dist&&!dur){toast('Indique au moins la distance ou la durée');return}
  const d=$('#cDate').value||today();addSession({id:nid(),pid:p.id,ts:d===today()?Date.now():new Date(d+'T12:00').getTime(),date:d,type:t,dist,dur,rpe:+$('#cRpe').value||null,note:$('#cNote').value.slice(0,200)});closeSheet();render();toast('Enregistré')};
A.test=()=>sheet(`<h2>Quel test ?</h2><button class="tile" data-a="tfaNew" style="margin-top:12px"><div class="v" style="font-size:22px">Test de recrutement (TFA)</div><div class="s">5 disciplines · points sur 125</div></button><button class="tile" data-a="testGren" style="margin-top:10px"><div class="v" style="font-size:22px">Repères grenadier</div><div class="s">pompes, tractions, nage 200 m…</div></button>`);
A.testGren=()=>testSheet();
A.saveTest=()=>{const res={};for(const t of TESTS){const v=$('#t_'+t.id).value.trim();if(v)res[t.id]=t.time?parseT(v):+v}if(!Object.keys(res).length){toast('Aucun résultat saisi');return}
  addSession({id:nid(),pid:pid,ts:Date.now(),date:today(),type:'test',res});closeSheet();render();toast('Test enregistré')};
A.openS=b=>sessionSheet(b.dataset.id);
A.edDel=b=>{const s=JSON.parse(JSON.stringify(S.find(x=>x.id===b.dataset.id)));s.items[+b.dataset.i].sets.splice(+b.dataset.j,1);s.items=s.items.filter(it=>it.sets.length);s.vol=volOf(s.items);addSession(s);sessionSheet(s.id);render()};
A.edSave=b=>{const s=JSON.parse(JSON.stringify(S.find(x=>x.id===b.dataset.id)));document.querySelectorAll('[data-ed]').forEach(el=>{const x=s.items[+el.dataset.i].sets[+el.dataset.j];if(el.dataset.ed==='w')x.w=num(el.value);else x.r=+el.value||0});s.vol=volOf(s.items);addSession(s);closeSheet();render();toast('Corrections enregistrées')};
A.delS=b=>sheet(`<h2>Supprimer cette entrée ?</h2><p class="mut">Action définitive.</p><button class="btn pri big" data-a="delOk" data-id="${esc(b.dataset.id)}" style="margin-top:10px">Supprimer</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`);
A.mergeS=b=>{const s=S.find(x=>x.id===b.dataset.id),o=S.find(x=>x.id!==s.id&&x.pid===s.pid&&isMuscu(x)&&x.date===s.date),n=L=>(L.items||[]).reduce((a,i)=>a+i.sets.length,0);
  sheet(`<h2>Fusionner les séances ?</h2><p class="mut">${esc(P[s.pid].name)}, ${fmtD(s.date)} : « ${esc(s.name)} » (${n(s)} séries) et « ${esc(o.name)} » (${n(o)} séries) deviendront une seule séance de ${n(s)+n(o)} séries.</p><button class="btn pri big" data-a="mergeOk" data-id="${esc(s.id)}" data-o="${esc(o.id)}" style="margin-top:10px">Fusionner</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`)};
A.mergeOk=b=>{const x=JSON.parse(JSON.stringify(S.find(q=>q.id===b.dataset.id))),y=JSON.parse(JSON.stringify(S.find(q=>q.id===b.dataset.o)));const [a,c]=x.ts<=y.ts?[x,y]:[y,x];
  for(const it of c.items||[]){const t=(a.items||[]).find(q=>q.ex===it.ex);if(t)t.sets=t.sets.concat(it.sets);else (a.items=a.items||[]).push(it)}
  a.dur=(a.dur||0)+(c.dur||0);a.vol=volOf(a.items);a.prs=[];if(c.name&&c.name!==a.name&&!/libre/i.test(c.name))a.name=a.name+' + '+c.name;
  addSession(a);delSession(c.id);closeSheet();render();toast('Séances fusionnées')};
A.moveS=b=>{const s=S.find(x=>x.id===b.dataset.id),o=otherId(s.pid);sheet(`<h2>Déplacer vers ${esc(P[o].name)} ?</h2><p class="mut">${esc(s.name||'Séance')} du ${fmtD(s.date)} passera dans le profil de ${esc(P[o].name)}. Les records seront recalculés à partir de son historique.</p><button class="btn pri big" data-a="moveOk" data-id="${esc(s.id)}" style="margin-top:10px">Déplacer</button><button class="btn ghost big" data-a="close" style="margin-top:8px">Annuler</button>`)};
A.moveOk=b=>{const s=JSON.parse(JSON.stringify(S.find(x=>x.id===b.dataset.id))),o=otherId(s.pid);s.pid=o;s.prs=[];addSession(s);closeSheet();render();toast('Séance déplacée vers '+P[o].name)};
A.delOk=b=>{delSession(b.dataset.id);closeSheet();render()};
A.addBw=()=>{const v=num($('#bwIn').value);if(!(v>30&&v<250)){toast('Poids invalide');return}closeSheet();upd(q=>{q.weights=(q.weights||[]).filter(x=>x.d!==today());q.weights.push({d:today(),kg:v});q.weights=q.weights.slice(-400);q.kg=v});toast('Poids enregistré')};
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
A.mSlot=b=>{mealSlot=b.dataset.v;snackH=null;render()};
A.offSearch=()=>offSearch();
A.offPick=b=>{const x=offHits[+b.dataset.i],n=x.nutriments,sv=+x.serving_quantity||0,base=sv>0&&sv<1500?sv:100,k100=n['energy-kcal_100g'],p100=n.proteins_100g||0;
  const opts=[.5,1,1.5,2].map(f=>({f,g:Math.round(base*f)}));
  sheet(`<h2>${esc(x.product_name)}</h2><p class="mut sm">${Math.round(k100)} kcal · ${kg(r2(p100))} g de protéines pour 100 g</p><h3 style="margin-top:12px">Combien ?</h3><div class="grid2" style="margin-top:8px">${opts.map(o=>`<button class="tile" data-a="offAdd" data-i="${b.dataset.i}" data-g="${o.g}"><div class="v" style="font-size:22px">${o.f===1?(sv?'1 portion':'100 g'):(o.f===.5?'½':o.f===1.5?'1½':'2')+(sv?' portions':' × 100 g')}</div><div class="s">${o.g} g · ${Math.round(k100*o.g/100)} kcal</div></button>`).join('')}</div>
  <details style="margin-top:10px"><summary>Je connais le poids exact</summary><div class="row" style="flex-wrap:nowrap;margin-top:6px"><input id="offG" inputmode="numeric" placeholder="grammes"><button class="btn pri" data-a="offAdd" data-i="${b.dataset.i}" style="flex:none">Ajouter</button></div></details>`)};
A.offAdd=b=>{const x=offHits[+b.dataset.i],n=x.nutriments,g=+b.dataset.g||num($('#offG')?.value)||100;addMeal({n:x.product_name,kcal:n['energy-kcal_100g']*g/100,p:(n.proteins_100g||0)*g/100,g});closeSheet()};
let scanner=null;
function loadScript(src){return new Promise((ok,ko)=>{if(window.Html5Qrcode)return ok();const t=document.createElement('script');t.src=src;t.onload=ok;t.onerror=ko;document.head.appendChild(t)})}
async function stopScan(){if(scanner){try{await scanner.stop()}catch(e){}try{scanner.clear()}catch(e){}scanner=null}}
A.scan=async()=>{sheet(`<h2>Scanner un code-barres</h2><p class="mut sm">Vise le code-barres du produit, bien éclairé.</p><div id="reader" style="width:100%;border-radius:14px;overflow:hidden;background:#000;min-height:240px;margin:10px 0"></div><p class="mut xs" id="scanMsg">Ouverture de la caméra…</p><button class="btn ghost big" data-a="scanStop">Annuler</button>`);
  try{await loadScript('js/vendor/html5-qrcode.min.js');const F=window.Html5QrcodeSupportedFormats;
    scanner=new Html5Qrcode('reader',{formatsToSupport:[F.EAN_13,F.EAN_8,F.UPC_A,F.UPC_E],verbose:false});
    await scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:260,height:140}},async code=>{await stopScan();lookupCode(code)},()=>{});
    const m=$('#scanMsg');if(m)m.textContent='Recherche du code-barres…'}
  catch(e){const m=$('#scanMsg');if(m)m.textContent='Caméra indisponible. Autorise l’accès à la caméra pour Safari dans Réglages → Safari → Appareil photo, puis réessaie.';}};
A.scanStop=async()=>{await stopScan();closeSheet()};
async function lookupCode(code){sheet(`<h2>Code ${esc(code)}</h2><p class="mut">Recherche du produit…</p>`);
  try{const r=await fetch('https://world.openfoodfacts.org/api/v2/product/'+encodeURIComponent(code)+'.json?fields=product_name,brands,nutriments,serving_quantity');const j=await r.json();
    const x=j.product;if(j.status!==1||!x||!x.nutriments||x.nutriments['energy-kcal_100g']==null){sheet(`<h2>Produit inconnu</h2><p class="mut">Ce code-barres n’est pas (encore) dans la base Open Food Facts. Utilise la recherche par nom ou la saisie libre.</p><button class="btn big" data-a="close">OK</button>`);return}
    x.product_name=x.product_name||'Produit '+code;offHits=[x];A.offPick({dataset:{i:'0'}})}
  catch(e){sheet(`<h2>Pas de réseau</h2><p class="mut">La recherche du produit a besoin d’internet. Réessaie plus tard.</p><button class="btn big" data-a="close">OK</button>`)}}
A.fCat=b=>{foodCat=foodCat===b.dataset.v?null:b.dataset.v;foodQ='';render()};
A.food=b=>{const f=FOODS[+b.dataset.i];sheet(`<h2>${esc(f.n)}</h2><p class="mut sm">${esc(f.u)} ≈ ${f.kc} kcal${f.p>=3?' · '+kg(f.p)+' g de protéines':''}</p>${f.c==='Céréales'?'<p class="mut xs" style="margin:4px 0 0">Sans le lait : ajoute-le à part (catégorie Bols).</p>':''}${f.c==='Bols'&&/céréales|corn flakes|muesli|granola/i.test(f.n)?'<button class="btn ghost" data-a="cerBrand" style="margin-top:8px">Choisir la marque</button>':''}<h3 style="margin-top:12px">Combien ?</h3><div class="grid2" style="margin-top:8px">${[.5,1,1.5,2,3].map(q=>`<button class="tile" data-a="foodAdd" data-i="${f.id}" data-q="${q}"><div class="v" style="font-size:24px">${frq(q)}</div><div class="s">${Math.round(f.kc*q)} kcal${f.p>=3?' · '+kg(r2(f.p*q))+' g P':''}</div></button>`).join('')}</div>`)};
A.cerBrand=()=>{closeSheet();foodQ='';foodCat='Céréales';render()};
A.foodAdd=b=>{const f=FOODS[+b.dataset.i],q=+b.dataset.q;closeSheet();foodQ='';addMeal({n:(q===1?'':frq(q)+' × ')+f.n,kcal:f.kc*q,p:f.p*q})};
A.tfaNew=()=>tfaSheet();
A.tfaMode=b=>{tfaMode=b.dataset.v;document.querySelectorAll('[data-a=tfaMode]').forEach(x=>x.classList.toggle('on',x.dataset.v===tfaMode));tfaCalc()};
A.tfaSave=()=>{const c=tfaCalc();const res={mode:tfaMode};let any=false;for(const d of TFA){const v=$('#tfa_'+d.id).value.trim();if(v){any=true;res[d.id]=d.id==='course'?v:num(v)}}
  if(!any){toast('Saisis au moins une discipline');return}addSession({id:nid(),pid:pid,ts:Date.now(),date:today(),type:'tfa',res,pts:c.pts,total:c.total});closeSheet();render();toast(c.total+' points enregistrés')};
A.hand=b=>{const k=b.dataset.k;hand[k]=Math.max(0,Math.min(10,hand[k]+(+b.dataset.v)));const h=$('#snackH');if(h)snackH=h.value;render()};
A.handAdd=()=>{const t=handTot();if(!t.kcal)return;const parts=HAND.filter(x=>hand[x.k]).map(x=>`${kg(hand[x.k])} ${x.u}${hand[x.k]>1?'s':''} ${x.n.toLowerCase()}`),h={...hand},hh=$('#snackH')?.value;hand={p:0,c:0,v:0,f:0};snackH=null;addMeal({n:parts.join(', '),kcal:t.kcal,p:t.p,hand:h,h:hh})};
A.copyY=()=>{const p=prof(),y=new Date(mealDay+'T12:00');y.setDate(y.getDate()-1);const yd=mealDoc(p,dstr(y));if(!yd)return;const L=yd.items.filter(x=>(x.slot||'midi')===mealSlot);
  const doc=mealDoc(p,mealDay)||{id:mealId(p,mealDay),pid:p.id,ts:new Date(mealDay+'T12:00').getTime(),date:mealDay,type:'repas',items:[]};addSession({...doc,items:[...doc.items,...L.map(x=>({...x}))]});render();toast('Repris d’hier')};
A.qAdd=()=>{const n=$('#qN').value.trim(),k=num($('#qK').value);if(!n||!k){toast('Nom et kcal nécessaires');return}addMeal({n,kcal:k,p:num($('#qP').value)})};
A.favAdd=b=>{const x=vRepas.fav[+b.dataset.i];addMeal({n:x.n,kcal:x.kcal,p:x.p,g:x.g})};
A.mDel=b=>{const p=prof(),doc=JSON.parse(JSON.stringify(mealDoc(p,mealDay)));doc.items.splice(+b.dataset.i,1);addSession(doc);render()};
A.exportCsv=()=>exportCsv(prof());
A.exportJson=()=>download(`carnet-sauvegarde-${today()}.json`,JSON.stringify({P,S},null,1),'application/json');
A.lgToLogin=()=>vLogin('login');A.lgToSignup=()=>vLogin('signup');
A.lgOut=async()=>{try{await db.auth.signOut()}catch(e){}LS.set('authed',false);LS.set('cache',null);LS.set('outbox',[]);LS.set('pid',null);location.reload()};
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
  if(t.dataset.pf){const f=t.dataset.pf;let v=t.value;if(['age','h','kg','tfaGoal'].includes(f))v=num(v)||null;if(f==='days')v=+v;if(f==='name')v=v.trim().slice(0,20)||'Profil';upd(p=>{p[f]=v});return}
  if(t.dataset.pg){const f=t.dataset.pg,d=+t.dataset.d,i=+t.dataset.i;updProg(pr=>{const it=pr.days[d].items[i];if(f==='ex')it.ex=t.value;else it[f]=Math.max(1,Math.min(f==='sets'?10:300,+t.value||1))});return}
  if(t.dataset.a==='progEx'){progEx=t.value;render()}
  if(t.dataset.a==='optAwake'){LS.set('awake',t.checked);keepAwake(false);toast(t.checked?'Écran allumé pendant la séance':'Désactivé');return}
  if(t.dataset.a==='optClock'){LS.set('clock',t.checked);toast(t.checked?'Minuteur Horloge activé':'Désactivé');return}
  if(t.dataset.a==='shareTgl'){const on=t.checked;upd(p=>{p.shareProg=on;if(!on&&!p.program&&P.shared)p.program=JSON.parse(JSON.stringify(P.shared.program))});toast(on?'Programme commun activé':'Programme personnel')}});
document.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target.id==='fQ'){ev.preventDefault();offSearch()}});
document.addEventListener('input',ev=>{if(ev.target.dataset&&ev.target.dataset.tfa){tfaCalc();return}if(ev.target.id==='fQ'){foodQ=ev.target.value;if(foodQ)foodCat=null;const r=$('#fRes');if(r)r.innerHTML=foodList();const o=$('#offRes');if(o)o.innerHTML=''}});
document.addEventListener('focusout',()=>setTimeout(()=>{if(pending)render()},50));
window.addEventListener('online',()=>{online=true;renderChrome();flush();refresh()});
window.addEventListener('offline',()=>{online=false;renderChrome()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){wl=null;keepAwake(!!(act&&act.pid===pid));if(db&&authed){flush();refresh()}}});

/* ---------- Démarrage ---------- */
async function loadAll(){const [a,b]=await Promise.all([db.from('profiles').select('id,data'),db.from('sessions').select('data').order('ts',{ascending:false}).limit(3000)]);
  if(a.error||b.error)throw (a.error||b.error);
  const n={};for(const r of a.data)n[r.id]=r.data;
  if(!a.data.length){const al=await db.from('allowed').select('grp').limit(1);if(al.error||!al.data||!al.data.length)return 'denied';
    const {data:u}=await db.auth.getUser();const uid=u&&u.user?u.user.id:nid(),id='u-'+uid,nm=(loginEmail||u?.user?.email||'Moi').split('@')[0].split(/[._-]/)[0];
    const np=newProfile(id,nm.charAt(0).toUpperCase()+nm.slice(1,20));n[id]=np;queue({op:'upP',id,data:np});pid=id;LS.set('pid',pid)}
  for(const k in n)if(deb[k]&&P[k])n[k]=P[k];
  P=n;S=b.data.map(r=>r.data).sort((x,y)=>y.ts-x.ts);applyOutbox();persist();return 'ok'}
let rt=null,rq=null,refreshing=false;
async function refresh(){if(!db||refreshing)return;refreshing=true;try{const r=await loadAll();if(r==='denied'){refreshing=false;vLogin('login','Cet e-mail n’est pas autorisé. Demande à Titus de l’ajouter.');return}}catch(e){console.warn(e)}refreshing=false;render()}
async function start(){authed=true;LS.set('authed',true);loadAct();render();await flush();await refresh();
  if(PIDS().length>1&&!LS.get('pidSet'))sheet(`<h2>Qui utilise ce téléphone ?</h2><p class="mut">Tes séances seront enregistrées dans ce profil. Tu pourras toujours changer en haut de l’écran.</p>${PIDS().map(id=>`<button class="btn big ${id===pid?'dark':''}" data-a="iAm" data-id="${id}" style="margin-top:10px">C’est moi, ${esc(P[id].name)}</button>`).join('')}`);
  if(!rt&&db)rt=db.channel('carnet').on('postgres_changes',{event:'*',schema:'public',table:'sessions'},()=>{clearTimeout(rq);rq=setTimeout(refresh,800)}).on('postgres_changes',{event:'*',schema:'public',table:'profiles'},()=>{clearTimeout(rq);rq=setTimeout(refresh,800)}).subscribe()}
async function boot(){
  const c=LS.get('cache');if(c&&c.P){P=c.P;S=c.S||[];applyOutbox()}
  if(authed&&PIDS().length){loadAct();render(true)}
  if(!window.supabase){if(!(authed&&PIDS().length))vLogin('login','Impossible de charger l’app : vérifie ta connexion.');return}
  db=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
  let sess=null;try{const {data}=await db.auth.getSession();sess=data.session}catch(e){}
  if(sess){start();return}
  if(!navigator.onLine&&authed&&PIDS().length)return;
  vLogin('login');
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
async function checkUpdate(){try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});const j=await r.json();
  if(j.v>APP_V&&sessionStorage.getItem('upd')!==String(j.v)){sessionStorage.setItem('upd',String(j.v));const reg=await navigator.serviceWorker?.getRegistration();await reg?.update();const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)));location.reload()}}catch(e){}}
checkUpdate();document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()});
boot();
}
