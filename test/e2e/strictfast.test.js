const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
const FAST = { on: true, proto: '16:8', start: 12 };
const D = '2026-11-23', at = (h, m = 0) => `${D}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
const st = (ultra = {}, fast = {}, over = {}) => baseState({ ultra: { on: true, ack: 1, strict: true, ...ultra }, fast: { ...FAST, ...fast }, ...over });
const U = (c, ms = 4000) => `await (async()=>{const __e=Date.now()+${ms};while(!(${c})){if(Date.now()>__e)throw new Error(${JSON.stringify('timeout: ' + c)});await new Promise(r=>setTimeout(r,25))}})();`;
const ready = () => p.eval(`for(let i=0;i<60&&(typeof foodSheet!=='function'||typeof strictFastBlock!=='function');i++)await new Promise(r=>setTimeout(r,50));return true`);
const N = `(S.food[today()]||[]).length`;
const logEgg = `window.__n=${N};foodSheet();afOpenIng('egg');afIngToPlate(true);${U(`${N}>__n||$('#sheet.show #ulfast,#sheet.show #ulbed')||/eating window/.test($('#sheet.show')?.innerText||'')`)}`;
const toggle = `push('ultra');${U("$('#ulstrict')")}const b=$('#ulstrict [role=switch]');`;

test('toggle is disabled with a reason unless both Fasting and Ultra-Health are on', async () => {
  const cases = [[{ on: false }, {}, /Turn on Ultra-Health to use this/], [{}, { on: false }, /Turn on Fasting to use this/], [{ on: false }, { on: false }, /Turn on Ultra-Health and Fasting/]];
  for (const [u, f, re] of cases) {
    await p.open({ state: st(u, f), clock: at(9), autoDialogs: false }); await ready();
    const r = await p.eval(`${toggle}b.click();return {dis:b.disabled,why:$('#ulstrictwhy').innerText,strict:S.ultra.strict,checked:b.getAttribute('aria-checked')}`);
    assert.equal(r.dis, true); assert.match(r.why, re); assert.equal(r.checked, 'false');
  }
  await p.open({ state: st({ strict: false }), clock: at(9), autoDialogs: false }); await ready();
  const r = await p.eval(`${toggle}const d=b.disabled;b.click();${U('S.ultra.strict')}return {d,on:$('#ulstrict [role=switch]').getAttribute('aria-checked')}`);
  assert.equal(r.d, false); assert.equal(r.on, 'true');
  assert.deepEqual(p.errors, []);
});

test('before the window: blocked with the real wait time, no Log anyway', async () => {
  await p.open({ state: st(), clock: at(9, 45), autoDialogs: false }); await ready();
  const r = await p.eval(`${logEgg}return {n:${N},s:$('#sheet').innerText}`);
  assert.equal(r.n, 0); assert.match(r.s, /Please wait 2h 15m — it's not your eating window yet\. Your window opens at 12:00/);
  assert.doesNotMatch(r.s, /Log anyway|Eat now/);
  assert.deepEqual(p.errors, []);
});

test('after the window: blocked with closing and next opening times', async () => {
  await p.open({ state: st(), clock: at(21, 10), autoDialogs: false }); await ready();
  const r = await p.eval(`${logEgg}return {n:${N},s:$('#sheet').innerText}`);
  assert.equal(r.n, 0); assert.match(r.s, /Your eating window closed at 8:00.*Next window opens tomorrow at 12:00/s);
  assert.doesNotMatch(r.s, /Log anyway|Eat now/);
  assert.deepEqual(p.errors, []);
});

test('inside the window: logs normally', async () => {
  await p.open({ state: st(), clock: at(13), autoDialogs: false }); await ready();
  const r = await p.eval(`${logEgg}return {n:${N},s:$('#sheet.show')?.innerText||''}`);
  assert.equal(r.n, 1); assert.doesNotMatch(r.s, /Please wait|window closed/);
  assert.deepEqual(p.errors, []);
});

test('strict off: the usual warning with Eat now still logs', async () => {
  await p.open({ state: st({ strict: false }), clock: at(9), autoDialogs: false }); await ready();
  const r = await p.eval(`${logEgg}const s=$('#sheet').innerText;ulEatNow();${U(`${N}>0`)}return {s,n:${N}}`);
  assert.match(r.s, /Eat now/); assert.doesNotMatch(r.s, /Please wait/); assert.equal(r.n, 1);
  assert.deepEqual(p.errors, []);
});

test('every food-logging path is blocked', async () => {
  const y = '2026-11-22';
  await p.open({ state: st({}, {}, { food: { [y]: [['Toast', 120, 4, 20, 2, 1, { na: 150 }]] }, myMeals: [{ id: 'm1', name: 'Rice bowl', items: [{ id: 'rice_white', g: 100 }] }] }), clock: at(9, 45), autoDialogs: false }); await ready();
  const r = await p.eval(`const out={};const run=async(k,f)=>{closeSheet();await new Promise(r=>setTimeout(r,150));try{f()}catch(e){out[k]='err '+e.message;return}await new Promise(r=>setTimeout(r,400));out[k]={n:${N},s:$('#sheet.show')?.innerText||''}};
    await run('food',()=>{foodSheet();afOpenIng('egg');afIngToPlate(true)});
    await run('ai',()=>__afLog([{name:'AI dish',totals:{kcal:300,p:10,c:30,f:10,fib:1},mult:1,meta:{kind:'ai',na:200}}]));
    await run('saved',()=>{foodSheet();afOpenMy('m1');afLogMy()});
    await run('relog',()=>{foodSheet();afGo('search');afSearch('');afRelog(0);afLogPlate()});
    await run('plate',()=>{foodSheet();afOpenIng('egg');afIngToPlate(false);afLogPlate()});
    await run('quick',()=>logSFood(0));
    return out`);
  for (const [k, v] of Object.entries(r)) { assert.equal(typeof v, 'object', `${k}: ${v}`); assert.equal(v.n, 0, k); assert.match(v.s, /Please wait 2h 15m/, k); }
  assert.deepEqual(p.errors, []);
});

test('turning Fasting or Ultra-Health off lifts the block but keeps the setting', async () => {
  await p.open({ state: st(), clock: at(9, 45), autoDialogs: false }); await ready();
  const r = await p.eval(`const a=!!strictFastBlock();S.fast.on=false;const b=!!strictFastBlock();${logEgg}const n=${N};
    S.fast.on=true;S.ultra.on=false;const c=!!strictFastBlock();return {a,b,c,n,strict:S.ultra.strict}`);
  assert.equal(r.a, true); assert.equal(r.b, false); assert.equal(r.c, false); assert.equal(r.n, 1); assert.equal(r.strict, true);
  assert.deepEqual(p.errors, []);
});

test('after-window message says today when the next window opens later the same day', async () => {
  await p.open({ state: st(), clock: at(3), autoDialogs: false }); await ready();
  const a = await p.eval(`return strictFastBlock()[1]`);
  assert.match(a, /Next window opens today at 12:00/);
  await p.open({ state: st({}, { start: 20 }), clock: at(5), autoDialogs: false }); await ready();
  const b = await p.eval(`return strictFastBlock()[1]`);
  assert.match(b, /closed at 4:00.*Next window opens today at 8:00 PM/s);
  await p.open({ state: st({}, { start: 20 }), clock: at(23, 30), autoDialogs: false }); await ready();
  assert.equal(await p.eval(`return strictFastBlock()`), null);
  assert.deepEqual(p.errors, []);
});

test('Nutrition screen shows a strict banner outside the window only', async () => {
  const ban = `go('meals');${U("$('#strictban')||document.querySelector('.scr.on, main')")}await new Promise(r=>setTimeout(r,200));return $('#strictban')?.innerText||''`;
  await p.open({ state: st(), clock: at(9, 45), autoDialogs: false }); await ready();
  assert.match(await p.eval(ban), /Strict fasting: food logging opens at 12:00 PM \(in 2h 15m\)/);
  await p.open({ state: st(), clock: at(21, 10), autoDialogs: false }); await ready();
  assert.match(await p.eval(ban), /closed at 8:00 PM\. Food logging opens tomorrow at 12:00 PM \(in 14h 50m\)/);
  await p.open({ state: st(), clock: at(3), autoDialogs: false }); await ready();
  assert.match(await p.eval(ban), /opens today at 12:00 PM \(in 9h\)/);
  await p.open({ state: st(), clock: at(13), autoDialogs: false }); await ready();
  assert.equal(await p.eval(ban), '');
  await p.open({ state: st({ strict: false }), clock: at(9), autoDialogs: false }); await ready();
  assert.equal(await p.eval(ban), '');
  assert.deepEqual(p.errors, []);
});
