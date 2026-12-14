const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
const ready = () => p.eval(`for(let i=0;i<50&&typeof foodSheet!=='function';i++)await new Promise(r=>setTimeout(r,50));return true`);
const future = () => { const d = new Date(); d.setDate(d.getDate() + 3); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

test('Get ready screen uses the real per-week count with correct plural', async () => {
  await p.open({ state: baseState({ startDate: future(), split: 'ppl', trainDays: {} }) }); await ready();
  const r = await p.eval(`S.trainDays={};delete S.plan;S.week={n:1,queue:['push'],pat:[1,0,0,0,0,0,0]};const a=V.plan();
    S.plan={pat:[1,0,0,0,0,0,0]};const b=V.plan();
    S.plan={pat:[1,0,1,0,1,0,0]};const c=V.plan();
    const t=h=>{const e=document.createElement('div');e.innerHTML=h;return e.innerText||e.textContent};return {a:t(a),b:t(b),c:t(c)}`);
  assert.doesNotMatch(r.a, /\b1 days?\/week/); assert.match(r.a, /6 days\/week/);
  assert.match(r.b, /1 day\/week/); assert.doesNotMatch(r.b, /1 days\/week/);
  assert.match(r.c, /3 days\/week/);
  assert.deepEqual(p.errors, []);
});

test('deleting a dish used in saved meals names how many and which meals', async () => {
  const dish = { id: 'd1', name: 'Tapa', items: [{ id: 'chicken_breast', g: 100 }], extra: null, method: 'raw', oilType: 'none', oilAmt: null };
  await p.open({ state: baseState({ myDishes: [dish], myMeals: [{ id: 'm1', name: 'Breakfast', items: [{ k: 'my', id: 'd1', n: 1 }] }, { id: 'm2', name: 'Silog', items: [{ k: 'my', id: 'd1', n: 1 }] }], schemaVersion: 4 }) }); await ready();
  const r = await p.eval(`let body='';Object.defineProperty(window,'askSheet',{configurable:true,value:(t,b)=>{body=b}});foodSheet();afOpenMy('d1');afDelMy('d1');return body`);
  assert.match(r, /used in 2 saved meals/); assert.match(r, /Breakfast, Silog/);
  assert.deepEqual(p.errors, []);
});
