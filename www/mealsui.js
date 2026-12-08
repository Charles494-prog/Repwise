// Nutrition screen, Apple-style pass: ring + macros on top, ONE "Log food" action, meals grouped
// Breakfast / Lunch / Dinner / Snacks with tap-to-edit and swipe / long-press delete (styled confirm).
// Data format unchanged: S.food[date] rows stay [name,kcal,p,c,f,fib,meta]; the meal slot lives in meta.slot.
(() => {
  const SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
  const hourSlot = (h = new Date().getHours()) => h >= 4 && h < 11 ? 'Breakfast' : h >= 11 && h < 16 ? 'Lunch' : h >= 17 && h < 22 ? 'Dinner' : 'Snacks';
  const slotOf = x => (x[6] && SLOTS.includes(x[6].slot)) ? x[6].slot : null;
  let pickSlot = null;
  // New rows logged today get a slot (the one picked, else by time of day). Old rows without one show under Snacks.
  const tagNew = () => { if (viewDate !== today()) return; let ch = 0;
    for (const x of dayFood(viewDate)) if (!slotOf(x) && !(x[6] && x[6].slotSeen)) { while (x.length < 6) x.push(0); x[6] = { ...(x[6] || {}), slot: pickSlot || hourSlot() }; ch = 1; }
    if (ch) { pickSlot = null; save(); } };
  // Rows already present at first load keep "no slot" so we don't guess for history.
  try { for (const d of Object.keys(S.food || {})) for (const x of S.food[d]) if (!slotOf(x)) { while (x.length < 6) x.push(0); x[6] = { ...(x[6] || {}), slotSeen: 1 }; } } catch (e) {}

  window.mlLog = slot => { pickSlot = slot || null; foodSheet(); };

  // ---------- styled confirm ----------
  window.mlConfirm = (title, body, okLabel, onOk) => {
    window.__mlOk = () => { closeSheet(); onOk(); };
    openSheet(`<h3 class="t-title">${title}</h3>${body ? `<p class="t-body muted" style="margin:var(--s1) 0 var(--s3)">${body}</p>` : ''}
      <button class="btn ml-danger" onclick="__mlOk()">${okLabel}</button>
      <button class="btn sec2" style="margin-top:10px" onclick="closeSheet()">Cancel</button>`);
  };
  window.delFood = i => { const x = dayFood(viewDate)[i]; if (!x) return;
    mlConfirm(`Delete ${escT(x[0])}?`, `${x[1]} kcal will be removed from this day.`, 'Delete', () => {
      S.food[viewDate].splice(i, 1); save(); render(); toast('Deleted'); }); };

  // ---------- edit a logged row ----------
  window.mlEdit = i => { const x = dayFood(viewDate)[i]; if (!x) return; const s = slotOf(x) || 'Snacks';
    const f = (id, l, v, t = 'number') => `<label class="ml-f"><span>${l}</span><input id="${id}" type="${t}" ${t === 'number' ? 'inputmode="decimal" min="0"' : ''} value="${v ?? ''}"></label>`;
    openSheet(`<h3 class="t-title">Edit</h3>
      <div class="ml-form">${f('mle_n', 'Name', esc(x[0]), 'text')}${f('mle_k', 'Calories', x[1])}${f('mle_p', 'Protein (g)', x[2])}${f('mle_c', 'Carbs (g)', x[3])}${f('mle_f', 'Fat (g)', x[4])}</div>
      <div class="seg" id="mle_s" role="group" aria-label="Meal" style="margin:var(--s2) 0">${SLOTS.map(n => `<button type="button" class="${n === s ? 'on' : ''}" onclick="[...this.parentNode.children].forEach(b=>b.classList.toggle('on',b===this))">${n}</button>`).join('')}</div>
      <button class="btn" onclick="mlSave(${i})">Save</button>
      <button class="btn sec2 ml-del" style="margin-top:10px" onclick="closeSheet();setTimeout(()=>delFood(${i}),350)">Delete</button>`);
  };
  window.mlSave = i => { const x = dayFood(viewDate)[i]; if (!x) return closeSheet();
    const n = $('#mle_n').value.trim(), k = Math.round(+$('#mle_k').value);
    if (!n) return toast('Add a name'); if (!(k >= 0)) return toast('Calories look off');
    const num = id => { const v = $(id).value; return v === '' ? null : Math.round(+v * 10) / 10; };
    x[0] = n; x[1] = k; x[2] = num('#mle_p') ?? 0; x[3] = num('#mle_c'); x[4] = num('#mle_f');
    const s = $('#mle_s .on')?.textContent; if (s) { while (x.length < 6) x.push(0); x[6] = { ...(x[6] || {}), slot: s }; }
    save(); closeSheet(); render(); toast('Saved'); };

  // ---------- grouped list ----------
  const groups = () => { const f = dayFood(viewDate), g = Object.fromEntries(SLOTS.map(s => [s, []]));
    f.forEach((x, i) => g[slotOf(x) || 'Snacks'].push([x, i])); return g; };
  const list = () => { const g = groups();
    return `<div class="ml-meals">${SLOTS.map(s => { const r = g[s], k = r.reduce((a, [x]) => a + (+x[1] || 0), 0);
      return `<section class="ml-g"><div class="ml-gh"><span>${s}</span>${k ? `<small class="num">${k.toLocaleString()} kcal</small>` : ''}</div>
      <div class="ml-card">${r.map(([x, i]) => `<div class="ml-row" data-i="${i}" role="button" tabindex="0" onclick="mlTap(event,${i})" aria-label="Edit ${esc(x[0])}">
        <div class="ml-txt"><b>${escT(x[0])}</b><small>P ${x[2] ?? 0}${x[3] != null ? ` · C ${x[3]}` : ''}${x[4] != null ? ` · F ${x[4]}` : ''} g</small></div>
        <span class="num ml-k">${x[1]}</span><button class="ml-x" aria-label="Delete ${esc(x[0])}" onclick="event.stopPropagation();delFood(${i})">Delete</button></div>`).join('')}
        <button class="ml-add" onclick="mlLog('${s}')">${ic('plus') || '+'}Add to ${s.toLowerCase()}</button></div></section>`; }).join('')}</div>`; };

  // ---------- gestures: swipe left reveals Delete, long-press asks to delete ----------
  let tx = 0, ty = 0, row = null, lp = null, moved = false, longed = false;
  const closeOpen = except => document.querySelectorAll('.ml-row.open').forEach(r => r !== except && r.classList.remove('open'));
  window.mlTap = (e, i) => { if (longed) { longed = false; return; } const r = e.currentTarget; if (r.classList.contains('open')) { r.classList.remove('open'); return; } if (document.querySelector('.ml-row.open')) return closeOpen(); mlEdit(i); };
  document.addEventListener('touchstart', e => { row = e.target.closest?.('.ml-row'); if (!row) return closeOpen();
    tx = e.touches[0].clientX; ty = e.touches[0].clientY; moved = false; longed = false; const i = +row.dataset.i;
    lp = setTimeout(() => { if (!moved) { longed = true; navigator.vibrate?.(10); delFood(i); } }, 550); }, { passive: true });
  document.addEventListener('touchmove', e => { if (!row) return; const dx = e.touches[0].clientX - tx, dy = e.touches[0].clientY - ty;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) { moved = true; clearTimeout(lp); }
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 30) { if (dx < 0) { closeOpen(row); row.classList.add('open'); } else row.classList.remove('open'); } }, { passive: true });
  document.addEventListener('touchend', () => { clearTimeout(lp); lp = null; row = null; }, { passive: true });
  document.addEventListener('contextmenu', e => { const r = e.target.closest?.('.ml-row'); if (!r) return; e.preventDefault(); if (longed || lp) return; longed = true; delFood(+r.dataset.i); });

  // ---------- restructure the screen ----------
  const _m = V.meals; V.meals = (...a) => { tagNew(); const h = _m(...a);
    const t = document.createElement('template'); t.innerHTML = h; const R = t.content;
    // logged block (header + list) -> grouped meals
    const hd = R.querySelector('.lg-h') || [...R.querySelectorAll('.hdr')].find(x => /^\s*Logged/.test(x.textContent));
    const meals = document.createElement('div'); meals.innerHTML = `<div class="hdr ml-h">Meals</div>${list()}`;
    if (hd) { const nx = hd.nextElementSibling; if (nx && (nx.matches('.plist') || nx.matches('.empty'))) nx.remove(); hd.replaceWith(...meals.childNodes); }
    // the one main action, directly under ring + macros
    R.querySelectorAll('.ml-cta, .lg-add').forEach(b => b.remove());
    const cta = document.createElement('template');
    cta.innerHTML = `<button class="btn ml-cta ml-main" onclick="mlLog()">${ic('plus') || ''}Log food</button>`;
    const anchor = R.querySelector('.mac') || [...R.querySelectorAll('.bar')].map(b => b.parentElement)[0];
    if (anchor) anchor.after(cta.content); else R.prepend(cta.content);
    // secondary destinations move into a quiet list at the bottom; duplicates of the add flow go away
    const qa = R.querySelector('.qa'); const more = [];
    if (qa) { qa.querySelectorAll('button[onclick]').forEach(b => { const o = b.getAttribute('onclick'); if (/foodSheet|analyzePhoto/.test(o)) return; more.push([o, b.textContent.trim()]); }); qa.remove(); }
    R.querySelectorAll('button.sec2').forEach(b => { const o = b.getAttribute('onclick') || ''; if (/push\(/.test(o)) { more.push([o, b.textContent.replace(/^\W+/, '').trim()]); b.remove(); } });
    const seen = new Set(), items = more.filter(([o]) => !seen.has(o) && seen.add(o));
    if (items.length) { const m = document.createElement('template');
      m.innerHTML = `<div class="hdr">More</div><div class="plist ml-more">${items.map(([o, l]) => `<div class="li" role="button" tabindex="0" style="cursor:pointer" onclick="${esc(o)}"><div style="flex:1"><b>${esc(l)}</b></div><span class="chev">›</span></div>`).join('')}</div>`;
      const sp = [...R.children].at(-1); if (sp && !sp.textContent.trim() && /height/.test(sp.getAttribute('style') || '')) sp.before(m.content); else R.append(m.content); }
    return t.innerHTML; };

  const st = document.createElement('style');
  st.textContent = `.ml-main{margin-top:var(--s3);width:100%;min-height:50px;border-radius:14px;font-size:17px}
.ml-h{margin-top:var(--s4)!important}.ml-g{margin-top:var(--s2)}
.ml-gh{display:flex;justify-content:space-between;align-items:baseline;padding:0 4px 6px;font-size:13px;font-weight:600;letter-spacing:.02em;text-transform:uppercase;color:var(--ink-2)}
.ml-gh small{font-size:13px;text-transform:none;letter-spacing:0}
.ml-card{background:var(--surface);border-radius:14px;overflow:hidden;box-shadow:0 1px 2px var(--shadow-c,rgba(0,0,0,.06))}
.ml-row{position:relative;display:flex;align-items:center;gap:12px;padding:12px 16px;min-height:52px;border-bottom:.5px solid var(--line);cursor:pointer;transition:transform .22s ease;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.ml-row:active{background:var(--fill)}.ml-txt{flex:1;min-width:0}.ml-txt b{display:block;font-weight:600;font-size:16px;overflow-wrap:anywhere}.ml-txt small{color:var(--ink-2);font-size:13px}
.ml-k{font-weight:600;color:var(--ink)}
.ml-x{position:absolute;top:0;bottom:0;right:-88px;width:88px;border:none;background:#ff3b30;color:#fff;font-weight:600;font-size:15px}
.ml-row.open{transform:translateX(-88px)}
.ml-add{display:flex;align-items:center;gap:8px;width:100%;border:none;background:none;padding:12px 16px;color:var(--accent);font-size:15px;font-weight:500;cursor:pointer;text-align:left}.ml-add .ic{width:18px;height:18px}
.ml-danger{background:#ff3b30!important;color:#fff!important}.ml-del{color:#ff3b30!important}
.ml-form{display:flex;flex-direction:column;gap:10px;margin-top:var(--s2)}.ml-f{display:flex;align-items:center;justify-content:space-between;gap:12px;background:var(--fill);border-radius:12px;padding:6px 14px}
.ml-f span{font-size:15px;color:var(--ink-2);white-space:nowrap}.ml-f input{flex:1;min-width:0;text-align:right;border:none;background:none;font-size:17px;color:var(--ink);padding:8px 0}.ml-f input:focus{outline:none}
@media (prefers-reduced-motion:reduce){.ml-row{transition:none}}`;
  document.head.appendChild(st);
})();
