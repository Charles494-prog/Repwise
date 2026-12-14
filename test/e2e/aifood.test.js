// AI food logging: greyed out without a key (with the explanation), key sheet, snap a meal (editable card → normal log,
// Ultra-Health limits still apply), scan a barcode (saved product → Open Food Facts → label read by the AI), remembered barcodes.
// Network is stubbed: no real Anthropic or Open Food Facts calls.
const test = require('node:test'), assert = require('node:assert/strict');
const { launch, baseState } = require('./harness');
let p;
test.before(async () => { p = await launch(); });
test.after(async () => { await p.close(); });
const D = '2026-11-23', clock = `${D}T13:00:00`;
const until = (c, ms = 4000) => `await (async()=>{const __e=Date.now()+${ms};while(!(${c})){if(Date.now()>__e)throw new Error(${JSON.stringify('waitFor timed out: ' + c)});await new Promise(r=>setTimeout(r,25))}})();`;
const AM = `const __am=afterMeal;window.__amN=0;afterMeal=function(...a){__amN++;return __am.apply(this,a)};`;
const ready = () => p.eval(`for(let i=0;i<50&&(typeof aiFoodBar!=='function'||typeof foodSheet!=='function');i++)await new Promise(r=>setTimeout(r,50));return true`);
const BLOB = `await new Promise(r=>{const c=document.createElement('canvas');c.width=40;c.height=40;c.getContext('2d').fillRect(0,0,20,20);c.toBlob(r,'image/jpeg')})`;
// fetch stub: Claude replies with `claude`, Open Food Facts with `off` (or 404); every call is recorded in window.__calls
const stub = (claude, off) => `window.__calls=[];window.fetch=async(u,o)=>{__calls.push(String(u));
  if(String(u).includes('api.anthropic.com'))return new Response(JSON.stringify({content:[{type:'text',text:JSON.stringify(${JSON.stringify(claude)})}]}),{status:200});
  if(String(u).includes('openfoodfacts'))return ${off ? `new Response(JSON.stringify(${JSON.stringify(off)}),{status:200})` : `new Response('{}',{status:404})`};
  return new Response('{}',{status:404})};`;

test('without an API key both buttons are greyed out with "You need an AI model for this"; the key sheet turns them on', async () => {
  await p.open({ state: baseState(), clock });
  await ready();
  const r = await p.eval(`foodSheet();${until(`$('#aimeal')`)}const meal=$('#aimeal'),scan=$('#aiscan'),txt=$('#sheet').innerText;
    const off=[meal.className,scan.className,meal.getAttribute('aria-disabled')];meal.click();${until(`!$('#aimeal')&&/You need an AI model/.test($('#sheet').innerText)`)}const need=$('#sheet').innerText;
    stack=[];push('settings');${until(`/AI photo key/.test($('#app').innerText)`)}const set=$('#app').innerText;aiKeySheet();$('#aikeyin').value='sk-ant-test-key-made-up-000';aiKeySave();${until(`S.apiKey`)}
    foodSheet();${until(`$('#aimeal')`)}return {off,txt,need,set,key:S.apiKey,on:$('#aimeal').className,dis:$('#aimeal').getAttribute('aria-disabled')}`);
  assert.match(r.off[0], /off/); assert.match(r.off[1], /off/); assert.equal(r.off[2], 'true');
  assert.match(r.txt, /You need an AI model for this/); assert.match(r.need, /You need an AI model for this/);
  assert.match(r.set, /AI photo key\s*Not set · free with Google Gemini, or use Anthropic/);
  assert.equal(r.key, 'sk-ant-test-key-made-up-000'); assert.doesNotMatch(r.on, /off/); assert.equal(r.dis, null);
  assert.deepEqual(p.errors, []);
});

test('snap a meal: AI estimate → editable card → logged with sodium and added sugar; key never leaves the phone except to Anthropic', async () => {
  await p.open({ state: baseState({ apiKey: 'sk-ant-test' }), clock });
  await ready();
  const claude = { recognized: true, name: 'Chicken adobo with rice', portion: '1 plate, about 400 g', kcal: 650, protein: 38, carbs: 70, fat: 22, satFat: 6, fiber: 2, addedSugar: 4, sodiumMg: 1100 };
  const r = await p.eval(`${stub(claude)}${AM}const b=${BLOB};await aiMealFromBlob(b);${until(`$('#aimealcard [data-ai="kcal"]')`)}const card=$('#sheet').innerText;
    document.querySelector('#aimealcard [data-ai="kcal"]').value='600';aiMealLog();${until(`__amN`)}
    const e=S.food['${D}'].at(-1);return {card,calls:__calls,e}`);
  assert.match(r.card, /Looks like Chicken adobo with rice/); assert.match(r.card, /AI estimate — check the numbers/);
  assert.equal(r.calls.length, 1); assert.match(r.calls[0], /api\.anthropic\.com/);
  assert.equal(r.e[0], 'Chicken adobo with rice'); assert.equal(r.e[1], 600); assert.equal(r.e[6].na, 1100); assert.equal(r.e[6].addedSugar, 4); assert.equal(r.e[6].kind, 'ai');
  assert.deepEqual(p.errors, []);
});

test('Ultra-Health still applies to AI meals: a salty estimate over the sodium limit is blocked', async () => {
  await p.open({ state: baseState({ apiKey: 'sk-ant-test', ultra: { on: true, ack: 1 } }), clock });
  await ready();
  const claude = { recognized: true, name: 'Instant noodles', portion: '1 pack', kcal: 450, protein: 9, carbs: 60, fat: 18, satFat: 8, fiber: 2, addedSugar: 2, sodiumMg: 2600 };
  const r = await p.eval(`${stub(claude)}await aiMealFromBlob(${BLOB});${until(`$('#aimealcard')`)}aiMealLog();${until(`/Not logged/.test($('#sheet').innerText)`)}return {sheet:$('#sheet').innerText,n:(S.food['${D}']||[]).length}`);
  assert.match(r.sheet, /Not logged — this goes over your sodium limit/); assert.equal(r.n, 0);
  assert.deepEqual(p.errors, []);
});

test('scan: phone reads the barcode → Open Food Facts → pre-filled form → saved with the barcode; the next scan is instant and offline', async () => {
  await p.open({ state: baseState({ apiKey: 'sk-ant-test' }), clock });
  await ready();
  const off = { status: 1, product: { product_name: 'Crackers', brands: 'SkyFlakes', nutriments: { 'energy-kcal_100g': 440, proteins_100g: 9, carbohydrates_100g: 70, fat_100g: 14, 'saturated-fat_100g': 6, fiber_100g: 2, sugars_100g: 6, sodium_100g: 0.6 } } };
  const r = await p.eval(`${stub({ barcode: null }, off)}window.BarcodeDetector=class{async detect(){return [{rawValue:'4800016644290'}]}};
    await aiScanFromBlob(${BLOB});${until(`$('#ciname')?.value`)}const form=$('#ciname').value+' | '+[...document.querySelectorAll('#sheet input[type=number]')].map(i=>i.value).filter(Boolean).join(','),calls1=[...__calls];afSaveIng();${until(`S.myIngredients?.length`)}
    const rec=S.myIngredients[0];__calls=[];await aiScanFromBlob(${BLOB});${until(`AF.screen==='item'&&$('#sheet').classList.contains('show')&&/SkyFlakes Crackers/.test($('#sheet').innerText)`)}
    return {form,calls1,rec,calls2:__calls,item:$('#sheet').innerText}`);
  assert.match(r.form, /SkyFlakes Crackers \| 440,9,70,14,6,2,6,600/); assert.ok(r.calls1.some(u => u.includes('openfoodfacts')), 'looked up on Open Food Facts');
  assert.ok(!r.calls1.some(u => u.includes('anthropic')), 'no AI call needed when the barcode is found');
  assert.equal(r.rec.barcode, '4800016644290'); assert.equal(r.rec.vals.kcal, 440); assert.equal(r.rec.vals.na, 600);
  assert.deepEqual(r.calls2, [], 'second scan of the same product: no network at all'); assert.match(r.item, /SkyFlakes Crackers/);
  assert.deepEqual(p.errors, []);
});

test('scan: no barcode on the phone and not on Open Food Facts → the AI reads the nutrition label into the form', async () => {
  await p.open({ state: baseState({ apiKey: 'sk-ant-test' }), clock });
  await ready();
  const claude = { barcode: '123', name: 'Ube Polvoron', brand: 'Lola', label: { per: 'serving', servingG: 30, kcal: 150, protein: 2, carbs: 20, fat: 7, satFat: 4, fiber: 0, sugar: 12, sodiumMg: 40 } };
  const r = await p.eval(`${stub(claude, null)}delete window.BarcodeDetector;await aiScanFromBlob(${BLOB});${until(`$('#ciname')?.value`)}
    return {form:$('#ciname').value+' | '+$('#sheet').innerText,calls:__calls,serving:[...document.querySelectorAll('#sheet .afseg button.on')].map(b=>b.innerText)}`);
  assert.match(r.form, /Lola Ube Polvoron/); assert.match(r.form, /Per one serving \(30 g\)/); assert.ok(r.calls.some(u => u.includes('anthropic')));
  assert.ok(r.serving.some(t => /serving/i.test(t)), 'label values are per serving');
  assert.deepEqual(p.errors, []);
});

const G = { recognized: true, name: 'Sinigang na baboy', portion: '1 bowl, about 350 g', kcal: 420, protein: 26, carbs: 14, fat: 28, satFat: 10, fiber: 3, addedSugar: 0, sodiumMg: 1250 };
const google = replies => `window.__calls=[];const __r=${JSON.stringify(replies)};window.fetch=async(u,o)=>{__calls.push({u:String(u),key:o?.headers?.['x-goog-api-key'],body:o?.body||''});const x=__r[Math.min(__calls.length-1,__r.length-1)];if(x==='offline')throw new TypeError('Failed to fetch');return new Response(JSON.stringify(x[1]),{status:x[0]})};`;
const good = d => [200, { candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: JSON.stringify(d) }] } }] }];
const KEY = 'made-up-google-key-0000000000';

test('a free Google key: the photo goes to Google only, and the estimate opens for checking', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${google([good(G)])}await aiMealFromBlob(${BLOB});${until(`$('#aimealcard')`)}return{card:$('#sheet').innerText,kcal:document.querySelector('[data-ai=kcal]').value,calls:__calls.map(c=>({u:c.u,key:c.key,img:c.body.includes('image/jpeg')}))}`);
  assert.match(r.card, /Looks like Sinigang na baboy/); assert.equal(r.kcal, '420'); assert.equal(r.calls.length, 1);
  assert.match(r.calls[0].u, /^https:\/\/generativelanguage\.googleapis\.com\//); assert.ok(!r.calls[0].u.includes(KEY), 'the key is not in the address');
  assert.equal(r.calls[0].key, KEY); assert.ok(r.calls[0].img); assert.deepEqual(p.errors, []);
});

test('Google busy on the first model: the second one answers', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${google([[503, {}], good(G)])}await aiMealFromBlob(${BLOB});${until(`$('#aimealcard')`)}return __calls.map(c=>c.u.split('/').pop())`);
  assert.deepEqual(r, ['gemini-flash-latest:generateContent', 'gemini-flash-lite-latest:generateContent']);
});

for (const [name, replies, text, kept] of [
  ['free limit reached', [[429, { error: { message: 'quota' } }]], /reached Google’s free limit/, true],
  ['wrong key', [[400, { error: { message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } }]], /API key was not accepted/, false],
  ['no internet', ['offline'], /No connection/, true],
  ['unreadable answer', [[200, { candidates: [{ content: { parts: [{ text: 'sorry' }] } }] }]], /could not be read/, true],
  ['not food', [good({ recognized: false })], /recognise food/, true],
]) test(`Google key, ${name}: a clear message and nothing is logged`, async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`const said=[];const _t=toast;toast=m=>{said.push(m);_t(m)};${google(replies)}await aiMealFromBlob(${BLOB});return{said:said.join(' | '),key:S.apiKey,n:(S.food['${D}']||[]).length}`);
  assert.match(r.said, text); assert.equal(r.key, kept ? KEY : null); assert.equal(r.n, 0);
});

test('a half-copied key is refused, and the key is never in a backup', async () => {
  await p.open({ state: baseState(), clock }); await ready();
  const r = await p.eval(`aiKeySheet();const text=$('#sheet').innerText;$('#aikeyin').value='AIza12';aiKeySave();const short=S.apiKey;$('#aikeyin').value=' ${KEY} ';aiKeySave();return{text,short:short||null,key:S.apiKey,backup:payload().includes('${KEY}')}`);
  assert.match(r.text, /Free: Google Gemini/); assert.match(r.text, /may use photos/); assert.equal(r.short, null); assert.equal(r.key, KEY); assert.equal(r.backup, false);
});

for (const [key, name] of [[KEY, 'Google Gemini'], ['sk-ant-made-up-key-0000000', 'Anthropic']]) test(`Settings shows which AI the key is for (${name}) and opens the instructions`, async () => {
  await p.open({ state: baseState({ apiKey: key }), clock }); await ready();
  const r = await p.eval(`push('settings');${until(`/AI photo key/.test($('#app').innerText)`)}const text=$('#app').innerText;[...document.querySelectorAll('#app .row')].find(e=>/AI photo key/.test(e.innerText)).click();${until(`$('#aikeyin')`)}return{text,sheet:$('#sheet').innerText}`);
  assert.match(r.text, new RegExp(`AI photo key\\s*Set\\s*✓?\\s*· ${name}`)); assert.match(r.sheet, /Free: Google Gemini/); assert.match(r.sheet, /Remove key/);
});

test('an AI reply cannot put code into the app, and empty or odd values are refused', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const bad = '1"><img src=x onerror="window.__hacked=1">';
  const r = await p.eval(`${google([good({ ...G, name: bad, portion: bad, protein: bad, carbs: bad, fat: -5, sodiumMg: [9] })])}await aiMealFromBlob(${BLOB});await new Promise(r=>setTimeout(r,200));const v=k=>document.querySelector('[data-ai='+k+']').value;return{hacked:!!window.__hacked,img:!!document.querySelector('#sheet img'),p:v('protein'),f:v('fat'),na:v('sodiumMg'),kcal:v('kcal')}`);
  assert.deepEqual(r, { hacked: false, img: false, p: '', f: '', na: '', kcal: '420' });
  for (const d of [{ recognized: true }, { ...G, kcal: bad }]) {
    const e = await p.eval(`const said=[];const _t=toast;toast=m=>{said.push(m);_t(m)};${google([good(d)])}await aiMealFromBlob(${BLOB});return{said:said.join(),card:!!$('#sheet.show #aimealcard')}`);
    assert.match(e.said, /recognise food/); assert.equal(e.card, false);
  }
  const L = await p.eval(`${google([good({ barcode: null, name: bad, brand: null, label: { per: 'serving', servingG: bad, kcal: 100, protein: bad } })])}delete window.BarcodeDetector;await aiScanFromBlob(${BLOB});await new Promise(r=>setTimeout(r,600));return{hacked:!!window.__hacked,img:!!document.querySelector('#sheet img')}`);
  assert.deepEqual(L, { hacked: false, img: false });
});

test('closing the waiting sheet cancels the photo', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`window.fetch=()=>new Promise(r=>setTimeout(()=>r(new Response(JSON.stringify(${JSON.stringify(good(G)[1])}),{status:200})),300));const q=aiMealFromBlob(${BLOB});await new Promise(r=>setTimeout(r,120));const waiting=!!$('#sheet.show .ai-busy');closeSheet();await q;await new Promise(r=>setTimeout(r,500));return{waiting,open:!!$('#sheet.show')}`);
  assert.deepEqual(r, { waiting: true, open: false });
});

test('a shortened key with dots is refused', async () => {
  await p.open({ state: baseState(), clock }); await ready();
  const r = await p.eval(`aiKeySheet();const out=[];for(const k of ['AIzaSyMadeUp…0000000000000','AIzaSyMadeUp...0000000000000']){$('#aikeyin').value=k;aiKeySave();out.push(S.apiKey||null)}return out`);
  assert.deepEqual(r, [null, null]);
});

test('a late "wrong key" answer does not erase a newer key', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`window.fetch=()=>new Promise(r=>setTimeout(()=>r(new Response('{}',{status:401})),250));const q=aiMealFromBlob(${BLOB});await new Promise(r=>setTimeout(r,120));closeSheet();aiKeySheet();$('#aikeyin').value='a-newer-made-up-key-000000';aiKeySave();await q;return S.apiKey`);
  assert.equal(r, 'a-newer-made-up-key-000000');
});

test('a drink with 0 calories can be logged', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${google([good({ ...G, name: 'Black coffee', kcal: 0, protein: 0, carbs: 0, fat: 0, satFat: 0, sodiumMg: 5 })])}${AM}await aiMealFromBlob(${BLOB});${until(`$('#aimealcard')`)}aiMealLog();${until(`(S.food['${D}']||[]).length`)}return S.food['${D}'].at(-1).slice(0,2)`);
  assert.deepEqual(r, ['Black coffee', 0]); assert.deepEqual(p.errors, []);
});
