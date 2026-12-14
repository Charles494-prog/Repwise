const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
const NATIVE = `(()=>{const saved=JSON.parse(sessionStorage.__native||'{"running":false,"ts":0,"fixes":[],"seq":0}');const N=window.__N={...saved,calls:[],said:[],web:0,deny:false};
 const keep=()=>{sessionStorage.__native=JSON.stringify({running:N.running,ts:N.ts,fixes:N.fixes,seq:N.seq})};
 N.fix=(ts,m,acc=6)=>{N.fixes.push([++N.seq,ts,14.55+m/111320,121.02,acc]);keep();if(N.live)N.cb&&N.cb({seq:N.seq})};N.keep=keep;
 N.steps=+(sessionStorage.__steps||0);window.Capacitor={Plugins:{...(N.steps?{StepSensor:{status:async()=>({available:true,granted:true}),request:async()=>({available:true,granted:true}),read:async()=>({total:N.steps,ts:Date.now()})}}:{}),CardioTrack:{
  start:async s=>{N.calls.push('start');if(N.deny)throw Object.assign(new Error('blocked'),{code:'DENIED'});const fresh=!N.running||N.ts!==s.ts;if(fresh){N.fixes=[];N.seq=0}N.running=true;N.ts=s.ts;N.state=s;keep();return{fresh}},
  sync:async s=>{N.calls.push('sync');N.state=s},drain:async({after})=>({fixes:N.fixes.filter(f=>f[0]>after)}),
  say:async({text})=>{N.said.push(text)},note:async({text})=>{N.note=text},status:async()=>({running:N.running,ts:N.ts,granted:!N.deny,on:!N.off}),
  stop:async()=>{N.calls.push('stop');N.running=false;keep()},addListener:(e,f)=>{N.cb=f}}}};
 navigator.geolocation.getCurrentPosition=(a,b)=>b({code:2});navigator.geolocation.watchPosition=()=>{N.web++;return 1};navigator.geolocation.clearWatch=()=>{};})();`;
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
const start = f => `IVS.warm=false;ivPick(${JSON.stringify(f)});IVS.warm=false;GOAL.g='free';await goActivity();await new Promise(r=>setTimeout(r,80));clearInterval(RUN.timer);clearInterval(RUN.ivT);clearInterval(RUN.uiT);`;
const shift = s => `RUN.ts-=${s * 1000};RUN.lastTick=RUN.ts;RUN.hist=[[RUN.ts,RUN.mode]];TRK.last=RUN.ts;`;

test('the phone app records with the native recorder, not the web page location', async () => {
  await p.open({ state: baseState(), inject: NATIVE });
  const r = await p.eval(start('1:1') + `return{web:__N.web,on:TRK.on,running:__N.running,phases:__N.state.phases.slice(0,3)}`);
  assert.deepEqual(r, { web: 0, on: true, running: true, phases: [{ m: 'run', end: 60 }, { m: 'walk', end: 120 }, { m: 'run', end: 180 }] });
  assert.deepEqual(p.errors, []);
});

test('150 locked seconds of 1:1: time, distance and run / walk split are filled in on unlock', async () => {
  await p.open({ state: baseState(), inject: NATIVE });
  const r = await p.eval(start('1:1') + shift(150) + `const t=RUN.ts;let m=0;for(let s=1;s<=150;s++){m+=s<=60||s>120?3:1.2;if(s%3===0)__N.fix(t+s*1000,m)}
    await trkTick();ivTick();return{el:RUN.el,run:RUN.t.run,walk:RUN.t.walk,dist:RUN.dist,dr:RUN.d.run,dw:RUN.d.walk,mode:RUN.mode,i:RUN.iv.i,pts:RUN.pts.length,shown:$('#ldist').textContent,line:MAPS.live.line.getLatLngs().length,said:__N.said}`);
  const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);
  near(r.el, 150, 1); near(r.run, 90, 1); near(r.walk, 60, 1);
  near(r.dist, 333, 8); near(r.dr, 264, 9); near(r.dw, 72, 6);
  assert.equal(r.mode, 'run'); assert.equal(r.i, 2); assert.equal(r.shown, '0.33'); assert.equal(r.line, r.pts);
  assert.deepEqual(r.said, []);
  assert.deepEqual(p.errors, []);
});

test('moving while paused adds no time and no distance, even when the points arrive late', async () => {
  await p.open({ state: baseState(), inject: NATIVE });
  const r = await p.eval(start('free') + shift(60) + `const t=RUN.ts;RUN.hist=[[t,'run'],[t+20000,'pause'],[t+40000,'run']];RUN.lastTick=Date.now();
    for(let s=1;s<=60;s++)__N.fix(t+s*1000,s*3);await trkDrain();return{dist:RUN.dist,n:RUN.pts.length}`);
  assert.ok(Math.abs(r.dist - 114) <= 8, `distance ${r.dist}`);
  const paused = await p.eval(`setMode('pause');const a=RUN.el;RUN.lastTick-=30000;tickTo(Date.now());return{same:RUN.el===a,native:__N.state.paused}`);
  assert.deepEqual(paused, { same: true, native: true });
  assert.deepEqual(p.errors, []);
});

test('finishing takes in the last points and stops the recorder once', async () => {
  await p.open({ state: baseState(), inject: NATIVE });
  const r = await p.eval(start('free') + shift(30) + `const t=RUN.ts;for(let s=1;s<=30;s++)__N.fix(t+s*1000,s*3);await Promise.all([stopRun(),stopRun()]);
    return{run:RUN,saved:S.runs.length,dist:S.runs[0].dist,time:S.runs[0].time,stops:__N.calls.filter(c=>c==='stop').length,running:__N.running,left:localStorage.getItem('gq_run')}`);
  assert.equal(r.run, null); assert.equal(r.saved, 1); assert.ok(r.dist >= 80 && r.dist <= 95, `distance ${r.dist}`); assert.ok(Math.abs(r.time - 30) <= 1);
  assert.equal(r.stops, 1); assert.equal(r.running, false); assert.equal(r.left, null);
  assert.deepEqual(p.errors, []);
});

test('app closed while recording: it opens back on the activity with everything recorded meanwhile', async () => {
  await p.open({ state: baseState(), inject: NATIVE });
  await p.eval(start('1:1') + shift(50) + `const t=RUN.ts;RUN.ts=t;__N.ts=t;for(let s=1;s<=20;s++)__N.fix(t+s*1000,s*3);await trkDrain();RUN.lastTick=t+20000;RUN.el=20;RUN.t={run:20,walk:0};trkSave();for(let s=21;s<=50;s++)__N.fix(t+s*1000,s*3);__N.keep();window.removeEventListener('pagehide',trkSave)`);
  await p.reload();
  await p.waitFor({ js: `RUN&&TRK.on&&RUN.el>49&&!!document.querySelector('.rl')` });
  const r = await p.eval(`return{dist:RUN.dist,el:RUN.el,paused:RUN.paused,web:__N.web}`);
  assert.ok(Math.abs(r.dist - 147) <= 6, `distance ${r.dist}`); assert.ok(r.el >= 50 && r.el < 60); assert.equal(r.paused, false); assert.equal(r.web, 0);
  assert.deepEqual(p.errors, []);
});

test('app and recorder both closed: the activity comes back paused, nothing is invented', async () => {
  await p.open({ state: baseState(), inject: NATIVE });
  await p.eval(start('free') + shift(40) + `const t=RUN.ts;for(let s=1;s<=40;s++)__N.fix(t+s*1000,s*3);await trkTick();__N.running=false;__N.keep();trkSave()`);
  await p.reload();
  await p.waitFor({ js: `RUN&&RUN.paused&&!!document.querySelector('.rl')` });
  const r = await p.eval(`const d=RUN.dist,e=RUN.el;setMode('pause');await new Promise(r=>setTimeout(r,60));const n=Date.now();__N.fix(n,200);__N.fix(n+1000,203.5);await trkDrain();return{d,e,resumed:!RUN.paused,on:TRK.on,running:__N.running,more:RUN.dist-d}`);
  assert.ok(r.on && r.running, 'the recorder starts again'); assert.ok(r.more > 3 && r.more < 4, `added ${r.more}`);
  assert.ok(r.d >= 110 && r.d <= 122); assert.ok(r.e >= 39 && r.e <= 43); assert.ok(r.resumed);
  assert.deepEqual(p.errors, []);
});

test('location refused: a clear message, and no endless asking', async () => {
  await p.open({ state: baseState(), inject: NATIVE });
  const r = await p.eval(`__N.deny=true;` + start('free') + `return{denied:RUN.denied,text:document.body.innerText.includes('Location is off for RepWise'),web:__N.web}`);
  assert.deepEqual(r, { denied: true, text: true, web: 0 });
});

test('a damaged or empty saved activity is ignored', async () => {
  for (const raw of ['{oops', '{"R":{}}', JSON.stringify({ at: 1, R: { ts: 1, pts: [] } })]) {
    await p.open({ state: baseState(), inject: NATIVE });
    await p.eval(`localStorage.setItem('gq_run',${JSON.stringify(raw)})`); await p.reload();
    await p.waitFor({ js: `localStorage.getItem('gq_run')===null` });
    assert.equal(await p.eval('return RUN'), null); assert.deepEqual(p.errors, []);
  }
});

test('the recorder is given the exact time, not the time of the last screen update', async () => {
  await p.open({ state: baseState(), inject: NATIVE });
  const r = await p.eval(start('1:1') + `RUN.el=30;RUN.lastTick=Date.now()-900;trkSync();const live=__N.state.el;RUN.paused=true;trkSync();return{live,paused:__N.state.el}`);
  assert.ok(r.live >= 30.9 && r.live < 31.2, `sent ${r.live}`); assert.equal(r.paused, 30);
});

const fresh = async () => p.open({ state: baseState(), inject: NATIVE });
test('an old location point never adds time twice', async () => {
  await fresh();
  const a = await p.eval(start('free') + shift(60) + `tickTo(Date.now());__N.fix(Date.now()-20000,5);await trkDrain();tickTo(Date.now());return RUN.el`);
  assert.ok(a >= 60 && a < 62, `60 s became ${a}`);
  await fresh();
  const b = await p.eval(start('1:1') + `__N.fix(Date.now()-61000,5);await trkDrain();tickTo(Date.now());return{el:RUN.el,i:RUN.iv.i,n:RUN.pts.length}`);
  assert.ok(b.el < 3, `a new run started at ${b.el}`); assert.equal(b.i, 0); assert.equal(b.n, 0);
  await fresh();
  const c = await p.eval(start('free') + shift(150) + `const t=RUN.ts;for(let s=1;s<=150;s++)__N.fix(t+s*1000,s*3);setMode('walk');await trkDrain();tickTo(Date.now());return{el:RUN.el,dist:RUN.dist,run:RUN.d.run}`);
  assert.ok(c.el >= 150 && c.el < 152, `150 s became ${c.el}`); assert.ok(Math.abs(c.dist - 447) < 8, `${c.dist}`); assert.ok(c.run > 435, `${c.run}`);
});

test('the phone clock moving back does not freeze or add time', async () => {
  await fresh();
  const r = await p.eval(start('free') + `RUN.el=100;RUN.lastTick=Date.now()+3600000;TRK.last=RUN.lastTick;await trkTick();const n=Date.now();__N.fix(n+1000,0);__N.fix(n+3000,9);await trkDrain();return{el:RUN.el,n:RUN.pts.length}`);
  assert.ok(r.el >= 100 && r.el < 105, `${r.el}`); assert.equal(r.n, 2);
});

test('an unfinished activity is still there after 13 hours', async () => {
  await fresh();
  await p.eval(start('free') + shift(60) + `const t=RUN.ts;for(let s=1;s<=60;s++)__N.fix(t+s*1000,s*3);await trkTick();trkSave();__N.running=false;__N.keep();const d=JSON.parse(localStorage.gq_run);d.at-=13*36e5;d.R.ts-=13*36e5;d.R.lastTick-=13*36e5;RUN.ending=true;localStorage.gq_run=JSON.stringify(d)`);
  await p.reload();
  const r = await p.eval(`for(let i=0;i<60&&!RUN;i++)await new Promise(r=>setTimeout(r,50));return{has:!!RUN,paused:RUN?.paused,dist:RUN?.dist,el:RUN?.el}`);
  assert.ok(r.has && r.paused); assert.ok(r.dist > 150); assert.ok(r.el < 63, `${r.el}`);
});

test('blocked location stays explained on screen, and works again after it is allowed', async () => {
  await fresh();
  const r = await p.eval(`__N.deny=true;` + start('free') + `liveStats();const blocked=$('#livemsg').innerText,chip=$('#lgps').innerText;__N.deny=false;TRK.lookAt=0;trkLook(RUN);await new Promise(r=>setTimeout(r,120));liveStats();const n=Date.now();__N.fix(n+10,0);__N.fix(n+2000,7);await trkDrain();return{blocked,chip,on:TRK.on,n:RUN.pts.length,after:$('#lgps').innerText}`);
  assert.match(r.blocked, /Location is blocked/); assert.match(r.chip, /Location off/); assert.ok(r.on); assert.equal(r.n, 2); assert.match(r.after, /GPS ±6/);
});

test('the phone Location switch being off is explained', async () => {
  await fresh();
  const r = await p.eval(start('free') + `__N.off=true;RUN.lastFix=Date.now()-9000;TRK.lookAt=0;trkLook(RUN);await new Promise(r=>setTimeout(r,80));const off=$('#livemsg').innerText;__N.off=false;TRK.lookAt=0;trkLook(RUN);await new Promise(r=>setTimeout(r,80));return{off,on:$('#livemsg').innerText}`);
  assert.match(r.off, /Location is off/); assert.match(r.on, /Finding your location/);
});

test('steps taken while paused are not added to the activity', async () => {
  await p.open({ state: baseState(), inject: NATIVE.replace('__steps||0', '__steps||1000') });
  const r = await p.eval(`S.autoSteps=true;stepSt.available=true;stepSt.granted=true;` + start('free') + `const chip=!!RUN.chip;__N.steps+=40;setMode('pause');await chipTick();const a=RUN.steps;__N.steps+=500;await chipTick();setMode('pause');await chipTick();const b=RUN.steps;__N.steps+=30;await chipTick();return{chip,a,b,c:RUN.steps}`);
  assert.deepEqual(r, { chip: true, a: 40, b: 40, c: 70 });
});

test('points are kept when the recorder restarts during an activity', async () => {
  await fresh();
  const r = await p.eval(start('free') + shift(40) + `const t=RUN.ts;for(let s=1;s<=20;s++)__N.fix(t+s*1000,s*4);await trkDrain();const n=RUN.pts.length;__N.running=false;gpsWatch();await new Promise(r=>setTimeout(r,50));for(let s=21;s<=40;s++)__N.fix(t+s*1000,s*4);await trkDrain();return{n,after:RUN.pts.length,dist:RUN.dist}`);
  assert.equal(r.n, 20); assert.equal(r.after, 40); assert.ok(Math.abs(r.dist - 156) < 2, `${r.dist}`);
});

test('when the whole phone has Location off, the message says so even if the app is also refused', async () => {
  await fresh();
  const r = await p.eval(start('free') + `RUN.denied=true;RUN.locOff=true;liveStats();return $('#livemsg').innerText`);
  assert.match(r, /phone’s Location is off/);
});
