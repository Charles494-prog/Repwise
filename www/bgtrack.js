const TRK={on:false,seq:0,bulk:false,busy:null,starting:false,KEY:'gq_run',savedAt:0,last:0};
const trkP=()=>window.Capacitor?.Plugins?.CardioTrack;
const trkPhases=R=>R.iv&&!R.iv.done?R.iv.ph.map(p=>({m:p.m,end:p.end})):[];
const trkState=R=>({ts:R.ts,el:R.el+(R.paused?0:Math.max(0,Date.now()-R.lastTick)/1000),paused:!!R.paused,mode:R.mode,phases:trkPhases(R)});
const _gpsWatchWeb=gpsWatch;
gpsWatch=function(){const P=trkP();if(!P)return _gpsWatchWeb();if(!RUN||TRK.starting)return;const R=RUN;TRK.starting=true;
 P.start(trkState(R)).then(r=>{if(r?.fresh)TRK.seq=0;TRK.starting=false;if(RUN!==R)return P.stop();TRK.on=true;R.denied=false;trkSync();liveStats()})
  .catch(e=>{TRK.starting=false;TRK.on=false;if(RUN!==R)return;if(e?.code==='DENIED'){gpsErr({code:1});liveStats()}else _gpsWatchWeb()})};
function trkSync(){if(TRK.on&&RUN)trkP().sync(trkState(RUN)).catch(()=>{})}
function trkDrain(){if(!TRK.on||!RUN||TRK.starting)return Promise.resolve();if(TRK.busy)return TRK.busy;const R=RUN;
 return TRK.busy=trkP().drain({after:TRK.seq}).then(r=>{if(RUN!==R)return;const F=r.fixes||[];TRK.bulk=F.length>3;
  try{for(const [seq,ts,latitude,longitude,accuracy] of F){if(seq<=TRK.seq)continue;TRK.seq=seq;if(ts<=TRK.last)continue;TRK.last=ts;if(!R.ending)tickTo(ts);gpsFix({timestamp:ts,coords:{latitude,longitude,accuracy}})}}finally{const b=TRK.bulk;TRK.bulk=false;if(b&&RUN===R)liveUpdate()}
  if(F.length)trkNote()}).catch(()=>{}).finally(()=>{TRK.busy=null})}
function trkNote(){const R=RUN;if(!TRK.on||!R||Date.now()-(TRK.noteAt||0)<4000)return;TRK.noteAt=Date.now();
 trkP().note({text:`${(R.dist/1000).toFixed(2)} km · ${pace(R.el,R.dist)} /km`}).catch(()=>{})}
async function trkStop(){if(!TRK.on)return;await TRK.busy;await trkDrain();TRK.on=false;TRK.seq=0;try{await trkP().stop()}catch(e){}}

function modeAt(R,ts){const H=R.hist;if(!H?.length||!ts||ts>=H.at(-1)[0])return R.paused?'pause':R.mode;let m=H[0][1];for(const h of H){if(h[0]>ts)break;m=h[1]}return m}
function noteMode(R,ts){(R.hist??=[[R.ts,R.type]]).push([ts,R.paused?'pause':R.mode])}
function tickTo(now){const R=RUN;if(!R)return;let left=(now-R.lastTick)/1000;if(left<=0)return;if(R.paused){R.lastTick=now;return}
 while(left>1e-6){const I=R.iv,ph=I&&!I.done?I.ph[I.i]:null,room=ph?ph.end-R.el:Infinity;
  if(ph&&room<=1e-6){if(I.i+1>=I.ph.length){R.el+=left;R.t[R.mode]+=left;break}
   I.i++;I.fresh=true;const m=I.ph[I.i].m;if(R.mode!==m){R.mode=m;R.segs.push(R.pts.length);noteMode(R,now-left*1000)}continue}
  const s=Math.min(left,room);R.el+=s;R.t[R.mode]+=s;left-=s}
 R.lastTick=now}
async function trkTick(){const R=RUN;if(!R)return;if(TRK.on&&Date.now()-R.lastTick>3000)await trkDrain();if(RUN!==R||R.ending)return;
 const now=Date.now();if(now<R.lastTick-5000){R.lastTick=now;TRK.last=now}tickTo(now);trkLook(R);const e=$('#rtime');if(e)e.textContent=fmtT(R.el);
 if(!R.paused&&!R.denied&&Date.now()-R.lastFix>30000){R.lastFix=Date.now();gpsWatch()}
 if(Date.now()-TRK.savedAt>10000)trkSave()}

const _startRunT=startRun;startRun=function(type){if(RUN)return push('runlive');TRK.seq=0;TRK.on=false;_startRunT(type);if(!RUN)return;TRK.last=RUN.ts;RUN.hist=[[RUN.ts,RUN.mode]];clearInterval(RUN.timer);RUN.timer=setInterval(trkTick,1000);trkSave()};
const _setModeT=setMode;setMode=function(m){const R=RUN;if(!R)return;tickTo(Date.now());const was=R.paused?'pause':R.mode;chipTick(R);_setModeT(m);if((R.paused?'pause':R.mode)!==was)noteMode(R,Date.now());if(R.denied&&!R.paused){R.denied=false;gpsWatch()}trkSync();trkSave()};
const _gpsFixT=gpsFix;gpsFix=function(p){const R=RUN;if(!R)return;const m=modeAt(R,p.timestamp);if(m==='pause'){R.gap=true;return}
 const mode=R.mode,paused=R.paused;R.mode=m;R.paused=false;TRK.mute=true;try{_gpsFixT(p)}finally{R.mode=mode;R.paused=paused;TRK.mute=false}
 if(!TRK.bulk)liveStats()};
const _liveUpdateT=liveUpdate;liveUpdate=function(){if(TRK.bulk){planTrack();return}_liveUpdateT()};
const _liveStatsT=liveStats;liveStats=function(){if(TRK.mute)return;goalCue();_liveStatsT();locNote()};
const LOC_OFF={blocked:'Location is blocked for RepWise. Allow it in phone Settings → Apps → RepWise → Permissions, then come back here.',off:'Your phone’s Location is off. Turn it on to record distance and the map.'};
function locNote(){const R=RUN,why=R.locOff?'off':R.denied?'blocked':null,g=$('#lgps'),m=$('#livemsg');
 if(g&&!R.paused){if(why)g.textContent='● Location off';g.style.color=why?'var(--warn)':'var(--good)'}
 if(m){const t=why?'📍 '+LOC_OFF[why]:'📡 Finding your location… outside is best';if(m.dataset.why!==String(why)){m.dataset.why=String(why);m.textContent=t}}}
function trkLook(R){const P=trkP();if(!P||R.paused||Date.now()-(TRK.lookAt||0)<4000||!R.denied&&!R.locOff&&Date.now()-R.lastFix<8000)return;TRK.lookAt=Date.now();
 P.status().then(s=>{if(RUN!==R)return;const was=R.locOff;R.locOff=s.on===false;if(was&&!R.locOff&&!R.denied)gpsWatch();if(R.denied&&s.granted){R.denied=false;gpsWatch()}liveStats()}).catch(()=>{})}
function goalCue(){const R=RUN;if(!R?.goal||R.goal.hit||goalPct()<1)return;R.goal.hit=true;vib([300,100,300,100,500]);say('Goal reached. Great work.');toast('🎯 Goal reached — keep going or tap Finish');$('#lgoalrow')?.classList.add('hit')}
const _sayT=say;say=function(t){const P=trkP();if(TRK.on&&P)P.say({text:t}).catch(()=>{});else _sayT(t)};
const _ivTickT=ivTick;ivTick=function(){const R=RUN,I=R?.iv;if(I?.fresh&&!I.done){I.fresh=false;if(!TRK.on){const p=I.ph[I.i];vib(p.m==='run'?[400,120,400]:[250]);say(p.m==='run'?'Run':'Walk')}trkSync();if(stack.at(-1)?.[0]==='runlive')render()}
 if(!TRK.on||!I)return _ivTickT();const v=vib,s=say;vib=()=>{};say=()=>{};try{_ivTickT()}finally{vib=v;say=s}};
const _goActivityT=goActivity;goActivity=async function(plan){if(RUN){closeSheet();return push('runlive')}await _goActivityT(plan);trkSync();trkSave()};
const _stopRunT=stopRun;stopRun=async function(){const R=RUN;if(!R||R.closing)return;R.closing=true;await TRK.busy;await trkDrain();tickTo(Date.now());R.ending=true;await trkStop();try{await _stopRunT()}finally{if(!RUN)trkClear()}};

const TRK_SKIP=['timer','ivT','uiT','watch','chipP','ending','closing','jump'];
function trkSave(){const R=RUN;if(!R||R.ending)return;TRK.savedAt=Date.now();const o={};for(const k in R)if(!TRK_SKIP.includes(k))o[k]=R[k];
 try{localStorage.setItem(TRK.KEY,JSON.stringify({R:o,seq:TRK.seq,last:TRK.last,on:TRK.on,at:Date.now()}))}catch(e){}}
function trkClear(){try{localStorage.removeItem(TRK.KEY)}catch(e){}}
async function trkRestore(){if(RUN)return;let d=null;try{d=JSON.parse(localStorage.getItem(TRK.KEY)||'null')}catch(e){}
 const P=trkP();let live=false;if(P)try{const s=await P.status();live=!!s.running&&s.ts===d?.R?.ts;if(s.running&&!live)await P.stop()}catch(e){}
 if(!d?.R?.ts||!Array.isArray(d.R.pts)||!(d.R.el>0||live)){if(live)try{await P.stop()}catch(e){}trkClear();return}
 const R=d.R;RUN=R;TRK.last=d.last||R.ts;R.denied=false;R.hist??=[[R.ts,R.mode]];R.lastFix=Date.now();
 if(live){TRK.on=true;TRK.seq=d.seq||0}else{R.lastTick=d.at;if(!R.paused){R.paused=true;noteMode(R,d.at)}R.lastTick=Date.now();R.gap=true;TRK.on=false;TRK.seq=0;gpsWatch()}
 R.timer=setInterval(trkTick,1000);R.uiT=setInterval(()=>{liveStats();if(RUN?.chip&&Math.floor(RUN.el)%10===0)chipTick()},1000);if(R.iv&&!R.iv.done)R.ivT=setInterval(ivTick,500);
 if(live){await trkDrain();tickTo(Date.now());trkSync()}
 stack=[];tab='train';trainSub='run';push('runlive');toast(live?'Your activity kept recording':'Your activity was saved when the app closed. Tap Resume or Finish')}
document.addEventListener('visibilitychange',()=>{if(!RUN)return;if(document.hidden)trkSave();else trkTick()});
window.addEventListener('pagehide',trkSave);
(()=>{const P=trkP();if(P?.addListener)P.addListener('fix',()=>{if(RUN&&TRK.on)trkDrain().then(()=>{if(RUN?.iv)ivTick();if(Date.now()-TRK.savedAt>10000)trkSave()})});
 setTimeout(trkRestore,0)})();
document.head.insertAdjacentHTML('beforeend','<style>.rl-map #livemsg{inset:auto;left:50%;top:50%;transform:translate(-50%,-50%);width:max-content;max-width:calc(100% - 48px);height:auto;padding:12px 16px;border-radius:14px;background:var(--surface);color:var(--ink);font-size:15px;line-height:1.4;text-align:center;box-shadow:0 4px 18px rgba(0,0,0,.22);z-index:500}</style>');
