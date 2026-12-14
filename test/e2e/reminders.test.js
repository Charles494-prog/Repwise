const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
const phone = exact => `window.__sent=[];window.Capacitor={Plugins:{LocalNotifications:{checkPermissions:async()=>({display:'granted'}),requestPermissions:async()=>({display:'granted'}),
 getPending:async()=>({notifications:[]}),cancel:async()=>{},addListener:()=>{},checkExactNotificationSetting:async()=>({exact_alarm:'${exact}'}),schedule:async o=>{__sent.push(...o.notifications)}}}};`;
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
for (const [answer, exact] of [['denied', false], ['prompt', false], ['granted', true]]) {
  test(`reminders never open the phone's alarm settings (exact alarms: ${answer})`, async () => {
    await p.open({ state: baseState(), inject: phone(answer) });
    await p.waitFor({ js: '__sent.length>0' });
    const r = await p.eval(`await schedNotifs();return{n:__sent.length,flags:[...new Set(__sent.map(x=>x.isExactNotification))],title:!!__sent[0].title}`);
    assert.ok(r.n > 5); assert.deepEqual(r.flags, [exact]); assert.ok(r.title); assert.deepEqual(p.errors, []);
  });
}
