(function () {
  const AI = window.RWAI, KEYS = ['kcal', 'protein', 'carbs', 'fat', 'satFat', 'fiber', 'addedSugar', 'sodiumMg'];
  const str = (v, n = 80) => typeof v === 'string' ? v.trim().slice(0, n) : '';
  const MAX = 8;
  let M = null, job = 0;

  const boxRule = m => AI.isClaude() ? `"box" is [xmin,ymin,xmax,ymax] in pixels of this ${m.w}x${m.h} image` : '"box" is [ymin,xmin,ymax,xmax] normalized to 0-1000';
  const prompt = (m, fix) => `You are a nutrition assistant. Look at this photo of a meal (Filipino dishes are common) and estimate the portion shown. Reply ONLY with JSON, keys in this order: {"photo":"ok"|"blurry"|"dark"|"not_food","items":[{"label":"2 to 4 words, e.g. Chicken thigh, Sinigang broth, White rice","sure":true|false,"box":[4 numbers],"grams":number}],"name":"the dish or meal","portion":"e.g. 1 plate, about 350 g","kcal":number,"protein":number,"carbs":number,"fat":number,"satFat":number,"fiber":number,"addedSugar":number,"sodiumMg":number}. ${boxRule(m)}, tight around the visible food. List at most ${MAX} separate foods, biggest first, broth or sauce as its own item. Set "sure" to false when it could be something else. The totals are for everything in the photo: grams for macros, milligrams for sodium. Use "blurry" or "dark" only if the photo is too unclear to tell what the food is, and "not_food" if there is no food; then leave "items" empty.${fix ? ` The person who made or ate this meal corrected you, and they are right even if the photo looks like something else: ${fix} Work out the usual ingredients of the corrected food as cooked at home in the Philippines, then redo the labels, portion and all totals to match.` : ''}`;

  const partialItems = text => {
    const at = text.search(/"items"\s*:\s*\[/); if (at < 0) return [];
    const out = []; let depth = 0, from = -1, quoted = false;
    for (let i = text.indexOf('[', at) + 1; i < text.length; i++) { const c = text[i];
      if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue; }
      if (c === '"') quoted = true;
      else if (c === '{') { if (!depth++) from = i; }
      else if (c === '}') { if (!--depth) { try { out.push(JSON.parse(text.slice(from, i + 1))); } catch (e) { return out; } } }
      else if (c === ']' && !depth) break; }
    return out;
  };
  const cleanBox = (b, m) => {
    if (!Array.isArray(b) || b.length !== 4 || !b.every(v => typeof v === 'number' && Number.isFinite(v))) return null;
    const q = AI.isClaude() ? [b[0] / m.w, b[1] / m.h, b[2] / m.w, b[3] / m.h] : [b[1] / 1000, b[0] / 1000, b[3] / 1000, b[2] / 1000];
    const [x1, y1, x2, y2] = q.map(v => Math.min(1, Math.max(0, v)));
    return x2 - x1 > .02 && y2 - y1 > .02 ? { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } : null;
  };
  const cleanItems = (list, m) => (Array.isArray(list) ? list : []).filter(x => x && str(x.label)).slice(0, MAX).map(x => ({ label: str(x.label, 40), was: str(x.label, 40), sure: x.sure !== false, box: cleanBox(x.box, m), grams: AI.amount(x.grams), gone: false }));

  const lightAndFocus = c => {
    const s = Math.min(1, 512 / Math.max(c.width, c.height)), w = Math.max(3, Math.round(c.width * s)), h = Math.max(3, Math.round(c.height * s));
    const t = document.createElement('canvas'); t.width = w; t.height = h; const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h), hist = new Uint32Array(256);
    for (let i = 0; i < g.length; i++) { g[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]; hist[g[i] | 0]++; }
    let bright = 255, seen = 0; while (bright > 0 && (seen += hist[bright]) < g.length * .03) bright--;
    let sum = 0, sq = 0, n = 0;
    for (let y = 1; y < h - 1; y++) for (let k = 1; k < w - 1; k++) { const i = y * w + k, v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; sum += v; sq += v * v; n++; }
    return { bright, edge: n ? sq / n - (sum / n) ** 2 : 0 };
  };
  const photoProblem = c => { const { bright, edge } = lightAndFocus(c); return bright < 45 ? 'dark' : edge < 2.5 ? 'blurry' : null; };

  const PROBLEM = {
    dark: ['Too dark to see the food', 'Turn on a light or move closer to one, then take the photo again.', 'photo'],
    blurry: ['The photo is too blurry', 'Hold the phone still, tap the food to focus, then take the photo again.', 'photo'],
    not_food: ['Couldn’t recognise food in this photo', 'Get the whole plate in the picture, or add the food by name.', 'photo'],
    photo: ['That picture could not be opened', 'Take a new photo, or choose another one.', 'photo'],
    refused: ['The AI would not read this photo', 'Try another photo with only the food in it.', 'photo'],
    offline: ['No connection', 'Check your Wi-Fi or mobile data. Your photo is still here.', 'again'],
    drop: ['The connection dropped', 'It was lost before the AI finished. Your photo is still here.', 'again'],
    slow: ['This is taking too long', 'Your internet may be slow, or the AI is busy. Your photo is still here.', 'again'],
    busy: ['The AI is busy right now', 'Try again in a minute. Your photo is still here.', 'again'],
    limit: ['You reached Google’s free limit for now', 'Try again later, or add the food by name.', 'again'],
    reply: ['The AI’s answer could not be read', 'This happens sometimes. Try again.', 'again'],
    key: ['Your API key was not accepted', 'Add your key again to use photo logging.', 'key'],
  };
  const problemOf = e => PROBLEM[e.kind] || ['Something went wrong', str(e.message, 200) || 'Try again.', 'again'];

  const calm = () => !!S.ui?.reduceFx || !!window.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
  const move = () => { if (calm() || M?.phase !== 'look') return; const at = Date.now() - M.began, box = $('#sheet .sm-photo'), line = $('#sheet .sm-scan');
    if (line && box) line.animate([{ transform: 'none' }, { transform: `translateY(${box.clientHeight - 2}px)` }], { duration: 2200, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }).currentTime = at;
    document.querySelectorAll('#sheet .sm-dots i').forEach((d, n) => { d.animate([{ transform: 'none', opacity: .4 }, { transform: 'translateY(-7px)', opacity: 1, offset: .3 }, { transform: 'none', opacity: .4, offset: .6 }, { transform: 'none', opacity: .4 }], { duration: 1200, iterations: Infinity }).currentTime = at + 1200 - n * 160; }); };
  const said = i => i.sure ? i.label : `Maybe ${i.label.toLowerCase()}`;
  const photo = () => {
    const m = M, live = m.items.filter(i => !i.gone && i.box), W = m.w, H = m.h;
    const spot = i => { const b = i.box; return `x="${b.x * W}" y="${b.y * H}" width="${b.w * W}" height="${b.h * H}"`; };
    const focus = live.includes(m.items[m.edit]) ? [m.items[m.edit]] : live;
    return `<div class="sm-photo${m.phase === 'look' ? ' looking' : ''}" style="aspect-ratio:${W}/${H};width:min(100%,calc(44vh * ${W / H}))">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Your meal photo"><defs><mask id="smmask"><rect width="${W}" height="${H}" fill="#fff"/>${focus.map(i => `<rect ${spot(i)} fill="#000"/>`).join('')}</mask></defs>
      <image href="${m.url}" width="${W}" height="${H}"/>${focus.length ? `<rect width="${W}" height="${H}" class="sm-dim" mask="url(#smmask)"/>` : ''}${focus.map(i => `<rect ${spot(i)} class="sm-edge"/><rect ${spot(i)} class="sm-spot"/>`).join('')}</svg>
      ${m.phase === 'look' ? calm() ? '' : '<i class="sm-scan"></i>' : ''}
      ${m.items.map((i, n) => i.gone || !i.box ? '' : `<button class="sm-tag${m.edit === n ? ' on' : ''}" data-w="${i.box.w}" data-h="${i.box.h}" style="left:${i.box.x * 100}%;top:${i.box.y * 100}%" ${m.phase === 'card' ? `onclick="snapEdit(${n})" aria-label="${esc(said(i))}, tap to correct"` : 'tabindex="-1"'}><span>${esc(said(i))}</span></button>`).join('')}</div>`;
  };
  const place = () => {
    const box = $('#sheet .sm-photo'); if (!box) return; const B = box.getBoundingClientRect(), done = [];
    if (!B.width) return;
    box.querySelectorAll('.sm-tag').forEach(t => { const w = t.offsetWidth, h = t.offsetHeight - 10, W = box.clientWidth, H = box.clientHeight, L = parseFloat(t.style.left) / 100 * W, T = parseFloat(t.style.top) / 100 * H, R = L + t.dataset.w * W, D = T + t.dataset.h * H;
      const fit = (u, v) => [Math.min(W - w / 2 - 2, Math.max(w / 2 + 2, u)), Math.min(H - h / 2 - 2, Math.max(h / 2 + 2, v))], up = T < h + 2 ? T + h / 2 : T - h / 2, down = D > H - h - 2 ? D - h / 2 : D + h / 2;
      let [x, y] = fit(L + w / 2 - 1, up); const corners = [[x, y], fit(R - w / 2 + 1, up), fit(L + w / 2 - 1, down), fit(R - w / 2 + 1, down)];
      const hit = (u, v) => done.some(d => Math.abs(d.x - u) < (d.w + w) / 2 + 3 && Math.abs(d.y - v) < h + 5);
      const spots = []; for (let v = h / 2 + 3; v <= box.clientHeight - h / 2 - 3; v += 6) for (let u = w / 2 + 4; u <= box.clientWidth - w / 2 - 4; u += 10) spots.push([u, v]);
      const free = corners.find(q => !hit(q[0], q[1])) || spots.filter(q => !hit(q[0], q[1])).sort((a, b) => Math.hypot(a[0] - x, (a[1] - y) * 1.2) - Math.hypot(b[0] - x, (b[1] - y) * 1.2))[0];
      if (!free) { t.hidden = true; return; } [x, y] = free;
      t.style.left = x + 'px'; t.style.top = y + 'px'; done.push({ x, y, w }); });
  };

  const fixes = () => {
    const out = []; if (M.name && M.name.toLowerCase() !== M.aiName.toLowerCase()) out.push(`The dish is ${JSON.stringify(M.name)}, not ${JSON.stringify(M.aiName)}.`);
    M.items.forEach(i => { if (i.gone) out.push(`There is no ${JSON.stringify(i.was)}.`); else if (i.label !== i.was) out.push(`What you called ${JSON.stringify(i.was)} is ${JSON.stringify(i.label)}.`); });
    return out;
  };
  const field = (k, l, u) => `<label class="affield"><span>${l}</span><span class="in"><input type="number" inputmode="decimal" data-ai="${k}" value="${esc(String(M.v[k] ?? ''))}">${u ? `<em>${u}</em>` : ''}</span></label>`;
  const renew = () => fixes().length ? '<button class="btn" id="smagain" onclick="snapAgain()">Get the new numbers</button>' : '';
  const logButton = () => fixes().length ? '<button class="btn sec2" onclick="aiMealLog()">Log with the old numbers</button>' : '<button class="btn" onclick="aiMealLog()">Log it</button>';
  const editor = () => { const i = M.items[M.edit]; if (!i) return '';
    return `<form class="sm-edit" onsubmit="snapFix();return false"><label class="affield full"><span>What is this really?</span><span class="in"><input id="smfix" maxlength="40" autocomplete="off" value="${esc(i.label)}" placeholder="e.g. Pineapple coconut sauce"></span></label>
    <div class="sm-two"><button type="submit" class="btn">Save</button><button type="button" class="btn sec2" onclick="snapGone()">Not in my meal</button></div></form>`; };
  const list = () => M.items.length ? `<div class="sm-list">${M.items.map((i, n) => i.gone ? `<button class="sm-row gone" onclick="snapBack(${n})"><b>${esc(i.label)}</b><span>Removed · Undo</span></button>` : `<button class="sm-row" onclick="snapEdit(${n})"><b>${esc(said(i))}</b><span>${i.label !== i.was ? 'Corrected' : i.grams ? `about ${Math.round(i.grams)} g` : 'Correct'}</span></button>`).join('')}</div>` : '';

  const STEP_MS = 2500;
  const steps = m => m.fixing ? [`Looking up ${m.fixing}`, 'Checking the usual ingredients', 'Working out the new calories', 'Adding up protein, carbs and fat']
    : m.items.length ? ['Working out the calories', 'Checking the portion size', 'Adding up protein, carbs and fat']
    : m.sent ? ['Looking at your picture', 'Finding each food', 'Checking what is on the plate'] : ['Sending your picture'];
  const stepNow = m => { const l = steps(m), key = l[0]; if (m.stepKey !== key) { m.stepKey = key; m.stepAt = Date.now(); } return l[Math.floor((Date.now() - m.stepAt) / STEP_MS) % l.length]; };
  const secs = m => `${Math.max(0, Math.floor((Date.now() - m.began) / 1000))} s`;
  const tick = () => { const a = $('#smstep'), b = $('#smsec'); if (!a || !b || M?.phase !== 'look') return; const t = stepNow(M); if (a.textContent !== t) a.textContent = t; b.textContent = secs(M); };
  const body = () => { const m = M;
    if (m.phase === 'look') { const names = m.items.filter(i => !i.gone).map(i => i.label.toLowerCase());
      return `<div class="sm-status"><div><b><span id="smstep" role="status" aria-live="polite">${esc(stepNow(m))}</span><i class="sm-dots" aria-hidden="true"><i></i><i></i><i></i></i></b><small>${esc(m.late ? 'Still working. The AI can be slow at busy times.' : names.length && !m.fixing ? `Found ${names.join(', ')}` : `Using your ${AI.who()} key`)}</small></div><span id="smsec" class="num" aria-hidden="true">${secs(m)}</span></div>
      <button class="btn sec2" onclick="snapCancel()">Cancel</button>`; }
    if (m.phase === 'problem') { const [t, d, act] = m.problem;
      const again = '<button class="btn" onclick="snapRetry()">Try again</button>', shot = (c = '') => `<button class="btn ${c}" onclick="aiPick('meal')">Take another photo</button>`, key = '<button class="btn" onclick="aiKeySheet()">Add API key</button>';
      return `<div class="sm-problem" role="alert"><b>${esc(t)}</b><p>${esc(d)}</p></div>
      ${act === 'photo' ? shot() + (m.local ? '<button class="btn sec2" onclick="snapAnyway()">Use this photo anyway</button>' : '') : act === 'key' ? key : again + shot('sec2')}
      ${m.v ? '<button class="btn sec2" onclick="snapKeep()">Back to my numbers</button>' : `<button class="btn sec2" onclick="closeSheet();foodSheet()">Search for the food instead</button>`}`; }
    return `<p class="t-caption sm-hint">${esc(m.portion ? m.portion + ' · ' : '')}AI estimate — check the numbers and adjust before logging.</p>
    <label class="affield full"><span>Dish. Not right? Type what it is</span><span class="in"><input data-ai="name" maxlength="80" autocomplete="off" value="${esc(m.name)}" onfocus="this.dataset.fresh=1" onclick="if(this.dataset.fresh){this.dataset.fresh='';this.select()}" oninput="snapName(this.value)"></span></label>
    <div id="smnew">${renew()}</div>
    ${m.items.length ? '<p class="t-caption sm-hint">Tap a food on the photo or below to correct it.</p>' : ''}${m.edit >= 0 ? editor() : list()}
    <div class="afgrid">${field('kcal', 'Calories', 'kcal')}${field('protein', 'Protein', 'g')}${field('carbs', 'Carbs', 'g')}${field('fat', 'Fat', 'g')}${field('satFat', 'Saturated fat', 'g')}${field('fiber', 'Fibre', 'g')}${field('addedSugar', 'Added sugar', 'g')}${field('sodiumMg', 'Sodium', 'mg')}</div>
    <div id="smact">${logButton()}</div><button class="btn sec2" onclick="closeSheet();foodSheet()">Cancel</button>`; };
  const title = () => M.phase === 'card' ? `Looks like ${esc(M.name || M.aiName)}` : M.phase === 'problem' ? 'Snap a meal' : M.fixing ? 'Checking again' : 'Looking at your meal';
  const draw = () => { const sh = $('#sheet'), top = sh.scrollTop, html = `<div id="snap" class="${M.phase === 'look' ? 'ai-busy-snap' : ''}"><h3 class="t-title" id="smtitle">${title()}</h3>${M.url ? photo() : ''}<div id="${M.phase === 'card' ? 'aimealcard' : 'smbody'}" class="sm-body">${body()}</div></div>`;
    if (sh.classList.contains('show') && $('#snap')) $('#snap').outerHTML = html; else { sh.classList.remove('af'); openSheet(html); }
    sh.scrollTop = M.phase === 'card' ? top : 0; place(); move(); };
  const keepTyped = () => { if (!M?.v || !$('#aimealcard')) return; document.querySelectorAll('#aimealcard [data-ai]').forEach(i => { if (i.dataset.ai === 'name') M.name = i.value.trim(); else M.v[i.dataset.ai] = AI.num(i.value); }); };
  const showing = id => id === job && !!document.querySelector('#sheet.show #snap');

  async function look() {
    const m = M, id = ++job; m.ctl?.abort(); m.ctl = new AbortController(); Object.assign(m, { phase: 'look', sent: false, late: false, edit: -1, began: Date.now(), stepKey: '' });
    const now = m.v ? fixes() : [], old = m.old = m.items, renamed = !!m.v && !!m.name && m.name.toLowerCase() !== m.aiName.toLowerCase(), dish = renamed ? now.shift() : m.dish;
    const kept = [...m.kept, ...now], gone = [...m.gone, ...(m.v ? old.filter(i => i.gone).map(i => i.was.toLowerCase()) : [])]; if (!m.v) m.items = [];
    draw();
    const timer = setInterval(() => { if (showing(id)) tick(); }, 500);
    const late = setTimeout(() => { if (showing(id)) { m.late = true; draw(); } }, 8000);
    try {
      if (navigator.onLine === false) throw AI.oops('offline', 'No connection');
      let count = 0;
      const d = await AI.ask(m.b64, prompt(m, [dish, ...kept].filter(Boolean).join(' ')), { signal: m.ctl.signal, onOpen: () => { if (showing(id) && !m.sent) { m.sent = true; draw(); } },
        onRetry: () => { count = 0; if (showing(id) && !m.v) { m.items = []; draw(); } },
        onText: t => { if (!showing(id)) return; const got = cleanItems(partialItems(t), m); if (got.length > count) { count = got.length; m.items = got; draw(); } } });
      if (!showing(id)) return;
      if (['blurry', 'dark', 'not_food'].includes(d.photo)) throw AI.oops(d.photo, d.photo);
      const name = str(d.name);
      if (d.recognized === false || !name || AI.amount(d.kcal) == null) throw AI.oops('not_food', 'not food');
      m.dish = dish; m.kept = kept; m.gone = gone;
      m.name = m.aiName = dish ? m.name || m.aiName : name; m.portion = str(d.portion); m.items = cleanItems(d.items, m).filter(i => !gone.includes(i.was.toLowerCase()));
      m.v = {}; for (const k of KEYS) m.v[k] = AI.amount(d[k]);
      m.phase = 'card'; m.fixing = ''; $('#sheet').scrollTop = 0; draw(); if (typeof haptic === 'function') haptic();
    } catch (e) {
      if (m.v) m.items = old;
      if (e.kind === 'cancel' || !showing(id)) return;
      const nope = m.v && ['blurry', 'dark', 'not_food'].includes(e.kind);
      m.phase = 'problem'; m.local = false; m.problem = nope ? ['No new numbers this time', 'The AI could not match your correction to the photo. Try again, or change the numbers yourself.', 'again'] : problemOf(e); draw();
    } finally { clearTimeout(late); clearInterval(timer); }
  }

  window.aiMealFromBlob = async blob => {
    const id = ++job; M?.ctl?.abort(); const m = M = { phase: 'look', began: Date.now(), items: [], edit: -1, name: '', aiName: '', portion: '', v: null, fixing: '', dish: '', kept: [], gone: [] };
    draw();
    try { const c = await AI.shrink(blob, 1024); if (!showing(id)) return;
      Object.assign(m, { w: c.width, h: c.height, url: c.toDataURL('image/jpeg', .8) }); m.b64 = m.url.split(',')[1];
      const bad = photoProblem(c); if (bad) { m.phase = 'problem'; m.local = true; m.problem = PROBLEM[bad]; return draw(); }
    } catch (e) { if (!showing(id)) return; m.phase = 'problem'; m.problem = problemOf(e); return draw(); }
    await look();
  };
  const saveEdit = () => { const i = M.items[M.edit], v = $('#smfix')?.value.trim(); if (!i || !v) return !i; if (v !== i.label) { i.label = v; i.sure = true; } return true; };
  window.snapAnyway = window.snapRetry = () => look();
  window.snapAgain = () => { keepTyped(); saveEdit(); if (!fixes().length) return; M.fixing = M.name && M.name.toLowerCase() !== M.aiName.toLowerCase() ? M.name : 'your corrections'; return look(); };
  window.snapKeep = () => { M.phase = 'card'; M.fixing = ''; draw(); };
  window.snapCancel = () => { M.ctl?.abort(); job++; if (M.v) { M.items = M.old; return snapKeep(); } closeSheet(); setTimeout(() => foodSheet(), 350); };
  window.snapName = v => { M.name = v.trim(); $('#smnew').innerHTML = renew(); $('#smact').innerHTML = logButton(); };
  window.snapEdit = n => { if (M.edit === n && Date.now() - M.tapped < 500) return; M.tapped = Date.now(); keepTyped(); M.edit = M.edit === n ? -1 : n; draw(); const f = $('#smfix'); if (f) { f.focus({ preventScroll: true }); f.select(); f.closest('form').scrollIntoView({ block: 'nearest' }); } };
  window.snapFix = () => { keepTyped(); if (!saveEdit()) return toast('Type what it is first'); M.edit = -1; draw(); const b = $('#smagain'); if (b) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); } };
  window.snapGone = () => { keepTyped(); M.items[M.edit].gone = true; M.edit = -1; draw(); };
  window.snapBack = n => { keepTyped(); M.items[n].gone = false; draw(); };
  window.aiMealLog = () => { keepTyped(); const v = M.v;
    if (!M.name || !(v.kcal >= 0) || v.kcal == null) return toast('Enter a name and the calories');
    const item = { name: M.name, totals: { kcal: v.kcal, p: v.protein || 0, c: v.carbs || 0, f: v.fat || 0, fib: v.fiber || 0 }, mult: 1,
      meta: { kind: 'ai', ...(v.satFat != null ? { sat: v.satFat } : {}), ...(v.sodiumMg != null ? { na: v.sodiumMg } : {}), ...(v.addedSugar != null ? { addedSugar: v.addedSugar } : {}) } };
    closeSheet(); window.__afLog([item]); };
  const _close = closeSheet; window.closeSheet = function () { if (M?.phase === 'look' && $('#snap')) { M.ctl?.abort(); job++; } return _close.apply(this, arguments); };
  window.addEventListener('resize', () => { if (M && document.querySelector('#sheet.show .sm-photo')) { keepTyped(); if (M.edit < 0 && document.activeElement?.tagName !== 'INPUT') draw(); } });

  document.head.insertAdjacentHTML('beforeend', `<style>
  .sm-photo{position:relative;margin:var(--s1) auto;border-radius:18px;overflow:hidden;background:var(--fill)}.sm-photo svg{display:block;width:100%;height:100%}
  .sm-dim{fill:#000;opacity:.38}.sm-edge,.sm-spot{fill:none;vector-effect:non-scaling-stroke}.sm-edge{stroke:#000;stroke-opacity:.55;stroke-width:3.5}.sm-spot{stroke:#ffd60a;stroke-width:1.5}
  .sm-tag[hidden]{display:none}.sm-tag{position:absolute;transform:translate(-50%,-50%);padding:5px 0;border:0;background:none;max-width:70%;cursor:pointer}
  .sm-tag span{display:block;padding:3px 7px;border-radius:2px;background:#ffd60a;color:#15151f;font-size:12px;line-height:18px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sm-tag.on span{background:#15151f;color:#ffd60a}.sm-tag:focus-visible span{outline:3px solid var(--accent);outline-offset:2px}
  .sm-scan{position:absolute;left:0;right:0;top:0;height:2px;background:#ffd60a;opacity:.9}
  .sm-body{display:grid;gap:var(--s1)}#snap .affield .in input{border-radius:0}#smtitle,.sm-row b,.sm-status b{overflow-wrap:anywhere;min-width:0}.sm-body{grid-template-columns:minmax(0,1fr)}.sm-body>.afgrid,.sm-body>.affield{margin-top:0}#smact{display:grid;gap:var(--s1);margin-top:var(--s1)}.sm-hint{margin:0}#smnew:empty{display:none}
  .sm-status{display:flex;align-items:center;gap:14px;padding:var(--s1) 0;min-height:64px}.sm-status>div{flex:1;min-width:0}.sm-status b{font-size:17px}#smsec{color:var(--ink-2);font-size:14px;font-weight:600;flex:none}
  .sm-dots{display:inline-flex;gap:4px;margin-left:7px}.sm-dots i{width:6px;height:6px;border-radius:50%;background:var(--accent);opacity:.5}
  .sm-status b,.sm-status small{display:block}.sm-status small{color:var(--ink-2);font-size:13px;margin-top:2px}
  .sm-problem{padding:14px;border-radius:14px;background:var(--fill);margin-bottom:4px}.sm-problem b{font-size:17px}.sm-problem p{margin:4px 0 0;color:var(--ink-2);font-size:15px;line-height:1.45}
  .sm-list{border-top:1px solid var(--line)}.sm-row{display:flex;width:100%;justify-content:space-between;align-items:center;gap:12px;min-height:46px;padding:8px 2px;border:0;border-bottom:1px solid var(--line);background:none;color:var(--ink);text-align:left;font-size:15px;cursor:pointer}.sm-row span{color:var(--ink-2);font-size:13px;flex:none}.sm-row.gone b{text-decoration:line-through;color:var(--ink-2)}
  .sm-edit{padding:12px;border-radius:14px;background:var(--fill)}.sm-edit .affield{margin-top:0}.sm-two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
  </style>`);
})();
