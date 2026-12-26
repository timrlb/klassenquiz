// ============================================================== DRAWER
// Pages of the drawer in PAGES; the two big ones in their own files: "Quiz bearbeiten" 13d-page-edit.js, "Neues Quiz mit KI" 13e-page-ai.js.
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
    onFit = null; if (popClose) popClose();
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
// Characters left, only shortly before the limit (Tim: "erst kurz vor Schluss ‚Noch … Zeichen'"), pale at the top right of the section
function rest(el, max) {
  const c = h('small', { class: 'qsec-rest', 'aria-live': 'polite' });
  const upd = () => { const n = el.value.length; c.textContent = n > max ? t('charsOver', { n: n - max }) : n >= max * 0.85 ? t('charsLeft', { n: max - n }) : ''; c.classList.toggle('over', n > max); };
  el.addEventListener('input', upd); upd(); return c;
}
function field(label, el, extra) { return h('label', { class: 'field' }, h('span', null, label), el, extra || null); }
function addButton(label, disabled, onClick) { return h('button', { class: 'addbtn', disabled, onclick: onClick }, icon('plus'), label); }

// The three ways to a new quiz, in this order (Tim, 16.12.2026: "Mit KI erstellen" first, then "Selbst erstellen").
// The three ways to a new quiz: tiles under "Meine Quizze", rows with a short line each on the page "Neues Quiz"
function createWays() {
  return [
    { icon: 'sparkle', label: t('createWithAi'), desc: t('createWithAiDesc'), onClick: () => drawer.push('ai') },
    { icon: 'plus', label: t('createSelf'), desc: t('createSelfDesc'), onClick: () => { addQuiz(makeQuiz('')); drawer.stack = [{ page: 'home' }, { page: 'edit', arg: { fresh: true } }]; drawer.render(); } },
    { icon: 'upload', label: t('openFile'), desc: t('openFileDesc'), onClick: openImport }];
}
function createTiles() {
  return h('div', { class: 'btngrid' }, ...createWays().map(w => h('button', { class: 'tilebtn create-way', onclick: w.onClick }, icon(w.icon), h('span', null, w.label))));
}
const PAGES = {
  home() {
    const body = h('div');
    if (Store.mode === 'memory') body.append(h('div', { class: 'warn' }, t('noStorage')));
    else if (Store.fellBack) body.append(h('div', { class: 'warn' }, t('storageFallbackMenu')));
    // Tim, 16.12.2026: creating a quiz is what new colleagues look for first, so it is the first row (same three ways as at the
    // bottom of "Meine Quizze", so "Datei öffnen" is in both). Not on its own above the group: a lone row without a heading.
    body.append(section(t('secQuiz'), quizName(quiz), [
      mitem('plus', t('newQuizMenu'), null, () => drawer.push('create')),
      mitem('edit', t('editQuiz'), filledCount(quiz) + '/' + itemIndex.size, () => drawer.push('edit')),
      mitem('folder', t('myQuizzes'), String(store.order.length), () => drawer.push('quizzes'))
    ]));
    body.append(section(t('secGame'), null, [
      mitem('users', t('teamsScores'), String(game.teams.length), () => drawer.push('teams')),
      // "Spielregeln" (Tim, 16.12.2026): mode, countdown, jokers, Endspurt and power-ups; listing every switch made the row too
      // long, so the mode and how many of the four options are on.
      mitem('star', t('jokersMenu'), t(gameMode().short) + ' · ' + tn('optionsOn', [settings.timer, settings.jokers, settings.finale, settings.powerUps].filter(Boolean).length), () => drawer.push('jokers'))
    ]));
    const sw = h('span', { class: 'switch' + (settings.sound ? ' on' : ''), role: 'switch', 'aria-checked': settings.sound ? 'true' : 'false' });
    body.append(section(t('secExtras'), null, [
      mitem('book', t('teacherKey'), null, () => { drawer.close(); openTeacherKey(); }),
      mitem('help', t('help'), null, () => drawer.push('help')),
      mitem('volume', t('sounds'), null, () => { settings.sound = !settings.sound; markMeta(); drawer.refresh(); if (settings.sound) Sound.play('soft'); else Sound.stopCountdown(); }, { trail: sw })
    ]));
    body.append(h('button', { class: 'reset-btn', onclick: newGameFlow }, icon('refresh'), t('startNewGame')));
    body.append(h('p', { class: 'foot-note' }, t('autosave')));
    return { title: t('menu'), body };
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
      h('p', { class: 'hint', style: 'margin-top:16px' }, t('teamsHint')));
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
        // One "…" per row (Etappe 9, Tim: three symbol buttons per row were too much)
        moreButton(t('quizActions'), () => [
          { icon: 'download', label: t('exportQuiz'), onClick: () => exportQuiz(q) },
          { icon: 'copy', label: t('duplicate'), onClick: () => duplicateQuiz(id) },
          { icon: 'trash', label: t('deleteQuiz'), danger: true, onClick: () => deleteQuiz(id) }])));
    });
    const body = h('div', null, list, createTiles(),
      h('p', { class: 'hint', style: 'margin-top:14px' }, t('quizzesHint')));
    return { title: t('myQuizzes'), body };
  },

  // "Neues Quiz" (own menu row, Tim 16.12.2026): the same three ways as under "Meine Quizze"
  create() {
    const list = h('div', { class: 'mlist' }, ...createWays().map(w => h('button', { class: 'mitem pu create-way', onclick: w.onClick },
      h('span', { class: 'pu-ico pu-plain', 'aria-hidden': 'true' }, icon(w.icon)),
      h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, w.label), h('span', { class: 'pu-desc' }, w.desc)), icon('right', 'chev'))));
    return { title: t('newQuizMenu'), body: list };
  },

  // Game mode (who answers) as two explained choices, then countdown, jokers, Endspurt and catch-up power-ups: one compact row each,
  // in their game colour,
  // with a switch. The four power-ups are listed below their switch, explained, for reading only (one switch keeps it simple).
  jokers() {
    // One card per entry of the mode table (MODES), the standard one tagged.
    const modeCard = m => h('button', { class: 'mitem mode' + (gameMode() === m ? ' on' : ''), role: 'radio', 'aria-checked': gameMode() === m ? 'true' : 'false', onclick: () => setMode(m.id) },
      icon(m.icon), h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t(m.label)), h('span', { class: 'pu-desc' }, t(m.desc))), h('span', { class: 'radio', 'aria-hidden': 'true' }));
    const modes = h('div', { class: 'mlist', role: 'radiogroup', 'aria-label': t('modeQ') }, MODE_IDS.map(id => modeCard(MODES[id])));
    // Countdown: just on or off (Tim, 16.12.2026), the time follows the question (timerSecondsAt). Here with the game's rules,
    // not as its own row in the main menu.
    const tsw = h('span', { class: 'switch' + (settings.timer ? ' on' : ''), role: 'switch', 'aria-checked': settings.timer ? 'true' : 'false' });
    const timer = h('button', { class: 'mitem pu', onclick: () => setTimer(settings.timer ? 0 : TIMER_DEFAULT) }, h('span', { class: 'pu-ico pu-plain', 'aria-hidden': 'true' }, icon('timer')),
      h('span', { class: 'mlabel' }, t('countdown')), tsw);   // no explanation (Tim, 16.12.2026: "einfach ja oder nein")
    const on = settings.jokers, n = Math.min(jokerCount(itemIndex.size), itemIndex.size);
    const sw = h('span', { class: 'switch' + (on ? ' on' : ''), role: 'switch', 'aria-checked': on ? 'true' : 'false' });
    const fsw = h('span', { class: 'switch' + (settings.finale ? ' on' : ''), role: 'switch', 'aria-checked': settings.finale ? 'true' : 'false' });
    const fn = finaleSize(ruleState());
    const puSw = h('span', { class: 'switch' + (settings.powerUps ? ' on' : ''), role: 'switch', 'aria-checked': settings.powerUps ? 'true' : 'false' });
    const star = h('span', { class: 'pu-ico pu-gold', 'aria-hidden': 'true' }); star.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + STAR_PATH + '"/></svg>';
    // Etappe 9 (Tim: too much text, labels): one short sentence per row, no ×2 marks and no tags; the power-ups only by name and
    // what they do (when to use one is said when the badge is tapped). Countdown in the same list, so the page has two groups.
    const list = h('div', { class: 'mlist' }, timer,
      h('button', { class: 'mitem pu', onclick: () => setJokers(!settings.jokers) }, star,
        h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t('jokers')),
          h('span', { class: 'pu-desc' }, t('jokerDesc', { n }))), sw),
      h('button', { class: 'mitem pu', onclick: () => setFinale(!settings.finale) }, puEmblem('finale', 'pu-ico'),
        h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t('finale')),
          h('span', { class: 'pu-desc' }, fn ? t('finaleDesc', { n: fn }) : t('finaleNone'))), fsw),
      h('button', { class: 'mitem pu', onclick: () => setPowerUps(!settings.powerUps) }, h('span', { class: 'pu-ico pu-grad', 'aria-hidden': 'true' }, icon('bolt')),
        h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t('powerUps')), h('span', { class: 'pu-desc' }, t('puMenuDesc'))), puSw),
      h('div', { class: 'pu-kinds' + (settings.powerUps ? '' : ' off') }, gameMode().puKinds.map(k => h('div', { class: 'pu-kind' }, puEmblem(k),
        h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t(PU[k].name)), h('span', { class: 'pu-desc' }, t(puDescKey(k))))))));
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

// Countdown on/off (the time per question comes from timerSecondsAt).
// Endspurt switch (all quizzes): open fields follow at once, played ones keep what they counted.
function setFinale(on) { settings.finale = !!on; markMeta(); flush(); renderBoard(); drawer.refresh(); if (activeItem) { renderAwards(); renderPuCard(); } }
function setTimer(n) { if (settings.timer === n) return; settings.timer = n; markMeta(); flush(); drawer.refresh(); }

// Game mode (MODES), one setting for all quizzes. "All answer": every team writes its answer down, the teacher taps all teams
// that got it right.
function setMode(id) {
  if (gameMode().id === id) return;
  setModeIn(settings, id); markMeta();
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

