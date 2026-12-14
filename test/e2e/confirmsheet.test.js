const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
const clock = '2026-11-23T10:00:00';

test('confirm sheet sits above the rest timer and a second tap on its OK button does nothing', async () => {
  await p.open({ state: baseState(), clock, autoDialogs: false });
  const r = await p.eval(`S.active={k:'push',list:['Bench Press'],idx:0,sets:[{ex:'Bench Press',w:40,r:8}],ts:Date.now()};startRest('Bench Press');
    let n=0;askSheet('Discard current workout?','x','Discard',()=>{n++});await new Promise(r=>setTimeout(r,500));
    const bs=[...document.querySelectorAll('#sheet button')],c=bs[1].getBoundingClientRect(),rest=!!$('#rest');
    const hit=document.elementFromPoint(c.left+c.width/2,c.top+c.height/2);const onCancel=hit===bs[1]||bs[1].contains(hit);
    bs[0].click();bs[0].click();await new Promise(r=>setTimeout(r,100));
    clearInterval(restI);$('#rest')?.remove();S.active=null;return {onCancel,n,rest}`);
  assert.ok(r.rest, 'rest timer is running');
  assert.ok(r.onCancel, 'Cancel button is not covered by the rest timer');
  assert.equal(r.n, 1);
  assert.deepEqual(p.errors, []);
});
