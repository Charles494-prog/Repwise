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
const BLOB = `await new Promise(r=>{const c=document.createElement('canvas');c.width=300;c.height=400;const x=c.getContext('2d');x.fillStyle='#eee';x.fillRect(0,0,300,400);for(let i=0;i<60;i++){x.fillStyle=['#b5651d','#3a7d2c','#f4e3b2','#c0392b'][i%4];x.fillRect((i*47)%280,(i*83)%380,22,16)}c.toBlob(r,'image/jpeg')})`;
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
  assert.deepEqual(r, ['gemini-flash-latest:streamGenerateContent?alt=sse', 'gemini-flash-lite-latest:streamGenerateContent?alt=sse']);
});

for (const [name, replies, text, kept] of [
  ['free limit reached', [[429, { error: { message: 'quota' } }]], /You reached Google’s free limit/, true],
  ['wrong key', [[400, { error: { message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } }]], /API key was not accepted/, false],
  ['no internet', ['offline'], /No connection/, true],
  ['unreadable answer', [[200, { candidates: [{ content: { parts: [{ text: 'sorry' }] } }] }]], /could not be read/, true],
  ['not food', [good({ recognized: false })], /recognise food/, true],
]) test(`Google key, ${name}: a clear message and nothing is logged`, async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`const said=[];const _t=toast;toast=m=>{said.push(m);_t(m)};${google(replies)}await aiMealFromBlob(${BLOB});return{said:said.join(' | ')+$('#sheet.show').innerText,photo:!!$('#sheet .sm-photo'),key:S.apiKey,n:(S.food['${D}']||[]).length}`);
  assert.match(r.said, text); assert.ok(r.photo, 'the photo stays on screen'); assert.equal(r.key, kept ? KEY : null); assert.equal(r.n, 0);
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
    const e = await p.eval(`const said=[];const _t=toast;toast=m=>{said.push(m);_t(m)};${google([good(d)])}await aiMealFromBlob(${BLOB});return{said:$('#sheet.show').innerText,card:!!$('#sheet.show #aimealcard')}`);
    assert.match(e.said, /recognise food/); assert.equal(e.card, false);
  }
  const L = await p.eval(`${google([good({ barcode: null, name: bad, brand: null, label: { per: 'serving', servingG: bad, kcal: 100, protein: bad } })])}delete window.BarcodeDetector;await aiScanFromBlob(${BLOB});await new Promise(r=>setTimeout(r,600));return{hacked:!!window.__hacked,img:!!document.querySelector('#sheet img')}`);
  assert.deepEqual(L, { hacked: false, img: false });
});

test('closing the waiting sheet cancels the photo', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`window.fetch=()=>new Promise(r=>setTimeout(()=>r(new Response(JSON.stringify(${JSON.stringify(good(G)[1])}),{status:200})),300));const q=aiMealFromBlob(${BLOB});await new Promise(r=>setTimeout(r,120));const waiting=!!$('#sheet.show .sm-status');closeSheet();await q;await new Promise(r=>setTimeout(r,500));return{waiting,open:!!$('#sheet.show')}`);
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

const PLATE = { photo: 'ok', items: [{ label: 'Chicken thigh', sure: false, box: [200, 100, 600, 500], grams: 120 }, { label: 'Sinigang broth', sure: true, box: [500, 300, 900, 900], grams: 250 }], name: 'Sinigang na manok', portion: '1 bowl', kcal: 320, protein: 27, carbs: 12, fat: 17, satFat: 5, fiber: 3, addedSugar: 0, sodiumMg: 1100 };
const FIXED = { ...PLATE, items: [PLATE.items[0], { ...PLATE.items[1], label: 'Pineapple coconut sauce' }], name: 'Chicken pineapple stew', kcal: 480, carbs: 24, fat: 29 };
const gchunk = (text, end) => 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, ...(end ? { finishReason: 'STOP' } : {}) }] }) + '\r\n\r\n';
const cchunk = text => 'event: content_block_delta\ndata: ' + JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }) + '\n\n';
const live = scripts => `window.__calls=[];const __s=${JSON.stringify(scripts)};window.fetch=async(u,o)=>{__calls.push({u:String(u),body:JSON.parse(o.body)});const q=__s[Math.min(__calls.length,__s.length)-1];if(q==='offline')throw new TypeError('Failed to fetch');if(q.status)return new Response(JSON.stringify(q.json||{}),{status:q.status});
  const enc=new TextEncoder();return new Response(new ReadableStream({async start(c){for(const x of q){if(typeof x==='number')await new Promise(r=>setTimeout(r,x));else if(x==='cut'){c.error(new TypeError('network error'));return}else if(x==='hang')return;else c.enqueue(enc.encode(x))}c.close()}}),{status:200,headers:{'content-type':'text/event-stream'}})};`;
const J = JSON.stringify(PLATE), CUT = J.indexOf(',"name"'), HALF = J.indexOf('},{') + 1;
const whole = d => [gchunk(JSON.stringify(d), true)];
const sheet = `$('#sheet.show').innerText`;

test('labels appear on the photo while the AI is still answering, on the right spot, then the card opens', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([[gchunk(J.slice(0, HALF)), 400, gchunk(J.slice(HALF, CUT)), 400, gchunk(J.slice(CUT), true)]])}const q=aiMealFromBlob(${BLOB});${until(`$('.sm-photo svg')`)}const early=!!$('#sheet .sm-photo');
    ${until(`document.querySelectorAll('.sm-tag').length===1`)}const one=${sheet};${until(`document.querySelectorAll('.sm-tag').length===2`)}const two=${sheet};await q;
    const b=$('.sm-spot');return{early,one,two,card:${sheet},spot:['x','y','width','height'].map(k=>Math.round(b.getAttribute(k))),level:__calls[0].body.generationConfig.thinkingConfig.thinkingLevel,n:__calls.length}`);
  assert.ok(r.early); assert.match(r.one, /Maybe chicken thigh/); assert.doesNotMatch(r.one, /Sinigang broth/); assert.match(r.two, /Working out the calories/); assert.match(r.two, /Sinigang broth/);
  assert.match(r.card, /Looks like Sinigang na manok/); assert.deepEqual(r.spot, [30, 80, 120, 160]); assert.equal(r.level, 'LOW'); assert.equal(r.n, 1); assert.deepEqual(p.errors, []);
});

test('correcting the dish name asks the AI again with the correction and replaces the numbers', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([whole(PLATE), whole(FIXED)])}${AM}await aiMealFromBlob(${BLOB});const i=document.querySelector('[data-ai=name]');const before=!!$('#smagain');i.value='Pininyahang manok';i.dispatchEvent(new Event('input',{bubbles:true}));$('#smagain').click();${until(`document.querySelector('[data-ai=kcal]')?.value==='480'`)}
    const text=${sheet},ask=__calls[1].body.contents[0].parts[1].text,img=!!__calls[1].body.contents[0].parts[0].inline_data.data,again=!!$('#smagain');aiMealLog();${until(`__amN`)}return{before,text,ask,img,again,e:S.food['${D}'].at(-1).slice(0,2),n:__calls.length}`);
  assert.equal(r.before, false); assert.match(r.text, /Looks like Pininyahang manok/); assert.match(r.text, /Pineapple coconut sauce/); assert.match(r.ask, /The dish is "Pininyahang manok", not "Sinigang na manok"/); assert.ok(r.img);
  assert.equal(r.again, false); assert.deepEqual(r.e, ['Pininyahang manok', 480]); assert.equal(r.n, 2); assert.deepEqual(p.errors, []);
});

test('tapping a label on the photo renames or removes that food, and typed numbers are kept until then', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([whole(PLATE), whole(FIXED)])}await aiMealFromBlob(${BLOB});document.querySelector('[data-ai=fiber]').value='9';document.querySelectorAll('.sm-tag')[1].click();const one=document.querySelectorAll('.sm-spot').length;$('#smfix').value='  ';snapFix();const still=!!$('#smfix');$('#smfix').value='Gata sauce';snapFix();const fib=document.querySelector('[data-ai=fiber]').value,txt=${sheet};
    document.querySelectorAll('.sm-tag')[0].click();snapGone();const gone=${sheet};snapAgain();${until(`document.querySelector('[data-ai=kcal]')?.value==='480'`)}return{one,still,fib,txt,gone,ask:__calls[1].body.contents[0].parts[1].text}`);
  assert.equal(r.one, 1); assert.ok(r.still, 'an empty name is refused'); assert.equal(r.fib, '9'); assert.match(r.txt, /Gata sauce\s*Corrected/); assert.match(r.gone, /Removed · Undo/);
  assert.match(r.ask, /What you called "Sinigang broth" is "Gata sauce"/); assert.match(r.ask, /There is no "Chicken thigh"/); assert.deepEqual(p.errors, []);
});

for (const [name, script, text] of [
  ['drops halfway', [gchunk(J.slice(0, HALF)), 60, 'cut'], /The connection dropped/],
  ['ends early without an error', [gchunk(J.slice(0, HALF))], /The connection dropped/],
  ['goes silent', [gchunk(J.slice(0, HALF)), 'hang'], /taking too long/],
]) test(`the answer ${name}: a clear message, the photo stays, Try again works without a new photo`, async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`window.__aiQuietMs=500;${live(name === 'goes silent' ? [script, script, whole(PLATE)] : [script, whole(PLATE)])}await aiMealFromBlob(${BLOB});const text=${sheet},photo=!!$('.sm-photo image'),card=!!$('#aimealcard');[...document.querySelectorAll('#sheet button')].find(b=>b.innerText==='Try again').click();${until(`$('#aimealcard')`)}return{text,photo,card,after:${sheet},n:(S.food['${D}']||[]).length}`);
  assert.match(r.text, text); assert.ok(r.photo); assert.equal(r.card, false); assert.match(r.after, /Looks like Sinigang na manok/); assert.equal(r.n, 0); assert.deepEqual(p.errors, []);
});

test('the phone going offline while waiting is noticed at once', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([[gchunk(J.slice(0, HALF)), 'hang']])}const q=aiMealFromBlob(${BLOB});${until(`document.querySelectorAll('.sm-tag').length===1`)}const t=Date.now();window.dispatchEvent(new Event('offline'));await q;return{ms:Date.now()-t,text:${sheet}}`);
  assert.ok(r.ms < 1000); assert.match(r.text, /The connection dropped/);
});

test('a lost connection during a correction keeps the correction and the earlier numbers', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([whole(PLATE), 'offline', whole(FIXED)])}await aiMealFromBlob(${BLOB});snapName('Pininyahang manok');document.querySelector('[data-ai=name]').value='Pininyahang manok';await snapAgain();const err=${sheet};snapKeep();const back={name:document.querySelector('[data-ai=name]').value,kcal:document.querySelector('[data-ai=kcal]').value,again:!!$('#smagain')};await snapAgain();return{err,back,kcal:document.querySelector('[data-ai=kcal]').value,ask:__calls[2].body.contents[0].parts[1].text}`);
  assert.match(r.err, /No connection/); assert.deepEqual(r.back, { name: 'Pininyahang manok', kcal: '320', again: true }); assert.equal(r.kcal, '480'); assert.match(r.ask, /Pininyahang manok/);
});

const paint = js => `await new Promise(r=>{const c=document.createElement('canvas');c.width=600;c.height=800;const x=c.getContext('2d');${js};c.toBlob(r,'image/jpeg')})`;
for (const [name, js, text] of [
  ['too dark', `x.fillStyle='#050505';x.fillRect(0,0,600,800);x.fillStyle='#111';x.fillRect(100,100,300,300)`, /Too dark to see the food/],
  ['too blurry', `x.filter='blur(40px)';x.fillStyle='#a86';x.fillRect(0,0,600,800);x.fillStyle='#dcb';x.fillRect(150,200,300,300)`, /too blurry/],
]) test(`a photo that is ${name} is caught before anything is sent, and can still be used`, async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([whole(PLATE)])}await aiMealFromBlob(${paint(js)});const text=${sheet},n=__calls.length;await snapAnyway();return{text,n,after:${sheet}}`);
  assert.match(r.text, text); assert.match(r.text, /Take another photo/); assert.match(r.text, /Use this photo anyway/); assert.equal(r.n, 0); assert.match(r.after, /Looks like/);
});

for (const [photo, text] of [['blurry', /too blurry/], ['dark', /Too dark/], ['not_food', /recognise food/]]) test(`the AI says the photo is ${photo}: told plainly, with a way to retake it`, async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([whole({ ...PLATE, photo, items: [] })])}await aiMealFromBlob(${BLOB});return ${sheet}`);
  assert.match(r, text); assert.match(r, /Take another photo/); assert.match(r, /Search for the food instead/);
});

test('Anthropic key: streamed answer, pixel positions, room to finish, overloaded and declined answers explained', async () => {
  await p.open({ state: baseState({ apiKey: 'sk-ant-test' }), clock }); await ready();
  const px = { ...PLATE, items: [{ label: 'Chicken', sure: true, box: [30, 80, 150, 240], grams: 100 }] }, T = JSON.stringify(px), stop = r => 'data: ' + JSON.stringify({ type: 'message_delta', delta: { stop_reason: r } }) + '\n\n';
  const r = await p.eval(`${live([[cchunk(T.slice(0, 150)), 50, cchunk(T.slice(150)), stop('end_turn')], ['data: {"type":"error","error":{"type":"overloaded_error"}}\n\n'], [stop('refusal')]])}await aiMealFromBlob(${BLOB});const b=$('.sm-spot'),spot=['x','y','width','height'].map(k=>Math.round(b.getAttribute(k)));await aiMealFromBlob(${BLOB});const busy=${sheet};await aiMealFromBlob(${BLOB});return{spot,busy,no:${sheet},body:__calls[0].body}`);
  assert.deepEqual(r.spot, [30, 80, 120, 160]); assert.match(r.busy, /AI is busy/); assert.match(r.no, /would not read this photo/); assert.equal(r.body.stream, true); assert.ok(r.body.max_tokens >= 4000);
});

test('Google model without that speed setting: asked again without it', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([{ status: 400, json: { error: { message: 'Thinking level is not supported for this model.' } } }, whole(PLATE)])}await aiMealFromBlob(${BLOB});return{t:${sheet},b:__calls.map(c=>!!c.body.generationConfig.thinkingConfig)}`);
  assert.match(r.t, /Looks like/); assert.deepEqual(r.b, [true, false]);
});

test('odd labels and positions from the AI cannot break the screen', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const items = [{ label: '<img src=x onerror="window.__hacked=1">', box: [0, 0, 500, 500] }, { label: 'Rice', box: [900, 900, 100, 100] }, { label: 'Egg', box: 'left' }, { label: 'Soup', box: [-500, -500, 5000, 5000] }, null, { label: 7 }, { label: 'Fish', box: [1, null, 3, 4] }];
  const r = await p.eval(`${live([whole({ ...PLATE, items })])}await aiMealFromBlob(${BLOB});await new Promise(r=>setTimeout(r,150));return{h:!!window.__hacked,img:!!document.querySelector('#sheet img'),tags:document.querySelectorAll('.sm-tag').length,rows:document.querySelectorAll('.sm-row').length}`);
  assert.deepEqual(r, { h: false, img: false, tags: 2, rows: 5 }); assert.deepEqual(p.errors, []);
});

test('Cancel while waiting goes back to Add food and a late answer changes nothing', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([[300, ...whole(PLATE)]])}const q=aiMealFromBlob(${BLOB});${until(`$('.sm-photo')`)}snapCancel();await q;await new Promise(r=>setTimeout(r,700));return{card:!!$('#aimealcard'),food:!!$('#sheet.show #aimeal')}`);
  assert.deepEqual(r, { card: false, food: true });
});

test('while waiting: the picture stays, the message keeps changing and the seconds count up', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([[' ', 'hang']])}aiMealFromBlob(${BLOB});${until(`$('#smstep')`)}const seen=new Set(),secs=new Set();const end=Date.now()+6500;let photo=true;while(Date.now()<end){seen.add($('#smstep').textContent);secs.add($('#smsec').textContent);photo=photo&&(!!$('.sm-photo image')||seen.size<2);await new Promise(r=>setTimeout(r,100))}const dots=document.querySelectorAll('.sm-dots>i').length;closeSheet();return{seen:[...seen],secs:secs.size,photo,dots}`);
  assert.ok(r.seen.includes('Looking at your picture')); assert.ok(r.seen.includes('Finding each food')); assert.ok(r.seen.includes('Checking what is on the plate')); assert.ok(r.secs >= 5); assert.ok(r.photo); assert.equal(r.dots, 3); assert.deepEqual(p.errors, []);
});

test('tapping the dish name selects it so typing replaces it, and its first letter is not cut off', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready(); await p.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const at = await p.eval(`${live([whole(PLATE)])}await aiMealFromBlob(${BLOB});const i=document.querySelector('[data-ai=name]');i.scrollIntoView({block:'center'});const b=i.getBoundingClientRect();return{x:b.x+60,y:b.y+b.height/2}`);
  for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
  const r = await p.eval(`const i=document.querySelector('[data-ai=name]');return{sel:i.value.slice(i.selectionStart,i.selectionEnd),radius:getComputedStyle(i).borderTopLeftRadius}`);
  assert.deepEqual(r, { sel: 'Sinigang na manok', radius: '0px' });
});

for (const [name, ui, moves] of [['normal settings', {}, true], ['effects reduced in Settings', { reduceFx: true }, false]]) test(`the waiting dots and scan line, ${name}: ${moves ? 'really move, and are not reset by updates' : 'stay still'}`, async () => {
  await p.open({ state: baseState({ apiKey: KEY, ui }), clock, fx: true }); await ready();
  const r = await p.eval(`${live([[gchunk(J.slice(0, HALF)), 500, gchunk(J.slice(HALF, CUT)), 'hang']])}aiMealFromBlob(${BLOB});${until(`document.querySelectorAll('.sm-tag').length===2`)}const dots=new Set(),line=new Set();for(let i=0;i<12;i++){const d=document.querySelector('.sm-dots i'),l=$('.sm-scan');dots.add(getComputedStyle(d).transform+getComputedStyle(d).opacity);if(l)line.add(getComputedStyle(l).transform);await new Promise(r=>setTimeout(r,110))}const fx=document.body.dataset.fx;closeSheet();return{dots:dots.size,line:line.size,fx}`);
  assert.equal(r.fx, '0'); if (moves) { assert.ok(r.dots > 4, `dots ${r.dots}`); assert.ok(r.line > 8, `line ${r.line}`); } else assert.deepEqual([r.dots, r.line], [1, 0]);
});

test('a second correction still sends the first one, and a removed food stays removed', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const three = { ...PLATE, items: [...PLATE.items, { label: 'Kangkong', sure: true, box: [100, 500, 300, 900], grams: 30 }] };
  const r = await p.eval(`${live([whole(three), whole(three), whole(three)])}await aiMealFromBlob(${BLOB});snapEdit(2);snapGone();const i=document.querySelector('[data-ai=name]');i.value='Pininyahang manok';snapName(i.value);await snapAgain();const rows=${sheet};snapEdit(0);$('#smfix').value='Chicken breast';snapFix();await snapAgain();return{rows,ask:__calls[2].body.contents[0].parts[1].text,end:${sheet},name:document.querySelector('[data-ai=name]').value}`);
  assert.doesNotMatch(r.rows, /Kangkong/); assert.match(r.ask, /The dish is "Pininyahang manok"/); assert.match(r.ask, /There is no "Kangkong"/); assert.match(r.ask, /"Chicken thigh" is "Chicken breast"/);
  assert.match(r.end, /Looks like Pininyahang manok/); assert.equal(r.name, 'Pininyahang manok'); assert.doesNotMatch(r.end, /Kangkong/); assert.deepEqual(p.errors, []);
});

test('Cancel during a correction brings back every correction, and a typed but unsaved food is sent', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([whole(PLATE), [gchunk(J.slice(0, HALF)), 'hang'], whole(FIXED)])}await aiMealFromBlob(${BLOB});snapEdit(1);snapGone();const q=snapAgain();${until(`document.querySelectorAll('.sm-tag').length===1&&$('#smstep')&&__calls.length===2`)}await new Promise(r=>setTimeout(r,150));snapCancel();await q;const back=${sheet};snapName('Pininyahang manok');document.querySelector('[data-ai=name]').value='Pininyahang manok';snapEdit(0);$('#smfix').value='Chicken wing';await snapAgain();return{back,ask:__calls[2].body.contents[0].parts[1].text}`);
  assert.match(r.back, /Sinigang broth\s*Removed · Undo/); assert.match(r.back, /Get the new numbers/); assert.match(r.ask, /"Chicken thigh" is "Chicken wing"/); assert.match(r.ask, /There is no "Sinigang broth"/); assert.deepEqual(p.errors, []);
});

test('eight foods close together: labels never cover each other and long names fit the screen', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const items = Array.from({ length: 8 }, (_, i) => ({ label: i ? `Food number ${i}` : 'W'.repeat(40), sure: true, box: [400 + i * 5, 350 + i * 5, 600, 650], grams: 10 }));
  const r = await p.eval(`${live([whole({ ...PLATE, items })])}await aiMealFromBlob(${BLOB});const t=[...document.querySelectorAll('.sm-tag:not([hidden]) span')].map(e=>e.getBoundingClientRect());let over=0;t.forEach((a,i)=>t.slice(i+1).forEach(b=>{if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)over++}));return{over,n:t.length,wide:$('#sheet').scrollWidth-$('#sheet').clientWidth,rows:document.querySelectorAll('.sm-row').length}`);
  assert.equal(r.over, 0); assert.ok(r.n >= 6, `shown ${r.n}`); assert.equal(r.wide, 0); assert.equal(r.rows, 8);
});

test('Google stopping for safety or overloading mid-answer is explained correctly', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const safe = 'data: ' + JSON.stringify({ candidates: [{ finishReason: 'SAFETY' }] }) + '\n\n', over = [gchunk(J.slice(0, HALF)), 'data: {"error":{"code":503,"status":"UNAVAILABLE"}}\n\n'];
  const r = await p.eval(`${live([[safe], over])}await aiMealFromBlob(${BLOB});const a=${sheet};await aiMealFromBlob(${BLOB});return{a,b:${sheet}}`);
  assert.match(r.a, /would not read this photo/); assert.match(r.b, /AI is busy/);
});

test('food boxes are thin yellow rectangles with square corners, and each label sits on its box', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const r = await p.eval(`${live([whole(PLATE)])}await aiMealFromBlob(${BLOB});const e=document.querySelector('.sm-spot'),c=getComputedStyle(e),b=e.getBoundingClientRect(),t=document.querySelector('.sm-tag span').getBoundingClientRect();return{rx:e.getAttribute('rx'),stroke:c.stroke,width:c.strokeWidth,left:Math.abs(t.left-b.left)<4,on:Math.min(Math.abs(t.bottom-b.top),Math.abs(t.top-b.top))<4}`);
  assert.deepEqual(r, { rx: null, stroke: 'rgb(255, 214, 10)', width: '1.5px', left: true, on: true });
});

test('when two labels would collide, the second moves to another corner of its own box', async () => {
  await p.open({ state: baseState({ apiKey: KEY }), clock }); await ready();
  const items = [{ label: 'Chicken leg', sure: true, box: [260, 200, 700, 680], grams: 1 }, { label: 'Kangkong', sure: true, box: [200, 380, 440, 780], grams: 1 }];
  const r = await p.eval(`${live([whole({ ...PLATE, items })])}await aiMealFromBlob(${BLOB});const b=document.querySelectorAll('.sm-spot')[1].getBoundingClientRect(),t=document.querySelectorAll('.sm-tag span')[1].getBoundingClientRect();return{side:Math.min(Math.abs(t.left-b.left),Math.abs(t.right-b.right))<4,edge:Math.min(Math.abs(t.bottom-b.top),Math.abs(t.top-b.top),Math.abs(t.top-b.bottom),Math.abs(t.bottom-b.bottom))<4}`);
  assert.deepEqual(r, { side: true, edge: true });
});
