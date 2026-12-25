// RepWise AI food logging (needs the user's own Anthropic API key; nothing here works or is clickable without it):
//  - "Scan barcode / label": a photo of a barcode or nutrition label → 1) a product you scanned before (offline, free)
//    2) the phone's own barcode reader where available 3) Open Food Facts (free) 4) Claude reads the barcode / label.
//    The result opens the custom-ingredient form pre-filled for review and is saved with its barcode, so the next scan
//    of that product is instant and offline.
// Without a key both buttons are greyed out with an explanation and a way to add a key.
(function () {
  const MODEL = 'claude-sonnet-5-5';
  const GOOGLE = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
  const isClaude = k => /^sk-ant-/.test(k || '');
  const who = () => isClaude(S.apiKey) ? 'Anthropic' : 'Google Gemini';
  const hasKey = () => !!S.apiKey;
  const num = v => (v == null || v === '' || Number.isNaN(+v)) ? null : +v;

  // ---------- key sheet (replaces the old prompt) ----------
  window.aiKeySheet = () => { $('#sheet').classList.remove('af');
    openSheet(`<div id="aikey"><h3 class="t-title">AI food logging</h3>
    <p class="t-body" style="margin:var(--s1) 0">Snap a meal or scan a barcode / nutrition label and an AI model fills in the food for you, using <b>your own key</b>.</p>
    <div class="ai-how"><b>Free: Google Gemini</b><ol><li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> and sign in with Google.</li><li>Tap Create API key and copy it.</li><li>Paste it below.</li></ol><small>Free has a daily limit. Google may use photos sent on the free plan to improve its products, so photograph only the food.</small></div>
    <p class="t-caption" style="margin:var(--s1) 0">Paid: an Anthropic key (console.anthropic.com) also works, about a cent per photo.</p>
    <label class="affield full"><span>Your API key</span><span class="in"><input id="aikeyin" type="password" autocomplete="off" placeholder="Paste your key" value="${esc(S.apiKey || '')}"></span></label>
    <p class="t-caption" style="margin-top:var(--s1)">The key is saved on this phone and is never in RepWise backups. Photos go straight from this phone to the AI company.</p>
    <button class="btn" style="margin-top:var(--s2)" onclick="aiKeySave()">Save key</button>
    ${S.apiKey ? '<button class="btn sec2" style="margin-top:var(--s1)" onclick="aiKeySave(true)">Remove key</button>' : ''}
    <button class="btn sec2" style="margin-top:var(--s1)" onclick="closeSheet()">Cancel</button></div>`); };
  window.aiKeySave = remove => { const v = remove ? '' : ($('#aikeyin')?.value || '').trim();
    if (!remove && !v) return toast('Paste your API key first');
    if (!remove && (!/^[\x21-\x7e]+$/.test(v) || v.includes('...') || v.length < 20)) return toast('That doesn’t look like a full key. Copy the whole thing');
    S.apiKey = v || null; save(); closeSheet(); render(); toast(v ? `AI food logging is on (${who()})` : 'API key removed'); };

  // ---------- buttons in Add food ----------
  const CAM = 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z';
  const BAR = 'M3 5v14M7 5v14M10 5v14M14 5v14M17 5v14M21 5v14M3 5h2M19 5h2M3 19h2M19 19h2';
  const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  window.aiFoodBar = () => { const on = hasKey();
    const b = (id, icon, t, sub, fn) => `<button class="ai-btn${on ? '' : ' off'}" id="${id}" ${on ? `onclick="${fn}"` : `aria-disabled="true" onclick="aiNeedKey()"`}>${svg(icon)}<span><b>${t}</b><small>${sub}</small></span></button>`;
    return `<div class="ai-bar">${b('aimeal', CAM, 'Snap a meal', 'AI estimates it', "aiPick('meal')")}${b('aiscan', BAR, 'Scan barcode', 'or nutrition label', "aiPick('scan')")}</div>
    ${on ? '' : '<p class="ai-need">You need an AI model for this. A free Google Gemini key turns on photo and barcode logging. <button class="aflink" onclick="aiKeySheet()">Add free key</button></p>'}`; };
  window.aiNeedKey = () => { $('#sheet').classList.remove('af');
    openSheet(`<h3 class="t-title">You need an AI model for this</h3><p class="t-body" style="margin:var(--s1) 0">Photo and barcode logging use an AI model to read your food. You can get a free key from Google in about a minute.</p>
    <button class="btn" style="margin-top:var(--s2)" onclick="aiKeySheet()">Add API key</button><button class="btn sec2" style="margin-top:var(--s1)" onclick="closeSheet();foodSheet()">Back to Add food</button>`); };
  // Camera through a file input (Capacitor shows camera / gallery on Android and iPhone).
  window.aiPick = kind => { if (!hasKey()) return aiNeedKey(); const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); inp.style.display = 'none';
    inp.onchange = () => { const f = inp.files && inp.files[0]; inp.remove(); if (f) (kind === 'meal' ? aiMealFromBlob : aiScanFromBlob)(f); };
    document.body.appendChild(inp); inp.click(); };

  // ---------- helpers ----------
  const oops = (kind, msg) => Object.assign(new Error(msg), { kind });
  const toB64 = (blob, max = 1280, q = .85) => shrink(blob, max).then(c => c.toDataURL('image/jpeg', q).split(',')[1]);
  const shrink = (blob, max) => new Promise((res, rej) => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'), s = Math.min(1, max / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); res(c); };
    img.onerror = () => { URL.revokeObjectURL(img.src); rej(oops('photo', 'That image could not be read')); }; img.src = URL.createObjectURL(blob); });
  const unreadable = () => oops('reply', 'The AI reply could not be read. Try again');
  const readJson = t => { const m = String(t).match(/\{[\s\S]*\}/); if (!m) throw unreadable(); try { return JSON.parse(m[0]); } catch (e) { throw unreadable(); } };
  const badKey = used => { if (S.apiKey === used) { S.apiKey = null; save(); } throw oops('key', 'Your API key was not accepted — add it again in Settings'); };
  const QUIET_MS = () => window.__aiQuietMs || 30000;
  const dropped = () => oops('drop', 'The connection dropped before the AI finished. Check your internet and try again');
  async function stream(url, headers, body, { onText, onOpen, signal } = {}) {
    const ctl = new AbortController(); let why = null, timer = null, began = false;
    const stop = reason => { why = why || reason; ctl.abort(); };
    const beat = () => { clearTimeout(timer); timer = setTimeout(() => stop('slow'), QUIET_MS()); };
    const cancel = () => stop('cancel'), lost = () => stop('offline');
    signal?.addEventListener('abort', cancel); window.addEventListener('offline', lost);
    const halted = new Promise((_, rej) => ctl.signal.addEventListener('abort', () => rej(new Error('stopped')), { once: true })); halted.catch(() => {});
    try {
      if (signal?.aborted) stop('cancel');
      beat();
      const res = await Promise.race([fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctl.signal }), halted]);
      began = true;
      if (!res.ok) return { res, error: await Promise.race([res.json().catch(() => ({})), halted]) };
      onOpen?.(); beat();
      const reader = res.body.getReader(), dec = new TextDecoder(); let raw = '', rest = '', text = '', done = false, sse = false;
      const take = j => { for (const x of Array.isArray(j) ? j : [j]) {
        if (x.type === 'error') throw oops('busy', 'The AI is busy right now. Try again in a minute');
        if (x.promptFeedback?.blockReason || x.delta?.stop_reason === 'refusal' || x.stop_reason === 'refusal') throw oops('refused', 'The AI would not read that photo. Try another one');
        if (x.error) throw x.error.code === 429 ? oops('limit', 'You reached Google’s free limit for now. Try again later, or add the food yourself') : oops('busy', 'The AI is busy right now. Try again in a minute');
        const c = x.candidates?.[0];
        if (['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT', 'RECITATION'].includes(c?.finishReason)) throw oops('refused', 'The AI would not read that photo. Try another one');
        text += (c?.content?.parts || []).filter(y => !y.thought).map(y => y.text || '').join('') + (x.delta?.text || '') + (Array.isArray(x.content) ? x.content.map(y => y.text || '').join('') : '');
        if (c?.finishReason || x.delta?.stop_reason || x.type === 'message_stop') done = true; } };
      const line = l => { if (!l.startsWith('data:')) return; sse = true; const d = l.slice(5).trim(); if (!d || d === '[DONE]') return; let j; try { j = JSON.parse(d); } catch (e) { return; } take(j); };
      for (;;) {
        const { value, done: end } = await Promise.race([reader.read(), halted]); if (end) break; beat();
        const s = dec.decode(value, { stream: true }); raw += s; rest += s;
        const lines = rest.split(/\r?\n/); rest = lines.pop(); const before = text; lines.forEach(line); if (text !== before) onText?.(text);
      }
      if (rest) line(rest);
      if (!sse) { let j; try { j = JSON.parse(raw); } catch (e) { throw dropped(); } take(j); done = true; }
      try { return { res, data: readJson(text) }; } catch (e) { throw done ? e : dropped(); }
    } catch (e) {
      if (e.kind) throw e;
      if (why === 'cancel') throw oops('cancel', 'Cancelled');
      if (why === 'slow') throw oops('slow', 'The AI took too long to answer. Your internet may be slow, or the AI is busy');
      throw began ? dropped() : oops('offline', 'No connection. Check your internet and try again');
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); window.removeEventListener('offline', lost); }
  }
  async function askGoogle(b64, prompt, opt) {
    const key = S.apiKey; let last = 0, slow = null;
    for (const model of GOOGLE) for (const thinking of [true, false]) {
      let r; try { r = await stream(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, { 'x-goog-api-key': key },
        { contents: [{ role: 'user', parts: [{ inline_data: { mime_type: 'image/jpeg', data: b64 } }, { text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 8192, ...(thinking ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}) } }, opt); }
      catch (e) { if (!['slow', 'busy'].includes(e.kind)) throw e; slow = e; opt?.onRetry?.(); break; }
      if (r.data) return r.data;
      const j = r.error, reason = (j.error?.details || []).map(d => d.reason).join(), msg = j.error?.message || '';
      if (r.res.status === 401 || /API_KEY_INVALID/.test(reason) || /api key not valid/i.test(msg)) badKey(key);
      last = r.res.status; slow = null;
      if (last === 400 && thinking && /thinking/i.test(msg)) continue;
      if (![404, 429, 500, 503].includes(last)) throw oops('failed', msg || `AI request failed (${last})`);
      break;
    }
    if (slow) throw slow;
    throw last === 429 ? oops('limit', 'You reached Google’s free limit for now. Try again later, or add the food yourself') : oops('busy', 'Google’s AI is busy right now. Try again in a minute');
  }
  const askAI = (b64, prompt, opt) => isClaude(S.apiKey) ? askClaude(b64, prompt, opt) : askGoogle(b64, prompt, opt);
  async function askClaude(b64, prompt, opt) {
    const key = S.apiKey;
    const r = await stream('https://api.anthropic.com/v1/messages', { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      { model: MODEL, max_tokens: 8192, stream: true, output_config: { effort: 'low' }, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } }, { type: 'text', text: prompt }] }] }, opt);
    if (r.data) return r.data;
    const st = r.res.status; if (st === 401) badKey(key);
    if (st === 429 || st === 529) throw oops('busy', 'The AI is busy right now. Try again in a minute');
    throw oops('failed', r.error.error?.message || `AI request failed (${st})`);
  }
  const busy = msg => { $('#sheet').classList.remove('af'); openSheet(`<div class="ai-busy"><div class="loader"></div><b>${msg}</b><small>Using your ${who()} key</small></div>`); };
  let JOB = 0;
  const open = id => id === JOB && !!document.querySelector('#sheet.show .ai-busy');
  const fail = e => { closeSheet(); toast('AI: ' + esc(e.message || String(e))); setTimeout(() => foodSheet(), 350); };

  const amount = v => { const n = typeof v === 'number' || typeof v === 'string' ? num(v) : null; return n != null && Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : null; };
  window.RWAI = { ask: askAI, shrink, oops, amount, num, who, isClaude: () => isClaude(S.apiKey) };

  // ---------- scan a barcode / nutrition label ----------
  const SCAN_PROMPT = 'Read this photo of a packaged food. Reply ONLY with JSON: {"barcode":"digits or null","name":"product name or null","brand":"brand or null","label":null or {"per":"serving"|"100g","servingG":number|null,"kcal":number,"protein":number|null,"carbs":number|null,"fat":number|null,"satFat":number|null,"fiber":number|null,"sugar":number|null,"sodiumMg":number|null}}. Fill "label" only from a nutrition facts panel you can actually read in the photo; never guess label numbers.';
  async function localBarcode(blob) { try { if (!('BarcodeDetector' in window)) return null; const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
    const r = await det.detect(await createImageBitmap(blob)); return r[0]?.rawValue || null; } catch (e) { return null; } }
  async function offLookup(code) { try { const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,nutriments,serving_quantity`);
    if (!r.ok) return null; const j = await r.json(); if (j.status !== 1 || !j.product) return null; const p = j.product, n = p.nutriments || {}, g = k => num(n[k + '_100g']);
    if (g('energy-kcal') == null) return null;
    return { name: [p.brands && p.brands.split(',')[0], p.product_name].filter(Boolean).join(' ') || 'Scanned product', ref: '100g', size: null,
      vals: { kcal: g('energy-kcal'), p: g('proteins'), c: g('carbohydrates'), f: g('fat'), sat: g('saturated-fat'), fib: g('fiber'), sugar: g('sugars'), na: g('sodium') != null ? Math.round(g('sodium') * 1000) : null }, src: 'Open Food Facts' }; }
    catch (e) { return null; } }
  const known = code => code && (S.myIngredients || []).find(r => r.barcode === String(code));
  function openKnown(rec) { closeSheet(); setTimeout(() => { foodSheet(); afOpenIng('my_' + rec.id); toast(`Scanned: ${esc(rec.name)}`); }, 300); }
  function openForm(rec, code, note) { closeSheet(); setTimeout(() => { foodSheet(); afPrefillIng({ ...rec, barcode: code || null }); toast(note); }, 300); }
  window.aiScanFromBlob = async blob => { const id = ++JOB; busy('Reading the barcode…');
    try {
      let code = await localBarcode(blob); if (!open(id)) return;
      if (known(code)) return openKnown(known(code));
      let off = code ? await offLookup(code) : null; if (!open(id)) return;
      if (off) return openForm(off, code, 'Found on Open Food Facts — check and save');
      const d = await askAI(await toB64(blob), SCAN_PROMPT); if (!open(id)) return;
      code = code || (d.barcode && String(d.barcode).replace(/\D/g, '')) || null;
      if (known(code)) return openKnown(known(code));
      if (code && !off) off = await offLookup(code); if (!open(id)) return;
      if (off) return openForm(off, code, 'Found on Open Food Facts — check and save');
      const L = d.label, name = [d.brand, d.name].filter(x => x && typeof x === 'string').join(' ') || 'Scanned product';
      if (L && amount(L.kcal) != null) return openForm({ name, ref: L.per === 'serving' && amount(L.servingG) ? 'serving' : '100g', size: L.per === 'serving' ? amount(L.servingG) : null,
        vals: { kcal: amount(L.kcal), p: amount(L.protein), c: amount(L.carbs), f: amount(L.fat), sat: amount(L.satFat), fib: amount(L.fiber), sugar: amount(L.sugar), na: amount(L.sodiumMg) } }, code, 'Read from the label — check and save');
      return openForm({ name, ref: '100g', size: null, vals: {} }, code, code ? 'Not in Open Food Facts — photograph the nutrition label, or enter it once' : "Couldn't read a barcode — enter the label once and it's saved");
    } catch (e) { if (open(id)) fail(e); } };

  // ---------- Settings: the key row opens the sheet ----------
  const _vs = V.settings; V.settings = (...a) => _vs(...a).replace(/(<b>AI photo key<\/b><small>)(Set ✓|Not set)/, (m0, a1, st) => a1 + (st === 'Not set' ? 'Not set · free with Google Gemini, or use Anthropic' : `Set ✓ · ${who()} · photo and barcode logging on`));

  document.head.insertAdjacentHTML('beforeend', `<style>
  .ai-bar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:var(--s1) 0 var(--s1)}
  .ai-btn{display:flex;align-items:center;gap:10px;min-height:56px;padding:10px 12px;border-radius:14px;border:1.5px solid var(--line);background:var(--surface);color:var(--ink);text-align:left;cursor:pointer}
  .ai-btn svg{flex:none;color:var(--accent)}.ai-btn b{display:block;font-size:14px}.ai-btn small{display:block;font-size:12px;color:var(--ink-2)}
  .ai-btn.off{opacity:.45;filter:grayscale(1);cursor:not-allowed}.ai-btn.off svg{color:var(--ink-2)}
  .ai-need{font-size:13px;color:var(--ink-2);margin:0 0 var(--s1);line-height:1.45}.ai-need .aflink{display:inline;padding:0;margin-left:4px}
  .ai-how{padding:12px 14px;border-radius:14px;background:var(--fill);font-size:14px;line-height:1.5}.ai-how ol{margin:6px 0 8px 20px}.ai-how a{color:var(--accent);font-weight:700}.ai-how small{color:var(--ink-2);font-size:12px}
  .ai-busy{display:grid;place-items:center;gap:8px;padding:var(--s3) 0;text-align:center}.ai-busy .loader{width:46px;height:46px;border-width:5px}.ai-busy small{color:var(--ink-2)}
  </style>`);
})();
