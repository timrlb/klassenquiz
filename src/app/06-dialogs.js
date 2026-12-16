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
// Small menu of actions under a "…" button (Etappe 9: one button per row instead of a row of symbol buttons). Closes on a
// tap outside, Escape (LAYERS), scrolling or when the drawer draws a new page. A second tap on the same button closes it.
/** @type {(() => void) & { anchor?: Element } | null} */ let popClose = null;
/** @param {HTMLElement} anchor @param {Array<{ icon: string, label: string, onClick: () => void, danger?: boolean, disabled?: boolean } | null>} items */
function popMenu(anchor, items) {
  if (popClose) { const same = popClose.anchor === anchor; popClose(); if (same) return; }
  /** @type {(() => void) & { anchor?: Element }} */ const close = () => {
    box.remove(); popClose = null; anchor.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close);
  };
  const box = h('div', { class: 'popmenu', role: 'menu' }, items.filter(Boolean).map(it => h('button', { class: 'popitem' + (it.danger ? ' danger' : ''), role: 'menuitem', disabled: !!it.disabled,
    onclick: e => { e.stopPropagation(); close(); it.onClick(); } }, icon(it.icon), h('span', null, it.label))));
  /** @param {Event} e */ const outside = e => { const x = /** @type {Node} */ (e.target); if (!box.contains(x) && !anchor.contains(x)) close(); };
  document.body.append(box);
  const r = anchor.getBoundingClientRect(), w = box.offsetWidth, bh = box.offsetHeight;
  const top = r.bottom + 6 + bh > innerHeight - 8 ? Math.max(8, r.top - 6 - bh) : r.bottom + 6;
  box.style.top = top + 'px'; box.style.left = clamp(r.right - w, 8, innerWidth - w - 8) + 'px';
  anchor.setAttribute('aria-expanded', 'true');
  close.anchor = anchor; popClose = close;
  document.addEventListener('pointerdown', outside, true);
  setTimeout(() => { if (popClose === close) { window.addEventListener('scroll', close, true); window.addEventListener('resize', close); } }, 0);
  const first = /** @type {HTMLElement | null} */ (box.querySelector('button:not([disabled])')); if (first) first.focus({ preventScroll: true });
}
/** A "…" button that opens popMenu with the items (a function, so they are read when tapped). @param {string} label @param {() => any[]} items */
function moreButton(label, items, cls) {
  const b = h('button', { class: 'sbtn more' + (cls ? ' ' + cls : ''), 'aria-label': label, title: label, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('more'));
  b.onclick = e => { e.stopPropagation(); popMenu(b, items()); };
  return b;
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

