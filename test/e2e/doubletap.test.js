const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState, sleep } = require('./harness');
let p;
test.before(async () => { p = await launch(); await p.send('Emulation.setTouchEmulationEnabled', { enabled: true }); });
test.after(async () => { await p.close(); });

const GAPS = [60, 150, 220, 300, 400];
const BODY = { lang: 'en', name: 'Ana', goal: 'cut', sex: 'f', age: 25, height: 170, weight: 70, build: 'average', dreamWeight: 65, dreamBF: 24, activity: 1.375, days: 3, startDay: 'today', offDays: [], exp: 'beginner', equip: 'gym', sessLen: 45, deficit: 500, fastProto: 'off' };
const press = {
  mouse: ([x, y]) => Promise.all(['mousePressed', 'mouseReleased'].map(type => p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }))),
  touch: ([x, y]) => Promise.all([p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }), p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]),
};
const twice = async (how, at, gap) => { const a = press[how](at); await sleep(gap); await Promise.all([a, press[how](at)]); };
const at = sel => p.eval(`const e=$(${JSON.stringify(sel)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
const step = () => p.eval(`return OBSTEPS[OB.step]?.k??'plan'`);
const show = async k => { await p.eval(`Object.assign(OB.d,${JSON.stringify(BODY)});OB.active=true;OB.step=${k === 'last' ? 'OBSTEPS.length-1' : `OBSTEPS.findIndex(s=>s.k==='${k}')`};render('push');scrollTo(0,0)`); await sleep(300); };
const NEXT = '.ob>.btn:last-child';
const signUp = () => p.open({});
const redo = async () => { await p.open({ state: baseState({ ultra: { on: false, ack: 1 } }) }); await p.eval('startOB()'); };

for (const how of ['touch', 'mouse']) for (const gap of GAPS) {
  test(`${how}, ${gap} ms double tap on a goal card stops at the next question`, async () => {
    await signUp(); await show('goal');
    await twice(how, await at('.ob .opt'), gap); await sleep(400);
    assert.equal(await step(), 'sex');
    assert.equal(await p.eval(`return document.querySelectorAll('.ob .opt.on').length`), 1);
    assert.equal(await p.eval(`return OB.d.goal`), 'cut');
    assert.equal(await p.eval(`return OB.d.sex`), 'f');
    assert.deepEqual(p.errors, []);
  });
  test(`${how}, ${gap} ms double tap on the age Continue stops at height`, async () => {
    await signUp(); await show('age');
    await twice(how, await at(NEXT), gap); await sleep(400);
    assert.equal(await step(), 'height');
    assert.deepEqual(p.errors, []);
  });
  test(`${how}, ${gap} ms double tap on the last Continue shows the plan and does not start it`, async () => {
    for (const enter of [signUp, redo]) {
      await enter(); await show('last');
      await twice(how, await at(NEXT), gap); await sleep(650);
      assert.deepEqual(await p.eval(`return [OB.active,!!$('.plrev')]`), [true, true], enter.name);
      await press[how](await at(NEXT)); await sleep(100);
      assert.deepEqual(await p.eval(`return [OB.active,!!$('.plrev')]`), [false, false], enter.name);
    }
    assert.deepEqual(p.errors, []);
  });
}

for (const rate of [1, 10]) test(`answering every 650 ms is never swallowed at ${rate}x CPU slowdown`, async () => {
  await signUp();
  const path = ['goal', 'sex', 'age', 'height', 'weight', 'build'], spots = [];
  for (const k of path) { await show(k); spots.push(await at(['goal', 'sex', 'build'].includes(k) ? '.ob .opt' : NEXT)); }
  await show('goal');
  await p.send('Emulation.setCPUThrottlingRate', { rate });
  try {
    const t0 = performance.now(), sent = [];
    for (const [i, xy] of spots.entries()) { await sleep(Math.max(0, t0 + 650 * i - performance.now())); sent.push(press.touch(xy)); }
    await Promise.all(sent); await sleep(700);
  } finally { await p.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
  assert.equal(await step(), 'dreamWeight');
  assert.deepEqual(p.errors, []);
});

test('a double tap on a slow CPU still moves one question', async () => {
  await signUp();
  for (const [k, sel, next] of [['goal', '.ob .opt', 'sex'], ['age', NEXT, 'height'], ['last', NEXT, 'plan']]) for (const gap of GAPS) {
    await show(k); const xy = await at(sel);
    await p.send('Emulation.setCPUThrottlingRate', { rate: 12 });
    try { await twice('touch', xy, gap); await sleep(900); } finally { await p.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
    assert.deepEqual([await step(), await p.eval('return OB.active')], [next, true], `${k} ${gap}`);
  }
});

test('the keyboard is never held back', async () => {
  await signUp(); await show('age');
  const enter = async () => { await p.eval(`$('${NEXT}').focus()`); for (const type of ['keyDown', 'keyUp']) await p.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }); };
  await enter(); assert.equal(await step(), 'height');
  await enter(); assert.equal(await step(), 'weight');
  assert.deepEqual(p.errors, []);
});

test('back works right after a step change, also while an answer is still being accepted', async () => {
  await signUp(); await show('age');
  const back = await at('.ob .iconbtn');
  await press.touch(await at(NEXT)); await press.touch(back);
  assert.equal(await step(), 'age');
  await show('sex');
  await press.touch(await at('.ob .opt')); await press.touch(back);
  assert.equal(await step(), 'goal');
  await sleep(700);
  assert.equal(await step(), 'goal');
  await press.touch(await at('.ob .opt')); await sleep(300);
  assert.equal(await step(), 'sex');
  assert.deepEqual(p.errors, []);
});

test('hammering one spot never gets stuck', async () => {
  await signUp(); await show('goal');
  const xy = await at('.ob .opt');
  for (let i = 0; i < 25; i++) { await press.touch(xy); await sleep(60); }
  await sleep(700);
  const k = await step(); assert.notEqual(k, 'goal');
  await show('age'); await press.touch(await at(NEXT)); await sleep(50);
  assert.equal(await step(), 'height');
});

test('double tapping Start my plan opens the plan result or Today, not whatever sits under the finger', async () => {
  for (const [enter, screen] of [[signUp, ['result']], [redo, []]]) for (const gap of [150, 300]) {
    await enter(); await show('last'); await press.touch(await at(NEXT)); await sleep(700);
    await twice('touch', await at(NEXT), gap); await sleep(650);
    assert.deepEqual(await p.eval('return [OB.active,tab,stack.map(s=>s[0])]'), [false, 'plan', screen], `${enter.name} ${gap}`);
    await press.touch(await at('#nav button:nth-child(2)'));
    assert.equal(await p.eval('return tab'), 'train', 'the app takes taps again');
  }
  assert.deepEqual(p.errors, []);
});

test('an event clock that disagrees with the page clock never locks sign-up for good', async () => {
  await signUp(); await show('age');
  const r = await p.eval(`const hit=t=>{const e=new MouseEvent('click',{bubbles:true,cancelable:true,detail:1});Object.defineProperty(e,'timeStamp',{value:t});$('${NEXT}').dispatchEvent(e)};const o=[];
    hit(1e15);o.push(OBSTEPS[OB.step].k);await new Promise(r=>setTimeout(r,700));hit(1e15);o.push(OBSTEPS[OB.step].k);await new Promise(r=>setTimeout(r,2700));hit(0);o.push(OBSTEPS[OB.step].k);return o`);
  assert.deepEqual(r, ['height', 'weight', 'build']);
});

test('double tapping Redo my plan does not answer the first question', async () => {
  await p.open({ state: baseState() }); await p.eval(`push('settings')`);
  const xy = await at('[onclick="startOB()"]');
  await twice('touch', xy, 150); await sleep(700);
  assert.equal(await p.eval('return OB.step'), 0);
  assert.equal(await p.eval('return OB.active'), true);
});

test('a blocked day says Busy at once and Free again when unblocked', async () => {
  await signUp(); await show('offDays');
  const label = () => p.eval(`const b=$('.offdays button');return [b.classList.contains('on'),b.querySelector('small').textContent]`);
  const xy = await at('.offdays button');
  assert.deepEqual(await label(), [false, 'Free']);
  await press.touch(xy); assert.deepEqual(await label(), [true, 'Busy']);
  await press.touch(xy); assert.deepEqual(await label(), [false, 'Free']);
  for (let i = 1; i <= 7; i++) await press.touch(await at(`.offdays button:nth-child(${i})`));
  const r = await p.eval(`return {t:[...document.querySelectorAll('.offdays button')].map(b=>b.className+b.querySelector('small').textContent),n:OB.d.offDays.length,go:$('#offgo').textContent}`);
  assert.deepEqual(r, { t: [...Array(6).fill('onBusy'), 'Free'], n: 6, go: 'Continue · 1 days free' });
  assert.deepEqual(p.errors, []);
});

const risky = async k => { await show(k); await p.eval(`delete window.askSheet;window.askSheet=window.__realAsk;$('#obn').value=${k === 'dreamWeight' ? 40 : 5};$('#obn').dispatchEvent(new Event('input'))`); };
const warning = () => p.eval(`return $('#sheet.show')?.innerText??''`);
const sheetBtn = n => at(`#sheet button:nth-of-type(${n})`);

for (const how of ['touch', 'mouse']) for (const gap of GAPS) test(`${how}, ${gap} ms double tap on Continue with a risky target leaves the warning open`, async () => {
  for (const k of ['dreamWeight', 'dreamBF']) {
    await signUp(); await risky(k);
    await twice(how, await at(NEXT), gap); await sleep(650);
    assert.match(await warning(), /Keep this target[\s\S]*Change it/, k);
    assert.equal(await step(), k);
  }
  assert.deepEqual(p.errors, []);
});

test('one tap on each warning button works, a double tap does nothing extra', async () => {
  for (const gap of [0, 220]) {
    const tap = async xy => gap ? twice('touch', xy, gap) : press.touch(xy);
    await signUp(); await risky('dreamWeight');
    await press.touch(await at(NEXT)); await sleep(650);
    await tap(await sheetBtn(2)); await sleep(650);
    assert.equal(await warning(), ''); assert.equal(await step(), 'dreamWeight');
    await press.touch(await at(NEXT)); await sleep(650);
    await tap(await sheetBtn(1)); await sleep(650);
    assert.equal(await warning(), ''); assert.equal(await step(), 'dreamBF');
  }
  assert.deepEqual(p.errors, []);
});

test('the very first tap after loading counts, and so does an answer right after going back', async () => {
  await signUp();
  await p.eval(`OB.shown=undefined;OB.holdTill=-1e9;render()`);
  await press.touch(await at('.ob .opt')); await sleep(700);
  assert.equal(await step(), 'name');
  await show('sex'); await sleep(400);
  const back = await at('.ob .iconbtn');
  await press.touch(back); assert.equal(await step(), 'goal');
  await press.touch(await at('.ob .opt')); await sleep(300);
  assert.equal(await step(), 'sex');
  assert.deepEqual(p.errors, []);
});
