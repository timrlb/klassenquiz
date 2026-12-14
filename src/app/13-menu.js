// ============================================================== DRAWER
const drawer = {
  stack: [],
  open(page, arg) {
    closeQuestion(); hide($('teacherOverlay'));
    this.stack = [{ page: 'home' }]; if (page && page !== 'home') this.stack.push({ page, arg });
    this.render();
    $('drawer').classList.add('open'); $('scrim').classList.add('open'); $('drawer').setAttribute('aria-hidden', 'false');
  },
  push(page, arg) { this.stack.push({ page, arg }); this.render(); },
  back() { if (this.stack.length > 1) { this.stack.pop(); this.render(); } },
  close() {
    if (document.activeElement && $('drawer').contains(document.activeElement)) document.activeElement.blur();
    onFit = null;
    $('drawer').classList.remove('open'); $('scrim').classList.remove('open'); $('drawer').setAttribute('aria-hidden', 'true');
    flush(); renderBoard();
  },
  isOpen() { return $('drawer').classList.contains('open'); },
  current() { return this.stack[this.stack.length - 1]; },
  render(keepScroll) {
    onFit = null;
    const cur = this.current(); const def = PAGES[cur.page](cur.arg || {});
    const body = $('drawerBody'), st = body.scrollTop;
    $('drawerTitle').textContent = def.title;
    $('drawerBack').classList.toggle('hidden', this.stack.length < 2);
    $('drawer').classList.toggle('wide', !!def.wide);
    body.replaceChildren(def.body);
    body.scrollTop = keepScroll ? st : 0;
    if (def.after) def.after();
  },
  refresh() { if (this.isOpen()) this.render(true); }
};

function section(title, note, items) {
  return h('div', { class: 'msec' }, h('div', { class: 'msec-head' }, h('div', { class: 'msec-title' }, title), note ? h('div', { class: 'msec-note' }, note) : null), h('div', { class: 'mlist' }, items));
}
function mitem(ic, label, detail, onClick, opts) {
  opts = opts || {};
  return h('button', { class: 'mitem', onclick: onClick }, icon(ic), h('span', { class: 'mlabel' }, label), detail != null && detail !== '' ? h('span', { class: 'mdetail' }, detail) : null, opts.trail || (opts.chevron === false ? null : icon('right', 'chev')));
}
function counter(el, max) {
  const c = h('small', { class: 'cnt' });
  const upd = () => { const n = el.value.length; c.textContent = n + ' / ' + max; c.classList.toggle('near', n >= max * 0.85 && n <= max); c.classList.toggle('over', n > max); };
  el.addEventListener('input', upd); upd(); return c;
}
function fieldC(label, el, max, hint) { return h('label', { class: 'field' }, h('span', { class: 'field-head' }, h('span', null, label), counter(el, max)), el, hint || null); }
// Characters left, only shortly before the limit (Tim: "erst kurz vor Schluss ‚Noch … Zeichen'"), pale at the top right of the section
function rest(el, max) {
  const c = h('small', { class: 'qsec-rest', 'aria-live': 'polite' });
  const upd = () => { const n = el.value.length; c.textContent = n > max ? t('charsOver', { n: n - max }) : n >= max * 0.85 ? t('charsLeft', { n: max - n }) : ''; c.classList.toggle('over', n > max); };
  el.addEventListener('input', upd); upd(); return c;
}
function field(label, el, extra) { return h('label', { class: 'field' }, h('span', null, label), el, extra || null); }
function addButton(label, disabled, onClick) { return h('button', { class: 'addbtn', disabled, onclick: onClick }, icon('plus'), label); }

const PAGES = {
  home() {
    const body = h('div');
    if (Store.mode === 'memory') body.append(h('div', { class: 'warn' }, t('noStorage')));
    else if (Store.fellBack) body.append(h('div', { class: 'warn' }, t('storageFallbackMenu')));
    body.append(section(t('secQuiz'), quizName(quiz), [
      mitem('edit', t('editQuiz'), filledCount(quiz) + '/' + itemIndex.size, () => drawer.push('edit')),
      mitem('folder', t('myQuizzes'), String(store.order.length), () => drawer.push('quizzes'))
    ]));
    body.append(section(t('secGame'), null, [
      mitem('users', t('teamsScores'), String(game.teams.length), () => drawer.push('teams')),
      mitem('timer', t('countdown'), settings.timer ? t('seconds', { n: settings.timer }) : t('off'), () => drawer.push('countdown')),
      mitem('star', t('jokersMenu'), [settings.allAnswer ? t('modeAllShort') : t('modeOneShort'), settings.jokers ? t('jokerOnShort') : t('jokerOffShort'), settings.powerUps ? t('puOnShort') : t('puOffShort')].join(' · '), () => drawer.push('jokers'))
    ]));
    const sw = h('span', { class: 'switch' + (settings.sound ? ' on' : ''), role: 'switch', 'aria-checked': settings.sound ? 'true' : 'false' });
    body.append(section(t('secExtras'), null, [
      mitem('book', t('teacherKey'), null, () => { drawer.close(); openTeacherKey(); }),
      mitem('volume', t('sounds'), null, () => { settings.sound = !settings.sound; markMeta(); drawer.refresh(); if (settings.sound) Sound.play('soft'); }, { trail: sw })
    ]));
    body.append(h('p', { class: 'foot-note' }, t('autosave')));
    body.append(h('button', { class: 'reset-btn', onclick: newGameFlow }, icon('refresh'), t('startNewGame')));
    return { title: t('menu'), body };
  },

  // Everything about the current quiz on one page: topic, language, categories with their questions, point values.
  edit(arg) {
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
      picture('img', () => q); picture('aimg', () => a);
      const cur = () => active && active.isConnected ? active : q;
      const bar = fxBar(cur, { imageFor: f => f === q ? pics.img : f === a ? pics.aimg : null });
      // Only a note when something cannot be read (the field itself marks it red).
      const prev = h('div', { class: 'fx-prev hidden', 'aria-live': 'polite' }); let prevTimer = 0;
      const prevSoon = () => { clearTimeout(prevTimer); prevTimer = setTimeout(drawPrev, 250); };
      function drawPrev() {
        const opts = it.type === 'mc' ? it.opts.filter(o => o.t.trim()) : [], texts = [it.q, it.a, ...opts.map(o => o.t)];
        const errs = [...new Set(texts.flatMap(x => fxErrors(x)).map(e => e.mol ? t('fxErrMol', { src: e.src }) : e.notes ? t('fxErrNotes', { err: e.err }) : t('fxErrFormula', { src: e.src, err: e.err })))];
        prev.classList.toggle('hidden', !errs.length);
        prev.replaceChildren(...(errs.length ? [h('ul', { class: 'fx-prev-errs' }, errs.map(e => h('li', null, e))), h('div', { class: 'fx-prev-errs fx-prev-fix' }, t('fxTapToRepair'))] : []));
      }
      const sec = (label, extra, ...body) => h('div', { class: 'qsec' }, h('div', { class: 'qsec-head' }, h('span', { class: 'qsec-lbl' }, label), ...extra), ...body);
      const typeSel = h('select', { class: 'qe-type-sel', 'aria-label': t('typeLabel'), onchange: e => {
        const k = e.target.value; if (it.type === k) return; it.type = k;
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
        ansSecs.push(sec(t('whichCorrect'), [], list), sec(t('explanation'), [rest(a, LIMITS.a)], a, pics.aimg.view));
      } else if (it.type === 'tf') {
        const seg = h('div', { class: 'seg seg-sm' });
        const drawTf = () => { seg.replaceChildren(...[true, false].map(v => h('button', { class: 'segbtn' + (it.tf === v ? ' active' : ''), onclick: () => { it.tf = v; markQuiz(); drawTf(); refreshSum(it); } }, t(v ? 'trueWord' : 'falseWord')))); };
        drawTf();
        ansSecs.push(sec(t('whichCorrect'), [], seg), sec(t('explanation'), [rest(a, LIMITS.a)], a, pics.aimg.view));
      } else ansSecs.push(sec(t('answerLabel'), [rest(a, LIMITS.a)], a, pics.aimg.view));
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
      card.addEventListener('drop', e => { const f = e.dataTransfer && [...(e.dataTransfer.files || [])].find(x => /^image\//.test(x.type)); const p = cur() === a ? pics.aimg : pics.img; if (f) { e.preventDefault(); p.put(f); } });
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
  },

  teams() {
    const list = h('div', { class: 'card' });
    game.teams.forEach((tm, i) => {
      const sc = h('input', { class: 'inp score-inp', type: 'number', step: '1', value: String(teamScore(tm)), 'aria-label': t('newTotalFor', { name: tm.name }),
        onchange: e => {
          const v = Number(e.target.value);
          if (e.target.value.trim() === '' || !Number.isSafeInteger(v)) { e.target.value = String(teamScore(tm)); toast(t('wholeNumbers')); return; }
          dropUndo(); tm.adjust = v - awardedTo(tm.id); markGame(); renderTeams();
        } });
      list.append(h('div', { class: 'rowedit' },
        h('input', { class: 'inp team-inp', style: teamVars(tm), value: tm.name, maxlength: String(Math.max(LIMITS.team, tm.name.length)), 'aria-label': t('teamName'), oninput: e => { tm.name = e.target.value.slice(0, 35) || tg('teamN', { n: i + 1 }); markGame(); renderTeams(); } }),
        sc,
        h('button', { class: 'sbtn danger', disabled: game.teams.length <= 1, 'aria-label': t('deleteTeam'), title: t('deleteTeam'), onclick: () => deleteTeam(tm) }, icon('trash'))));
    });
    const body = h('div', null,
      h('div', { class: 'colheads' }, h('span', null, t('teamName')), h('span', null, t('pointsWord'))),
      list,
      addButton(t('addTeam'), game.teams.length >= MAX_TEAMS, () => { dropUndo(); game.teams.push({ id: uid('t'), name: tg('teamN', { n: game.teams.length + 1 }), adjust: 0 }); ensureTurn(game); markGame(); renderTeams(); drawer.refresh(); }),
      h('p', { class: 'hint', style: 'margin-top:16px' }, t('turnHint')),
      h('p', { class: 'hint' }, t('teamsHint')));
    return { title: t('teamsScores'), body };
  },

  quizzes() {
    const list = h('div', { class: 'qzlist' });
    sortedQuizIds().forEach(id => {
      const q = quizzes[id], active = id === quiz.id, cells = q.categories.length * q.points.length;
      // Game language as a small flag corner in the top left of the card.
      const ql = LANGS.includes(q.lang) ? q.lang : 'de';
      list.append(h('div', { class: 'qz' + (active ? ' active' : '') },
        h('span', { class: 'qz-lang', role: 'img', title: t('gameLanguage') + ': ' + LANG_NAMES_DE[ql], 'aria-label': t('gameLanguage') + ': ' + LANG_NAMES_DE[ql], style: 'background-image:url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CORNER_FLAGS[ql]) + '")' }),
        h('button', { class: 'qz-main', onclick: () => { if (!active) { activate(id); drawer.refresh(); toast(t('quizOpened', { title: quizName(q) })); } } },
          h('div', { class: 'qz-title' + (q.topic.trim() ? '' : ' untitled') }, quizName(q)),
          h('div', { class: 'qz-meta' }, (active ? '● ' + t('active') + ' · ' : '') + t('quizMeta', { cats: q.categories.length, rows: q.points.length, filled: filledCount(q), total: cells }))),
        h('button', { class: 'sbtn', title: t('exportQuiz'), 'aria-label': t('exportQuiz'), onclick: () => exportQuiz(q) }, icon('download')),
        h('button', { class: 'sbtn', title: t('duplicate'), 'aria-label': t('duplicate'), onclick: () => duplicateQuiz(id) }, icon('copy')),
        h('button', { class: 'sbtn danger', title: t('deleteQuiz'), 'aria-label': t('deleteQuiz'), onclick: () => deleteQuiz(id) }, icon('trash'))));
    });
    const body = h('div', null, list,
      h('div', { class: 'btngrid' },
        h('button', { class: 'tilebtn', onclick: () => { addQuiz(makeQuiz('')); drawer.stack = [{ page: 'home' }, { page: 'edit', arg: { fresh: true } }]; drawer.render(); } }, icon('plus'), h('span', null, t('newQuiz'))),
        h('button', { class: 'tilebtn', onclick: () => drawer.push('ai') }, icon('sparkle'), h('span', null, t('aiNewQuiz'))),
        h('button', { class: 'tilebtn', onclick: openImport }, icon('upload'), h('span', null, t('openFile')))),
      h('p', { class: 'hint', style: 'margin-top:14px' }, t('quizzesHint')));
    return { title: t('myQuizzes'), body };
  },

  ai() {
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
    const bMixed = h('button', { class: 'segbtn', onclick: () => setMixed(true) }, t('aiTypesMixed'));
    const bOpen = h('button', { class: 'segbtn', onclick: () => setMixed(false) }, t('aiTypesOpen'));
    function setMixed(m) { d.mixed = m; bMixed.classList.toggle('active', m); bOpen.classList.toggle('active', !m); save(); }
    setMixed(d.mixed);

    const copyBtn = h('button', { class: 'btn primary wide', onclick: () => { if (ready()) copyWithFeedback(aiPrompt(d), t('promptCopied')); } }, icon('copy'), t('aiCopy'));
    const copyHint = h('p', { class: 'field-hint ai-hint' });
    const ready = () => !!(d.topic.trim() && d.audience.trim() && aiPointList(d.points).length);
    function check() {
      const ok = ready(); copyBtn.disabled = !ok;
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

    const body = h('div', null,
      h('p', { class: 'hint' }, t('aiIntro')),
      step(1, t('aiStep1')),
      field(t('aiTopic'), topic),
      field(t('aiAudience'), audience),
      h('div', { class: 'field' }, h('span', null, t('gameLanguage')), langrow),
      h('div', { class: 'two-col' },
        h('div', { class: 'field' }, h('span', null, t('aiCats')), h('div', { class: 'stepper-row' }, catMinus, catVal, catPlus)),
        field(t('aiPoints'), points, h('small', { class: 'field-hint' }, t('aiPointsHint')))),
      h('div', { class: 'field' }, h('span', null, t('aiTypes')), h('div', { class: 'seg' }, bMixed, bOpen)),
      field(t('aiNotes'), notes),
      h('div', { class: 'gap' }),
      step(2, t('aiStep2')),
      copyBtn, copyHint,
      h('div', { class: 'gap' }),
      step(3, t('aiStep3')),
      ta, status, create);
    return { title: t('aiNewQuiz'), body, wide: true };
  },

  // Game mode (who answers) as two explained choices, then jokers and catch-up power-ups: one compact row each, in their game colour,
  // with a switch. The four power-ups are listed below their switch, explained, for reading only (one switch keeps it simple).
  // Countdown per question: a page like every other setting (a pop-up would cover the board). Stays open after a choice.
  countdown() {
    const row = n => h('button', { class: 'mitem mode compact' + (settings.timer === n ? ' on' : ''), role: 'radio', 'aria-checked': settings.timer === n ? 'true' : 'false', onclick: () => setTimer(n) },
      h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, n ? t('secondsLong', { n }) : t('off'), n === TIMER_DEFAULT ? h('span', { class: 'mode-tag' }, t('modeDefault')) : null)),
      h('span', { class: 'radio', 'aria-hidden': 'true' }));
    const list = h('div', { class: 'mlist', role: 'radiogroup', 'aria-label': t('timePerQuestion') }, TIMER_STEPS.map(row));
    return { title: t('countdown'), body: h('div', null, h('div', { class: 'msec' }, h('div', { class: 'msec-head' }, h('div', { class: 'msec-title' }, t('timePerQuestion'))), list),
      h('p', { class: 'hint' }, t('countdownHint'))) };
  },
  jokers() {
    const modeCard = (all, ic, title, desc) => h('button', { class: 'mitem mode' + (settings.allAnswer === all ? ' on' : ''), role: 'radio', 'aria-checked': settings.allAnswer === all ? 'true' : 'false', onclick: () => setAllAnswer(all) },
      icon(ic), h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, title, all ? null : h('span', { class: 'mode-tag' }, t('modeDefault'))), h('span', { class: 'pu-desc' }, desc)), h('span', { class: 'radio', 'aria-hidden': 'true' }));
    const modes = h('div', { class: 'mlist', role: 'radiogroup', 'aria-label': t('modeQ') },
      modeCard(false, 'next', t('modeOne'), t('modeOneDesc')), modeCard(true, 'checks', t('allAnswer'), t('modeAllDesc')));
    const on = settings.jokers, n = Math.min(jokerCount(itemIndex.size), itemIndex.size);
    const sw = h('span', { class: 'switch' + (on ? ' on' : ''), role: 'switch', 'aria-checked': on ? 'true' : 'false' });
    const puSw = h('span', { class: 'switch' + (settings.powerUps ? ' on' : ''), role: 'switch', 'aria-checked': settings.powerUps ? 'true' : 'false' });
    const star = h('span', { class: 'pu-ico pu-gold', 'aria-hidden': 'true' }); star.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + STAR_PATH + '"/></svg>';
    const list = h('div', { class: 'mlist' },
      h('button', { class: 'mitem pu', onclick: () => setJokers(!settings.jokers) }, star,
        h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t('jokers')),
          h('span', { class: 'pu-desc' }, h('b', { class: 'pu-x' }, '×' + JOKER_FACTOR), ' ' + t('jokerDesc', { n }))), sw),
      h('button', { class: 'mitem pu', onclick: () => setPowerUps(!settings.powerUps) }, h('span', { class: 'pu-ico pu-grad', 'aria-hidden': 'true' }, icon('bolt')),
        h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t('powerUps')), h('span', { class: 'pu-desc' }, t('puMenuDesc'))), puSw),
      h('div', { class: 'pu-kinds' + (settings.powerUps ? '' : ' off') }, PU_KINDS.filter(k => !settings.allAnswer || PU[k].all).map(k => h('div', { class: 'pu-kind' }, puEmblem(k),
        h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t(PU[k].name), PU[k].strong ? h('span', { class: 'mode-tag' }, t('puStrongTag')) : null),
          h('span', { class: 'pu-desc' }, t(puDescKey(k)) + ' ' + t(PU[k].when)))))));
    const head = txt => h('div', { class: 'msec-head' }, h('div', { class: 'msec-title' }, txt));
    return { title: t('jokersMenu'), body: h('div', null, h('div', { class: 'msec' }, head(t('modeQ')), modes), h('div', { class: 'msec' }, head(t('rewardsTitle')), list)) };
  }
};

// Global joker switch: adds jokers to the open fields of the current game or takes them away. Other games follow when opened.
// Off and on again (without reloading) brings back the very same open jokers; only a shortfall is topped up in proportion.
function setJokers(on) {
  settings.jokers = !!on; markMeta();
  if (!on) parkedJokers = { game, ids: game.jokers.filter(id => !game.played[id]) };
  else {
    if (parkedJokers && parkedJokers.game === game) game.jokers = game.jokers.concat(parkedJokers.ids.filter(id => !game.played[id] && !game.jokers.includes(id)));
    parkedJokers = null;
  }
  ensureJokers(quiz, game, true); markGame(); flush();
  renderBoard(); drawer.refresh();
  const open = game.jokers.filter(id => !game.played[id]).length;
  // Near the end too few fields may be left for a fair share (10 fields, 8 played: 2 × 2/10 = 0.4 → none): say so.
  toast(!on ? t('jokersRemoved') : open ? tn('jokersAdded', open) : t('jokersNoneLeft'), on && !open ? 4200 : 0);
}

function setTimer(n) { if (settings.timer === n) return; settings.timer = n; markMeta(); flush(); drawer.refresh(); }

// "All answer": every team writes its answer down, the teacher taps all teams that got it right. One switch for all quizzes.
function setAllAnswer(on) {
  if (settings.allAnswer === !!on) return;
  settings.allAnswer = !!on; markMeta();
  // Held second chance / extra turn become swap / turbo there; the menu then lists only the kinds of the mode.
  const changed = puFitMode(game);
  if (changed.length) markGame();
  flush();
  drawer.refresh(); if (activeItem) { renderAwards(); renderPuCard(); }
  // Power-ups switched off: they are only hidden, so no notice about them.
  if (changed.length) renderTeams();
  if (changed.length && settings.powerUps) toast(t('puConverted', { list: changed.map(x => x.tm.name + ': ' + t(PU[x.from].name) + ' → ' + t(PU[x.to].name)).join(', ') }), 4200);
  if (!game.started) renderBoard();
}

function openImport() { $('importInput').value = ''; $('importInput').click(); }
function moveCat(ci, d) { const j = ci + d; if (j < 0 || j >= quiz.categories.length) return; const a = quiz.categories; [a[ci], a[j]] = [a[j], a[ci]]; afterStructureChange(); }
async function deleteCat(ci) {
  const c = quiz.categories[ci]; const n = c.items.filter(hasContent).length;
  if (n && !(await uiConfirm(tn('deleteCatConfirm', n, { name: c.name || t('categoryN', { n: ci + 1 }) }), { title: t('deleteCategory'), ok: t('delete'), danger: true }))) return;
  quiz.categories.splice(ci, 1); afterStructureChange();
}
function addCat() {
  if (quiz.categories.length >= MAX_CATS) return;
  quiz.categories.push({ id: uid('c'), name: t('categoryN', { n: quiz.categories.length + 1 }), items: quiz.points.map(blankItem) });
  afterStructureChange();
  setTimeout(() => { const inputs = $('drawerBody').querySelectorAll('.catname'); const last = inputs[inputs.length - 1]; if (last) { try { last.focus({ preventScroll: true }); } catch (e) { last.focus(); } last.select(); last.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 60);
}
function addRow() {
  if (quiz.points.length >= MAX_ROWS) return;
  const p = quiz.points, last = p[p.length - 1], step = p.length > 1 ? last - p[p.length - 2] : last;
  p.push(clamp(last + (step > 0 ? step : last || 100), 1, MAX_POINTS));
  quiz.categories.forEach(c => c.items.push(blankItem()));
  afterStructureChange();
}
async function deleteRow(r) {
  const n = quiz.categories.filter(c => hasContent(c.items[r])).length;
  if (n && !(await uiConfirm(tn('deleteRowConfirm', n, { points: quiz.points[r] }), { title: t('deletePointLevel'), ok: t('delete'), danger: true }))) return;
  quiz.points.splice(r, 1); quiz.categories.forEach(c => c.items.splice(r, 1)); afterStructureChange();
}
async function deleteTeam(tm) {
  if (game.teams.length <= 1) return;
  const sc = teamScore(tm);
  if (sc !== 0 && !(await uiConfirm(t('deleteTeamConfirm', { name: tm.name, score: sc }), { title: t('deleteTeam'), ok: t('delete'), danger: true }))) return;
  dropUndo(); game.teams = game.teams.filter(x => x !== tm); ensureTurn(game); cleanPowerUps(game); markGame(); renderTeams(); renderBoard(); drawer.refresh();
}
// Changing a quiz's language also renames teams that still carry a default name ("Team 2" -> "Equipo 2").
function setGameLang(l) {
  if (!LANGS.includes(l) || quiz.lang === l) return;
  quiz.lang = l; markQuiz();
  const words = LANGS.map(x => I18N[x].teamN.replace('{n}', '').trim());
  game.teams.forEach(tm => { const m = tm.name.match(/^(.+) (\d+)$/); if (m && words.includes(m[1])) tm.name = tr(l, 'teamN', { n: m[2] }); });
  // Everything on the game screen follows at once (board, team cards, power-up badges); a banner still showing in the old language goes.
  hideBanner(); markGame(); renderAll(); refreshSnack(); drawer.refresh();
}

