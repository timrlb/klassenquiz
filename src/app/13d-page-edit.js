// ------------------------------------------------------ menu page "Quiz bearbeiten" (split from 13-menu.js, D8)
// The drawer and the other pages are in 13-menu.js; the editor windows for formulas and structures in 13b/13c.
// Everything about the current quiz on one page: topic, language, categories with their questions, point values.
PAGES.edit = function (arg) {
  const wrap = h('div');
  const topic = h('input', { class: 'inp', value: quiz.topic, maxlength: String(LIMITS.topic), placeholder: t('topicPh'), oninput: e => { quiz.topic = e.target.value; markQuiz(); renderHeader(); } });
  if (arg.fresh) wrap.append(h('p', { class: 'hint' }, h('b', null, t('freshHint'))));
  wrap.append(h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('topicLabel')), h('div', { class: 'msec-note' }, counter(topic, LIMITS.topic))));
  wrap.append(h('label', { class: 'field' }, topic, h('small', { class: 'field-hint' }, t('topicHint'))));
  wrap.append(h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('gameLanguage'))));
  wrap.append(h('div', { class: 'field' },
    h('div', { class: 'langrow', role: 'group', 'aria-label': t('gameLanguage') }, LANGS.map(l =>
      h('button', { class: 'langbtn' + (l === quiz.lang ? ' active' : ''), 'aria-pressed': l === quiz.lang ? 'true' : 'false', title: I18N[l].langSelf, onclick: () => setGameLang(l) },
        flagImg(l), h('span', null, I18N[l].langSelf)))),
    h('small', { class: 'field-hint' }, t('gameLanguageHint'))));

  wrap.append(h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('catsAndQuestions')), h('div', { class: 'msec-note' }, quiz.categories.length + ' / ' + MAX_CATS)));
  wrap.append(h('p', { class: 'hint tight' }, t('mirrorHint')));
  const order = []; quiz.categories.forEach(c => c.items.forEach(it => order.push(it.id)));
  const els = new Map(), counters = new Map(); let openId = null, veilId = arg.veil ? arg.focus : null;
  // A3: questions whose explanation field was opened with "+ Erklärung hinzufügen" (a filled one is always shown), and the
  // solution of an open question while it is switched to another type (switching back brings it back; not saved).
  const exOpen = new Set(), stash = new Map();
  const updateCounter = c => { const el = counters.get(c.id); if (!el) return; const n = c.items.filter(isFilled).length; el.textContent = n + '/' + c.items.length; el.classList.toggle('done', n === c.items.length); };
  function summary(it, r) {
    const txt = it.q.trim() ? fxText(it.q).replace(/⌬+/g, '⌬').replace(/\s+/g, ' ') : it.img ? t('imageOnly') : t('enterQuestion'); // formulas readable, not as source
    const flags = h('span', { class: 'qflags' }, it.img || it.aimg ? icon('image') : null, isFilled(it) && !answerReady(it) ? h('span', { class: 'warnflag', title: t('answerMissing') }, icon('alert')) : null);
    return h('button', { class: 'qsum', onclick: () => toggle(it.id), 'aria-expanded': openId === it.id ? 'true' : 'false' },
      h('span', { class: 'qbadge' }, String(quiz.points[r])), it.type !== 'open' ? h('span', { class: 'qtype' }, it.type === 'mc' ? 'MC' : t('tfShort')) : null, h('span', { class: 'qprev' + (it.q.trim() ? '' : ' empty') }, txt), flags);
  }
  // Keep the collapsed summary line (type badge, warning flag) in step while editing.
  const sumTimers = new Map();
  function refreshSum(it) {
    clearTimeout(sumTimers.get(it.id));
    sumTimers.set(it.id, setTimeout(() => { const host = els.get(it.id), pos = itemIndex.get(it.id); if (host && pos && host.firstChild && host.firstChild.classList.contains('qsum')) host.firstChild.replaceWith(summary(it, pos.r)); }, 200));
  }
  function editor(it, c) {
    // Question and answer show formulas, structures and code finished in the field (fxRich, 13b-fxedit.js); the value stays text.
    // Pictures (Tim, 14.12.2026: "direkt einfügen anstatt durch den extra Upload darunter"): the question picture (img) belongs
    // to the question field, the answer picture (aimg) to the answer/explanation field. Bar button "Bild", pasting a picture
    // or dragging it onto the field; shown inside the field, with change/remove. Same data fields as before.
    const pics = {};
    function picture(key, field) {
      const view = h('div', { class: 'fx-img hidden' });
      const file = h('input', { type: 'file', accept: 'image/*', class: 'vh', tabindex: '-1', onchange: e => { const f = e.target.files && e.target.files[0]; if (f) put(f); } });
      const pick = () => { file.value = ''; file.click(); };
      const set = v => { it[key] = v || ''; markQuiz(); flush(); draw(); updateCounter(c); renderBoardSoon(); refreshSum(it); };
      async function put(f) {
        let url; try { url = await imageToDataURL(f); } catch (err) { uiAlert(t('imageError')); return; }
        field().fxRecord(); set(url);
      }
      function draw() {
        view.classList.toggle('hidden', !it[key]);
        view.replaceChildren(file, ...(it[key] ? [h('img', { class: 'fx-img-pic', src: it[key], alt: '' }),
          h('span', { class: 'fx-img-acts' },
            h('button', { type: 'button', class: 'fx-img-btn', 'aria-label': t('replaceImage'), title: t('replaceImage'), onclick: pick }, icon('image')),
            h('button', { type: 'button', class: 'fx-img-btn bad', 'aria-label': t('removeImage'), title: t('removeImage'), onclick: () => { field().fxRecord(); set(''); } }, icon('trash')))] : []));
      }
      draw();
      return pics[key] = { view, pick, put, set: v => { it[key] = v || ''; markQuiz(); draw(); updateCounter(c); renderBoardSoon(); refreshSum(it); } };
    }
    // Layout C (Tim, 14.12.2026: "überladen und uneinheitlich" -> "alles in einer Karte"): the question type as a small choice,
    // then one card with one tool bar on top and the fields as sections (Frage, Antworten, Lösung/Erklärung). The bar works in
    // the field with the cursor. No short help (Tim: not needed); counters only show near the limit.
    let active = null;
    const own = el => { fxTrack(el); el.addEventListener('focus', () => { active = el; }); return el; };
    const q = own(fxRich({ value: it.q, placeholder: t('questionPh'), oninput: v => { it.q = v; markQuiz(); updateCounter(c); renderBoardSoon(); refreshSum(it); prevSoon(); },
      onimage: f => pics.img.put(f), getExtra: () => it.img || '', setExtra: v => pics.img.set(v) }));
    const a = own(fxRich({ value: it.a, placeholder: it.type === 'open' ? t('answerPh') : t('explanationPh'), oninput: v => { it.a = v; markQuiz(); refreshSum(it); prevSoon(); },
      onimage: f => pics.aimg.put(f), getExtra: () => it.aimg || '', setExtra: v => pics.aimg.set(v) }));
    // The explanation of an open question has its own field (`ex`); multiple choice and true/false use `a` for it (itemExpl).
    const ex = it.type === 'open' ? own(fxRich({ value: it.ex, placeholder: t('explanationPh'), oninput: v => { it.ex = v; markQuiz(); refreshSum(it); prevSoon(); } })) : a;
    picture('img', () => q); picture('aimg', () => a);
    const cur = () => active && active.isConnected ? active : q;
    const bar = fxBar(cur, { imageFor: f => f === q ? pics.img : f === a ? pics.aimg : null });
    // Only a note when something cannot be read (the field itself marks it red).
    const prev = h('div', { class: 'fx-prev hidden', 'aria-live': 'polite' }); let prevTimer = 0;
    const prevSoon = () => { clearTimeout(prevTimer); prevTimer = setTimeout(drawPrev, 250); };
    function drawPrev() {
      const opts = it.type === 'mc' ? it.opts.filter(o => o.t.trim()) : [], texts = [it.q, it.a, it.type === 'open' ? it.ex : '', ...opts.map(o => o.t)];
      const errs = [...new Set(texts.flatMap(x => fxErrors(x)).map(e => e.mol ? t('fxErrMol', { src: e.src }) : e.notes ? t('fxErrNotes', { err: e.err }) : t('fxErrFormula', { src: e.src, err: e.err })))];
      prev.classList.toggle('hidden', !errs.length);
      prev.replaceChildren(...(errs.length ? [h('ul', { class: 'fx-prev-errs' }, errs.map(e => h('li', null, e))), h('div', { class: 'fx-prev-errs fx-prev-fix' }, t('fxTapToRepair'))] : []));
    }
    const sec = (label, extra, ...body) => h('div', { class: 'qsec' }, h('div', { class: 'qsec-head' }, h('span', { class: 'qsec-lbl' }, label), ...extra), ...body);
    // A3 (Tim, 14.12.2026): the explanation is its own, quieter section for every type, hidden behind "+ Erklärung hinzufügen"
    // until it has content (for multiple choice and true/false also when the explanation field holds the answer picture).
    function exSection() {
      const body = [ex]; if (it.type !== 'open') body.push(pics.aimg.view);
      const box = sec(t('explanation'), [rest(ex, it.type === 'open' ? LIMITS.ex : LIMITS.a)], ...body); box.classList.add('qsec-ex');
      if (itemExpl(it).trim() || (it.type !== 'open' && it.aimg) || exOpen.has(it.id)) return box;
      const add = h('button', { type: 'button', class: 'qe-addex', onclick: () => { exOpen.add(it.id); add.replaceWith(box); try { ex.focus({ preventScroll: true }); } catch (e) { ex.focus(); } } }, icon('plus'), t('addExplanation'));
      return add;
    }
    const typeSel = h('select', { class: 'qe-type-sel', 'aria-label': t('typeLabel'), onchange: e => {
      const k = e.target.value; if (it.type === k) return;
      // The explanation stays the explanation: from an open question into `a` of the new type and back into `ex`.
      if (it.type === 'open') { stash.set(it.id, it.a); it.a = it.ex; it.ex = ''; }
      else if (k === 'open') { it.ex = it.a; it.a = stash.get(it.id) || ''; stash.delete(it.id); }
      it.type = k;
      if (k === 'mc') { while (it.opts.length < 4) it.opts.push({ t: '', ok: false }); }
      markQuiz(); rebuild(it.id); renderBoardSoon();
    } }, [['open', 'typeOpen'], ['mc', 'typeMC'], ['tf', 'typeTF']].map(([k, key]) => h('option', { value: k }, t(key))));
    typeSel.value = it.type;
    // Answer part depends on the question type.
    const ansSecs = [];
    if (it.type === 'mc') {
      const list = h('div', { class: 'mclist' });
      const draw = () => {
        list.replaceChildren();
        it.opts.forEach((o, i) => {
          const inp = own(fxRich({ value: o.t, single: true, placeholder: t('optionPh', { l: 'ABCD'[i] }), oninput: v => { o.t = v; markQuiz(); refreshSum(it); prevSoon(); } }));
          const ok = h('button', { class: 'okbtn' + (o.ok ? ' on' : ''), 'aria-pressed': o.ok ? 'true' : 'false', title: t('markCorrect'), onclick: () => { o.ok = !o.ok; markQuiz(); draw(); refreshSum(it); prevSoon(); } }, icon('check'), t('correctShort'));
          list.append(h('div', { class: 'mcopt' }, h('span', { class: 'mckey', style: '--ac:' + ANSWER_COLORS[i] }, 'ABCD'[i]), inp, ok,
            it.opts.length > 2 ? h('button', { class: 'sbtn sm danger', 'aria-label': t('delete'), title: t('delete'), onclick: () => { it.opts.splice(i, 1); markQuiz(); draw(); refreshSum(it); prevSoon(); } }, icon('x')) : null));
        });
        if (it.opts.length < 4) list.append(h('button', { class: 'addbtn', onclick: () => { it.opts.push({ t: '', ok: false }); markQuiz(); draw(); } }, icon('plus'), t('addOption')));
      };
      draw();
      ansSecs.push(sec(t('whichCorrect'), [], list), exSection());
    } else if (it.type === 'tf') {
      const seg = h('div', { class: 'seg seg-sm' });
      const drawTf = () => { seg.replaceChildren(...[true, false].map(v => h('button', { class: 'segbtn' + (it.tf === v ? ' active' : ''), onclick: () => { it.tf = v; markQuiz(); drawTf(); refreshSum(it); } }, t(v ? 'trueWord' : 'falseWord')))); };
      drawTf();
      ansSecs.push(sec(t('whichCorrect'), [], seg), exSection());
    } else ansSecs.push(sec(t('answerLabel'), [rest(a, LIMITS.a)], a, pics.aimg.view), exSection());
    // B2: opened with the pencil from a question in a running game: the solution stays covered until tapped.
    let ans = ansSecs;
    if (veilId === it.id) {
      const inner = h('div', { class: 'qe-veil-in', inert: '', 'aria-hidden': 'true' }, ...ansSecs);
      const box = h('div', { class: 'qe-veil' }, inner);
      box.append(h('button', { type: 'button', class: 'k-reveal', onclick: () => { veilId = null; box.classList.remove('qe-veil'); inner.removeAttribute('inert'); inner.removeAttribute('aria-hidden'); box.lastChild.remove(); } }, icon('eye'), t('keyReveal')));
      ans = [box];
    }
    const card = h('div', { class: 'qe-card' }, bar,
      sec(t('questionLabel'), [rest(q, LIMITS.q)], q, pics.img.view),
      ...ans, prev);
    // a picture dragged onto the card (computer) goes to the field with the cursor, like a pasted one
    card.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.items || []].some(i => i.kind === 'file')) e.preventDefault(); });
    card.addEventListener('drop', e => { const f = e.dataTransfer && [...(e.dataTransfer.files || [])].find(x => /^image\//.test(x.type)); const p = cur() === a ? pics.aimg : cur() === q ? pics.img : null; if (f && p) { e.preventDefault(); p.put(f); } });
    const idx = order.indexOf(it.id);
    const box = h('div', { class: 'qedit' }, h('label', { class: 'qe-type' }, h('span', null, t('typeLabel')), typeSel), card,
      h('div', { class: 'qedit-actions' },
        h('button', { class: 'btn', onclick: () => toggle(it.id) }, icon('check'), t('done')),
        idx < order.length - 1 ? h('button', { class: 'btn primary', onclick: () => toggle(order[idx + 1], true) }, t('nextQuestion'), icon('right')) : null));
    drawPrev();
    return { box, focus: () => { try { q.focus({ preventScroll: true }); } catch (e) { q.focus(); } } };
  }
  function rebuild(id, focus) {
    const pos = itemIndex.get(id); if (!pos) return; const { item, c, r } = pos;
    const host = els.get(id); host.replaceChildren(summary(item, r)); host.classList.toggle('open', openId === id);
    if (openId === id) { const ed = editor(item, quiz.categories[c]); host.append(ed.box); if (focus) setTimeout(ed.focus, 60); }
  }
  function toggle(id, focus) {
    const prevId = openId; openId = openId === id ? null : id;
    if (prevId) rebuild(prevId);
    if (openId) { rebuild(openId, focus !== false); setTimeout(() => { const el = els.get(openId); if (el) try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }, 80); }
  }
  const warns = new Map();
  onFit = () => warns.forEach((el, id) => el.classList.toggle('hidden', !catOverflow.has(id)));
  quiz.categories.forEach((c, ci) => {
    const cnt = h('span', { class: 'qcat-count' }); counters.set(c.id, cnt);
    const name = h('input', { class: 'inp catname', value: c.name, maxlength: String(Math.max(LIMITS.cat, c.name.length)), placeholder: t('categoryN', { n: ci + 1 }), 'aria-label': t('categoryName'), oninput: e => { c.name = e.target.value; markQuiz(); renderBoardSoon(); } });
    const warn = h('div', { class: 'catwarn hidden' }, icon('alert'), t('catTooLong')); warns.set(c.id, warn);
    const box = h('div', { class: 'qbox' }, h('div', { class: 'qcat-head2', style: sliceVars(ci, quiz.categories.length) }, h('span', { class: 'catwrap' }, name, counter(name, LIMITS.cat)), cnt,
      h('button', { class: 'sbtn sm', disabled: ci === 0, 'aria-label': t('moveUp'), title: t('moveUp'), onclick: () => moveCat(ci, -1) }, icon('up')),
      h('button', { class: 'sbtn sm', disabled: ci === quiz.categories.length - 1, 'aria-label': t('moveDown'), title: t('moveDown'), onclick: () => moveCat(ci, 1) }, icon('down')),
      h('button', { class: 'sbtn sm danger', disabled: quiz.categories.length <= 1, 'aria-label': t('deleteCategory'), title: t('deleteCategory'), onclick: () => deleteCat(ci) }, icon('trash'))));
    box.append(warn);
    c.items.forEach(it => { const host = h('div', { class: 'qitem' }); els.set(it.id, host); box.append(host); });
    wrap.append(h('section', { class: 'qcat' }, box));
    updateCounter(c);
  });
  if (arg.focus && itemIndex.has(arg.focus)) openId = arg.focus;
  els.forEach((_, id) => rebuild(id));
  wrap.append(addButton(t('addCategory'), quiz.categories.length >= MAX_CATS, addCat));

  // Point values as compact chips
  wrap.append(h('div', { class: 'gap' }), h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('pointLevels')), h('div', { class: 'msec-note' }, quiz.points.length + ' / ' + MAX_ROWS)));
  const chips = h('div', { class: 'chips' });
  quiz.points.forEach((p, r) => {
    const inp = h('input', { class: 'chip-inp', type: 'number', min: '1', max: String(MAX_POINTS), step: '1', inputmode: 'numeric', value: String(p), 'aria-label': t('pointValue') + ' ' + (r + 1),
      oninput: e => { const v = Number(e.target.value); if (Number.isSafeInteger(v) && v >= 1 && v <= MAX_POINTS) { quiz.points[r] = v; markQuiz(); renderBoardSoon(); } },
      onchange: e => { const v = Number(e.target.value); if (!(Number.isSafeInteger(v) && v >= 1 && v <= MAX_POINTS)) { e.target.value = String(quiz.points[r]); toast(t('pointsInvalid')); } else drawer.refresh(); } });
    chips.append(h('div', { class: 'chip' }, inp, quiz.points.length > 1 ? h('button', { class: 'chip-x', 'aria-label': t('deletePointLevel'), title: t('deletePointLevel'), onclick: () => deleteRow(r) }, icon('x')) : null));
  });
  if (quiz.points.length < MAX_ROWS) chips.append(h('button', { class: 'chip chip-add', 'aria-label': t('addPointLevel'), title: t('addPointLevel'), onclick: addRow }, icon('plus')));
  wrap.append(chips, h('p', { class: 'hint', style: 'margin-top:8px' }, t('pointsHint')));

  return {
    title: t('editQuiz'), body: wrap, wide: true,
    after() {
      if (onFit) onFit();
      if (arg.fresh) setTimeout(() => { try { topic.focus({ preventScroll: true }); } catch (e) { topic.focus(); } }, 320);
      else if (openId) setTimeout(() => { const el = els.get(openId); if (el) el.scrollIntoView({ block: 'center' }); }, 300);
    }
  };
};
