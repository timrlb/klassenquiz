// ------------------------------------------------------ menu page "Neues Quiz mit KI" (split from 13-menu.js, D8)
// The drawer and the other pages are in 13-menu.js; the prompt text and reading the answer table in 12-library.js.
PAGES.ai = function () {
  const d = loadAiDraft();
  const save = () => saveAiDraft(d);
  const step = (n, label) => h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, h('span', { class: 'stepno' }, String(n)), label));
  const topic = h('input', { class: 'inp', value: d.topic, maxlength: String(LIMITS.topic), placeholder: t('aiTopicPh'), enterkeyhint: 'next' });
  const audience = h('input', { class: 'inp', value: d.audience, maxlength: '80', placeholder: t('aiAudiencePh'), enterkeyhint: 'next' });
  const points = h('input', { class: 'inp', value: d.points, maxlength: '80', inputmode: 'numeric', placeholder: AI_POINTS });
  const notes = h('textarea', { class: 'inp', rows: 2, maxlength: '400', placeholder: t('aiNotesPh') }); notes.value = d.notes;
  const langrow = h('div', { class: 'langrow', role: 'group', 'aria-label': t('gameLanguage') });
  const drawLangs = () => langrow.replaceChildren(...LANGS.map(l => h('button', { class: 'langbtn' + (l === d.lang ? ' active' : ''), 'aria-pressed': l === d.lang ? 'true' : 'false', title: I18N[l].langSelf,
    onclick: () => { d.lang = l; save(); drawLangs(); } }, flagImg(l), h('span', null, I18N[l].langSelf))));
  drawLangs();
  const catVal = h('div', { class: 'stepper-val', 'aria-live': 'polite' }, String(d.cats));
  const catMinus = h('button', { class: 'sbtn big', 'aria-label': t('fewer'), onclick: () => setCats(d.cats - 1) }, icon('minus'));
  const catPlus = h('button', { class: 'sbtn big', 'aria-label': t('more'), onclick: () => setCats(d.cats + 1) }, icon('plus'));
  function setCats(n) { d.cats = clamp(n, 1, MAX_CATS); catVal.textContent = String(d.cats); catMinus.disabled = d.cats <= 1; catPlus.disabled = d.cats >= MAX_CATS; save(); }
  setCats(d.cats);
  // Question types as three ticks, all on by default (Tim, 16.12.2026). The last tick cannot be taken away: it simply stays on,
  // so there is no "choose at least one" message.
  const typeBtns = AI_TYPES.map(k => h('button', { class: 'segbtn ai-type', 'data-type': k, onclick: () => {
    const on = d.types.includes(k); if (on && d.types.length === 1) return;
    d.types = AI_TYPES.filter(x => x === k ? !on : d.types.includes(x)); drawTypes(); save();
  } }, icon('check'), { open: t('aiTypeOpenShort'), mc: t('aiTypeMcShort'), tf: t('aiTypeTfShort') }[k]));
  function drawTypes() { typeBtns.forEach(b => { const on = d.types.includes(b.dataset.type); b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
  drawTypes();

  // B3: two equal buttons open the AI with the prompt already typed in; the prompt is copied as well, in case the AI page does
  // not take it over. Tim, 16.12.2026: both equally light, ChatGPT first (it sends the prompt at once; Claude asks to sign in
  // first when not signed in). Other AIs: a plain text link that only copies.
  const openBtn = (kind, label) => h('button', { class: 'btn', 'data-ai': kind, onclick: () => { if (ready()) openAi(kind, aiPrompt(d)); } }, icon('external'), label);
  const aiBtns = [openBtn('chatgpt', t('aiOpenChatGPT')), openBtn('claude', t('aiOpenClaude'))];
  const copyBtn = h('button', { class: 'ai-copy', onclick: () => { if (ready()) copyWithFeedback(aiPrompt(d), t('promptCopied')); } }, icon('copy'), t('aiCopyOther'));
  const copyHint = h('p', { class: 'field-hint ai-hint' });
  const ready = () => !!(d.topic.trim() && d.audience.trim() && aiPointList(d.points).length);
  function check() {
    const ok = ready(); copyBtn.disabled = !ok; aiBtns.forEach(b => { b.disabled = !ok; });
    copyHint.textContent = ok ? t('aiCopyHint') : !aiPointList(d.points).length && d.topic.trim() && d.audience.trim() ? t('aiNeedPoints') : t('aiNeedData');
  }
  topic.addEventListener('input', () => { d.topic = topic.value; save(); check(); });
  audience.addEventListener('input', () => { d.audience = audience.value; save(); check(); });
  points.addEventListener('input', () => { d.points = points.value; save(); check(); });
  points.addEventListener('change', () => { const l = aiPointList(points.value); if (l.length) { points.value = d.points = l.join(', '); save(); } });
  notes.addEventListener('input', () => { d.notes = notes.value; save(); });
  topic.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); audience.focus(); } });
  audience.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); audience.blur(); } });
  check();

  let parsed = null;
  const ta = h('textarea', { class: 'inp mono ai-paste', rows: 7, placeholder: t('aiPastePh'), spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', 'aria-label': t('aiStep3') });
  ta.value = d.answer;
  const status = h('div', { class: 'parse-status', 'aria-live': 'polite' });
  const create = h('button', { class: 'btn primary wide', disabled: true, onclick: () => {
    if (!parsed || !parsed.count) return;
    createFromTable(parsed, { topic: d.topic, lang: d.lang });
    // Class, language and format stay for next time; topic, notes and answer are done.
    d.topic = ''; d.notes = ''; d.answer = ''; save();
  } }, icon('check'), t('aiCreate'));
  function update() {
    d.answer = ta.value; save();
    parsed = parseTable(ta.value); status.replaceChildren();
    if (!ta.value.trim()) { create.disabled = true; return; }
    if (!parsed || !parsed.count) { status.append(h('span', { class: 'bad' }, t('parseNothing'))); create.disabled = true; return; }
    status.append(h('span', { class: 'ok' }, '✓ ' + t('parseOk', { cats: parsed.cats.length, rows: parsed.points.length, n: parsed.count })));
    const notesList = [];
    if (parsed.empty) notesList.push(t('parseEmpty', { n: parsed.empty }));
    if (parsed.skipped) notesList.push(t('parseSkipped', { n: parsed.skipped }));
    if (parsed.dupes) notesList.push(t('parseDupes', { n: parsed.dupes }));
    if (parsed.truncCats) notesList.push(t('parseTruncCats', { max: MAX_CATS }));
    if (parsed.truncRows) notesList.push(t('parseTruncRows', { max: MAX_ROWS }));
    if (notesList.length) status.append(h('ul', null, notesList.map(n => h('li', null, n))));
    create.disabled = false;
  }
  ta.addEventListener('input', update);
  ta.addEventListener('paste', e => {
    const html = e.clipboardData && e.clipboardData.getData('text/html');
    if (html && /<table/i.test(html)) {
      const tsv = htmlTableToTsv(html);
      if (tsv) { e.preventDefault(); const s0 = ta.selectionStart, s1 = ta.selectionEnd; ta.value = ta.value.slice(0, s0) + tsv + ta.value.slice(s1); update(); }
    }
  });
  if (d.answer.trim()) update();

  // Etappe 9 (Tim: "an KI-Seite noch etwas optimieren"): the three steps as three white cards, no intro sentence. In step 1 only
  // topic, class and notes are open; language, size and question types sit behind one row that names their current values
  // ("Deutsch · 6 Kategorien · 100–500 · alle Fragetypen"), so nothing is hidden, but the page is short.
  const more = h('div', { class: 'ai-more-body hidden' },
    h('div', { class: 'field' }, h('span', null, t('gameLanguage')), langrow),
    h('div', { class: 'two-col' },
      h('div', { class: 'field' }, h('span', null, t('aiCats')), h('div', { class: 'stepper-row' }, catMinus, catVal, catPlus)),
      field(t('aiPoints'), points, h('small', { class: 'field-hint' }, t('aiPointsHint')))),
    h('div', { class: 'field' }, h('span', null, t('aiTypes')), h('div', { class: 'seg ai-types', role: 'group', 'aria-label': t('aiTypes') }, ...typeBtns)));
  const moreSum = h('span', { class: 'mdetail' });
  const moreBtn = h('button', { class: 'ai-more', 'aria-expanded': 'false', onclick: () => {
    const open = more.classList.toggle('hidden') === false; moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); moreBtn.classList.toggle('open', open);
  } }, icon('grid'), h('span', { class: 'mlabel' }, t('aiMore')), moreSum, icon('right', 'chev'));
  const drawSum = () => {
    const pl = aiPointList(d.points);
    moreSum.textContent = [LANG_NAMES_DE[d.lang] || '', t('aiSumCats', { n: d.cats }), pl.length ? pl[0] + '–' + pl[pl.length - 1] : '',
      d.types.length === AI_TYPES.length ? t('aiSumAllTypes') : d.types.map(k => ({ open: t('aiTypeOpenShort'), mc: t('aiTypeMcShort'), tf: t('aiTypeTfShort') })[k]).join(', ')].filter(Boolean).join(' · ');
  };
  more.addEventListener('click', () => setTimeout(drawSum)); points.addEventListener('input', drawSum); drawSum();
  const card = (...kids) => h('div', { class: 'ai-card' }, ...kids);
  const body = h('div', null,
    card(step(1, t('aiStep1')), field(t('aiTopic'), topic), field(t('aiAudience'), audience), field(t('aiNotes'), notes), moreBtn, more),
    card(step(2, t('aiStep2')), h('div', { class: 'ai-open' }, ...aiBtns), copyHint, h('div', { class: 'ai-copy-row' }, copyBtn)),
    card(step(3, t('aiStep3')), ta, status, create));
  return { title: t('aiNewQuiz'), body, wide: true };
};
// Prompt links (B3): both pages put the text of `q` into a new chat. Long URLs are fine for both (the prompt is about 3 KB).
const AI_LINKS = { claude: 'https://claude.ai/new?q=', chatgpt: 'https://chatgpt.com/?q=' };
function aiLink(kind, prompt) { return AI_LINKS[kind] + encodeURIComponent(prompt); }
function openAi(kind, prompt) {
  copyText(prompt);
  window.open(aiLink(kind, prompt), '_blank', 'noopener');
  toast(t('aiOpened'), 5000);
}
