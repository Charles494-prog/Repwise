(() => {
  const para = (s, html) => (html ? String(s) : escT(s)).split(/\n{2,}/).map(p => `<p class="t-body muted" style="margin:0 0 var(--s2);white-space:pre-line">${p}</p>`).join('');
  window.askSheet = (title, body, okLabel, onOk, opt = {}) => {
    const { danger = true, cancel = 'Cancel', onCancel, html = false } = opt;
    window.__askOk = () => { window.__askOk = window.__askNo = null; closeSheet(); onOk && onOk(); };
    window.__askNo = () => { window.__askOk = window.__askNo = null; closeSheet(); onCancel && onCancel(); };
    openSheet(`<h3 class="t-title" style="margin-bottom:var(--s1)">${html ? title : escT(title)}</h3>${body ? `<div style="margin-bottom:var(--s2)">${para(body, html)}</div>` : ''}
      <button class="btn${danger ? ' ask-danger' : ''}" onclick="window.__askOk&&__askOk()">${esc(okLabel || 'OK')}</button>
      <button class="btn sec2" style="margin-top:10px" onclick="window.__askNo&&__askNo()">${esc(cancel)}</button>`);
  };
  window.noticeSheet = (title, body, okLabel = 'OK') => {
    openSheet(`<h3 class="t-title" style="margin-bottom:var(--s1)">${escT(title)}</h3>${body ? `<div style="margin-bottom:var(--s2)">${para(body)}</div>` : ''}
      <button class="btn" onclick="closeSheet()">${esc(okLabel)}</button>`);
  };
  document.addEventListener('click', e => { if (e.target && e.target.id === 'sheetbg' && window.__askNo) window.__askNo(); }, true);
  window.askSheetP = (title, body, okLabel, opt = {}) => new Promise(r => askSheet(title, body, okLabel, () => r(true), { ...opt, onCancel: () => r(false) }));
  const st = document.createElement('style');
  st.textContent = '.ask-danger{background:#ff3b30!important;color:#fff!important}body:has(#sheet.show) #rest{z-index:19}';
  document.head.appendChild(st);
})();
