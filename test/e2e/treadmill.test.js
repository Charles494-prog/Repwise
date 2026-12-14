const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
const wait = ms => new Promise(r => setTimeout(r, ms));
const open = async (s = {}, o = {}) => { await p.open({ state: baseState(s), ...o }); await p.waitFor({ js: "typeof tmSheet==='function'&&typeof V.run==='function'" }); await p.eval("trainSub='run';go('train')"); await wait(200); };
const tap = t => p.eval(`const sh=document.querySelector('#sheet.show'),e=[...(sh||document).querySelectorAll(sh?'button':'#app button,.cd-act')].find(x=>x.textContent.trim().includes(${JSON.stringify(t)}));if(!e)throw new Error('no button '+${JSON.stringify(t)});e.click();await new Promise(r=>setTimeout(r,200))`);
const fill = o => p.eval(`for(const [k,v] of Object.entries(${JSON.stringify(o)})){const e=document.querySelector('[data-tm="'+k+'"]');e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}`);
const snap = () => p.eval(`const d=today();return{n:S.runs.length,r:S.runs.at(-1),burn:S.burn?.[d]||0,xp:S.cardioXp,legs:S.xp.Quads,core:S.xp.Core,err:$('#tmerr')?.textContent||'',open:!!$('#sheet.show #tmsheet')}`);

test('add a treadmill walk: numbers from the machine are saved, with calories, XP and no map', async () => {
  await open(); await tap('Add treadmill workout');
  await fill({ min: 30, km: 2.5, incline: 5, hr: 120, kcal: 210 });
  assert.equal(await p.eval(`return document.querySelector('[data-tm=speed]').value`), '5');
  await tap('Save workout'); const s = await snap();
  assert.equal(s.n, 1); assert.equal(s.open, false);
  assert.deepEqual([s.r.src, s.r.type, s.r.dist, s.r.time, s.r.incline, s.r.hr, s.r.kcal, s.r.kcalBy], ['treadmill', 'walk', 2500, 1800, 5, 120, 210, 'machine']);
  assert.equal(s.burn, 210); assert.equal(s.xp, s.r.xp); assert.equal(s.r.xp, 105);
  assert.match(await p.eval(`return $('#app').innerText`), /Heart rate\s*120 bpm/);
  const t = await p.eval(`stack=[];go('train');await new Promise(r=>setTimeout(r,200));const c=document.querySelector('.cd-act');return{txt:c.innerText,map:!!c.querySelector('.map,.smap')}`);
  assert.match(t.txt, /Treadmill/); assert.match(t.txt, /2\.50/); assert.equal(t.map, false); assert.deepEqual(p.errors, []);
});

test('distance is worked out from the speed, and calories rise with incline', async () => {
  await open(); await tap('Add treadmill workout'); await tap('Run');
  await fill({ min: 20, speed: 9 }); assert.equal(await p.eval(`return document.querySelector('[data-tm=km]').value`), '3');
  await fill({ min: 40 }); assert.equal(await p.eval(`return document.querySelector('[data-tm=km]').value`), '6');
  const flat = await p.eval('return tmRead().kcal'), w = await p.eval('return S.profile.weight'); assert.equal(flat, Math.round(w * 6));
  await fill({ incline: 10 }); assert.equal(await p.eval('return tmRead().kcal'), Math.round(w * 6 * 1.45));
});

test('run + walk needs the running time and splits the workout', async () => {
  await open(); await tap('Add treadmill workout'); await tap('Run + walk'); await fill({ min: 30, km: 3 });
  await tap('Save workout'); assert.match((await snap()).err, /Running time/);
  await fill({ runMin: 15 }); await tap('Save workout'); const { r } = await snap();
  assert.equal(r.t.run, 900); assert.equal(r.t.walk, 900); assert.equal(r.d.run + r.d.walk, 3000); assert.ok(r.d.run > r.d.walk);
});

test('missing or impossible numbers are explained and nothing is saved', async () => {
  await open(); await tap('Add treadmill workout');
  const empty = { min: '', sec: '', km: '', speed: '', incline: '', kcal: '', hr: '' };
  for (const [v, re] of [[{}, /Enter the time/], [{ min: 30 }, /Enter the distance/], [{ min: 5, km: 50 }, /600\.0 km\/h/], [{ min: -5, km: 2 }, /below 0/], [{ min: 30, sec: 75, km: 2 }, /up to 59/], [{ min: 700, km: 20 }, /10 hours/],
    [{ min: 30, km: 2, incline: 90 }, /Incline/], [{ min: 30, km: 2, kcal: 99999 }, /calories/], [{ min: 30, km: 2, hr: 500 }, /heart rate/], [{ min: 30, km: 2, when: '2099-01-01T10:00' }, /future/]]) {
    await fill({ ...empty, ...v }); await tap('Save workout'); const s = await snap(); assert.match(s.err, re); assert.equal(s.n, 0); assert.ok(s.open);
  }
});

test('edit changes the totals once, delete takes everything back', async () => {
  await open({ cardioXp: 500 }, { autoDialogs: false }); const a = await snap();
  await tap('Add treadmill workout'); await fill({ min: 30, km: 2.5, kcal: 200 }); await tap('Save workout');
  await tap('Edit');
  assert.equal(await p.eval(`return document.querySelector('[data-tm=kcal]').value`), '200');
  await fill({ min: 60, km: 5, kcal: 400 }); await tap('Save changes'); const b = await snap();
  assert.equal(b.n, 1); assert.equal(b.burn, 400); assert.equal(b.xp, 500 + b.r.xp); assert.equal(b.r.dist, 5000);
  assert.match(await p.eval(`return $('#app').innerText`), /5\.0 km\/h/);
  await tap('Delete'); assert.equal((await snap()).n, 1); await p.eval(`[...document.querySelectorAll('#sheet.show button')].find(x=>x.textContent.trim()==='Delete').click();await new Promise(r=>setTimeout(r,250))`);
  const c = await snap(); assert.deepEqual([c.n, c.burn, c.xp, c.legs, c.core], [0, 0, 500, a.legs, a.core]); assert.deepEqual(p.errors, []);
});

test('treadmill and outdoor records stay separate, and an older date keeps the list in order', async () => {
  const now = Date.now(), out = { type: 'run', ts: now - 2 * 864e5, pts: [], dist: 5000, time: 1800, steps: 0, d: { run: 5000, walk: 0 }, t: { run: 1800, walk: 0 }, kcal: 300, xp: 330 };
  await open({ runs: [out] }); const paces = await p.eval('return JSON.stringify(RWRoutes.paces(S.runs.filter(r=>!r.src)))');
  await tap('Add treadmill workout'); await tap('Run'); const when = await p.eval('return tmLocal(Date.now()-5*864e5)'); await fill({ min: 30, km: 6, when }); await tap('Save workout');
  const r = await p.eval(`const tm=S.runs.find(x=>x.src);return{order:S.runs.map(x=>x.src||'out'),xp:tm.xp,day:S.burn[iso(tm.ts)],kcal:tm.kcal,today:S.burn[today()]||0,paces:JSON.stringify(RWRoutes.paces(S.runs.filter(r=>!r.src)))}`);
  assert.deepEqual(r.order, ['treadmill', 'out']); assert.equal(r.xp, 390); assert.equal(r.day, r.kcal); assert.equal(r.today, 0); assert.equal(r.paces, paces);
});

test('a quest step earned by a treadmill run is taken back on delete, and follows an edit', async () => {
  await open({}, { autoDialogs: false });
  const id = await p.eval(`const k=Object.keys(TREES).find(k=>TREES[k].steps[0][0]==='Run (km)');S.quests={[k]:0};save();return k`);
  const st = () => p.eval(`return JSON.stringify([S.quests[${JSON.stringify(id)}],S.xp,S.xpB||0,S.cardioXp])`);
  const before = await st();
  await p.eval(`tmSheet()`); await tap('Run'); await fill({ min: 60, km: 0.9 }); await fill({ min: 60 }); await tap('Save workout');
  assert.equal(JSON.parse(await st())[0], 0);
  await tap('Edit'); await fill({ min: 60, km: 10 }); await tap('Save changes'); assert.ok(JSON.parse(await st())[0] >= 1, 'the edit earns the step');
  const once = await st(); for (let i = 0; i < 3; i++) { await tap('Edit'); await tap('Save changes'); } assert.equal(await st(), once);
  await tap('Delete'); await tap('Delete'); assert.equal(await st(), before); assert.deepEqual(p.errors, []);
});

test('on a small phone the error is visible without scrolling', async () => {
  await open(); await p.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  await tap('Add treadmill workout'); await tap('Run + walk'); await p.eval(`$('#sheet').scrollTop=9999`); await tap('Save workout'); await wait(500);
  const r = await p.eval(`const b=$('#tmerr').getBoundingClientRect();return{t:$('#tmerr').textContent,top:b.top,bottom:b.bottom,h:innerHeight}`);
  assert.match(r.t, /Enter the time/); assert.ok(r.top > 0 && r.bottom <= r.h + 1, JSON.stringify(r));
});

test('clearing the distance clears the speed it filled in, and saved data is shown as plain text', async () => {
  await open(); await tap('Add treadmill workout'); await fill({ min: 30, km: 2.5 }); await fill({ km: '' });
  assert.equal(await p.eval(`return document.querySelector('[data-tm=speed]').value`), '');
  const r = await p.eval(`closeSheet();const x='<img src=x onerror="window.__hacked=1">';S.runs=[{src:'treadmill',type:'walk',ts:5,pts:[],dist:2500,time:1800,steps:0,d:{run:0,walk:2500},t:{run:0,walk:1800},kcal:200,kcalBy:'machine',incline:x,hr:x},{type:'walk',ts:6,pts:[],dist:2500,time:1800,steps:0,d:{run:0,walk:2500},t:{run:0,walk:1800},kcal:200,fmt:x}];push('actdetail',5);await new Promise(r=>setTimeout(r,200));stack=[];go('train');push('actdetail',6);await new Promise(r=>setTimeout(r,300));return !!window.__hacked`);
  assert.equal(r, false);
});

test('a typed speed is enough when the distance is cleared', async () => {
  await open(); await tap('Add treadmill workout'); await fill({ min: 30, speed: 6 }); await fill({ km: '' });
  assert.equal(await p.eval(`return document.querySelector('[data-tm=speed]').value`), '6');
  await tap('Save workout'); assert.equal(await p.eval(`return S.runs[0].dist`), 3000);
});

test('saving an older run again keeps quest progress and XP; goals are matched by identity', async () => {
  const all = () => p.eval(`return JSON.stringify([S.quests,S.xp,S.xpB||0,S.cardioXp,S.custom.map(c=>c.i)])`);
  for (const [a, b] of [[1, 2], [5, 5]]) {
    await open({}, { autoDialogs: false });
    const r = await p.eval(`const k=Object.keys(TREES).find(k=>TREES[k].steps[0][0]==='Run (km)');S.quests={[k]:0};S.cardioXp=0;
      const add=(km,min,back)=>{tmSheet();TM.f.type='run';TM.f.km=String(km);TM.f.min=String(min);if(back)TM.f.when=tmLocal(Date.now()-864e5);tmSave()};
      add(${a},${a * 10},1);add(${b},${b * 10});return{ts:S.runs[0].ts,step:S.quests[k]}`);
    assert.equal(r.step, 2);
    const before = await all();
    for (let i = 0; i < 3; i++) await p.eval(`tmSheet(${r.ts});TM.f.hr='14${i}';tmSave()`);
    assert.equal(await all(), before);
    await p.eval(`for(const x of [...S.runs])tmUndo(x)`);
    const end = JSON.parse(await all()); assert.equal(Object.values(end[0])[0], 0); assert.equal(end[3], 0);
  }
  await open({}, { autoDialogs: false });
  const c = await p.eval(`S.quests={};S.custom=[{ex:'Bench Press',start:1,target:50,i:0},{ex:'Run (km)',start:0,target:4,i:0},{ex:'Squat',start:1,target:50,i:2}];
    tmSheet();TM.f.type='run';TM.f.km='5';TM.f.min='40';tmSave();const mid=S.custom.map(c=>c.i);S.custom.splice(0,1);save();tmUndo(S.runs[0]);return{mid,end:S.custom.map(c=>c.i)}`);
  assert.deepEqual(c, { mid: [0, 1, 2], end: [0, 2] });
});

test('a quest started after a run is not advanced by editing that run, and Back works while the message shows', async () => {
  await open({}, { autoDialogs: false });
  const r = await p.eval(`S.quests={};tmSheet();TM.f.type='run';TM.f.km='5';TM.f.min='40';tmSave();const k=Object.keys(TREES).find(k=>TREES[k].steps[0][0]==='Run (km)');S.quests={[k]:0};
    tmSheet(S.runs[0].ts);TM.f.hr='150';tmSave();await new Promise(r=>setTimeout(r,500));const b=document.querySelector('#app .top button').getBoundingClientRect();
    return{step:S.quests[k],shown:$('#toast').classList.contains('show'),hit:!!document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('#app .top button')}`);
  assert.deepEqual(r, { step: 0, shown: true, hit: true });
});
