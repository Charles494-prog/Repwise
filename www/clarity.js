// Clarity pass: one main action per page + slider/typed body inputs with unit toggle.
// Data stays canonical (kg, cm). Units are display-only and live in S.units.
(() => {
  S.units ??= { w: 'kg', h: 'cm' };
  const LB = 2.20462, IN = 2.54;
  const KIND = {
    w: { min: 30, max: 250, step: 0.1, units: ['kg', 'lbs'] },
    h: { min: 120, max: 230, step: 1, units: ['cm', 'ft'] },
  };
  const unitOf = k => ((S.units ??= { w: 'kg', h: 'cm' }), k === 'w' ? (S.units.w === 'lbs' ? 'lbs' : 'kg') : (S.units.h === 'ft' ? 'ft' : 'cm'));
  const r1 = x => Math.round(x * 10) / 10;
  // canonical -> display number (ft mode returns total inches)
  const toD = (k, v) => k === 'w' ? (unitOf('w') === 'lbs' ? r1(v * LB) : r1(v)) : (unitOf('h') === 'ft' ? Math.round(v / IN) : Math.round(v));
  const fromD = (k, d) => k === 'w' ? (unitOf('w') === 'lbs' ? r1(d / LB) : r1(d)) : (unitOf('h') === 'ft' ? Math.round(d * IN) : Math.round(d));
  window.fmtW = v => unitOf('w') === 'lbs' ? `${r1(v * LB)} lbs` : `${r1(v)} kg`;
  window.fmtH = v => { if (unitOf('h') !== 'ft') return `${Math.round(v)} cm`; const i = Math.round(v / IN); return `${Math.floor(i / 12)}′${i % 12}″`; };

  // HTML: hidden canonical input #id (what the save code reads), visible typed field(s), slider, unit toggle.
  window.mInput = (id, k, val, opt = {}) => {
    const K = KIND[k], v = Math.min(K.max, Math.max(K.min, +val || (k === 'w' ? 70 : 170))), u = unitOf(k), ft = u === 'ft';
    const lo = Math.floor(toD(k, K.min)), hi = Math.ceil(toD(k, K.max)), d = toD(k, v), st = k === 'w' ? (u === 'lbs' ? 0.5 : 0.1) : 1;
    const typed = ft
      ? `<input class="mi-n" id="${id}_ft" type="number" inputmode="numeric" aria-label="Feet" value="${Math.floor(d / 12)}" oninput="mTyped('${id}')"><span class="mi-u">ft</span><input class="mi-n" id="${id}_in" type="number" inputmode="numeric" aria-label="Inches" value="${d % 12}" oninput="mTyped('${id}')"><span class="mi-u">in</span>`
      : `<input class="mi-n" id="${id}_d" type="number" step="${st}" inputmode="decimal" aria-label="${k === 'w' ? 'Weight' : 'Height'} in ${u}" value="${d}" oninput="mTyped('${id}')"><span class="mi-u">${u}</span>`;
    return `<div class="mi${opt.big ? ' big' : ''}" data-k="${k}" data-id="${id}">
 <input type="hidden" id="${id}" value="${v}" oninput="mSync('${id}')">
 <div class="mi-row">${typed}</div>
 <input class="mi-s" id="${id}_s" type="range" min="${lo}" max="${hi}" step="${st}" value="${d}" aria-label="${k === 'w' ? 'Weight' : 'Height'} slider" oninput="mSlid('${id}')">
 <div class="seg mi-t" role="group" aria-label="Unit">${K.units.map(x => `<button type="button" class="${x === u ? 'on' : ''}" onclick="mUnit('${id}','${x}')">${x}</button>`).join('')}</div></div>`;
  };
  const box = id => document.querySelector(`.mi[data-id="${id}"]`);
  const set = (id, canon, skip) => {
    const b = box(id); if (!b) return; const k = b.dataset.k, d = toD(k, canon), h = $('#' + id);
    h.value = canon; if (skip !== 's') $('#' + id + '_s').value = d;
    if (skip !== 'n') { if (unitOf(k) === 'ft') { $('#' + id + '_ft').value = Math.floor(d / 12); $('#' + id + '_in').value = d % 12; } else $('#' + id + '_d').value = d; }
    if (id === 'obn' && typeof updBmi === 'function') updBmi();
  };
  window.mSlid = id => { const k = box(id).dataset.k; set(id, fromD(k, +$('#' + id + '_s').value), 's'); vib?.(4); };
  window.mTyped = id => { const k = box(id).dataset.k;
    const d = unitOf(k) === 'ft' ? (+$('#' + id + '_ft').value || 0) * 12 + (+$('#' + id + '_in').value || 0) : +$('#' + id + '_d').value;
    if (d > 0) set(id, fromD(k, d), 'n'); else $('#' + id).value = ''; };
  // Called when tests/other code write the canonical value directly.
  window.mSync = id => { const v = +$('#' + id).value; if (v > 0) { const b = box(id), K = KIND[b.dataset.k]; if (v >= K.min && v <= K.max) set(id, v); } };
  window.mUnit = (id, u) => { const b = box(id), k = b.dataset.k, v = +$('#' + id).value; (S.units ??= { w: 'kg', h: 'cm' })[k] = u; save();
    const tmp = document.createElement('div'); tmp.innerHTML = mInput(id, k, v, { big: b.classList.contains('big') }); b.replaceWith(tmp.firstElementChild); if (id === 'obn') updBmi?.(); };

  const st = document.createElement('style');
  st.textContent = `.mi{margin:var(--s2,12px) 0}.mi-row{display:flex;align-items:baseline;justify-content:center;gap:6px}
.mi-n{width:110px;text-align:center;font-size:40px;font-weight:800;border:none;border-bottom:2px solid var(--line);border-radius:0;background:none;padding:0 0 2px;color:var(--ink);font-variant-numeric:tabular-nums}
.mi-n:focus{outline:none;border-bottom-color:var(--accent)}.mi.big .mi-n{font-size:54px;width:150px}#app .mi-row .mi-n[id$=_ft],#app .mi-row .mi-n[id$=_in],#sheet .mi-row .mi-n[id$=_ft],#sheet .mi-row .mi-n[id$=_in]{width:74px}
.mi-u{font-size:18px;font-weight:700;color:var(--ink-2)}
.mi-s{width:100%;margin:22px 0 14px;accent-color:var(--accent);height:32px}
.mi-t{max-width:180px;margin:0 auto}
.ml-cta{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:var(--s3)}
.qa label{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;padding:var(--s1) 0;font-size:var(--fs-caption);font-weight:600;color:var(--ink);cursor:pointer}
.qa label .ic{width:22px;height:22px;stroke-width:1.75}`;
  document.head.appendChild(st);

  // ---------- Onboarding: height / weight / dream weight use the slider input ----------
  const MK = { height: 'h', weight: 'w', dreamWeight: 'w' };
  const _onb = V.onboard; V.onboard = () => {
    let h = _onb(); const s = OBSTEPS[OB.step]; if (!s || !MK[s.k]) return h;
    const v = OB.d[s.k] ?? s.n[0];
    return h.replace(/<div class="bignum">[\s\S]*?<\/div><div class="unit">[^<]*<\/div>/, `<div style="margin-top:30px">${mInput('obn', MK[s.k], v, { big: 1 })}</div>`);
  };

  // ---------- Weigh-in sheet ----------
  const _wi = weighIn; weighIn = function () {
    _wi(); const s = $('#sheet #wi'); if (!s) return;
    s.outerHTML = mInput('wi', 'w', S.profile.weight);
    const b = $('#sheet .btn'); if (b) b.textContent = 'Save';
  };
  const _sw = saveWeight; saveWeight = function () {
    const v = +$('#wi')?.value; if (v && (v < 30 || v > 250)) return toast('Weight looks off');
    _sw();
  };

  // ---------- Check-in: weight + height ----------
  const _ci = checkIn; checkIn = function (all) {
    _ci(all); const p = S.profile;
    const sw = (id, k, v, lbl) => { const i = $('#sheet #' + id); if (!i) return; const l = i.previousElementSibling; if (l && l.tagName === 'SMALL') l.textContent = lbl; i.outerHTML = mInput(id, k, v); };
    sw('ciw', 'w', p.weight, '⚖️ Weight'); sw('cihe', 'h', p.height, '📐 Height');
  };

  // ---------- Nutrition: one obvious main action ----------
  const _m = V.meals; V.meals = () => {
    let h = _m();
    const snap = h.match(/<label class="btn"[^>]*>[\s\S]*?Snap a meal<input[^>]*><\/label>/);
    if (!snap) return h;
    const cta = `<button class="btn ml-cta" onclick="foodSheet()">${ic('plus') || ''}Log food</button>`;
    h = h.replace(snap[0], '');
    // main action sits directly under the calorie summary, above the detail bars
    const at = h.search(/<div style="margin-top:var\(--s3\)"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><span class="t-label">Protein/);
    h = at > 0 ? h.slice(0, at) + cta + h.slice(at) : h.replace('<div class="qa">', cta + '<div class="qa">');
    // secondary row: scan replaces the duplicate "Add food"
    h = h.replace(/<div class="qa"><button onclick="foodSheet\(\)">[\s\S]*?<\/button>/, `<div class="qa"><label>${ic('camera')}Scan meal<input type="file" accept="image/*" capture="environment" style="display:none" onchange="analyzePhoto(this)"></label>`);
    return h;
  };

  // Profile summary respects chosen units
  const _more = V.more; if (_more) V.more = () => _more().replace(/(\d+(?:\.\d+)?) kg · (\d+(?:\.\d+)?) cm/, (_, w, c) => `${fmtW(+w)} · ${fmtH(+c)}`);
})();
