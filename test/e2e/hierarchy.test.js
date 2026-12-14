const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
const td = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });

function richState() {
  const now = Date.now(), day = 864e5;
  const workouts = Array.from({ length: 6 }, (_, i) => ({ ts: now - day * (i + 1), prog: ['push', 'pull', 'legs'][i % 3], sets: [{ ex: 'Bench Press', w: 60 + i, r: 8, xp: 10 }, { ex: 'Squat', w: 80, r: 5, xp: 12 }], xp: 30, prs: i % 2, dur: 3000 }));
  const run = (ts, type, dist, time) => ({ type, ts, pts: [], dist, time, steps: Math.round(dist * 1.3), d: { run: type === 'run' ? dist : 0, walk: type === 'walk' ? dist : 0 }, t: { run: type === 'run' ? time : 0, walk: type === 'walk' ? time : 0 }, kcal: Math.round(dist / 15) });
  return baseState({ food: { [td()]: [['Chicken adobo with garlic rice', 650, 40, 60, 20, 3], ['Banana', 105, 1, 27, 0.4, 3]] },
    weights: [[now - day * 20, 92], [now - day * 10, 91], [now - day * 3, 90]], workouts, runs: [run(now - day * 2, 'run', 5200, 1700), run(now - day * 4, 'walk', 3100, 1300)],
    water: { [td()]: 750 }, steps: { [td()]: 6400 } });
}

const SCREENS = [
  ['today', "go('plan')"], ['train', "trainSub='workouts';go('train')"], ['cardio', "trainSub='run';go('train')"], ['meals', "go('meals')"],
  ['nutrition', "push('nutrition')"], ['foodsci', "push('foodsci')"], ['caltrack', "push('caltrack')"], ['progress', "go('body')"],
  ['discover', "go('discover')"], ['profile', "go('more')"], ['settings', "push('settings')"], ['appearance', "push('appearance')"],
  ['cardiorank', "push('cardiorank')"], ['learn', "push('learn')"],
  ...['fasting', 'rank', 'rankgallery', 'science', 'supps', 'sleep', 'hyper', 'balance', 'levelinfo', 'anatomy', 'splits', 'mylib', 'notifs', 'privacy', 'transfer', 'license', 'weekedit', 'result'].map(v => [v, `push('${v}')`]),
  ['challenges', "go('more');push('challenges')"],
];

const PROBE = String.raw`
const probe=document.createElement('i');probe.style.cssText='position:absolute;width:1px;height:1px;background:var(--accent)';document.body.appendChild(probe);
const acc=getComputedStyle(probe).backgroundColor;probe.remove();
const out=[];
for(const e of document.querySelectorAll('#app *, #sheet.show *, nav *')){
 if(e.closest('svg,.leaflet-container'))continue;
 const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0)continue;
 if(cs.backgroundColor!==acc)continue;
 const r=e.getBoundingClientRect();if(r.width<=120||r.height<=40)continue;
 let hid=false;for(let a=e;a;a=a.parentElement)if(getComputedStyle(a).display==='none'){hid=true;break}if(hid)continue;
 const btn=e.matches('button,a,[role=button],.btn,input,label')||!!e.closest('button');
 out.push({sel:e.tagName.toLowerCase()+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\s+/).join('.'):''),text:(e.textContent||'').trim().replace(/\s+/g,' ').slice(0,30),btn,w:Math.round(r.width),h:Math.round(r.height)})}
return {acc,out}`;

async function check(name, code) {
  await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const err = await p.eval(`try{closeSheet&&closeSheet();OB.active=false;document.querySelectorAll('.w-over').forEach(e=>e.remove());S.active=null;stack=[];${code}}catch(e){return e.message}
    await new Promise(r=>setTimeout(r,300));scrollTo(0,0);return ''`);
  if (err) return [`${name}: error ${err}`];
  const { out } = await p.eval(PROBE);
  const fails = out.filter(o => !o.btn).map(o => `${name}: non-button ${o.sel} "${o.text}" ${o.w}x${o.h} is solid accent`);
  if (out.length > 1) fails.push(`${name}: ${out.length} large solid-accent elements (${out.map(o => o.sel + ' "' + o.text + '"').join(', ')})`);
  return fails;
}

for (const mode of ['light', 'dark']) {
  test(`one large accent element per screen, plain look ${mode}`, async () => {
    await p.open({ state: richState() });
    await p.eval(`S.ui.mode='${mode}';S.ui.rankTheme=false;S.ui.previewRank=null;THEME_ON=null;applyTheme();return 1`);
    const fails = [];
    for (const [name, code] of SCREENS) fails.push(...await check(name, code));
    for (const [name, code] of [['fasting active', "S.fast.on=true;S.fast.proto='16:8';push('fasting')"], ['today fasting', "S.fast.on=true;S.fast.proto='16:8';go('plan')"]]) fails.push(...await check(name, code));
    assert.deepEqual(fails, [], `plain ${mode}: accent hierarchy`);
  });
}
