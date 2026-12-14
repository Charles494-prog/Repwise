// Wheel picker: scroll-snap number wheel + unit wheel beside it, plus a typed field.
// Replaces clarity.js's slider input but keeps its API: hidden canonical input #id
// (kg / cm / years / %), typed field #id_d (or #id_ft + #id_in), unit buttons in .mi-t.
const WheelUnits = (() => {
  const LB = 2.20462, IN = 2.54;
  const KIND = {
    w: { min: 30, max: 250, units: ['kg', 'lbs'], def: 70 },
    h: { min: 120, max: 230, units: ['cm', 'ft'], def: 170 },
    a: { min: 12, max: 90, units: ['years'], def: 25 },
    p: { min: 3, max: 60, units: ['%'], def: 15 },
  };
  const r1 = x => Math.round(x * 10) / 10;
  const normU = (k, u) => KIND[k].units.includes(u) ? u : KIND[k].units[0];
  const toD = (k, v, u) => (u = normU(k, u), u === 'lbs' ? Math.round(v * LB) : u === 'ft' ? Math.round(v / IN) : k === 'h' ? Math.round(v) : r1(v));
  const fromD = (k, d, u) => (u = normU(k, u), u === 'lbs' ? r1(d / LB) : u === 'ft' ? Math.round(d * IN) : k === 'h' ? Math.round(d) : r1(d));
  const stepOf = (k, u) => k === 'w' ? (normU(k, u) === 'lbs' ? 1 : 0.5) : k === 'p' ? 0.5 : 1;
  const list = (k, u) => { const K = KIND[k], s = stepOf(k, u), lo = Math.ceil(toD(k, K.min, u) / s) * s, hi = Math.floor(toD(k, K.max, u) / s) * s, out = [];
    for (let x = lo; x <= hi + 1e-9; x += s) out.push(r1(x)); return out; };
  const clamp = (k, v) => Math.min(KIND[k].max, Math.max(KIND[k].min, v));
  return { LB, IN, KIND, r1, normU, toD, fromD, stepOf, list, clamp };
})();
if (typeof module !== 'undefined') module.exports = WheelUnits;
if (typeof window !== 'undefined' && typeof V !== 'undefined') (() => {
  const { KIND, r1, clamp } = WheelUnits, ROW = 44;
  const unitOf = k => { S.units ??= { w: 'kg', h: 'cm' }; return k === 'w' ? (S.units.w === 'lbs' ? 'lbs' : 'kg') : k === 'h' ? (S.units.h === 'ft' ? 'ft' : 'cm') : KIND[k].units[0]; };
  const toD = (k, v) => WheelUnits.toD(k, v, unitOf(k)), fromD = (k, d) => WheelUnits.fromD(k, d, unitOf(k));
  const list = k => WheelUnits.list(k, unitOf(k));
  const label = (k, d) => k === 'h' && unitOf('h') === 'ft' ? `${Math.floor(d / 12)}'${d % 12}"` : String(d);
  const nearest = (arr, d) => { let bi = 0; for (let i = 1; i < arr.length; i++) if (Math.abs(arr[i] - d) < Math.abs(arr[bi] - d)) bi = i; return bi; };

  window.mInput = (id, k, val, opt = {}) => {
    const K = KIND[k], v = Math.min(K.max, Math.max(K.min, +val || K.def)), u = unitOf(k), d = toD(k, v), name = { w: 'Weight', h: 'Height', a: 'Age', p: 'Body fat' }[k];
    const typed = u === 'ft'
      ? `<input class="mi-n" id="${id}_ft" type="number" inputmode="numeric" aria-label="Feet" value="${Math.floor(d / 12)}" oninput="mTyped('${id}')" onchange="mFix('${id}')"><span class="mi-u">ft</span><input class="mi-n" id="${id}_in" type="number" inputmode="numeric" aria-label="Inches" value="${d % 12}" oninput="mTyped('${id}')" onchange="mFix('${id}')"><span class="mi-u">in</span>`
      : `<input class="mi-n" id="${id}_d" type="number" inputmode="decimal" aria-label="${name} in ${u}" value="${d}" oninput="mTyped('${id}')" onchange="mFix('${id}')" onfocus="this.select()"><span class="mi-u">${u}</span>`;
    const units = K.units.length > 1
      ? `<div class="whl-col whl-u mi-t" role="group" aria-label="Unit">${K.units.map(x => `<button type="button" class="${x === u ? 'on' : ''}" onclick="mUnit('${id}','${x}')">${x}</button>`).join('')}</div>` : '';
    return `<div class="mi whl${opt.big ? ' big' : ''}" data-k="${k}" data-id="${id}" data-last="${v}">
 <input type="hidden" id="${id}" value="${v}" oninput="mSync('${id}')">
 <div class="mi-row">${typed}</div>
 <div class="whl-box"><div class="whl-band"></div>
  <div class="whl-col whl-n" id="${id}_w" role="slider" tabindex="0" aria-label="${name}" aria-valuemin="${list(k)[0]}" aria-valuemax="${list(k).at(-1)}" aria-valuenow="${d}" aria-valuetext="${label(k, d)}${u === 'ft' ? '' : ' ' + u}">${list(k).map(x => `<div>${label(k, x)}</div>`).join('')}</div>${units}</div></div>`;
  };

  const aria = (w, k, d) => { w.setAttribute('aria-valuenow', d); w.setAttribute('aria-valuetext', label(k, d) + (unitOf(k) === 'ft' ? '' : ' ' + unitOf(k))); };
  const box = id => document.querySelector(`.mi[data-id="${id}"]`);
  const wheelTo = (id, d, smooth) => { const b = box(id), w = $('#' + id + '_w'); if (!b || !w) return;
    const i = nearest(list(b.dataset.k), d); w._lock = true; w._last = i; w.scrollTo({ top: i * ROW, behavior: smooth ? 'smooth' : 'auto' });
    [...w.children].forEach((c, j) => c.classList.toggle('on', j === i)); aria(w, b.dataset.k, list(b.dataset.k)[i]); clearTimeout(w._lt); w._lt = setTimeout(() => (w._lock = false), smooth ? 400 : 60); };
  const set = (id, canon, skip) => {
    const b = box(id); if (!b) return; const k = b.dataset.k, d = toD(k, canon);
    $('#' + id).value = canon; b.dataset.last = canon;
    if (skip !== 'n') { if (unitOf(k) === 'ft') { $('#' + id + '_ft').value = Math.floor(d / 12); $('#' + id + '_in').value = d % 12; } else $('#' + id + '_d').value = d; }
    if (skip !== 'w') wheelTo(id, d, skip === 'n');
    if (id === 'obn' && typeof updBmi === 'function') { syncing = true; try { updBmi(); } finally { syncing = false; } }
  };
  let syncing = false;
  const onWheel = w => { if (w._lock) return; const id = w.id.slice(0, -2), b = box(id); if (!b) return;
    const arr = list(b.dataset.k), i = Math.max(0, Math.min(arr.length - 1, Math.round(w.scrollTop / ROW)));
    if (w._last === i) return;
    w.children[w._last]?.classList.remove('on'); w.children[i]?.classList.add('on');
    if (w._last != null) vib?.(4); w._last = i;
    // a programmatic scroll lands on the current value's row: keep the exact (typed) value
    if (i === nearest(arr, toD(b.dataset.k, +$('#' + id).value))) return;
    set(id, fromD(b.dataset.k, arr[i]), 'w'); };
  window.mTyped = id => { const k = box(id).dataset.k, K = KIND[k];
    const d = unitOf(k) === 'ft' ? (+$('#' + id + '_ft').value || 0) * 12 + (+$('#' + id + '_in').value || 0) : +$('#' + id + '_d').value;
    const c = fromD(k, d); if (d > 0 && c >= K.min && c <= K.max) set(id, c, 'n'); else if (!(d > 0)) $('#' + id).value = ''; };
  window.mSync = id => { const v = +$('#' + id).value, b = box(id); if (!b || !(v > 0)) return; const K = KIND[b.dataset.k]; if (v >= K.min && v <= K.max) set(id, v); };
  window.mUnit = (id, u) => { const b = box(id); if (!b) return; const k = b.dataset.k, v = +$('#' + id).value; if (unitOf(k) === u) return;
    (S.units ??= { w: 'kg', h: 'cm' })[k] = u; save?.(); vib?.(8);
    const tmp = document.createElement('div'); tmp.innerHTML = mInput(id, k, v || KIND[k].def, { big: b.classList.contains('big') }); b.replaceWith(tmp.firstElementChild);
    initAll(); if (id === 'obn' && typeof updBmi === 'function') { syncing = true; try { updBmi(); } finally { syncing = false; } } };
  window.mFix = id => { const b = box(id); if (!b) return; const k = b.dataset.k, K = KIND[k];
    const d = unitOf(k) === 'ft' ? (+$('#' + id + '_ft').value || 0) * 12 + (+$('#' + id + '_in').value || 0) : +$('#' + id + '_d').value;
    const c = d > 0 ? Math.min(K.max, Math.max(K.min, fromD(k, d))) : (+b.dataset.last || +$('#' + id).value || K.def); set(id, c); };
  // kept for older callers/tests
  window.mSlid = id => mSync(id);

  // Wire up every wheel that appears (render() replaces innerHTML, so watch the DOM).
  function initAll() {
    document.querySelectorAll('.whl').forEach(b => { const id = b.dataset.id, w = $('#' + id + '_w'); if (!w || w._init) return; w._init = true;
      let raf = 0; w.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; onWheel(w); }); }, { passive: true });
      w.addEventListener('click', e => { const c = e.target.closest('.whl-n > div'); if (!c) return; const i = [...w.children].indexOf(c); w.scrollTo({ top: i * ROW, behavior: 'smooth' }); });
      w.addEventListener('keydown', e => { const arr = list(b.dataset.k), cur = nearest(arr, toD(b.dataset.k, +$('#' + id).value)), n = arr.length - 1;
        const i = { ArrowUp: cur - 1, ArrowDown: cur + 1, ArrowLeft: cur - 1, ArrowRight: cur + 1, PageUp: cur - 10, PageDown: cur + 10, Home: 0, End: n }[e.key];
        if (i == null) return; e.preventDefault(); set(id, fromD(b.dataset.k, arr[Math.max(0, Math.min(n, i))])); });
      const u = b.querySelector('.whl-u'); if (u) { const i0 = Math.max(0, [...u.children].findIndex(x => x.classList.contains('on'))); u._prog = i0 > 0; u.scrollTop = i0 * ROW; setTimeout(() => (u._prog = false), 100);
        let ut, ur = 0; u.addEventListener('scroll', () => { if (u._prog) { u._prog = false; return; } if (!ur) ur = requestAnimationFrame(() => { ur = 0; const j = Math.max(0, Math.min(u.children.length - 1, Math.round(u.scrollTop / ROW)));
          [...u.children].forEach((c, n) => c.classList.toggle('on', n === j)); clearTimeout(ut); ut = setTimeout(() => { if (!u.isConnected) return; const x = u.children[j]?.textContent; if (x && x !== unitOf(b.dataset.k)) mUnit(id, x); }, 140); }); }, { passive: true }); }
      wheelTo(id, toD(b.dataset.k, +$('#' + id).value || KIND[b.dataset.k].def)); });
  }
  new MutationObserver(() => initAll()).observe(document.body, { childList: true, subtree: true });

  // "Use it" and other code that writes #obn directly, then calls updBmi(): keep the wheel in step.
  const _ub = updBmi; updBmi = function () { _ub.apply(this, arguments); if (!syncing && box('obn')) mSync('obn'); };

  const st = document.createElement('style');
  st.textContent = `.whl-box{position:relative;display:flex;justify-content:center;gap:10px;height:${ROW * 5}px;margin:18px auto 6px;max-width:300px;
 }
.whl-band{position:absolute;left:0;right:0;top:${ROW * 2}px;height:${ROW}px;border-radius:12px;background:var(--line,#eceef3);opacity:.7;pointer-events:none}
.whl-col{position:relative;overflow-y:auto;scroll-snap-type:y mandatory;padding:${ROW * 2}px 0;scrollbar-width:none;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.whl-col::-webkit-scrollbar{display:none}
.whl-n{flex:1;max-width:150px}.whl-u{width:84px;max-width:none;margin:0}
.whl-col>div,.whl-col>button{height:${ROW}px;line-height:${ROW}px;scroll-snap-align:center;text-align:center;font-size:22px;font-weight:700;color:var(--ink-2,#888);font-variant-numeric:tabular-nums;cursor:pointer;transition:color .15s,transform .15s}
.whl-col>button{display:block;width:100%;border:none;background:none;padding:0;font-size:20px}
.whl-n:focus-visible{outline:2px solid var(--accent,#0a84ff);outline-offset:2px;border-radius:12px}
.whl-col>.on{color:var(--ink,#111);transform:scale(1.12)}`;
  document.head.appendChild(st);

  // Onboarding: age, height, weight, dream weight and dream body fat all use the wheel.
  const MK = { age: 'a', height: 'h', weight: 'w', dreamWeight: 'w', dreamBF: 'p' };
  const _onb = V.onboard; V.onboard = () => {
    let h = _onb(); const s = OBSTEPS[OB.step]; if (!s || !MK[s.k]) return h;
    const v = OB.d[s.k] ?? s.n[0];
    return h.replace(/<div class="bignum">[\s\S]*?<\/div><div class="unit">[^<]*<\/div>/, `<div style="margin-top:20px">${mInput('obn', MK[s.k], v, { big: 1 })}</div>`);
  };
})();
