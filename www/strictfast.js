(function () {
  const RF = window.RWFast;
  S.ultra.strict ??= false;
  const uOn = () => typeof ultraOn === 'function' && ultraOn();
  const strictOn = () => !!(S.ultra.strict && uOn() && S.fast?.on);
  window.strictFastOn = strictOn;
  const eatH = () => RF.eatHours(S.fast.proto);
  const hm = m => { m = Math.max(1, Math.ceil(m)); const h = Math.floor(m / 60), r = m % 60; return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`; };
  const tm = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const hm2 = h => { const d = new Date(); d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0); return tm(d); };
  const nextOpen = now => { const d = new Date(now); d.setHours(Math.floor(S.fast.start), Math.round((S.fast.start % 1) * 60), 0, 0); if (+d <= now) d.setDate(d.getDate() + 1); return +d; };
  const dayWord = (t, now) => new Date(t).toDateString() === new Date(now).toDateString() ? 'today' : 'tomorrow';
  function strictInfo() {
    if (!strictOn() || viewDate !== today()) return null;
    const now = Date.now(), c = RF.ultraCheck(S.mealTs || [], now, S.fast.start, eatH());
    if (c.ok) return null;
    if (c.reason === 'after') { const o = nextOpen(now); return { after: true, closed: hm2((S.fast.start + eatH()) % 24), opensAt: o, mins: (o - now) / 60000, day: dayWord(o, now) }; }
    return { after: false, opensAt: c.opensAt, mins: c.minsUntilOpen, day: dayWord(c.opensAt, now) };
  }
  function strictBlock() {
    const i = strictInfo(); if (!i) return null;
    if (i.after) return ['Your eating window has closed', `Your eating window closed at ${i.closed}. Next window opens ${i.day} at ${tm(i.opensAt)}.`];
    return ['Not your eating window yet', `Please wait ${hm(i.mins)} — it's not your eating window yet. Your window opens at ${tm(i.opensAt)}.`];
  }
  const _vm = V.meals; V.meals = (...a) => { const h = _vm(...a), i = strictInfo(); if (!i) return h;
    const txt = i.after ? `Strict fasting: your eating window closed at ${i.closed}. Food logging opens ${i.day} at ${tm(i.opensAt)} (in ${hm(i.mins)})` : `Strict fasting: food logging opens at ${tm(i.opensAt)} (in ${hm(i.mins)})`;
    const ban = `<div id="strictban" role="status" style="background:var(--card,#1c1c1e);border:1px solid var(--line,rgba(127,127,127,.25));border-radius:12px;padding:10px 14px;margin:0 0 12px;font-size:14px;font-weight:600">${txt}</div>`;
    const s = h.indexOf('<div class="top"'); if (s < 0) return ban + h;
    const re = /<\/?div\b[^>]*>/g; re.lastIndex = s; let d = 0, m;
    while ((m = re.exec(h))) { d += m[0][1] === '/' ? -1 : 1; if (!d) return h.slice(0, re.lastIndex) + ban + h.slice(re.lastIndex); }
    return ban + h; };
  window.strictFastBlock = strictBlock;
  const blocked = () => { const b = strictBlock(); if (!b) return false; $('#sheet')?.classList.remove('af'); noticeSheet(b[0], b[1]); return true; };
  const _fo = fastOK;
  fastOK = function (retry) { return blocked() ? false : _fo(retry); };
  const _fg = window.foodGate;
  window.foodGate = (items, retry) => blocked() ? false : _fg ? _fg(items, retry) : true;
  window.toggleStrictFast = () => { if (!uOn() || !S.fast?.on) return; S.ultra.strict = !S.ultra.strict; save(); render(); };
  const _vu = V.ultra; V.ultra = (...a) => { const h = _vu(...a), u = uOn(), f = !!S.fast?.on, can = u && f, on = !!S.ultra.strict;
    const why = !u && !f ? 'Turn on Ultra-Health and Fasting to use this' : !u ? 'Turn on Ultra-Health to use this' : !f ? 'Turn on Fasting to use this' : on ? 'Food can only be logged inside your eating window' : 'Blocks logging food outside your eating window — no "Log anyway"';
    const card = `<div class="sec">Strict fasting</div><div class="card" id="ulstrict"><div class="afrow" style="border:none${can ? '' : ';opacity:.5'}"><span>Strict fasting mode<small class="t-caption" style="display:block;font-weight:400" id="ulstrictwhy">${why}</small></span><button class="sw ${on && can ? 'on' : ''}" role="switch" aria-checked="${on && can}" aria-label="Strict fasting mode" ${can ? '' : 'disabled aria-disabled="true"'} onclick="toggleStrictFast()"><i></i></button></div></div>`;
    const k = '<div class="sec">Hydration & sleep</div>'; return h.includes(k) ? h.replace(k, card + k) : h + card; };
})();
