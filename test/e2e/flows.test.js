// End-to-end user flows driven through the DOM (clicks + typing) at 390x844.
const test = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('./harness');
let p;
const click = async (sel, text) => { const ok = await p.eval(`const els=[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e=>e.offsetParent!==null||e.closest('#sheet'));const e=${text ? `els.find(e=>e.textContent.replace(/\\u2060/g,'').includes(${JSON.stringify(text)}))` : 'els[0]'};if(!e)return false;e.click();return true`); if (!ok) { const where = await p.eval(`return (document.querySelector(".ob h2")?.textContent||"")+" | step "+(window.OB?OB.step:"")+" | "+(document.querySelector("#sheet.show")?"sheet: "+document.querySelector("#sheet").innerText:document.body.innerText).slice(0,300).replace(/\\n/g," ")`); assert.fail(`click ${sel} "${text || ""}" — at: ${where}`); } };
const type = async (sel, val) => { await p.eval(`const e=document.querySelector(${JSON.stringify(sel)});e.focus();e.value=${JSON.stringify(String(val))};e.dispatchEvent(new Event('input',{bubbles:true}))`); };
const wheelReady = id => p.waitFor({ js: `(w => !!w && w._init && !w._lock)(document.getElementById(${JSON.stringify(id + '_w')}))` });
const text = () => p.eval(`return document.body.innerText.replace(/\\u2060/g,'')`);
test.before(async () => { p = await launch(); await p.open({}); });
test.after(async () => { await p.close(); });

test('1. onboarding from a fresh install creates a plan', async () => {
  await click('.opt', 'English'); await p.waitFor('#obt');
  await type('#obt', 'Ana'); await click('.ob .btn', 'Continue');
  const answers = ['Lose fat', 'Female', 'num:28', 'num:160', 'num:68', 'Average', 'num:64', 'num:28', 'Lightly active', '3 days', 'btn:#offgo', 'New to it', '60 min', 'Full gym', 'Today', 'Moderate', 'No fasting'];
  for (const a of answers) {
    if (a.startsWith('btn:')) await click(a.slice(4));
    else if (a.startsWith('num:')) { await type('#obn', a.slice(4)); await click('.ob .btn', 'Continue'); }
    else { const st = await p.eval('return OB.step'); await click('.opt', a); await p.waitFor({ js: `OB.step!==${JSON.stringify(st)}` }); }
  }
  await click('.ob .sticky .btn');                            // quests: skip
  await click('.ob .btn', 'Continue');
  await click('.ob .btn', 'Continue');
  await click('.plrev .btn', 'Start my plan'); await p.waitFor({ js: "!document.querySelector('.plrev')&&!!S.startDate" });
  const s = await p.eval('return {name:S.profile?.name,goal:S.profile?.goal,deficit:S.profile?.deficit,split:S.split,days:S.trainDays[S.split],start:S.startDate}');
  assert.equal(s.name, 'Ana'); assert.equal(s.goal, 'cut'); assert.equal(s.deficit, 500); assert.equal(s.split, 'full'); assert.equal(s.days, 3);
  assert.deepEqual(p.errors, []);
});
test('2. log a catalog dish through search', async () => {
  await p.eval("stack=[];go('meals')"); await click('.ml-cta', 'Log food'); await type('#afq', 'adob'); await click('.afli', 'Adobo');
  await click('.chips button', 'Chicken'); await click('.afprim2 .btn', 'Log'); await p.waitFor({ js: "(S.food[today()]||[]).some(x=>x[0].startsWith('Adobo (Chicken'))" });
  const f = await p.eval('return S.food[today()].map(x=>x[0])'); assert.ok(f.some(n => n.startsWith('Adobo (Chicken')), f.join());
  await p.eval('closeSheet()');
});
test('3. build a plate (dish + rice + green tea), log it, save as meal', async () => {
  await click('.ml-cta', 'Log food'); await type('#afq', 'sinigang'); await click('.afli', 'Sinigang'); await click('.afprim2 .afplus');
  await type('#afq', 'white rice'); await click('.afli', 'White rice'); await click('.afprim2 .afplus');
  await type('#afq', 'green tea'); await click('.afli', 'Green tea, unsweetened'); await click('.afprim2 .afplus');
  assert.match(await text(), /Plate · 3 items/);
  await click('.plbar'); await click('.afbar .btn', 'Log plate'); await p.waitFor('#spn');
  assert.match(await text(), /New combination/);
  await type('#spn', 'My sinigang lunch'); await click('#sheet .btn', 'Save meal'); await p.waitFor({ js: 'S.myMeals.length===1' });
  const s = await p.eval('return {meals:S.myMeals.map(m=>m.name),logged:S.food[today()].length}');
  assert.deepEqual(s.meals, ['My sinigang lunch']); assert.equal(s.logged, 4);
  await p.eval('closeSheet()');
});
test('4. re-log the saved meal in one tap, then edit and delete it', async () => {
  await click('.ml-cta', 'Log food'); await click('.afli', 'My sinigang lunch');
  const full = await p.eval('return AF.meal.items[0].totals.kcal'); await click('.afstep button[aria-label="Less"]'); assert.match(await text(), /½ serving/);
  const n00 = await p.eval('return S.food[today()].length'); await click('.afprim2 .btn', 'Log meal'); await p.waitFor({ js: `S.food[today()].length>=${n00}+3` });
  const half = await p.eval(`return S.food[today()][${n00}]`); assert.match(half[0], /Sinigang/); assert.ok(Math.abs(half[1] - full / 2) <= 1, `${half[1]} is not half of ${full}`);
  const n0 = await p.eval('return S.food[today()].length'), last = await p.eval('return S.food[today()].at(-1)'); assert.ok(n0 >= 7, String(n0));
  await p.eval('closeSheet()'); await p.eval("stack=[];push('mymeals')"); await click('.plist .li', 'My sinigang lunch');
  await click('.aflink', 'Edit'); await type('input[placeholder="e.g. My breakfast"]', 'Sinigang plate'); await click('.afbar .btn', 'Save meal');
  assert.equal(await p.eval('return S.myMeals[0].name'), 'Sinigang plate');
  assert.equal(await p.eval('return S.food[today()].at(-1)[0]'), last[0], 'past log unchanged by edit');
  await click('.aflink', 'Delete'); await p.waitFor({ js: 'S.myMeals.length===0' }).catch(() => {}); assert.equal(await p.eval('return S.myMeals.length'), 0);
  await p.eval('closeSheet()');
});
test('5. log weight, blood pressure and blood sugar', async () => {
  await p.eval("stack=[];go('body')");
  await p.waitFor({ js: 'Math.floor(Date.now()/1000)*1000 > (S.weights.at(-1)?.[0] ?? 0)' }, 2500); await p.eval('weighIn()'); await wheelReady('wi'); await type('#wi', '67.4'); await click('#sheet .btn', 'Save'); await p.waitFor({ js: "S.weights.at(-1)?.[1]===67.4" }).catch(() => {});
  await p.eval('bpSheet()'); await p.waitFor('#bps'); await type('#bps', '128'); await type('#bpd', '82'); await click('#sheet .btn', 'Save'); await p.waitFor({ js: "S.bp.at(-1)?.[1]===128" }).catch(() => {});
  await p.eval('gluSheet()'); await p.waitFor('#glv'); await type('#glv', '5.5'); await click('#glc button', '2 h after'); await click('#sheet .btn', 'Save'); await p.waitFor({ js: "S.glu.at(-1)?.[1]===99" }).catch(() => {});
  const s = await p.eval('return {w:S.weights.at(-1)[1],bp:S.bp.at(-1).slice(1,3),glu:S.glu.at(-1).slice(1)}');
  assert.equal(s.w, 67.4); assert.deepEqual(s.bp, [128, 82]); assert.deepEqual(s.glu, [99, 'after']);
  assert.match(await text(), /128\/82/); assert.match(await text(), /99 mg\/dL/);
});
test('6. start a workout, log sets, finish', async () => {
  await p.eval("stack=[];trainSub='workouts';go('train')"); await p.eval("push('prog','full')"); await click('.sticky .btn', 'Start');
  for (let i = 0; i < 2; i++) { await type('#pw', '40'); await type('#pr', '10'); await click('.btn', 'Log Set'); await p.eval('restEnd=Date.now()-1;tickRest()'); }
  await click('.top .btn', 'Finish'); await p.waitFor({ js: 'S.active===null' }).catch(() => {});
  const w = await p.eval('return {n:S.workouts.length,sets:S.workouts.at(-1).sets.length,active:S.active}'); assert.equal(w.n, 1); assert.equal(w.sets, 2); assert.equal(w.active, null);
});
test('7. change settings: deficit, fasting, reminders', async () => {
  await p.eval("stack=[];go('more')"); await p.eval('deficitSheet()'); await p.eval("$('#dfr').value=300;updDeficit()"); await click('#sheet .btn', 'Save deficit');
  assert.equal(await p.eval('return S.profile.deficit'), 300);
  await p.eval("stack=[];push('fasting')"); await click('.btn', 'Off'); assert.equal(await p.eval('return S.fast.on'), true);
  await p.eval("stack=[];push('settings')"); assert.match(await text(), /Last backup/);
  assert.deepEqual(p.errors, []);
});
test('9. weight/height sliders: unit toggle converts, data stays kg/cm', async () => {
  await p.eval("closeSheet?.();stack=[];go('body')"); await p.eval('weighIn()');
  await click('#sheet .mi-t button', 'lbs'); assert.equal(await p.eval("return S.units.w"), 'lbs');
  await type('#wi_d', '150'); await click('#sheet .btn', 'Save');
  assert.equal(await p.eval('return S.weights.at(-1)[1]'), 68);
  await p.eval('weighIn()'); await p.eval("$('#wi_d').value=200;mTyped('wi')"); assert.equal(await p.eval("return +$('#wi').value"), 90.7);
  await click('#sheet .mi-t button', 'kg'); assert.equal(await p.eval("return +$('#wi_d').value"), 90.7); await p.eval('closeSheet()');
  await p.eval('checkIn(true)'); await click('#sheet .mi[data-k=h] .mi-t button', 'ft'); await type('#cihe_ft', '5'); await type('#cihe_in', '7');
  assert.equal(await p.eval("return +$('#cihe').value"), 170); await p.eval("S.units={w:'kg',h:'cm'};closeSheet()");
  assert.deepEqual(p.errors, []);
});
