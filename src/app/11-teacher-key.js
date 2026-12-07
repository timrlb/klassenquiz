// ------------------------------------------------------------ teacher key
// Teacher key: the same entries on screen and on paper. Print uses lines and text colour only (little ink).
function keyEntry(it, r) {
  const tags = [];
  if (it.type === 'mc') tags.push(t('typeMC')); else if (it.type === 'tf') tags.push(t('typeTF'));
  if (isJoker(it.id)) tags.push('★ ' + t('jokerTag', { factor: JOKER_FACTOR }));
  if (game.played[it.id]) tags.push('✓ ' + t('played'));
  const sol = h('div', { class: 'k-sol' }, h('div', { class: 'k-sol-label' }, icon('check'), t('answerLabel')));
  if (it.type === 'mc') {
    const opts = mcOptions(it);
    sol.append(h('ol', { class: 'k-opts' }, opts.map((o, i) => h('li', { class: o.ok ? 'ok' : '' }, h('span', { class: 'k-letter' }, 'ABCD'[i]), h('span', null, o.t)))));
    if (!opts.some(o => o.ok)) sol.append(h('div', { class: 'k-ans' }, '—'));
    if (it.a.trim()) sol.append(h('div', { class: 'k-note' }, it.a));
  } else if (it.type === 'tf') {
    sol.append(h('div', { class: 'k-ans' }, it.tf === null ? '—' : t(it.tf ? 'trueWord' : 'falseWord')));
    if (it.a.trim()) sol.append(h('div', { class: 'k-note' }, it.a));
  } else sol.append(h('div', { class: 'k-ans' }, it.a.trim() || '—'));
  if (it.aimg) sol.append(h('img', { src: it.aimg, alt: '' }));
  return h('article', { class: 'k-q' + (game.played[it.id] ? ' played' : '') },
    h('div', { class: 'k-pts' }, String(quiz.points[r])),
    h('div', { class: 'k-body' },
      tags.length ? h('div', { class: 'k-tags' }, tags.join(' · ')) : null,
      h('p', { class: 'k-question' + (it.q.trim() ? '' : ' empty') }, it.q.trim() || '—'),
      it.img ? h('img', { src: it.img, alt: '' }) : null,
      sol));
}
function buildKeys() {
  const kl = $('keylist'), pr = $('printable'); kl.replaceChildren(); pr.replaceChildren();
  const jokerTxt = settings.jokers && game.jokers.length ? tn('jokerKeyInfo', game.jokers.length, { factor: JOKER_FACTOR }) : t('noJokers');
  const date = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  pr.append(h('header', { class: 'k-head' },
    h('div', { class: 'k-brand' }, APP_NAME + ' · ' + t('teacherTitle')),
    h('h1', null, quiz.topic.trim() || t('untitledTopic')),
    h('div', { class: 'k-meta' }, [tn('catsN', quiz.categories.length), tn('questionsN', itemIndex.size), jokerTxt, LANG_NAMES_DE[gameLang()], date].join('  ·  '))));
  quiz.categories.forEach((c, ci) => {
    const head = () => h('h2', { class: 'k-cat' }, h('span', { class: 'k-catno' }, String(ci + 1)), h('span', null, c.name.trim() || '—'));
    const screen = h('section', { class: 'k-section' }, head()), paper = h('section', { class: 'k-section' }, head());
    c.items.forEach((it, r) => { screen.append(keyEntry(it, r)); paper.append(keyEntry(it, r)); });
    kl.append(screen); pr.append(paper);
  });
}
// The key as a file for the teacher's phone (AirDrop, mail, messages): answers in hand while the projector shows the game.
// Plain HTML without scripts and with the paper layout, so it also opens in the Files preview on an iPhone.
const KEY_FILE_CSS = 'body{margin:0;background:#fff;-webkit-text-size-adjust:100%}' +
  '#printable{display:block;max-width:760px;margin:0 auto;padding:18px max(16px,env(safe-area-inset-left)) 40px;font-family:-apple-system,system-ui,"Segoe UI",Roboto,Arial,sans-serif}' +
  '@media(max-width:480px){#printable .k-opts{grid-template-columns:1fr}#printable .k-q{grid-template-columns:1.25cm minmax(0,1fr)}}';
function keyFileCss() {
  // Screen styles of the key entries and icons, plus the print layout of #printable (without its @media print wrapper).
  const out = [];
  const walk = (rules, print) => {
    for (const r of rules) {
      if (r.cssRules && r.media) { walk(r.cssRules, /\bprint\b/.test(r.media.mediaText)); continue; }
      const sel = r.selectorText || '';
      if (print ? sel.indexOf('#printable') >= 0 : sel === ':root' || /(^|[\s,])\.(k-|ico\b)/.test(sel)) out.push(r.cssText);
    }
  };
  for (const sheet of document.styleSheets) { try { walk(sheet.cssRules, false); } catch (e) {} }
  return out.join('\n') + '\n' + KEY_FILE_CSS;
}
function shareKey() {
  buildKeys();
  const title = (quiz.topic.trim() || t('untitledTopic')) + ' – ' + t('answerLabel');
  const html = '<!doctype html>\n<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    h('title', null, title).outerHTML + '<style>' + keyFileCss() + '</style></head><body><div id="printable">' + $('printable').innerHTML + '</div></body></html>\n';
  const name = safeFileName('Klassenquiz - ' + t('answerLabel') + ' - ' + quizName(quiz)) + '.html';
  shareFile(html, name, 'text/html', t('keySaved', { name }));
}

