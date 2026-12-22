const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
const go = fp => `startOB();OB.d.fastProto=${JSON.stringify(fp)};OB.step=OBSTEPS.findIndex(s=>s.k==='ultraOB');render();`;
const vis = `({ultra:!!$('#obultra'),strict:!!$('#obstrict'),h:$('.ob h2')?.textContent})`;
const fin = `OB.step=OBSTEPS.length;render();finishOB();`;

test('step appears; strict hidden until ultra and fasting are on; choices persist to Settings', async () => {
  await p.open({ state: baseState({ ultra: { on: false, ack: 1 } }) });
  const r = await p.eval(`${go('16:8')}const a=${vis};$('#obultra [role=switch]').click();const b=${vis};$('#obstrict [role=switch]').click();const c={u:S.ultra.on,s:S.ultra.strict};
    ${fin}push('ultra');const t=$('#app').innerText;return {a,b,c,u:S.ultra.on,s:S.ultra.strict,f:S.fast.on,t}`);
  assert.equal(r.a.h, 'Ultra-Health Mode?'); assert.equal(r.a.ultra, true); assert.equal(r.a.strict, false);
  assert.equal(r.b.strict, true); assert.deepEqual(r.c, { u: true, s: true });
  assert.equal(r.u, true); assert.equal(r.s, true); assert.equal(r.f, true);
  assert.match(r.t, /Ultra-Health/);
  const sw = await p.eval(`return $('[aria-label="Ultra-Health Mode"]').getAttribute('aria-checked')`);
  assert.equal(sw, 'true');
  assert.deepEqual(p.errors, []);
});

test('no fasting: strict never shown; toggling ultra off hides and clears strict', async () => {
  await p.open({ state: baseState({ ultra: { on: false, ack: 1 } }) });
  const r = await p.eval(`${go('off')}$('#obultra [role=switch]').click();const a=${vis};
    OB.d.fastProto='16:8';render();$('#obstrict [role=switch]').click();const s1=S.ultra.strict;$('#obultra [role=switch]').click();const b=${vis};return {a,s1,b,u:S.ultra.on,s:S.ultra.strict}`);
  assert.equal(r.a.strict, false); assert.equal(r.s1, true); assert.equal(r.b.strict, false); assert.equal(r.u, false); assert.equal(r.s, false);
  assert.deepEqual(p.errors, []);
});

test('skip leaves everything off', async () => {
  await p.open({ state: baseState({ ultra: { on: false, ack: 1 } }) });
  const r = await p.eval(`${go('off')}const i=OB.step;[...document.querySelectorAll('.ob .btn')].find(b=>b.textContent==='Skip').click();const moved=OB.step===i+1;${fin}return {moved,u:S.ultra.on,s:!!S.ultra.strict,f:!!S.fast.on}`);
  assert.deepEqual(r, { moved: true, u: false, s: false, f: false });
  assert.deepEqual(p.errors, []);
});

test('without prior consent the disclaimer is shown first', async () => {
  await p.open({ state: baseState({ ultra: { on: false, ack: false } }) });
  const r = await p.eval(`${go('16:8')}$('#obultra [role=switch]').click();const sh=$('#sheet.show')?.innerText||'';ultraAccept();return {sh,u:S.ultra.on,st:!!$('#obstrict')}`);
  assert.match(r.sh, /Before you turn on Ultra-Health/); assert.equal(r.u, true); assert.equal(r.st, true);
  assert.deepEqual(p.errors, []);
});

test('turning ultra on during onboarding shows no toast over the top bar', async () => {
  await p.open({ state: baseState({ ultra: { on: false, ack: false } }) });
  const r = await p.eval(`${go('16:8')}$('#obultra [role=switch]').click();ultraAccept();await new Promise(r=>setTimeout(r,50));const t=[...document.querySelectorAll('.toast,#toast')].filter(e=>e.offsetParent&&/Ultra-Health Mode on/.test(e.textContent)).length;return {t,u:S.ultra.on,c:$('#obultra .sw').getAttribute('aria-checked')}`);
  assert.deepEqual(r, { t: 0, u: true, c: 'true' });
  assert.deepEqual(p.errors, []);
});

test('last switch row has no divider', async () => {
  await p.open({ state: baseState({ ultra: { on: true, ack: 1 } }) });
  const r = await p.eval(`${go('16:8')}return [...document.querySelectorAll('.ob .card>.afrow')].map(e=>getComputedStyle(e).borderBottomStyle)`);
  assert.equal(r.at(-1), 'none');
  assert.deepEqual(p.errors, []);
});

test('every switch has role, live aria-checked and a label', async () => {
  await p.open({ state: baseState({ ultra: { on: true, ack: 1 } }) });
  const r = await p.eval(`push('ultra');await new Promise(r=>setTimeout(r,30));const a=[...document.querySelectorAll('button.sw')].map(b=>({r:b.getAttribute('role'),c:b.getAttribute('aria-checked'),on:b.classList.contains('on'),l:b.getAttribute('aria-label')}));
    const d=document.createElement('div');d.className='card';d.innerHTML='<div class="afrow"><span>Probe</span><button class="sw"><i></i></button></div>';$('#app').append(d);await new Promise(r=>setTimeout(r,30));const b=d.querySelector('.sw'),x=[b.getAttribute('role'),b.getAttribute('aria-checked'),b.getAttribute('aria-label')];b.classList.add('on');await new Promise(r=>setTimeout(r,30));return {a,x,y:b.getAttribute('aria-checked')}`);
  assert.ok(r.a.length > 0);
  for (const s of r.a) { assert.equal(s.r, 'switch'); assert.equal(s.c, String(s.on)); assert.ok(s.l); }
  assert.deepEqual(r.x, ['switch', 'false', 'Probe']); assert.equal(r.y, 'true');
  assert.deepEqual(p.errors, []);
});

test('checkpoint coach never prints undefined with empty weight answers', async () => {
  await p.open({ state: baseState({}) });
  const r = await p.eval(`startOB();OB.d.weight=undefined;OB.d.height=undefined;const o=[];for(const k of ['dreamWeight','dreamBF']){OB.d[k]=null;OB.step=OBSTEPS.findIndex(s=>s.k===k);render();o.push($('#app').innerText)}OB.d.weight=80;OB.d.dreamWeight=null;OB.step=OBSTEPS.findIndex(s=>s.k==='dreamWeight');render();o.push($('#app').innerText);return o`);
  for (const t of r) assert.doesNotMatch(t, /undefined|null kg|NaN/);
  assert.match(r[2], /Suggested 10-week checkpoint/i);
  assert.deepEqual(p.errors, []);
});

test('out-of-range onboarding step never crashes and lands on a real screen', async () => {
  await p.open({ state: baseState({ ultra: { on: false, ack: 1 } }) });
  const r = await p.eval(`const o=[];for(const v of [-1,-5,OBSTEPS.length+3,NaN,undefined,2.7]){startOB();OB.step=v;let e=null;try{render()}catch(x){e=x.message}o.push({e,st:OB.step,h:!!$('.ob')})}finishOB=()=>{};return {o,n:OBSTEPS.length}`);
  for (const x of r.o) { assert.equal(x.e, null); assert.ok(x.st >= 0 && x.st <= r.n && Number.isInteger(x.st)); assert.equal(x.h, true); }
  assert.deepEqual(r.o.map(x => x.st), [0, 0, r.n, 0, 0, 2]);
  assert.deepEqual(p.errors, []);
});

test('harness waits for every script so the ultra step exists even on a slow CPU', async () => {
  await p.send('Emulation.setCPUThrottlingRate', { rate: 20 });
  try {
    await p.open({ state: baseState({ ultra: { on: false, ack: 1 } }) });
    const r = await p.eval(`return {rs:document.readyState,i:OBSTEPS.findIndex(s=>s.k==='ultraOB')}`);
    assert.equal(r.rs, 'complete'); assert.ok(r.i >= 0);
  } finally { await p.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
});

test('double tapping an answer moves one question, not two', async () => {
  await p.open({});
  const tap = async ([x, y]) => { for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
  const at = await p.eval(`const r=$('.ob .opt').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
  await tap(at); await tap(at);
  await new Promise(r => setTimeout(r, 600));
  assert.equal(await p.eval(`return OBSTEPS[OB.step].k`), 'name');
  const back = await p.eval(`const r=$('.ob .iconbtn').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
  await tap(back);
  assert.equal(await p.eval(`return OBSTEPS[OB.step].k`), 'lang');
  await tap(at);
  await new Promise(r => setTimeout(r, 600));
  assert.equal(await p.eval(`return OBSTEPS[OB.step].k`), 'name');
  assert.deepEqual(p.errors, []);
});

test('the first onboarding screen counts every step from the start', async () => {
  await p.open({});
  const r = await p.eval(`return {t:$('.ob .flex .muted').textContent,n:OBSTEPS.length}`);
  assert.equal(r.t, `1/${r.n}`);
  assert.deepEqual(p.errors, []);
});
