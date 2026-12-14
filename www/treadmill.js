const TM={f:null};
const TM_FIELDS=[['min','Time','min'],['sec','Seconds','sec'],['km','Distance','km'],['speed','Average speed','km/h'],['incline','Incline','%'],['kcal','Calories','kcal'],['hr','Average heart rate','bpm']];
const tmLocal=t=>{const d=new Date(t);return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)};
const tmN=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;
const tmTrim=(v,n)=>String(+v.toFixed(n));
const tmSecs=()=>(tmN(TM.f.min)||0)*60+(tmN(TM.f.sec)||0);

function tmRead(){const F=TM.f,bad=(k,m)=>({bad:k,msg:m}),neg=TM_FIELDS.find(([k])=>tmN(F[k])!=null&&tmN(F[k])<0);
 if(neg)return bad(neg[0],`${neg[1]} can’t be below 0`);
 const time=Math.round(tmSecs()),km=tmN(F.km)??(tmN(F.speed)>0?+(tmN(F.speed)*time/3600).toFixed(2):null),inc=tmN(F.incline)||0,kc=tmN(F.kcal),hr=tmN(F.hr);
 if(!time)return bad('min','Enter the time shown on the treadmill');if((tmN(F.sec)||0)>=60)return bad('sec','Seconds go up to 59');if(time<60||time>36000)return bad('min','Time must be between 1 minute and 10 hours');
 if(!km)return bad('km','Enter the distance, or the speed');if(km<.05)return bad('km','Distance must be at least 0.05 km');const sp=km/(time/3600);if(sp>30||sp<.3)return bad('km',`That works out to ${sp.toFixed(1)} km/h. Check the time and distance`);
 if(inc>40)return bad('incline','Incline goes up to 40%');if(kc!=null&&(kc<1||kc>6000))return bad('kcal','Check the calories, or leave it empty');if(hr!=null&&(hr<30||hr>240))return bad('hr','Check the heart rate, or leave it empty');
 const rm=tmN(F.runMin),rs=Math.round((rm||0)*60);if(F.type==='mix'&&(rs<1||rs>=time))return bad('runMin','Running time must be more than 0 and less than the total time');
 const ts=new Date(F.when).getTime();if(!Number.isFinite(ts)||ts>Date.now()+6e4||ts<Date.UTC(2015,0,1))return bad('when','Pick a date and time that is not in the future');
 const dist=Math.round(km*1000),rt=F.type==='run'?time:F.type==='walk'?0:rs,wt=time-rt,rd=Math.round(dist*(rt*1.7)/(rt*1.7+wt));
 const w=S.profile.weight,g=inc/100,est=Math.round(w*(rd/1000*(1+4.5*g)+(dist-rd)/1000*(.6+9*g)));
 return{ts,type:F.type,src:'treadmill',pts:[],dist,time,steps:0,d:{run:rd,walk:dist-rd},t:{run:rt,walk:wt},kcal:kc!=null?Math.round(kc):est,kcalBy:kc!=null?'machine':'estimate',incline:inc,...(hr!=null?{hr:Math.round(hr)}:{})}}

function tmSheet(ts){const r=ts?S.runs.find(x=>x.ts===ts&&x.src==='treadmill'):null;
 TM.f=r?{edit:r.ts,type:r.type,when:tmLocal(r.ts),min:String(Math.floor(r.time/60)),sec:String(r.time%60),km:tmTrim(r.dist/1000,3),speed:tmTrim(r.dist/r.time*3.6,1),incline:r.incline?String(r.incline):'',kcal:r.kcalBy==='machine'?String(r.kcal):'',hr:r.hr?String(r.hr):'',runMin:r.type==='mix'?tmTrim(r.t.run/60,2):'',last:'km'}
  :{type:'walk',when:tmLocal(Date.now()),min:'',sec:'',km:'',speed:'',incline:'',kcal:'',hr:'',runMin:'',last:null};tmDraw()}
function tmDraw(){const F=TM.f,fld=(k,l,u,ph='',cls='')=>`<label class="affield ${cls}"><span>${l}</span><span class="in"><input type="number" inputmode="decimal" min="0" step="any" data-tm="${k}" value="${esc(F[k])}" placeholder="${ph}" oninput="tmType('${k}',this.value)"><em>${u}</em></span></label>`;
 openSheet(`<div id="tmsheet"><h3 class="t-title">${F.edit?'Edit treadmill workout':'Treadmill workout'}</h3><p class="t-caption" style="margin:4px 0 var(--s2)">Copy the numbers from the treadmill screen.</p>
 <div class="st-seg" role="group" aria-label="Type">${[['walk','Walk'],['run','Run'],['mix','Run + walk']].map(([k,l])=>`<button class="${F.type===k?'on':''}" aria-pressed="${F.type===k}" onclick="tmKind('${k}')">${l}</button>`).join('')}</div>
 <div class="afgrid">${fld('min','Minutes *','min')}${fld('sec','Seconds','sec','0')}${F.type==='mix'?fld('runMin','Minutes spent running *','min','','full'):''}${fld('km','Distance *','km')}${fld('speed','Average speed','km/h')}${fld('incline','Incline','%','0')}${fld('kcal','Calories','kcal','Estimate')}${fld('hr','Heart rate','bpm','Optional')}</div>
 <label class="affield full" style="margin-top:var(--s1)"><span>When</span><span class="in tmwhen"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/></svg><input type="datetime-local" data-tm="when" max="${tmLocal(Date.now())}" value="${esc(F.when)}" oninput="tmType('when',this.value)"></span></label>
 <p class="t-caption" id="tmsum" style="margin-top:var(--s1);min-height:18px"></p><p id="tmerr" role="alert"></p>
 <button class="btn" onclick="tmSave()">${F.edit?'Save changes':'Save workout'}</button><button class="btn sec2" style="margin-top:var(--s1)" onclick="closeSheet()">Cancel</button></div>`);tmSum()}
function tmKind(k){TM.f.type=k;tmDraw()}
function tmType(k,v){const F=TM.f;F[k]=v;const h=tmSecs()/3600,put=(id,x)=>{F[id]=x;const e=$(`#tmsheet [data-tm="${id}"]`);if(e)e.value=x};
 if(k==='km'||k==='speed'){if(v!=='')F.last=k;else if(F.last===k){F.last=null;put(k==='km'?'speed':'km','')}}
 if(h>0&&v!==''&&['km','speed','min','sec'].includes(k)){if(F.last==='speed'){const s=tmN(F.speed);put('km',s>0?tmTrim(s*h,2):'')}else if(F.last==='km'){const d=tmN(F.km);put('speed',d>0?tmTrim(d/h,1):'')}}
 $('#tmerr').textContent='';document.querySelectorAll('#tmsheet .miss').forEach(e=>e.classList.remove('miss'));tmSum()}
function tmSum(){const r=tmRead(),e=$('#tmsum');if(e)e.textContent=r.bad?'':`${pace(r.time,r.dist)} /km · ${r.kcal} kcal ${r.kcalBy==='machine'?'from the treadmill':'(estimate from your weight and incline)'}${r.type==='mix'?' · run and walk distance are estimated':''}`}

function tmQuests(r){if(!(r.d.run>0))return[];const a={xp:{...S.xp},b:S.xpB||0,q:{...S.quests},c:S.custom.map(x=>x.i)},open=questList().filter(q=>q.i<q.steps.length).map(q=>[q.id,q.i,q.steps[q.i][1]]),m=checkQuests('Run (km)',r.d.run/1000);if(!m.length)return m;const now=Object.fromEntries(questList().map(q=>[q.id,q.i])),need=Math.max(...open.filter(([id,i])=>now[id]>i).map(q=>q[2]));
 const diff=(x,y)=>Object.fromEntries(Object.keys(x).map(k=>[k,(x[k]||0)-(y[k]||0)]).filter(e=>e[1]));r.quest={xp:diff(S.xp,a.xp),b:(S.xpB||0)-a.b,q:diff(S.quests,a.q),c:S.custom.filter((x,i)=>x.i>a.c[i]).map(x=>x.id??=`g${Date.now()}${Math.random().toString(36).slice(2,8)}`),need};return m}
function tmUndoQuests(r){const Q=r.quest;if(!Q)return;const cut=(o,k,v)=>{if(o&&typeof o[k]==='number')o[k]=Math.max(0,o[k]-v)};for(const k in Q.xp)cut(S.xp,k,Q.xp[k]);cut(S,'xpB',Q.b);for(const k in Q.q)cut(S.quests,k,Q.q[k]);for(const id of Q.c)cut(S.custom.find(x=>x.id===id),'i',1)}
const tmKeepQuest=(old,r)=>!!old&&(old.quest?r.d.run/1000>=old.quest.need:r.d.run<=old.d.run);
function tmUndo(r,keep){if(!keep)tmUndoQuests(r);const d=iso(r.ts),cut=(o,k,v)=>{o[k]=Math.max(0,(o[k]||0)-v)};cut(S.burn??={},d,r.kcal||0);const x=r.xp||0;cut(S,'cardioXp',x);LEGS.forEach(m=>cut(S.xp,m,Math.round(x*.5)));cut(S.xp,'Core',Math.round(x*.15));S.runs=S.runs.filter(y=>y!==r)}
function tmSave(){const F=TM.f,r=tmRead();if(r.bad){$('#tmerr').textContent=r.msg;const e=$(`#tmsheet [data-tm="${r.bad}"]`);e?.closest('.affield').classList.add('miss');e?.scrollIntoView({block:'center'});return}
 const old=F.edit?S.runs.find(x=>x.ts===F.edit&&x.src==='treadmill'):null,keep=tmKeepQuest(old,r);if(old){if(tmLocal(old.ts)===F.when)r.ts=old.ts;tmUndo(old,keep);if(keep&&old.quest)r.quest=old.quest}
 while(S.runs.some(x=>x.ts===r.ts))r.ts++;
 const {xp,pr,ov}=runXP(r),d=iso(r.ts);r.xp=xp;S.runs.push(r);S.runs.sort((a,b)=>a.ts-b.ts);S.burn??={};S.burn[d]=(S.burn[d]||0)+r.kcal;giveCardio(xp);
 const rq=keep?[]:tmQuests(r);save();closeSheet();if(rq.length&&!old?.quest)setTimeout(()=>toast(rq.join('<br>')),3000);
 stack=[];tab='train';trainSub='run';render();push('actdetail',r.ts);if(old){toast('Treadmill workout updated');return}
 confetti();toast(`Treadmill saved · ${(r.dist/1000).toFixed(2)} km · ${r.kcal} kcal · +${xp} cardio XP${pr?' · 🏅 PR 2×':ov?' · 📈 overload 1.5×':''}`)}
function tmDelete(ts){const r=S.runs.find(x=>x.ts===ts&&x.src==='treadmill');if(!r)return;askSheet('Delete this treadmill workout?','Its distance, calories and XP are removed too.','Delete',()=>{tmUndo(r);save();stack=[];tab='train';trainSub='run';render();toast('Treadmill workout deleted')})}

const _actHeadT=actHead;actHead=function(r,map){if(r.src!=='treadmill')return _actHeadT(r,map);
 return`<div style="padding:14px">${map?'':'<span class="chev" style="float:right">›</span>'}<b>${runLbl(r)}</b> <span class="pg-chip">Treadmill</span> <span class="muted">· ${new Date(r.ts).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}</span>${+r.xp?` <span class="muted">· +${+r.xp} XP</span>`:''}<div class="runstats" style="margin:8px 0 0"><div><b>${(r.dist/1000).toFixed(2)}</b><small>KM</small></div><div><b>${pace(r.time,r.dist)}</b><small>/KM</small></div><div><b>${fmtT(r.time)}</b><small>TIME</small></div><div><b>${+runKcal(r)||0}</b><small>KCAL</small></div></div></div>`};
const _actDetailT=V.actdetail;V.actdetail=ts=>{const r=S.runs.find(x=>x.ts===ts);if(r?.src!=='treadmill')return _actDetailT(ts);const row=(l,v)=>`<div class="afrow"><span>${l}</span><span class="v num">${v}</span></div>`;
 return`<div class="top">${backBtn()}<h1 style="font-size:22px;flex:1;margin-left:var(--s1)">${new Date(r.ts).toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})}</h1><span></span></div>
 <div class="card" style="padding:0;overflow:hidden">${actHead(r,true)}</div>
 <div class="card">${row('Average speed',`${(r.dist/r.time*3.6).toFixed(1)} km/h`)}${row('Incline',`${+r.incline||0}%`)}${+r.hr?row('Heart rate',`${+r.hr} bpm`):''}${row('Calories',`${+r.kcal||0} kcal · ${r.kcalBy==='machine'?'from the treadmill':'estimate'}`)}${r.type==='mix'?row('Running',`${fmtT(r.t.run)} · about ${(r.d.run/1000).toFixed(2)} km`)+row('Walking',`${fmtT(r.t.walk)} · about ${(r.d.walk/1000).toFixed(2)} km`):''}
 <button class="btn sec2" style="margin-top:var(--s2)" onclick="tmSheet(${r.ts})">Edit</button><button class="btn sec2" style="margin-top:var(--s1);color:var(--danger)" onclick="tmDelete(${r.ts})">Delete</button></div>`};
document.head.insertAdjacentHTML('beforeend','<style>#tmerr{color:var(--danger);font-weight:600;font-size:14px;margin:4px 0 var(--s1);min-height:20px;}#tmerr:not(:empty){padding:10px 0;position:sticky;bottom:0;background:var(--surface);z-index:2}#tmsheet input[type=datetime-local]{font-size:16px;min-width:0}#tmsheet input::-webkit-calendar-picker-indicator{opacity:0;position:absolute;inset:0;width:100%;height:100%;cursor:pointer}#tmsheet .tmwhen{position:relative}#tmsheet .tmwhen svg{flex:none;color:var(--ink-2);pointer-events:none}</style>');
