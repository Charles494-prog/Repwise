// RepWise cardio: location permission, maps (Leaflet, minimal street tiles), automatic steps on/off,
// steps counted once (an activity's steps are part of the daily total), run/walk intervals, route planning, cardio XP + rank.

// ================= MAPS =================
// One tile config and one makeMap() for every map in the app. CARTO Positron ("light_all") needs a free key
// (carto.com/basemaps/apikey, non-commercial: 5M tiles/month, credit must stay visible). Until a key is set we fall
// back to the standard OSM tiles, greyed out with CSS so the red route still stands out. (⁠ keeps the icon swapper off ©.)
const TILES={key:'',url:'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key={key}',subdomains:'abcd',maxZoom:20,
 attribution:'⁠© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors ⁠© <a href="https://carto.com/attribution/">CARTO</a>',
 fallback:{url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',maxZoom:19,attribution:'⁠© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}};
// Maps survive re-renders: each one is cached by key and its element is moved into the new placeholder.
const MAPS={};
function mapEl(key,h=200){return`<div class="cmap" data-map="${key}" style="height:${typeof h==='number'?h+'px':h}"></div>`}
function dropMap(k){try{MAPS[k]?.ro?.disconnect();MAPS[k]?.map.remove()}catch(e){}delete MAPS[k]}
// Layers bottom → top: plan (a planned route, dashed), line (the GPS track, red), extra (start / current / end dots).
function makeMap(el,o={}){const map=L.map(el,{zoomControl:false,attributionControl:true,dragging:o.interactive!==false,touchZoom:o.interactive!==false,doubleClickZoom:o.interactive!==false,scrollWheelZoom:false,boxZoom:false,keyboard:false});
 map.attributionControl.setPrefix(false);const t=TILES.key?TILES:TILES.fallback;
 const tl=L.tileLayer(t.url,{key:TILES.key,subdomains:TILES.subdomains,maxZoom:t.maxZoom,attribution:t.attribution,detectRetina:false}).addTo(map);if(!TILES.key)el.classList.add('cmap-fb');
 tl.on('tileerror',()=>{if(el.querySelector('.leaflet-tile-loaded'))return;if(!el.querySelector('.cmap-err'))el.insertAdjacentHTML('beforeend','<div class="cmap-err">Map can\'t load right now (offline?). Your route is still being recorded.</div>')});
 tl.on('tileload',()=>el.querySelector('.cmap-err')?.remove());
 const m={el,map,plan:L.layerGroup().addTo(map),line:L.polyline([],{color:'var(--accent)',weight:5,lineCap:'round',lineJoin:'round'}).addTo(map),extra:L.layerGroup().addTo(map),fit:false,pauseUntil:0};
 // Size can be 0 while a screen or sheet animates in: re-measure whenever the element actually gets a size.
 if(window.ResizeObserver){m.ro=new ResizeObserver(()=>{if(el.offsetWidth&&el.offsetHeight)map.invalidateSize({pan:false})});m.ro.observe(el)}
 if(o.onUser)['pointerdown','touchstart','wheel'].forEach(ev=>el.addEventListener(ev,()=>o.onUser(m),{passive:true}));
 map.setView(o.center||LOC.pos||[14.5995,120.9842],o.zoom||13);return m}
function mountMaps(){if(!window.L)return;document.querySelectorAll('#app [data-map]').forEach(ph=>{const key=ph.dataset.map;let m=MAPS[key];
 if(m&&m.el!==ph){m.el.style.height=ph.style.height;ph.replaceWith(m.el)}
 if(!m)m=MAPS[key]=makeMap(ph,key==='live'?{zoom:17,onUser:followPause}:{zoom:key==='today'?16:13});
 drawMap(key,m);requestAnimationFrame(()=>m.el.offsetWidth&&m.map.invalidateSize({pan:false}))})}
const dotOn=(m,p,c,r=7)=>L.circleMarker(p,{radius:r,color:'var(--on-accent)',weight:3,fillColor:c,fillOpacity:1,interactive:false}).addTo(m.extra);
function drawMap(key,m){const runs=key==='today'?S.runs.filter(r=>iso(r.ts)===today()):[],pts=key==='live'?(RUN?.pts||[]):key.startsWith('run:')?(S.runs.find(r=>String(r.ts)===key.slice(4))?.pts||[]):[];
 m.extra.clearLayers();
 if(key==='today'){runs.forEach(r=>{if(r.pts.length>1)L.polyline(r.pts,{color:'var(--accent)',weight:4,opacity:.8,interactive:false}).addTo(m.extra)});
  if(LOC.pos){dotOn(m,LOC.pos,'#2563eb',8);if(!m.fit){m.map.setView(LOC.pos,16);m.fit=true}}else if(!m.fitRuns){const all=runs.flatMap(r=>r.pts||[]);if(all.length){m.map.fitBounds(L.latLngBounds(all),{padding:[24,24],maxZoom:17});m.fitRuns=true}}return}
 if(key==='plan')return drawPicker(m);
 const plan=key==='live'?RUN?.plan:S.runs.find(r=>String(r.ts)===key.slice(4))?.plan;
 if(plan&&!m.planOn){L.polyline(plan.pts,{color:'var(--accent-2)',weight:5,opacity:.45,dashArray:'8 10',interactive:false}).addTo(m.plan);m.planOn=true}
 m.line.setLatLngs(pts);if(!pts.length){if(plan&&!m.fit){m.map.fitBounds(L.latLngBounds(plan.pts),{padding:[24,24]});m.fit=key!=='live'}else if(LOC.pos&&!m.fit)m.map.setView(LOC.pos,16);return}
 dotOn(m,pts[0],'#16a34a');dotOn(m,pts.at(-1),key==='live'?'#2563eb':'#e3262f',8);
 if(key==='live')follow(m,pts.at(-1));
 else if(!m.fit&&pts.length>1){m.map.fitBounds(plan?m.line.getBounds().extend(L.latLngBounds(plan.pts)):m.line.getBounds(),{padding:[24,24]});m.fit=true}}
// Route picker: every suggestion drawn; the selected one on top and thicker. Tapping a line selects its card.
function drawPicker(m){m.plan.clearLayers();const R=ROUTES;if(LOC.pos)dotOn(m,LOC.pos,'#16a34a');
 R.list.forEach((r,i)=>{if(i===R.sel)return;L.polyline(r.pts,{color:ROUTE_COL[i%5],weight:4,opacity:.55}).on('click',()=>pickRoute(i)).addTo(m.plan)});
 const s=R.list[R.sel];if(s){L.polyline(s.pts,{color:ROUTE_COL[R.sel%5],weight:7,opacity:.95}).on('click',()=>pickRoute(R.sel)).addTo(m.plan);if(R.kind==='oneway')dotOn(m,s.pts.at(-1),'#e3262f')}
 if(R.list.length&&m.fitBatch!==R.batch){m.map.fitBounds(L.latLngBounds(R.list.flatMap(r=>r.pts)),{padding:[20,20]});m.fitBatch=R.batch}else if(!R.list.length&&LOC.pos&&!m.fit){m.map.setView(LOC.pos,15);m.fit=true}}
// Live follow: centre once, then only pan when the dot nears the edge. A drag / pinch pauses following for 10 s.
function follow(m,p){if(!m.fit){m.map.setView(p,17,{animate:false});m.fit=true;return}if(Date.now()<m.pauseUntil)return;
 const b=m.map.getBounds(),la=b.getNorth()-b.getSouth(),lo=b.getEast()-b.getWest(),inner=L.latLngBounds([b.getSouth()+la*.2,b.getWest()+lo*.2],[b.getNorth()-la*.2,b.getEast()-lo*.2]);
 if(!inner.contains(p))m.map.panTo(p,{animate:true,duration:.5})}
function followPause(m){m.pauseUntil=Date.now()+10000;$('#recenter')?.classList.add('show');clearTimeout(m.rcT);m.rcT=setTimeout(()=>{$('#recenter')?.classList.remove('show');const p=RUN?.pts.at(-1);if(p)follow(m,p)},10050)}
function recenter(){const m=MAPS.live,p=RUN?.pts.at(-1)||LOC.pos;if(!m)return;m.pauseUntil=0;clearTimeout(m.rcT);$('#recenter')?.classList.remove('show');if(p)m.map.setView(p,Math.max(m.map.getZoom(),16),{animate:true})}

// ================= LOCATION PERMISSION =================
const LOC={state:'unknown',pos:null};
async function locState(){try{if(!navigator.permissions?.query)throw 0;const p=await navigator.permissions.query({name:'geolocation'});LOC.state=p.state;p.onchange=()=>{LOC.state=p.state;if(tab==='train'&&trainSub==='run')render()}}catch(e){LOC.probe=true;locProbe()}}
async function locProbe(){if(LOC.probing||Date.now()-(LOC.probedAt||0)<3000)return;LOC.probing=true;LOC.probedAt=Date.now();const was=LOC.state,had=!!LOC.pos;
 try{const G=window.Capacitor?.Plugins?.Geolocation;if(G?.checkPermissions){const r=await G.checkPermissions(),v=r.location||r.coarseLocation;LOC.state=v==='granted'?'granted':v==='denied'?'denied':'prompt';if(LOC.state==='granted')askLocation(true)}
  else if(navigator.geolocation)await new Promise(res=>navigator.geolocation.getCurrentPosition(p=>{LOC.pos=[p.coords.latitude,p.coords.longitude];LOC.state='granted';res()},e=>{if(e.code===1)LOC.state='denied';res()},{enableHighAccuracy:true,timeout:20000,maximumAge:60000}))}catch(e){}
 finally{LOC.probing=false}if((LOC.state!==was||!had&&LOC.pos)&&tab==='train'&&trainSub==='run'&&!stack.length)render()}
function askLocation(quiet){if(!navigator.geolocation)return quiet||toast('Location is not available on this phone');
 navigator.geolocation.getCurrentPosition(p=>{LOC.pos=[p.coords.latitude,p.coords.longitude];LOC.state='granted';if(!quiet)toast('📍 Location on — your runs will be mapped');if(tab==='train'&&trainSub==='run')render()},
  e=>{if(e.code===1){LOC.state='denied';if(!quiet)toast('📍 Location blocked — allow it in phone Settings → Apps → RepWise → Permissions')}if(tab==='train'&&trainSub==='run')render()},{enableHighAccuracy:true,timeout:20000,maximumAge:60000})}
locState();
function locCard(){if(LOC.state==='granted')return'';
 return`<div class="cd-loc"><div><b>📍 ${LOC.state==='denied'?'Location is blocked':'Allow location for cardio'}</b><small>${LOC.state==='denied'?'Turn it on in phone Settings → Apps → RepWise → Permissions → Location.':'Needed to map your runs and walks and measure distance. Your routes stay on your phone.'}</small></div>${LOC.state==='denied'?'':`<button class="btn sm" onclick="askLocation()">Allow</button>`}</div>`}

// ================= AUTOMATIC STEPS: on/off; an activity's steps are part of the daily total, never on top of it =================
S.autoSteps??=true;S.actSteps??={};
const chipOK=()=>!!SSP()&&stepSt.available&&stepSt.granted;
async function chipRead(){try{return chipOK()?(await SSP().read()).total:null}catch(e){return null}}
// Re-read the step chip without counting: used while automatic steps are off, so those steps never land later.
async function stepBaseline(){const t=await chipRead();if(t==null)return;S.ss={raw:t,day:today(),at:Date.now()};save()}
// Syncs run one after another: two overlapping reads could otherwise apply an older counter value last.
let syncQ=Promise.resolve();const _syncC=syncSteps;syncSteps=function(){return syncQ=syncQ.then(async()=>{if(!S.autoSteps)return stepBaseline();await _syncC();stepXP()}).catch(e=>console.error(e))};
function setAutoSteps(on){S.autoSteps=on;save();if(on){stepBaseline().then(()=>toast('👟 Automatic steps on'))}else toast('Automatic steps off');render()}
// Activity steps on chip phones = the chip's change between start and finish (a drop means the phone rebooted mid-run).
// One read at a time (a timer tick and Finish can overlap); daily steps sync from the same readings.
function chipTick(R=RUN){if(!R?.chip)return Promise.resolve();const skip=!!R.paused;return R.chipP=(R.chipP||Promise.resolve()).then(async()=>{if(S.autoSteps)await syncSteps();const t=await chipRead();if(t==null)return;if(!skip)R.chip.acc+=t>=R.chip.last?t-R.chip.last:t;R.chip.last=t;R.steps=R.chip.acc}).catch(e=>console.error(e))}
stepBox=function(){const hw=stepSt.available&&stepSt.granted,last=S.ss?.at;
 if(hw)return`<div class="cd-toggle"><div><b>Automatic steps</b><small>${S.autoSteps?`All day, even with the app closed${RUN?' · includes your activity':''}${last?` · synced ${new Date(last).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`:''}`:'Off — no steps are being counted'}</small></div><button class="sw ${S.autoSteps?'on':''}" role="switch" aria-checked="${S.autoSteps}" aria-label="Automatic steps" onclick="setAutoSteps(${!S.autoSteps})"><i></i></button></div>`;
 if(stepSt.available)return`<button class="btn sec2" onclick="enableSteps()">👟 Turn on automatic steps</button><p class="t-caption" style="margin-top:8px">Uses your phone's step-counter chip. Asks for "Physical activity" permission once.</p>`;
 return`<div class="cd-toggle"><div><b>Count steps with the app open</b><small>This phone has no step-counter chip, so steps only count while RepWise is on screen.</small></div><button class="sw ${pedo.on?'on':''}" role="switch" aria-checked="${pedo.on}" aria-label="Count steps" onclick="${pedo.on?'stopPedo()':'startPedo()'};render()"><i></i></button></div>`};
const _enC=enableSteps;enableSteps=async function(){S.autoSteps=true;await _enC()};

// ================= CARDIO XP + RANK (same curve as muscles; beating your last effort pays more) =================
S.cardioXp??=0;S.stepXp??={};
const LEGS=['Quads','Hamstrings','Glutes','Calves'];
function giveCardio(xp,legShare=.5){S.cardioXp+=xp;LEGS.forEach(m=>S.xp[m]+=Math.round(xp*legShare));S.xp.Core+=Math.round(xp*.15)}
// Steps: 5 XP per 1,000; one-time bonus for beating yesterday (overload) and your best day (PR).
// Activity XP already pays for steps taken during an activity, so step XP and both bonuses use steps outside activities.
const netSteps=d=>Math.max(0,(S.steps[d]||0)-(S.actSteps[d]||0)-(RUN&&d===today()?RUN.steps:0));
function stepXP(){const d=today(),n=netSteps(d),g=S.stepXp[d]??={k:0,ov:0,pr:0},k=Math.floor(n/1000);if(k>g.k){giveCardio((k-g.k)*5,.4);g.k=k}
 const y=new Date();y.setDate(y.getDate()-1);const yn=netSteps(iso(y)),best=Math.max(0,...Object.keys(S.steps).filter(x=>x!==d).map(netSteps));
 if(!g.ov&&yn>=2000&&n>yn){g.ov=1;giveCardio(25,.4);toast('📈 More steps than yesterday — +25 cardio XP')}
 if(!g.pr&&best>=3000&&n>best){g.pr=1;giveCardio(50,.4);toast('🏅 Best step day ever — +50 cardio XP')}
 for(const x of Object.keys(S.stepXp))if(x<iso(Date.now()-30*864e5))delete S.stepXp[x];save()}
function runXP(r){const base=Math.round(r.d.run/1000*60+r.d.walk/1000*30+r.time/60),prev=S.runs.filter(x=>x!==r&&x.ts<r.ts&&x.src===r.src),last=prev.at(-1),pc=x=>x.dist>=500?x.time/x.dist:Infinity;
 const pr=prev.length&&(r.dist>Math.max(...prev.map(x=>x.dist))||(r.dist>=1000&&pc(r)<Math.min(...prev.filter(x=>x.dist>=1000).map(pc)))),ov=!pr&&last&&(r.dist>last.dist||pc(r)<pc(last));
 return{xp:Math.round(base*(pr?2:ov?1.5:1)),pr,ov}}
function cardioRank(){const r=rankOf(S.cardioXp);return`<div class="cd-rank" onclick="push('cardiorank')"><div class="cd-rk-top">${typeof rankBadge==='function'?rankBadge(r.idx,40):''}<div style="flex:1"><small>Cardio rank</small><b style="color:color-mix(in srgb,${r.color} 50%,var(--ink))">${r.name}</b></div><span class="chev">›</span></div>
 <div class="bar" style="margin-top:10px"><i style="width:${r.cur/r.need*100}%;background:${r.color}"></i></div><small class="num">${r.cur.toLocaleString()} / ${r.need.toLocaleString()} XP · beat your last run or yesterday's steps for bonus XP</small></div>`}
V.cardiorank=()=>{const r=rankOf(S.cardioXp);return`<div class="top">${backBtn()}<h1 style="font-size:22px;flex:1;margin-left:var(--s1)">Cardio rank</h1><span></span></div>
 ${cardioRank().replace(' onclick="push(\'cardiorank\')"','').replace('<span class="chev">›</span>','')}
 <div class="sec">How you earn cardio XP</div><div class="list">
 <div class="row" style="cursor:default"><div class="rbody"><b>Activity</b><small>60 XP per km run, 30 per km walked, +1 per minute</small></div></div>
 <div class="row" style="cursor:default"><div class="rbody"><b>Progressive overload · 1.5×</b><small>Go farther or faster than your last activity</small></div></div>
 <div class="row" style="cursor:default"><div class="rbody"><b>Personal record · 2×</b><small>Your longest distance, or fastest pace over 1 km</small></div></div>
 <div class="row" style="cursor:default"><div class="rbody"><b>Daily steps</b><small>5 XP per 1,000 outside activities · +25 for beating yesterday · +50 for your best day</small></div></div></div>
 <div class="sec">Muscles it trains</div><p class="t-body muted">Cardio also gives XP to your <b>quads, hamstrings, glutes and calves</b> (half of each activity's XP) and a little to your <b>core</b>, so it moves your leg ranks too.</p>`};

// ================= INTERVALS: run : walk formats =================
const FORMATS=[['free','Free','Switch run / walk yourself',0,0,0],['1:1','1 : 1','1 min run · 1 min walk',60,60,15],['2:1','2 : 1','2 min run · 1 min walk',120,60,10],['3:1','3 : 1','3 min run · 1 min walk',180,60,8],['3:2','3 : 2','3 min run · 2 min walk',180,120,6],['5:1','5 : 1','5 min run · 1 min walk',300,60,5],['custom','Custom','Set your own run, walk and rounds',120,60,8]];
let IVS={f:'1:1',run:60,walk:60,rounds:15,warm:true};
// Goal: free (as before), a distance, or a time turned into a distance at the user's usual pace; then loop or one way.
let GOAL={g:'free',dist:5000,time:1800,kind:'loop'};
const runFrac=()=>IVS.f==='free'?1:IVS.run/(IVS.run+IVS.walk);
const goalMeters=()=>GOAL.g==='distance'?GOAL.dist:RWRoutes.timeToMeters(GOAL.time,RWRoutes.paces(S.runs.filter(r=>!r.src)),runFrac());
function goalBox(){const g=GOAL.g,P=RWRoutes.paces(S.runs.filter(r=>!r.src));
 const seg=`<div class="cd-seg">${[['free','Free'],['distance','Distance'],['time','Time']].map(([k,l])=>`<button class="${g===k?'on':''}" onclick="goalSet('g','${k}')">${l}</button>`).join('')}</div>`;
 if(g==='free')return seg;
 const isD=g==='distance',v=isD?GOAL.dist:GOAL.time,k=isD?'dist':'time',step=isD?500:300;
 const chips=(isD?[1000,3000,5000,10000]:[900,1800,2700,3600]).map(x=>`<button class="${v===x?'on':''}" onclick="goalSet('${k}',${x})">${isD?x/1000+' km':x/60+' min'}</button>`).join('');
 return`${seg}<div class="chips" style="margin-top:var(--s1)">${chips}</div>
 <div class="afrow"><span>${isD?'Distance':'Time'}</span><span class="afstep"><button onclick="goalSet('${k}',${v-step})">−</button><b>${isD?(v/1000).toFixed(1)+' km':v/60+' min'}</b><button onclick="goalSet('${k}',${v+step})">+</button></span></div>
 ${isD?'':`<p class="t-caption" id="goalest">≈ ${(goalMeters()/1000).toFixed(1)} km at ${P.fromHistory?'your usual pace':runFrac()===1?'a typical jog pace (6:30 /km)':'typical jog (6:30 /km) and walk (11:00 /km) paces'}</p>`}
 <div class="afsec">Route</div><div class="cd-fmts">${[['loop','Loop','one round from here and back here, no doubling back down dead ends'],['oneway','One way','end somewhere else, plan your own way back']].map(([x,n,d])=>`<button class="${GOAL.kind===x?'on':''}" onclick="goalSet('kind','${x}')"><b>${n}</b><small>${d.replace(/^./,c=>c.toUpperCase())}</small></button>`).join('')}</div>`}
function goalSet(k,v){if(k==='dist')v=Math.max(500,Math.min(42000,v));if(k==='time')v=Math.max(300,Math.min(14400,v));GOAL[k]=v;$('#sheet').innerHTML='<div class="grab"></div>'+ivSheet()}
function startActivity(){if(LOC.state==='denied')return toast('📍 Location is blocked — allow it in phone Settings → Apps → RepWise → Permissions');openSheet(ivSheet())}
function ivSheet(){const f=IVS.f,cus=f==='custom',total=f==='free'?0:Math.round(((IVS.run+IVS.walk)*IVS.rounds+(IVS.warm?300:0))/60);
 const step=(k,l,d,unit,min,max)=>`<div class="afrow"><span>${l}</span><span class="afstep"><button onclick="ivSet('${k}',${-d},${min},${max})">−</button><b>${k==='rounds'?IVS[k]:IVS[k]/60}${unit}</b><button onclick="ivSet('${k}',${d},${min},${max})">+</button></span></div>`;
 return`<h3 class="t-title">Start activity</h3>
 <div class="afsec">Goal</div>${goalBox()}
 <div class="afsec">Format</div><p class="t-caption" style="margin:-4px 0 var(--s1)">Intervals switch between run and walk for you with a buzz.</p>
 <div class="cd-fmts">${FORMATS.map(([k,n,d])=>`<button class="${f===k?'on':''}" onclick="ivPick('${k}')"><b>${n}</b><small>${d}</small></button>`).join('')}</div>
 ${f==='free'?'':`${cus?step('run','Run',30,' min',30,1800)+step('walk','Walk / rest',30,' min',30,900):''}${GOAL.g==='free'?step('rounds','Rounds',1,'',1,40):`<p class="t-caption" style="margin-top:var(--s1)">Repeats ${IVS.run/60} min run + ${IVS.walk/60} min walk until you reach your ${GOAL.g==='distance'?'distance':'time'} goal.</p>`}
  <div class="afrow"><span>5 min warm-up walk</span><button class="sw ${IVS.warm?'on':''}" role="switch" aria-checked="${IVS.warm}" onclick="IVS.warm=!IVS.warm;$('#sheet').innerHTML='<div class=&quot;grab&quot;></div>'+ivSheet()"><i></i></button></div>
  ${GOAL.g==='free'?`<p class="t-caption" style="margin-top:6px">${IVS.rounds} × (${IVS.run/60} min run + ${IVS.walk/60} min walk)${IVS.warm?' + warm-up':''} · about ${total} min</p>`:''}`}
 <p class="t-caption" style="margin-top:var(--s1)">Steps you take during the activity count toward your daily steps too.</p>
 ${GOAL.g==='free'?`<button class="btn" style="margin-top:var(--s2)" onclick="goActivity()">Start</button>`:`${netNote()}${S.orsKey?'':'<p class="t-caption" style="margin-top:4px">Route suggestions also need your own free key — a one-time setup.</p>'}<button class="btn" style="margin-top:var(--s2)" onclick="openRoutes()">Find routes${navigator.onLine===false?' (you’re offline)':''}</button><button class="btn sec2" style="margin-top:var(--s1)" onclick="goActivity()">Start without a route</button>`}`}
function ivPick(k){const F=FORMATS.find(x=>x[0]===k);IVS.f=k;if(k!=='custom'&&k!=='free'){IVS.run=F[3];IVS.walk=F[4];IVS.rounds=F[5]}$('#sheet').innerHTML='<div class="grab"></div>'+ivSheet()}
function ivSet(k,d,min,max){IVS[k]=Math.max(min,Math.min(max,IVS[k]+d));$('#sheet').innerHTML='<div class="grab"></div>'+ivSheet()}
async function goActivity(plan){closeSheet();await syncSteps();const c0=await chipRead();
 // With a distance / time goal the run:walk pattern simply repeats until the goal (rounds don't matter).
 const free=IVS.f==='free',ph=[],goal=GOAL.g!=='free'?{g:GOAL.g,target:GOAL.g==='distance'?GOAL.dist:GOAL.time}:null,n=goal?200:IVS.rounds;
 if(!free){if(IVS.warm)ph.push(['walk',300,'Warm-up']);for(let i=1;i<=n;i++){const l=goal?`Interval ${i} · until goal`:`Round ${i}/${IVS.rounds}`;ph.push(['run',IVS.run,l]);ph.push(['walk',IVS.walk,l])}}
 startRun(free?'run':ph[0][0]);if(!RUN)return;if(c0!=null)RUN.chip={start:c0,last:c0,acc:0};if(plan)setPlan(plan);if(goal)RUN.goal={...goal,hit:false};RUN.uiT=setInterval(()=>{liveStats();if(RUN?.chip&&Math.floor(RUN.el)%10===0)chipTick()},1000);
 if(free)return;let t=0;RUN.iv={f:IVS.f,ph:ph.map(([m,s,l])=>({m,s,l,end:t+=s})),i:0,done:false};RUN.ivT=setInterval(ivTick,500)}
// ================= PLAN A ROUTE =================
// Auto routes are an API call to OpenRouteService, so they need internet. Say so before and while picking.
const netNote=()=>`<div class="cd-net${navigator.onLine===false?' off':''}"><span>🌐</span><span>${navigator.onLine===false?'<b>You’re offline.</b> Auto routes need an internet connection — connect to Wi-Fi or mobile data, or start without a route.':'<b>Auto routes need internet.</b> They’re planned online by OpenRouteService. Maps of your own runs, intervals and steps work offline.'}</span></div>`;
['online','offline'].forEach(ev=>window.addEventListener(ev,()=>{if($('#sheet.show .cd-net'))$('#sheet').innerHTML='<div class="grab"></div>'+ivSheet();else if(stack.at(-1)?.[0]==='routepick'){if(ev==='online'&&ROUTES.msg===ROUTE_ERR.offline&&!ROUTES.list.length&&!ROUTES.setup)loadRoutes(false);else render()}}));
// Route suggestions are opt-in: each user adds their own free OpenRouteService key (2,000 requests/day each), kept on the phone.
S.orsKey??='';RWRoutes.config.key=S.orsKey;
let ROUTES={list:[],sel:0,busy:false,msg:'',meters:0,kind:'loop',batch:0,setup:false};
const routeTime=r=>RWRoutes.metersToSecs(r.meters,RWRoutes.paces(S.runs.filter(r=>!r.src)),runFrac());
const ROUTE_ERR={nokey:'',rate:'Too many route requests right now — try again in a minute.',offline:'You’re offline. Auto routes need an internet connection — connect and tap Reroll, or start without a route.',key:'That key didn’t work — check it and paste it again.',none:'No routes found around here.',noloc:'Still finding your location — try again in a moment.'};
function openRoutes(){ROUTES={list:[],sel:0,busy:false,msg:'',meters:goalMeters(),kind:GOAL.kind,batch:0,setup:!S.orsKey};closeSheet();push('routepick');
 if(ROUTES.setup){if(!LOC.pos)askLocation(true);return}
 if(!LOC.pos){askLocation(true);ROUTES.busy=true;let n=0;const w=setInterval(()=>{if(LOC.pos||++n>40){clearInterval(w);ROUTES.busy=false;if(LOC.pos)loadRoutes(false);else{ROUTES.msg=ROUTE_ERR.noloc;render()}}},250);render();return}
 loadRoutes(false)}
async function loadRoutes(fresh){if(ROUTES.busy&&fresh)return;ROUTES.busy=true;ROUTES.msg='';render();
 try{if(navigator.onLine===false)throw Object.assign(new Error(),{code:'offline'});
  const list=await RWRoutes.suggestRoutes({start:LOC.pos,meters:ROUTES.meters,kind:ROUTES.kind,n:3,fresh});
  ROUTES.list=list;ROUTES.sel=0;ROUTES.batch++;ROUTES.msg=!list.length?ROUTE_ERR.none:list.length<3?`Only ${list.length} different route${list.length>1?'s':''} found around here.`:''}
 catch(e){ROUTES.msg=ROUTE_ERR[e.code]??(e instanceof TypeError?ROUTE_ERR.offline:'Couldn’t plan routes right now.');if(fresh===false)ROUTES.list=[];if(e.code==='nokey'||e.code==='key')ROUTES.setup=true}
 ROUTES.busy=false;if(stack.at(-1)?.[0]==='routepick')render()}
function saveOrsKey(){const v=($('#orskey')?.value||'').trim();if(v.length<20)return toast('That doesn’t look like a full key — copy the whole thing');
 S.orsKey=v;RWRoutes.config.key=v;RWRoutes._state.cache={};save();ROUTES.setup=false;ROUTES.msg='';
 if(ROUTES.settings){toast('🗺️ Route suggestions on');return back()}if(LOC.pos)loadRoutes(false);else openRoutes()}
function routeKeyScreen(){ROUTES={list:[],sel:0,busy:false,msg:'',meters:5000,kind:'loop',batch:0,setup:true,settings:true};push('routepick')}
function removeOrsKey(){S.orsKey='';RWRoutes.config.key='';RWRoutes._state.cache={};save();ROUTES.list=[];ROUTES.setup=true;ROUTES.msg='';render();toast('Route key removed — route suggestions are off')}
function keySetup(){return`<div class="card cd-key"><b>Turn on route suggestions <span class="pg-chip">optional</span></b>
 <p class="t-body">Route suggestions use <b>OpenRouteService</b>, a free routing service. RepWise is free and open source, so everyone uses their own free key: you get <b>2,000 route requests a day</b> (one search uses up to 12), and the key stays on this phone. Everything else — maps, activities, intervals, steps — works without it.</p>
 <p class="t-body"><b>🌐 Needs internet:</b> each route search is a request to OpenRouteService, so you need Wi-Fi or mobile data when you plan a route. Following it during the activity works on GPS alone.</p>
 <div class="afsec">How to get your free key (about 3 minutes)</div>
 <ol><li>Open <a href="https://account.heigit.org" target="_blank" rel="noopener">account.heigit.org</a> and tap <b>Sign up</b>. It's free — HeiGIT runs OpenRouteService.</li>
 <li>Open the email they send you and confirm your address, then <b>log in</b>.</li>
 <li>In your <b>Dashboard</b>, find <b>API keys</b> (or <b>Request a token</b>), choose the free <b>Standard</b> type, name it “RepWise” and create it.</li>
 <li>Copy the long key — a mix of letters and numbers — and paste it below.</li></ol>
 ${ROUTES.msg?`<p class="t-caption" id="routemsg" style="color:var(--accent)">${ROUTES.msg}</p>`:''}
 <input id="orskey" placeholder="Paste your key" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(S.orsKey)}">
 <button class="btn" style="margin-top:var(--s1)" onclick="saveOrsKey()">${ROUTES.settings?'Save key':'Save key and find routes'}</button>
 ${S.orsKey?'<button class="aflink" onclick="removeOrsKey()">Remove my key</button>':''}
 <p class="t-caption" style="margin-top:var(--s1)">You can remove or change the key here anytime. It's only sent to OpenRouteService when you ask for routes.</p></div>`}
function pickRoute(i){ROUTES.sel=i;document.querySelectorAll('.cd-route').forEach((c,k)=>c.classList.toggle('on',k===i));const m=MAPS.plan;if(m)drawMap('plan',m)}
const ROUTE_COL=['#2563eb','#0d9488','#9333ea','#ea580c','#64748b'];
V.routepick=()=>{const R=ROUTES,lbl=r=>Math.abs(r.off)>0.1?` — a bit ${r.off>0?'long':'short'}`:'';
 if(R.setup)return`<div class="top">${backBtn()}<h1 style="font-size:22px;flex:1;margin-left:var(--s1)">${R.settings?'Route suggestions':'Plan a route'}</h1><span></span></div>${keySetup()}
 ${R.settings?'':`<button class="btn sec2" style="margin-top:var(--s1)" onclick="stack=[];goActivity()">Start without a route</button>`}`;
 return`<div class="top">${backBtn()}<h1 style="font-size:22px;flex:1;margin-left:var(--s1)">Pick a route</h1><span></span></div>
 <p class="muted" style="margin-top:-6px">${R.kind==='loop'?'Loop':'One way'} · about ${(R.meters/1000).toFixed(1)} km · <span class="cd-netchip">🌐 needs internet</span></p>
 ${navigator.onLine===false?netNote():''}
 <div class="cd-mapwrap" style="margin-top:var(--s1)">${mapEl('plan',300)}${R.busy&&!R.list.length?'<div class="cd-mapmsg">Finding routes…</div>':''}</div>
 ${R.msg?`<p class="t-caption" id="routemsg" style="margin-top:var(--s1)">${R.msg}</p>`:''}
 <div class="cd-routes">${R.list.map((r,i)=>`<button class="cd-route${i===R.sel?' on':''}" onclick="pickRoute(${i})"><i style="background:${ROUTE_COL[i%5]}"></i><span><b>${(r.meters/1000).toFixed(2)} km${lbl(r)}</b><small>≈ ${fmtT(routeTime(r))}${r.ascent!=null?` · ↑ ${Math.round(r.ascent)} m`:''}</small></span></button>`).join('')}</div>
 <button class="btn" style="margin-top:var(--s2)" ${R.list.length&&!R.busy?'':'disabled'} onclick="startWithRoute()">Start with this route</button>
 <div class="flex" style="gap:8px;margin-top:var(--s1)"><button class="btn sec2" id="reroll" style="flex:1" ${R.busy?'disabled':''} onclick="loadRoutes(true)">${R.busy&&R.list.length?'Finding new routes…':'Reroll'}</button><button class="btn sec2" style="flex:1" onclick="stack=[];goActivity()">Start without a route</button></div>
 <button class="aflink" style="margin-top:var(--s1)" onclick="ROUTES.setup=true;render()">Route key</button>`};
function startWithRoute(){const r=ROUTES.list[ROUTES.sel];if(!r)return;stack=[];goActivity({goal:GOAL.g,target:GOAL.g==='distance'?GOAL.dist:GOAL.time,meters:ROUTES.meters,kind:ROUTES.kind,pts:r.pts,len:Math.round(r.meters)})}
// Live progress along the planned route: nearest point (searched forward so loops don't jump to the finish) and off-route timer.
function setPlan(p){const cum=[0];for(let i=1;i<p.pts.length;i++)cum.push(cum[i-1]+hav(p.pts[i-1],p.pts[i]));RUN.plan=p;RUN.planCum=cum;RUN.planIdx=0;RUN.offSince=null;RUN.offDist=0}
function segDist(p,a,b){const k=Math.cos(p[0]*Math.PI/180),x=(q)=>[(q[1]-p[1])*k*111320,(q[0]-p[0])*111320],A=x(a),B=x(b),dx=B[0]-A[0],dy=B[1]-A[1],t=Math.max(0,Math.min(1,dx||dy?-(A[0]*dx+A[1]*dy)/(dx*dx+dy*dy):0));return Math.hypot(A[0]+t*dx,A[1]+t*dy)}
function planTrack(){const R=RUN,P=R?.plan,p=R?.pts.at(-1);if(!P||!p)return;let best=Infinity,bi=R.planIdx;
 for(let i=Math.max(0,R.planIdx-5);i<Math.min(P.pts.length,R.planIdx+80);i++){const d=hav(p,P.pts[i]);if(d<best){best=d;bi=i}}if(best<80)R.planIdx=Math.max(R.planIdx,bi);
 let off=Infinity;for(let i=1;i<P.pts.length;i++)off=Math.min(off,segDist(p,P.pts[i-1],P.pts[i]));R.offDist=off;if(off>50){R.offSince??=Date.now()}else R.offSince=null}
const planLeft=()=>RUN?.plan?Math.max(0,(RUN.planCum.at(-1)-RUN.planCum[RUN.planIdx])/1000):0;
const offRoute=()=>!!RUN?.offSince&&Date.now()-RUN.offSince>=20000;
// Chip phones count activity steps from the chip, so the accelerometer isn't started for them. On phones without
// a chip the accelerometer counts each step once into the day and once into the activity, and stops after the
// activity if the activity started it.
const _srC=startRun;startRun=function(type){const was=pedo.on;if(chipOK())pedo.on=true;_srC(type);if(chipOK())pedo.on=was;else if(RUN)RUN.pedoMine=!was};
// GPS fixes update the map and numbers in place; no full re-render (that rebuilt the whole screen every fix).
const GPS_MAX_MPS=15;
gpsFix=function(p){if(!RUN||RUN.paused||(p.timestamp&&p.timestamp<RUN.ts))return;const c=[p.coords.latitude,p.coords.longitude],acc=p.coords.accuracy;RUN.lastFix=Date.now();RUN.acc=Math.round(acc);
 if(!(acc<=35)||!isFinite(c[0])||!isFinite(c[1])){if(!RUN.pts.length&&isFinite(c[0])&&isFinite(c[1])){RUN.pts.push(c);RUN.gap=true}return liveUpdate()}
 const now=p.timestamp||Date.now(),l=RUN.pts.at(-1);
 if(l&&!RUN.gap){const d=hav(l,c),dt=Math.max(1,(now-(RUN.fixT||now))/1000);if(d<3)return liveStats();
  if(d>Math.max(50,acc*2)&&d/dt>GPS_MAX_MPS){const j=RUN.jump;if(j&&hav(j.c,c)/Math.max(1,(now-j.t)/1000)<=GPS_MAX_MPS&&++j.n>=5&&now-j.t0>=10000){RUN.jump=null;RUN.pts.push(c);RUN.fixT=now;RUN.gap=false;return liveUpdate()}
   if(!j||hav(j.c,c)/Math.max(1,(now-j.t)/1000)>GPS_MAX_MPS)RUN.jump={c,t:now,t0:now,n:1};else{j.c=c;j.t=now}return liveStats()}
  RUN.dist+=d;RUN.d[RUN.mode]+=d}
 RUN.jump=null;RUN.gap=false;RUN.fixT=now;RUN.pts.push(c);liveUpdate()};
function liveUpdate(){planTrack();if(stack.at(-1)?.[0]!=='runlive')return;const m=MAPS.live;if(m)drawMap('live',m);if(RUN.pts.length)$('#livemsg')?.remove();liveStats()}
function liveStats(){const R=RUN;if(!R||stack.at(-1)?.[0]!=='runlive')return;const set=(id,v)=>{const e=$('#'+id);if(e&&e.textContent!==String(v))e.textContent=v};
 set('ldist',(R.dist/1000).toFixed(2));set('lpace',pace(R.el,R.dist));set('lkcal',actKcal(R));set('lrun',(R.d.run/1000).toFixed(2));set('lwalk',(R.d.walk/1000).toFixed(2));set('lsteps',R.steps);
 set('lgps',`● ${R.paused?'Paused':R.acc?`GPS ±${R.acc} m`:'Finding GPS…'}`);
 if(R.plan){set('lplan',`${planLeft().toFixed(2)} km to go`);$('#loff')?.classList.toggle('show',offRoute())}
 if(R.goal){const p=goalPct();set('lgoal',goalTxt());const b=$('#lgoalbar');if(b)b.style.width=p*100+'%';
  if(p>=1&&!R.goal.hit){R.goal.hit=true;vib([300,100,300,100,500]);say('Goal reached. Great work.');toast('🎯 Goal reached — keep going or tap Finish');$('#lgoalrow')?.classList.add('hit')}}}
const goalPct=()=>{const g=RUN?.goal;return g?Math.min(1,(g.g==='distance'?RUN.dist:RUN.el)/g.target):0};
const goalTxt=()=>{const g=RUN.goal;return g.g==='distance'?`${(RUN.dist/1000).toFixed(2)} / ${(g.target/1000).toFixed(1)} km`:`${fmtT(RUN.el)} / ${fmtT(g.target)}`};
function say(t){try{const u=new SpeechSynthesisUtterance(t);u.rate=1.05;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}}
function ivTick(){const R=RUN;if(!R?.iv){clearInterval(R?.ivT);return}const I=R.iv,t=R.el;if(I.done)return;
 let i=I.ph.findIndex(p=>t<p.end);if(i<0){I.done=true;vib([300,100,300,100,300]);say('Intervals complete. Great work.');toast('🏆 Intervals done — keep going or tap Finish');ivPaint();return}
 if(i!==I.i){I.i=i;const p=I.ph[i];if(R.mode!==p.m){if(R.paused){R.mode=p.m;R.segs.push(R.pts.length)}else setMode(p.m)}vib(p.m==='run'?[400,120,400]:[250]);say(p.m==='run'?'Run':'Walk')}ivPaint()}
function ivBox(){const I=RUN?.iv;if(!I)return'';if(I.done)return`<div class="cd-iv done"><b>🏆 Intervals complete</b><small>${I.ph.filter(p=>p.l!=='Warm-up').length/2} rounds done · keep going or Finish</small></div>`;
 const p=I.ph[I.i],start=p.end-p.s,left=Math.max(0,Math.ceil(p.end-RUN.el)),nx=I.ph[I.i+1];
 return`<div class="cd-iv ${p.m}" id="ivbox"><div class="cd-iv-row"><b>${p.m==='run'?'🏃 RUN':'🚶 WALK'}</b><span class="num" id="ivleft">${fmtT(left)}</span></div><small>${p.l}${nx?` · next: ${nx.m==='run'?'run':'walk'} ${fmtT(nx.s)}`:' · last one!'}</small>
 <div class="bar" style="margin-top:8px;background:var(--surface)"><i id="ivbar" style="width:${Math.min(100,(RUN.el-start)/p.s*100)}%;background:var(--surface)"></i></div></div>`}
function ivPaint(){const b=$('#ivbox');if(!b||RUN?.iv?.done){if(RUN?.iv&&stack.at(-1)?.[0]==='runlive')render();return}const p=RUN.iv.ph[RUN.iv.i],left=Math.max(0,Math.ceil(p.end-RUN.el));
 if(!b.classList.contains(p.m))return render();$('#ivleft').textContent=fmtT(left);$('#ivbar').style.width=Math.min(100,(RUN.el-(p.end-p.s))/p.s*100)+'%'}

// ================= LIVE ACTIVITY SCREEN =================
// Map-first live screen (like Strava): the map fills the screen; status, intervals and the planned route float on it;
// a compact panel at the bottom holds the numbers that matter and the controls.
V.runlive=()=>{const R=RUN;if(!R)return V.run();const on=m=>m==='pause'?R.paused:!R.paused&&R.mode===m;
 const b=(m,e,l)=>`<button class="rl-btn${on(m)?' on':''}${m==='pause'?' pz':''}" onclick="setMode('${m}')">${e}<span>${l}</span></button>`;
 return`<div class="rl">
 <div class="rl-map">${mapEl('live','100%')}${R.pts.length?'':'<div class="cd-mapmsg" id="livemsg">📡 Finding your location… outside is best</div>'}
  <div class="rl-top"><span class="rl-chip">${R.paused?'⏸ Paused':R.mode==='run'?'🏃 Running':'🚶 Walking'}</span><span class="rl-chip" id="lgps" style="color:${R.paused?'var(--warn)':'var(--good)'}">● ${R.paused?'Paused':R.acc?`GPS ±${R.acc} m`:'Finding GPS…'}</span></div>
  <div class="rl-float">${ivBox()}${R.plan?`<div class="cd-plan"><b id="lplan">${planLeft().toFixed(2)} km to go</b><span class="cd-off${offRoute()?' show':''}" id="loff">Off route</span></div>`:''}</div>
  <button class="cd-recenter${MAPS.live&&Date.now()<MAPS.live.pauseUntil?' show':''}" id="recenter" aria-label="Recenter map" onclick="recenter()">📍</button></div>
 <div class="rl-panel"><div class="grab"></div>
  ${R.goal?`<div class="rl-goal${R.goal.hit?' hit':''}" id="lgoalrow"><span>🎯 Goal</span><b id="lgoal">${goalTxt()}</b><div class="bar"><i id="lgoalbar" style="width:${goalPct()*100}%"></i></div></div>`:''}
  <div class="rl-main"><div><b id="ldist">${(R.dist/1000).toFixed(2)}</b><small>km</small></div><div><b id="rtime">${fmtT(R.el)}</b><small>time</small></div><div><b id="lpace">${pace(R.el,R.dist)}</b><small>pace /km</small></div></div>
  <div class="rl-sub"><span><b id="lkcal">${actKcal(R)}</b> kcal</span><span><b id="lrun">${(R.d.run/1000).toFixed(2)}</b> run km</span><span><b id="lwalk">${(R.d.walk/1000).toFixed(2)}</b> walk km</span><span><b id="lsteps">${R.steps}</b> steps</span></div>
  <div class="rl-ctrl">${b('run','🏃','Run')}${b('walk','🚶','Walk')}${b('pause',R.paused?'🏃':'⏸',R.paused?'Resume':'Pause')}<button class="rl-btn fin" onclick="stopRun()">■<span>Finish</span></button></div>
 </div></div>`};

// Finish: save the activity, award cardio + leg XP with overload / PR bonus. Its steps stay in the daily total
// (counted by automatic steps or the accelerometer) and are recorded as activity steps so step XP skips them.
stopRun=async function(){const R=RUN;if(!R)return;navigator.geolocation.clearWatch(R.watch);clearInterval(R.timer);clearInterval(R.ivT);clearInterval(R.uiT);
 if(R.chip){await R.chipP;await chipTick(R)}if(R.pedoMine&&pedo.on)stopPedo();
 if(R.dist<20&&!(await askSheetP('Very short activity','Less than 20 m was recorded. Save it anyway?','Save',{danger:false,cancel:'Discard'}))){RUN=null;dropMap('live');syncSteps();go('train');return}
 RUN=null;dropMap('live');const type=R.d.run>20&&R.d.walk>20?'mix':R.d.run>=R.d.walk?'run':'walk',kcal=actKcal(R),d=today();
 const r={type,ts:R.ts,pts:R.pts,dist:Math.round(R.dist),time:Math.round(R.el),steps:R.steps,d:{run:Math.round(R.d.run),walk:Math.round(R.d.walk)},t:{run:Math.round(R.t.run),walk:Math.round(R.t.walk)},kcal,...(R.iv?{fmt:R.iv.f}:{}),...(R.plan?{plan:{goal:R.plan.goal,target:R.plan.target,kind:R.plan.kind,pts:R.plan.pts,len:R.plan.len}}:{}),...(R.goal?{goal:{g:R.goal.g,target:R.goal.target,hit:R.goal.hit}}:{})};
 // Automatic steps off: the activity's chip steps still belong in today's total.
 if(R.chip&&!S.autoSteps)S.steps[d]=(S.steps[d]||0)+R.steps;S.actSteps[d]=(S.actSteps[d]||0)+R.steps;
 for(const x of Object.keys(S.actSteps))if(x<iso(Date.now()-60*864e5))delete S.actSteps[x];
 const {xp,pr,ov}=runXP(r);r.xp=xp;S.runs.push(r);S.burn??={};S.burn[d]=(S.burn[d]||0)+kcal;giveCardio(xp);
 const rq=R.d.run>0?checkQuests('Run (km)',R.d.run/1000):[];save();await syncSteps();if(rq.length)setTimeout(()=>toast(rq.join('<br>')),3000);
 stack=[];tab='train';trainSub='run';render('up');confetti();toast(`${(r.dist/1000).toFixed(2)} km · ${kcal} kcal · +${xp} cardio XP${pr?' · 🏅 PR 2×':ov?' · 📈 overload 1.5×':''} · legs trained`)};

// ================= CARDIO SCREEN =================
V.run=()=>{const t=targets(),st=S.steps[today()]||0,km=st*0.00076,kc=Math.round(km*0.6*S.profile.weight),tot=S.runs.reduce((s,r)=>s+r.dist,0),act=Math.min(st,st-netSteps(today()));
 if(LOC.probe)setTimeout(locProbe,300);else if(LOC.state!=='granted'&&!S.locAsked){S.locAsked=1;save();setTimeout(()=>askLocation(true),300)}else if(LOC.state==='granted'&&!LOC.pos)setTimeout(()=>askLocation(true),300);
 return`<div class="top"><h1>Cardio</h1><span class="chip">👟 ${(tot/1000).toFixed(1)} km total</span></div>
 ${locCard()}
 <div class="card"><p class="t-body" style="margin-bottom:var(--s1)">A run or walk you start on purpose. GPS maps your route, and intervals like <b>1:1</b> or <b>3:1</b> switch run / walk for you.</p>
 <button class="btn" onclick="${RUN?"push('runlive')":'startActivity()'}">${RUN?'⏱ Back to your activity':'Start activity'}</button>
 <button class="btn sec2" id="tmadd" style="margin-top:var(--s1)" onclick="tmSheet()">Add treadmill workout</button></div>
 <div class="sec">Automatic steps<small>whole day</small></div>
 <div class="card" style="text-align:center">${ring(st/t.steps,'#e3262f',`<div class="big" id="stepnow">${st.toLocaleString()}</div><div class="muted">of ${t.steps.toLocaleString()} steps</div>`)}
 ${act>0?`<p class="t-caption" id="stepact">Includes ${act.toLocaleString()} steps from activities</p>`:''}
 <div class="runstats"><div><b>${km.toFixed(2)}</b><small>KM</small></div><div><b>${kc}</b><small>KCAL</small></div><div><b>${Math.floor(netSteps(today())/1000)*5}</b><small>STEP XP TODAY</small></div></div>
 <div style="text-align:left">${stepBox()}</div>
 <div class="cd-mapwrap" style="margin-top:12px">${mapEl('today',180)}${LOC.pos?'':'<div class="cd-mapmsg">📍 Allow location to see where you are</div>'}</div>
 <p class="t-caption" style="text-align:left;margin-top:8px">Counts every step of your day — class, work, errands — even when you're not thinking about it. No GPS, so it doesn't draw a route; today's activities show on the map.</p></div>
 <div class="sec">Progress</div>${cardioRank()}
 <div class="list" style="margin-top:var(--s1)"><div class="row" onclick="routeKeyScreen()"><div class="rbody"><b>Route suggestions</b><small>${S.orsKey?'On · uses your own free key':'Off · optional, needs your own free key'}</small></div><span class="chev">›</span></div></div>
 <div class="sec">Steps<small>all time ${stepsAll().toLocaleString()}</small></div><div class="card">${stepStats()}</div>
 <div class="sec">Recent activities</div>${S.runs.slice(-10).reverse().map(r=>`<div class="card cd-act" style="padding:0;overflow:hidden" onclick="push('actdetail',${r.ts})">${actHead(r)}</div>`).join('')||'<div class="empty">No runs or walks yet. Tap Start activity when you head out, or add a treadmill workout.</div>'}`};
// List rows use the static SVG preview; a real (interactive) map only on the single-activity screen.
function actHead(r,map){return`${map?mapEl('run:'+r.ts,260):staticMap(r.pts)}<div style="padding:14px"><b>${runLbl(r)}</b>${r.fmt?` <span class="pg-chip">${esc(r.fmt)}</span>`:''} <span class="muted">· ${new Date(r.ts).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}</span>${+r.xp?` <span class="muted">· +${+r.xp} XP</span>`:''}<div class="runstats" style="margin:8px 0 0"><div><b>${(r.dist/1000).toFixed(2)}</b><small>KM</small></div><div><b>${pace(r.time,r.dist)}</b><small>/KM</small></div><div><b>${fmtT(r.time)}</b><small>TIME</small></div><div><b>${+runKcal(r)||0}</b><small>KCAL</small></div></div></div>`}
V.actdetail=ts=>{const r=S.runs.find(x=>x.ts===ts);if(!r)return`<div class="top">${backBtn()}<span></span></div><div class="empty">Activity not found.</div>`;
 return`<div class="top">${backBtn()}<h1 style="font-size:22px;flex:1;margin-left:var(--s1)">${new Date(r.ts).toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})}</h1><span></span></div>
 <div class="card" style="padding:0;overflow:hidden">${r.pts.length>1?actHead(r,true):actHead(r)}</div>
 <div class="card"><div class="runstats" style="margin:0"><div><b>${(r.d?.run/1000||0).toFixed(2)}</b><small>RUN KM</small></div><div><b>${(r.d?.walk/1000||0).toFixed(2)}</b><small>WALK KM</small></div><div><b>${(r.steps||0).toLocaleString()}</b><small>STEPS</small></div></div>
 ${r.pts.length>1?`<button class="btn sec2" style="margin-top:var(--s1)" id="replaybtn" onclick="replayRun(${r.ts})">▷ Replay route</button>`:''}
 ${r.goal?`<p class="t-body" style="margin-top:var(--s1)">🎯 Goal: ${r.goal.g==='distance'?`${(r.goal.target/1000).toFixed(1)} km`:fmtT(r.goal.target)} — ${r.goal.hit?'reached ✓':'not reached this time'}</p>`:''}
 <p class="t-caption" style="margin-top:8px">These steps are part of that day's step total.</p></div>
 ${r.plan?`<div class="card" id="planvs"><b>Planned vs actual</b><p class="t-body" style="margin-top:4px">${r.plan.kind==='loop'?'Loop':'One way'} · ${(r.plan.len/1000).toFixed(2)} km planned · ${(r.dist/1000).toFixed(2)} km done (${r.dist>=r.plan.len?'+':''}${((r.dist-r.plan.len)/1000).toFixed(2)} km)</p><p class="t-caption">Goal: ${r.plan.goal==='time'?`${Math.round(r.plan.target/60)} min`:`${(r.plan.target/1000).toFixed(1)} km`}. Dashed line on the map = planned route.</p></div>`:''}`};

// ================= STEP STATS: all time, with ranges and grouping =================
// Week → by day · Month → by day or week · Year → by day, week or month · All time → by year.
const STEPG={week:['day'],month:['day','week'],year:['day','week','month'],all:['year']};let STV={r:'week',g:'day'};
const stepsAll=()=>Object.values(S.steps).reduce((a,b)=>a+(+b||0),0);
function stepSet(k,v){STV[k]=v;if(k==='r')STV.g=STEPG[v][0];render()}
function stepBuckets(){const now=new Date();now.setHours(12,0,0,0);const D=864e5,days=[];let start;
 if(STV.r==='week'){start=new Date(monday()+'T12:00')}else if(STV.r==='month'){start=new Date(now.getFullYear(),now.getMonth(),1,12)}else if(STV.r==='year'){start=new Date(now.getFullYear(),0,1,12)}
 else{const first=Object.keys(S.steps).filter(k=>S.steps[k]>0).sort()[0];start=first?new Date(first+'T12:00'):now}
 for(let d=new Date(start);d<=now;d=new Date(d.getTime()+D))days.push(d);
 const key=d=>STV.g==='day'?iso(d):STV.g==='week'?monday(d):STV.g==='month'?iso(d).slice(0,7):String(d.getFullYear()),B=new Map();
 for(const d of days){const k=key(d);B.set(k,(B.get(k)||0)+(+S.steps[iso(d)]||0))}
 const lbl=k=>STV.g==='day'?(STV.r==='week'?new Date(k+'T12:00').toLocaleDateString(undefined,{weekday:'short'}):String(+k.slice(8))):STV.g==='week'?new Date(k+'T12:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}):STV.g==='month'?new Date(k+'-01T12:00').toLocaleDateString(undefined,{month:'short'}):k;
 return{keys:[...B.keys()],vals:[...B.values()],lbl,days:days.length}}
function stepBars(vals,labels){const W=340,H=150,n=vals.length,mx=Math.max(1,...vals),bw=(W-8)/n,every=Math.ceil(n/8);
 return`<svg viewBox="0 0 ${W} ${H+16}" style="width:100%">${vals.map((v,i)=>{const h=v/mx*(H-16),x=4+i*bw;return`<rect x="${x+bw*.12}" y="${H-h}" width="${Math.max(1,bw*.76)}" height="${Math.max(v?2:0,h)}" rx="${Math.min(4,bw/4)}" fill="var(--accent)" opacity="${i===n-1?1:.75}"><title>${labels[i]}: ${v.toLocaleString()} steps</title></rect>${i%every===0||i===n-1&&n<=12?`<text x="${x+bw/2}" y="${H+12}" font-size="9" text-anchor="middle" fill="var(--ink-3)">${labels[i]}</text>`:''}`}).join('')}
 <text x="4" y="10" font-size="9" fill="var(--ink-3)">${mx>=1000?Math.round(mx/1000)+'k':mx}</text></svg>`}
function stepStats(){const B=stepBuckets(),tot=B.vals.reduce((a,b)=>a+b,0),seg=(k,opts,cls='')=>`<div class="st-seg ${cls}">${opts.map(([v,l])=>`<button class="${STV[k]===v?'on':''}" onclick="stepSet('${k}','${v}')">${l}</button>`).join('')}</div>`;
 const G={day:'Each day',week:'Each week',month:'Each month',year:'Each year'};
 return`${seg('r',[['week','Week'],['month','Month'],['year','Year'],['all','All time']])}${STEPG[STV.r].length>1?seg('g',STEPG[STV.r].map(g=>[g,G[g]]),'sm'):''}
 <div class="st-sum"><div><b>${tot.toLocaleString()}</b><small>${{week:'this week',month:'this month',year:'this year',all:'all time'}[STV.r]}</small></div><div style="text-align:right"><b>${Math.round(tot/Math.max(1,B.days)).toLocaleString()}</b><small>per day</small></div></div>
 ${tot?stepBars(B.vals,B.keys.map(B.lbl)):'<p class="t-caption" style="text-align:center;padding:18px 0">No steps in this range yet.</p>'}`}

// ================= ROUTE THUMBNAILS + REPLAY =================
// A light static map (map tiles positioned by hand + the route as SVG): looks like Strava's cards, no live map per row.
const merc=(la,lo,z)=>{const s=256*2**z,x=(lo+180)/360*s,r=la*Math.PI/180;return[x,(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*s]};
function staticMap(pts,H=150){if(pts.length<2)return`<div class="map" style="height:${H}px;border-radius:0">${routeSVG(pts)}</div>`;const Wd=360,pad=22;
 let z=17;for(;z>3;z--){const p=pts.map(q=>merc(q[0],q[1],z)),xs=p.map(q=>q[0]),ys=p.map(q=>q[1]);if(Math.max(...xs)-Math.min(...xs)<=Wd-pad*2&&Math.max(...ys)-Math.min(...ys)<=H-pad*2)break}
 const P=pts.map(q=>merc(q[0],q[1],z)),xs=P.map(q=>q[0]),ys=P.map(q=>q[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2,L0=cx-Wd/2,T0=cy-H/2,n=2**z;
 const t=TILES.key?TILES:TILES.fallback,url=(x,y)=>t.url.replace('{s}','abcd'[(x+y)%4]).replace('{z}',z).replace('{x}',((x%n)+n)%n).replace('{y}',y).replace('{r}','').replace('{key}',TILES.key);
 let tiles='';for(let x=Math.floor(L0/256);x<=Math.floor((L0+Wd)/256);x++)for(let y=Math.floor(T0/256);y<=Math.floor((T0+H)/256);y++)if(y>=0&&y<n)tiles+=`<img src="${url(x,y)}" alt="" style="left:${(x*256-L0)/Wd*100}%;top:${(y*256-T0)/H*100}%;width:${25600/Wd}%;height:${25600/H}%">`;
 const d=P.map((q,i)=>`${i?'L':'M'}${(q[0]-L0).toFixed(1)},${(q[1]-T0).toFixed(1)}`).join(''),s=P[0],e=P.at(-1);
 return`<div class="smap${TILES.key?'':' cmap-fb'}" style="aspect-ratio:${Wd}/${H}"><div class="smap-tiles">${tiles}</div><svg viewBox="0 0 ${Wd} ${H}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="var(--surface)" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" opacity=".8"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${s[0]-L0}" cy="${s[1]-T0}" r="5" fill="var(--ok)" stroke="var(--surface)" stroke-width="2"/><circle cx="${e[0]-L0}" cy="${e[1]-T0}" r="5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/></svg><span class="smap-at">\u2060© OpenStreetMap${TILES.key?' \u2060© CARTO':''}</span></div>`}
// Replay: the route draws itself in order with a moving dot (about 8 s, whatever the length).
function replayRun(ts){const m=MAPS['run:'+ts],r=S.runs.find(x=>x.ts===ts);if(!m||!r||r.pts.length<2)return;clearInterval(m.rp);const pts=r.pts,N=pts.length,dur=8000,t0=Date.now();
 m.extra.clearLayers();const dot=L.circleMarker(pts[0],{radius:8,color:'var(--on-accent)',weight:3,fillColor:'var(--accent-2)',fillOpacity:1}).addTo(m.extra);dotOn(m,pts[0],'#16a34a');
 const b=$('#replaybtn');if(b)b.textContent='Replaying…';m.rp=setInterval(()=>{const k=Math.min(N,Math.max(2,Math.round((Date.now()-t0)/dur*N)));m.line.setLatLngs(pts.slice(0,k));dot.setLatLng(pts[k-1]);
  if(k>=N){clearInterval(m.rp);drawMap('run:'+ts,m);const b2=$('#replaybtn');if(b2)b2.textContent='▷ Replay route'}},40)}

const _rdC=render;render=function(...a){const x=_rdC.apply(this,a);try{mountMaps()}catch(e){console.error(e)}return x};

document.head.insertAdjacentHTML('beforeend',`<style>
.cmap{width:100%;border-radius:14px;overflow:hidden;background:var(--fill);z-index:0}
.cmap-fb .leaflet-tile-pane{filter:grayscale(1) brightness(1.08) contrast(.85)}
.cmap .leaflet-control-attribution{font-size:9px;background:var(--surface)}
.cd-recenter{position:absolute;right:10px;bottom:28px;z-index:600;width:40px;height:40px;border-radius:50%;border:none;background:var(--surface);box-shadow:0 2px 8px var(--shadow-c);font-size:18px;display:none;cursor:pointer}.cd-recenter.show{display:grid;place-items:center}
.cd-act{cursor:pointer}.cd-act:active{opacity:.8}
.cd-seg{display:flex;background:var(--fill);border-radius:var(--r-pill);padding:3px}.cd-seg button{flex:1;border:none;background:none;border-radius:var(--r-pill);padding:8px 0;font-weight:600;color:var(--ink-2);cursor:pointer}.cd-seg button.on{background:var(--surface);color:var(--ink);box-shadow:0 1px 3px var(--shadow-c)}
.cd-net{display:flex;gap:10px;align-items:flex-start;background:color-mix(in srgb,var(--accent-2) 14%,var(--surface));color:var(--accent-2);border-radius:12px;padding:10px 12px;margin-top:var(--s2);font-size:14px;line-height:1.4}.cd-net.off{background:color-mix(in srgb,var(--warn) 14%,var(--surface));color:var(--warn)}.cd-netchip{display:inline-block;font-size:12px;font-weight:700;background:color-mix(in srgb,var(--accent-2) 14%,var(--surface));color:var(--accent-2);border-radius:999px;padding:1px 8px}
.cd-routes{display:grid;gap:8px;margin-top:var(--s2)}.cd-route{display:flex;align-items:center;gap:12px;text-align:left;border:1.5px solid var(--line);background:var(--surface);border-radius:12px;padding:12px;cursor:pointer;color:var(--ink)}
.cd-route i{width:14px;height:14px;border-radius:50%;flex:none}.cd-route b{display:block;font-size:16px}.cd-route small{color:var(--ink-2);font-size:13px}.cd-route.on{border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
.cd-plan{display:flex;align-items:center;justify-content:space-between;background:var(--surface);border-radius:14px;padding:10px 14px;margin-bottom:12px;box-shadow:0 1px 2px var(--shadow-c)}.cd-plan b{font-size:18px;font-variant-numeric:tabular-nums}
.cmap-err{position:absolute;left:12px;right:12px;top:50%;transform:translateY(-50%);z-index:500;background:var(--surface);color:var(--ink);font-size:14px;font-weight:600;text-align:center;padding:12px 14px;border-radius:14px;box-shadow:0 4px 18px rgba(0,0,0,.15);pointer-events:none}
.cd-off{display:none;background:var(--tile-4);color:var(--warn);font-weight:700;font-size:13px;padding:4px 10px;border-radius:999px}.cd-off.show{display:inline-block}
.btn[disabled]{opacity:.45;pointer-events:none}
.smap{position:relative;width:100%;overflow:hidden;background:var(--fill)}.smap-tiles{position:absolute;inset:0}.smap img{position:absolute;max-width:none}.cmap-fb .smap-tiles{filter:grayscale(1) brightness(1.08) contrast(.85)}.smap svg{position:absolute;inset:0;width:100%;height:100%}
.smap-at{position:absolute;right:4px;bottom:2px;font-size:8px;color:var(--ink);background:var(--surface);padding:0 3px;border-radius:3px}
.rl-goal{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:2px 10px;margin:0 0 10px}.rl-goal span{font-size:13px;font-weight:700;color:var(--ink-2)}.rl-goal b{text-align:right;font-variant-numeric:tabular-nums}.rl-goal .bar{grid-column:1/-1;height:6px}.rl-goal.hit .bar i{background:var(--ok)}
.st-seg{display:flex;background:var(--fill);border-radius:999px;padding:3px;margin-bottom:8px}.st-seg button{flex:1;border:none;background:none;border-radius:999px;padding:7px 0;font-weight:600;font-size:13px;color:var(--ink-2);cursor:pointer}.st-seg button.on{background:var(--surface);color:var(--ink);box-shadow:0 1px 3px var(--shadow-c)}
.st-seg.sm button{padding:5px 0;font-size:12px}
.st-sum{display:flex;justify-content:space-between;margin:6px 0 4px}.st-sum b{display:block;font-size:22px;font-weight:800;font-variant-numeric:tabular-nums}.st-sum small{font-size:12px;color:var(--ink-2)}
#app:has(>.rl){animation:none!important;transform:none!important;padding:0;min-height:0}
.rl{position:fixed;inset:0;width:100%;height:100vh;height:100dvh;display:flex;flex-direction:column;background:var(--fill);z-index:15;overscroll-behavior:none;touch-action:manipulation}
.rl-map{position:relative;flex:1;min-height:0}.rl-map .cmap{border-radius:0;height:100%!important}
.rl-top{position:absolute;top:calc(10px + env(safe-area-inset-top));left:12px;right:12px;display:flex;justify-content:space-between;z-index:600;pointer-events:none}
.rl-chip{background:var(--surface);border-radius:999px;padding:7px 12px;font-weight:700;font-size:14px;box-shadow:0 2px 8px var(--shadow-c)}
.rl-float{position:absolute;top:calc(56px + env(safe-area-inset-top));left:12px;right:12px;z-index:600;display:grid;gap:8px}
.rl-float .cd-iv{margin:0;padding:10px 14px;box-shadow:0 4px 14px var(--shadow-c)}.rl-float .cd-iv b{font-size:17px}.rl-float .cd-iv-row span{font-size:24px}
.rl-float .cd-plan{margin:0;box-shadow:0 2px 8px var(--shadow-c)}
.rl .cd-recenter{bottom:16px}
.rl-panel{flex:none;background:var(--surface);border-radius:20px 20px 0 0;margin-top:-18px;position:relative;z-index:700;box-shadow:0 -6px 24px var(--shadow-c);padding:6px 16px calc(14px + env(safe-area-inset-bottom))}
.rl-panel .grab{margin:2px auto 8px}
.rl-main{display:grid;grid-template-columns:1.25fr 1fr 1fr;align-items:end;text-align:center}
.rl-main b{display:block;font-size:30px;font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:-.02em;line-height:1.1}.rl-main div:first-child b{font-size:40px}
.rl-main small{font-size:12px;color:var(--ink-2);font-weight:600}
.rl-sub{display:flex;justify-content:space-between;gap:6px;margin:10px 0 12px;padding-top:10px;border-top:1px solid var(--line);font-size:12px;color:var(--ink-2)}.rl-sub b{color:var(--ink);font-size:14px;font-variant-numeric:tabular-nums}
.rl-ctrl{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.rl-btn{border:1.5px solid var(--line);background:var(--surface);border-radius:14px;padding:8px 0 6px;font-size:18px;color:var(--ink);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px}.rl-btn span{font-size:12px;font-weight:700}
.rl-btn.on{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}.rl-btn.fin{background:var(--accent-2);border-color:var(--accent-2);color:var(--on-accent)}
.cd-key>b{font-size:17px;display:block}.cd-key p{margin-top:6px}.cd-key ol{margin:10px 0 12px 20px;color:var(--ink-2);font-size:14px;line-height:1.6}.cd-key a{color:var(--accent);font-weight:700}
.cd-mapwrap{position:relative}.cd-mapmsg{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:16px;color:var(--ink-2);font-weight:600;font-size:14px;pointer-events:none;z-index:500}
.cd-loc{display:flex;align-items:center;gap:12px;background:color-mix(in srgb,var(--accent-2) 14%,var(--surface));border-radius:14px;padding:14px;margin:var(--s2) 0}.cd-loc>div{flex:1}.cd-loc b{display:block}.cd-loc small{color:var(--ink-2);font-size:13px}
.cd-rank{background:var(--surface);border-radius:16px;padding:14px;margin-top:var(--s2);cursor:pointer;box-shadow:0 1px 2px var(--shadow-c),0 6px 20px var(--shadow-c)}
.cd-rk-top{display:flex;align-items:center;gap:12px}.cd-rank small{color:var(--ink-2);font-size:12px}.cd-rank b{display:block;font-size:18px}
.cd-toggle,.cd-state{display:flex;align-items:center;gap:12px;padding:12px 0 0;margin-top:12px;border-top:1px solid var(--line)}.cd-toggle>div,.cd-state{flex:1}.cd-state{flex-direction:column;align-items:flex-start;gap:2px}
.cd-toggle b,.cd-state b{display:block;font-size:15px}.cd-toggle small,.cd-state small{color:var(--ink-2);font-size:13px}
.sw{flex:none;width:52px;height:32px;border-radius:16px;border:none;background:var(--line);position:relative;cursor:pointer;transition:background .2s}.sw i{position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:50%;background:var(--surface);box-shadow:0 1px 3px var(--shadow-c);transition:transform .2s}
.sw.on{background:var(--ok)}.sw.on i{transform:translateX(20px)}
.card>.afrow:last-child{border-bottom:none}
.cd-fmts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:var(--s1)}
.cd-fmts button{text-align:left;border:1.5px solid var(--line);background:var(--surface);border-radius:12px;padding:10px 12px;cursor:pointer;color:var(--ink)}.cd-fmts b{display:block;font-size:17px}.cd-fmts small{font-size:12px;color:var(--ink-2)}
.cd-fmts button.on{border-color:var(--ink);background:var(--ink);color:var(--surface)}.cd-fmts button.on small{color:var(--on-accent)}
.cd-iv{border-radius:16px;padding:14px 16px;color:var(--ink);margin-bottom:12px;background:var(--surface);border-left:6px solid var(--ok)}.cd-iv.run{border-left-color:var(--accent)}.cd-iv.done{border-left-color:var(--ink)}
.cd-iv-row{display:flex;justify-content:space-between;align-items:baseline}.cd-iv b{font-size:20px;font-weight:900}.cd-iv-row span{font-size:30px;font-weight:900}.cd-iv small{opacity:.9;font-size:13px;display:block}
</style>`);
(()=>{const fix=b=>{if(b.getAttribute('role')!=='switch')b.setAttribute('role','switch');const v=String(b.classList.contains('on'));if(b.getAttribute('aria-checked')!==v)b.setAttribute('aria-checked',v);if(!b.getAttribute('aria-label')&&!b.getAttribute('aria-labelledby')){const r=b.closest('.afrow,.cd-toggle,.row'),t=r&&(r.querySelector('b')||r.querySelector('span'));const l=(t?.childNodes[0]?.textContent||t?.textContent||'').trim();if(l)b.setAttribute('aria-label',l)}};
const scan=()=>document.querySelectorAll('button.sw').forEach(fix);new MutationObserver(scan).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});scan()})();
