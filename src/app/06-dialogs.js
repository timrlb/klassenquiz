// ------------------------------------------------------- dialogs & toast
let modalClose = null, modalDismiss = null;
function modalCancel() { if (modalClose) modalClose(modalDismiss); }
function modal(o) {
  modalCancel();
  return new Promise(res => {
    const box = $('modalBox'); box.replaceChildren(); box.className = 'modal-box' + (o.cls ? ' ' + o.cls : '');
    if (o.title) box.append(h('h3', null, o.title));
    if (o.text) box.append(h('p', { class: 'modal-text' }, o.text));
    if (o.body) [].concat(o.body).forEach(b => b && box.append(b));
    const acts = h('div', { class: 'modal-actions' });
    const close = v => { if (modalClose !== closer) return; modalClose = null; $('modal').classList.remove('open'); res(v); };
    const closer = v => close(v);
    (o.actions || [{ label: t('ok'), kind: 'primary', value: true }]).forEach(a => {
      acts.append(h('button', { class: 'btn ' + (a.kind || ''), onclick: () => { if (a.onClick && a.onClick() === false) return; close(a.value); } }, a.label));
    });
    box.append(acts);
    modalClose = closer; modalDismiss = o.dismiss == null ? null : o.dismiss;
    $('modal').classList.add('open');
    $('modal').onclick = e => { if (e.target === $('modal')) close(modalDismiss); };
    const f = box.querySelector('input,textarea');
    if (f && o.focus !== false) setTimeout(() => { try { f.focus(); if (f.select && o.select !== false) f.select(); } catch (e) {} }, 60);
  });
}
function uiAlert(text, title) { return modal({ title, text, actions: [{ label: t('ok'), kind: 'primary', value: true }], dismiss: true }); }
function uiConfirm(text, o) {
  o = o || {};
  return modal({ title: o.title, text, dismiss: false, actions: [{ label: t('cancel'), value: false }, { label: o.ok || t('ok'), kind: o.danger ? 'danger' : 'primary', value: true }] });
}
function uiPrompt(title, value, o) {
  o = o || {};
  const inp = h('input', { class: 'inp', value: value || '', maxlength: o.maxlength || 120 });
  let resolve;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); resolve && resolve(); } });
  const p = modal({ title, body: inp, dismiss: null, actions: [{ label: t('cancel'), value: null }, { label: t('ok'), kind: 'primary', value: '__ok' }] });
  resolve = () => { if (modalClose) modalClose('__ok'); };
  return p.then(v => (v === '__ok' ? inp.value : null));
}
let toastTimer = null;
function toast(msg, ms) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2600); }
function show(el) { el.classList.add('active'); }
function hide(el) { el.classList.remove('active'); }

function copyText(text) {
  const fallback = () => {
    try {
      const ta = h('textarea', { style: 'position:fixed;top:-1000px;left:0;opacity:0', readonly: true }); ta.value = text;
      document.body.append(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  };
  if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true, () => fallback());
  }
  return Promise.resolve(fallback());
}
function copyWithFeedback(text, okMsg) {
  copyText(text).then(ok => {
    if (ok) { toast(okMsg, 4200); return; }
    const ta = h('textarea', { class: 'inp mono', rows: 10, readonly: true }); ta.value = text;
    modal({ title: t('copyManualTitle'), text: t('copyManual'), body: ta, actions: [{ label: t('close'), kind: 'primary', value: true }], dismiss: true });
  });
}

