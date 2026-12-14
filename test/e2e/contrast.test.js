const test = require('node:test'), assert = require('node:assert/strict'), zlib = require('node:zlib');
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
  ...Array.from({ length: 11 }, (_, i) => [`onboarding step ${i + 1}`, `OB.active=true;OB.step=${i};OB.d={...(S.profile||{}),focus:Object.keys(S.quests||{})};render('up')`]),
];

const COLLECT = String.raw`
window.__collect=function(){
 const P=s=>{let m=s.match(/rgba?\(([^)]+)\)/);if(m){const v=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);return [v[0],v[1],v[2],v[3]??1]}
  m=s.match(/color\(srgb ([^)]+)\)/);if(m){const v=m[1].split(/[ \/]+/).filter(Boolean).map(Number);return [v[0]*255,v[1]*255,v[2]*255,v[3]??1]}return null};
 const over=(t,b)=>[0,1,2].map(i=>t[i]*t[3]+b[i]*(1-t[3])).concat(1);
 const paints=pc=>pc.content!=='none'&&(pc.backgroundImage!=='none'||(P(pc.backgroundColor)||[0,0,0,0])[3]>0)&&+pc.opacity>0;
 const sel=e=>{const c=typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\s+/).slice(0,2).join('.'):'';const pc=e.parentElement;const pcl=pc&&typeof pc.className==='string'&&pc.className.trim()?pc.tagName.toLowerCase()+'.'+pc.className.trim().split(/\s+/)[0]+' > ':'';return pcl+e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+c};
 const out=[],sy=scrollY;
 for(const e of document.querySelectorAll('#app *, #sheet.show *, nav *')){
  if(e.closest('svg,.leaflet-container,script,style'))continue;
  const tn=[...e.childNodes].filter(n=>n.nodeType===3&&/[A-Za-z0-9]/.test(n.textContent));if(!tn.length)continue;
  if(e.closest('[disabled],[aria-disabled=true]'))continue;
  const cs=getComputedStyle(e);if(cs.visibility==='hidden')continue;
  if(cs.webkitTextFillColor&&P(cs.webkitTextFillColor)&&P(cs.webkitTextFillColor)[3]===0)continue;
  let fg=P(cs.webkitTextFillColor&&P(cs.webkitTextFillColor)?cs.webkitTextFillColor:cs.color);if(!fg||fg[3]===0)continue;
  let op=1,hidden=false,sample=false;const layers=[];let solidDone=false;
  for(let a=e;a;a=a.parentElement){const ac=getComputedStyle(a);if(ac.display==='none'){hidden=true;break}op*=+ac.opacity;
   if(!solidDone){if(ac.backgroundImage!=='none')sample=true;if(paints(getComputedStyle(a,'::before'))||paints(getComputedStyle(a,'::after')))sample=true;
    const bg=P(ac.backgroundColor);if(bg&&bg[3]>0){layers.push(bg);if(bg[3]>=.99)solidDone=true}}}
  if(hidden||op<.05)continue;
  if(op<=.5&&e.closest('[style*="opacity"]'))continue;
  const rects=[];for(const n of tn){const r=document.createRange();r.selectNodeContents(n);for(const q0 of r.getClientRects()){let l=q0.left,t=q0.top,rr=q0.right,b=q0.bottom;for(let a=e;a&&a!==document.documentElement;a=a.parentElement){const ac=getComputedStyle(a);if(ac.overflowX!=='visible'||ac.overflowY!=='visible'){const cb=a.getBoundingClientRect();l=Math.max(l,cb.left);t=Math.max(t,cb.top);rr=Math.min(rr,cb.right);b=Math.min(b,cb.bottom)}}const q={left:l,top:t,width:rr-l,height:b-t,bottom:b,right:rr};if(q.width>=2&&q.height>=4&&q.bottom>0&&q.right>0&&q.left<innerWidth)rects.push([q.left,q.top+sy,q.width,q.height])}}
  if(!rects.length)continue;
  const q=rects[0],top=document.elementFromPoint(Math.min(innerWidth-1,q[0]+q[2]/2),q[1]-sy+q[3]/2);if(top&&!(top===e||e.contains(top)||top.contains(e)))continue;
  let bg=[255,255,255,1];for(let i=layers.length-1;i>=0;i--)bg=over(layers[i],bg);
  const px=parseFloat(cs.fontSize),need=(px>=24||(px>=18.66&&+cs.fontWeight>=700))?3:4.5;
  out.push({sel:sel(e),text:tn.map(n=>n.textContent).join(' ').trim().replace(/\s+/g,' ').slice(0,40),fg:[fg[0],fg[1],fg[2],fg[3]*op],bg,sample,rects,need})}
 return out};
window.__grads=function(){
 const out=[],G=/gradient/i;
 for(const e of document.querySelectorAll('body *')){
  if(e.closest('svg,script,style,head'))continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
  for(const ps of [null,'::before','::after']){const c=getComputedStyle(e,ps);if(ps&&c.content==='none')continue;if(c.display==='none'||c.visibility==='hidden')continue;
   for(const k of ['backgroundImage','borderImageSource','maskImage','webkitMaskImage'])if(G.test(c[k]||''))out.push((typeof e.className==='string'&&e.className.trim()?e.tagName.toLowerCase()+'.'+e.className.trim().split(/\s+/)[0]:e.tagName.toLowerCase())+(ps||'')+' '+k)}}
 for(const e of document.querySelectorAll('linearGradient,radialGradient,meshGradient'))out.push('svg '+e.tagName+(e.id?'#'+e.id:''));
 for(const e of document.querySelectorAll('svg *')){const f=getComputedStyle(e);for(const k of ['fill','stroke'])if(/url\(/.test(f[k]||''))out.push('svg '+e.tagName+' '+k+' '+f[k])}
 return [...new Set(out)]};
window.__hideText=on=>{let s=document.getElementById('__ctHide');if(on&&!s){s=document.createElement('style');s.id='__ctHide';s.textContent='*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}img,svg,canvas,video{visibility:hidden!important}';document.head.appendChild(s)}if(!on&&s)s.remove()};`;

function decodePNG(buf) {
  let pos = 8, w, h, ct, idat = [];
  while (pos < buf.length) { const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8), d = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break; pos += 12 + len; }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], s = y * (stride + 1) + 1, o = y * stride;
    for (let x = 0; x < stride; x++) { const a = x >= bpp ? out[o + x - bpp] : 0, b = y ? out[o - stride + x] : 0, c = x >= bpp && y ? out[o - stride + x - bpp] : 0; let v = raw[s + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + x] = v & 255; } }
  return { w, h, px: (x, y) => { const i = (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * bpp; return [out[i], out[i + 1], out[i + 2], 1]; } };
}
const lin = x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); };
const L = c => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
const ratio = (fg, bg) => { const f = over(fg, bg), a = L(f), b = L(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };

async function audit(name, code, noGrad) {
  await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const err = await p.eval(`try{closeSheet&&closeSheet();OB.active=false;document.querySelectorAll('.w-over').forEach(e=>e.remove());S.active=null;stack=[];${code}}catch(e){return e.message}
    await new Promise(r=>setTimeout(r,350));scrollTo(0,0);return ''`);
  if (err) return [`${name}: error ${err}`];
  const H = Math.min(6000, Math.max(844, await p.eval('return Math.ceil(document.scrollingElement.scrollHeight)')));
  await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: H, deviceScaleFactor: 1, mobile: true });
  const items = await p.eval(`await new Promise(r=>setTimeout(r,120));scrollTo(0,0);return __collect()`);
  const grads = await p.eval('return __grads()');
  let img = null;
  if (items.some(i => i.sample)) {
    await p.eval(`__hideText(true);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return 1`);
    const r = await p.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 390, height: H, scale: 1 } });
    await p.eval('__hideText(false);return 1');
    img = decodePNG(Buffer.from(r.data, 'base64'));
  }
  const fails = (noGrad ? grads : []).map(g => `${name}: gradient on ${g}`);
  for (const it of items) {
    let min;
    if (it.sample && img) {
      min = Infinity;
      for (const [x, y, w, h] of it.rects) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
        const sx = Math.round(x + 1 + (w - 2) * (i + .5) / 6), syy = Math.round(y + h * (.25 + j * .25));
        min = Math.min(min, ratio(it.fg, img.px(sx, syy))); }
    } else min = ratio(it.fg, it.bg);
    if (min < it.need - .02) fails.push(`${name}: ${it.sel} "${it.text}" ${min.toFixed(2)} < ${it.need}${it.sample ? ' (sampled)' : ''}`);
  }
  return [...new Set(fails)];
}

const THEMES = ['iron', 'bronze', 'silver', 'gold', 'platinum', 'diamond', 'master', 'grandmaster', 'legend', 'arnold'];
const CONFIGS = [{ rank: null }, ...THEMES.map(rank => ({ rank }))].flatMap(c => [{ ...c, mode: 'light' }, { ...c, mode: 'dark' }]);
const ONLY = process.env.CONTRAST_ONLY;
for (const c of CONFIGS) {
  const tag = `${c.rank ? 'rank ' + c.rank : 'design-by-rank off'} ${c.mode}`;
  if (ONLY && !tag.includes(ONLY)) continue;
  test(`text contrast ${tag}`, async () => {
    await p.open({ state: richState() });
    await p.eval(`${COLLECT};S.ui.mode='${c.mode}';S.ui.rankTheme=${!!c.rank};S.ui.previewRank=${c.rank ? `'${c.rank}'` : 'null'};THEME_ON=null;applyTheme();return 1`);
    const fails = [];
    for (const [name, code] of SCREENS) fails.push(...await audit(name, code, !c.rank));
    assert.deepEqual(fails, [], `${tag}: ${c.rank ? 'text below WCAG AA' : 'gradient or text below WCAG AA'}`);
  });
}
