// Ultra-Health Mode + Modes: disclaimer once, dashboard, hard added-sugar block, off-switch, Modes card and screen.
const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
const D = '2026-11-23', clock = `${D}T13:00:00`;
const U = c => `await (window.__u||(window.__u=(f,t=4000)=>new Promise((ok,no)=>{const e=Date.now()+t;(function k(){let v;try{v=f()}catch(x){}if(v)return ok(v);if(Date.now()>e)return no(new Error('waitFor timed out: '+f));setTimeout(k,20)})()})))(()=>(${c}));`;
const ready = () => p.eval(`for(let i=0;i<50&&(typeof foodSheet!=='function'||!V.ultra||!V.modes);i++)await new Promise(r=>setTimeout(r,50));return true`);
// 30 g of added sugar already today (male limit 36 g)
const sweet = { [D]: [['Champorado', 300, 5, 60, 3, 2, { kind: 'custom', items: [{ id: 'sugar', g: 30 }], mult: 1 }]] };

test('turning it on shows the disclaimer once; the dashboard renders limits, readings and the reminder', async () => {
  await p.open({ state: baseState({ food: sweet, bp: [1, 2, 3, 4, 5].map(i => [Date.now() - i * 864e5, 134, 86, 70]) }), clock });
  await ready();
  const r = await p.eval(`stack=[];push('ultra');const off=$('#app').innerText;
    toggleUltra();const sheet1=$('#sheet').innerText,on1=S.ultra.on;
    ultraAccept();${U("S.ultra.on&&/Today: limits/.test($('#app').innerText)")}const on2=S.ultra.on;const dash=$('#app').innerText;
    toggleUltra(false);closeSheet();${U("!$('#sheet.show')")}toggleUltra(true);const sheet3=$('#sheet').classList.contains('show')?$('#sheet').innerText:'';
    return {off,sheet1,on1,on2,dash,sheet3,on3:S.ultra.on,water:targets().water}`);
  assert.match(r.off, /What it does/); assert.match(r.off, /not medical advice/);
  assert.match(r.sheet1, /general wellness guidance, not medical advice/i); assert.equal(r.on1, false);
  assert.equal(r.on2, true);
  assert.match(r.dash, /Today: limits vs intake/); assert.match(r.dash, /Added sugar\s*30 \/ 36 g/);
  assert.match(r.dash, /Sodium limit lowered to 1,500 mg because your last 5 BP readings averaged 134\/86/);
  assert.match(r.dash, /General wellness guidance, not medical advice/);
  assert.match(r.dash, /Nutrient gaps/); assert.match(r.dash, /Blood pressure/);
  assert.doesNotMatch(r.sheet3, /not medical advice/);               // disclaimer only the first time
  assert.equal(r.on3, true); assert.equal(r.water, 3750);             // 3,250 ml + 15%
  assert.deepEqual(p.errors, []);
});

test('a sugary log is blocked with the over-amount and the off-switch hint; logging works again when the mode is off', async () => {
  await p.open({ state: baseState({ food: sweet, ultra: { on: true, ack: 1 } }), clock });
  await ready();
  const r = await p.eval(`foodSheet();afOpenIng('softdrink');afIngToPlate(true);${U("/Not logged/.test($('#sheet.show')?.innerText)")}
    const sheet=$('#sheet').innerText,n1=S.food['${D}'].length;closeSheet();${U("!$('#sheet.show')")}
    foodSheet();afOpenIng('egg');afIngToPlate(true);${U(`S.food['${D}'].length>1`)}const n2=S.food['${D}'].length;closeSheet();${U("!$('#sheet.show')")}
    stack=[];go('meals');${U("/Added sugar/.test($('#app').innerText)")}const meals=$('#app').innerText;
    toggleUltra(false);foodSheet();afOpenIng('softdrink');afIngToPlate(true);${U(`S.food['${D}'].length>2`)}
    return {meals,sheet,n1,n2,n3:S.food['${D}'].length,last:S.food['${D}'].at(-1)[0]}`);
  assert.match(r.sheet, /Not logged — this goes over your added sugar limit/); assert.match(r.sheet, /\+11 g/); assert.match(r.sheet, /41 of 36 g/); assert.match(r.sheet, /5 g over/);
  assert.match(r.sheet, /Turn off Ultra-Health Mode to eat more of this food/);
  assert.match(r.sheet, /Water, sparkling water or unsweetened green tea/);
  assert.match(r.meals, /Added sugar ~\d+ g of 36 g limit/); assert.match(r.meals, /Ultra-Health: Sugar \d+\/36 g/);
  assert.equal(r.n1, 1);                                              // blocked
  assert.equal(r.n2, 2);                                              // a sugar-free food still logs
  assert.equal(r.n3, 3); assert.match(r.last, /Soft drink/);          // mode off: no block
  assert.deepEqual(p.errors, []);
});

test('Modes card on home and Modes screen from Settings list every mode with its state', async () => {
  await p.open({ state: baseState({ fast: { on: true, proto: '16:8', start: 12 } }), clock });
  await ready();
  const r = await p.eval(`stack=[];go('discover');${U("$('.md-card')")}const card=document.querySelector('.md-card');const home=card?card.innerText:'';
    const rows=[...card.querySelectorAll('.md-row')].map(x=>x.dataset.mode);
    card.querySelector('[data-mode="rank"] .sw').click();const rank=S.rankPop;
    push('settings');const set=$('#app').innerText;
    [...document.querySelectorAll('#app .row')].find(x=>x.innerText.includes('Modes & features')).click();${U("$('#app [data-mode=\"ultra\"] .sw')")}
    const scr=$('#app').innerText,modes=[...document.querySelectorAll('#app .md-row')].map(x=>x.dataset.mode).filter(Boolean);
    document.querySelector('#app [data-mode="ultra"] .sw').click();const disc=$('#sheet').innerText;
    return {home,rows,rank,set,scr,modes,disc}`);
  assert.match(r.home, /Modes/); assert.match(r.home, /Ultra-Health Mode/); assert.match(r.home, /Intermittent fasting/);
  assert.deepEqual(r.rows, ['ultra', 'fast', 'balance', 'rank', 'rot', 'notif']);
  assert.equal(r.rank, false);                                         // the switch calls the existing toggle
  assert.match(r.set, /Modes & features/); assert.match(r.set, /Ultra-Health Mode\s*Off/);
  assert.match(r.scr, /Modes & features/); assert.match(r.scr, /Rotate equivalent exercises/); assert.match(r.scr, /Equipment/);
  for (const m of ['ultra', 'fast', 'late', 'balance', 'rank', 'rot', 'deload', 'steps', 'routes', 'notif', 'lang', 'ai']) assert.ok(r.modes.includes(m), m);
  assert.match(r.disc, /not medical advice/);
  assert.deepEqual(p.errors, []);
});

test('every limit is hard: fat, saturated fat, sodium and cholesterol over the limit are blocked (with the off-switch hint); trivial amounts still log', async () => {
  // 373 g of fat already today (far over the ~67-70 g limit), like a real report
  const fatty = { [D]: [['Lechon kawali', 3000, 60, 0, 373, 0, { kind: 'custom', items: [{ id: 'pork_belly', g: 700 }], mult: 1 }]] };
  await p.open({ state: baseState({ food: fatty, ultra: { on: true, ack: 1 } }), clock });
  await ready();
  const r = await p.eval(`foodSheet();afOpenIng('pork_belly');afIngToPlate(true);${U("/Not logged/.test($('#sheet.show')?.innerText)")}
    const sheet=$('#sheet').innerText,n1=S.food['${D}'].length;closeSheet();${U("!$('#sheet.show')")}
    foodSheet();afOpenIng('kangkong');afIngToPlate(true);${U(`S.food['${D}'].length>1`)}const n2=S.food['${D}'].length;closeSheet();${U("!$('#sheet.show')")}
    const over=ultraOverLimits([{name:'Salty',totals:{kcal:50,p:1,c:1,f:0,fib:0},mult:1,meta:{items:[{id:'patis',g:40}]}}]).map(o=>o.k);
    toggleUltra(false);foodSheet();afOpenIng('pork_belly');afIngToPlate(true);${U(`S.food['${D}'].length>2`)}
    return {sheet,n1,n2,n3:S.food['${D}'].length,over}`);
  assert.match(r.sheet, /Not logged — this goes over your/); assert.match(r.sheet, /total fat/i); assert.match(r.sheet, /over/);
  assert.match(r.sheet, /Turn off Ultra-Health Mode to eat more of this food/);
  assert.equal(r.n1, 1, 'pork belly blocked'); assert.equal(r.n2, 2, 'a vegetable with a trace of fat still logs');
  assert.ok(r.over.includes('sodium'), 'sodium over the limit blocks too');
  assert.equal(r.n3, 3, 'mode off: logs again');
  assert.deepEqual(p.errors, []);
});
