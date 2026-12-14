// ============================================================== BOOT
function bindStatic() {
  $('menuBtn').onclick = () => drawer.open();
  $('drawerClose').onclick = () => drawer.close();
  $('drawerBack').onclick = () => drawer.back();
  $('scrim').onclick = () => drawer.close();
  $('resultsBtn').onclick = () => showResults();
  $('fullBtn').onclick = toggleFullscreen;
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, updateFullIcon));
  $('revealBtn').onclick = () => flipCard(true);
  $('flipBackBtn').onclick = () => flipCard(false);
  $('closeQuestion').onclick = closeQuestion;
  $('editQuestionBtn').onclick = () => { const id = activeItem; drawer.open('edit', { focus: id }); };
  ['questionImage', 'answerImage'].forEach(k => { $(k).onclick = () => { $('lightboxImg').src = $(k).src; show($('lightbox')); }; });
  $('lightbox').onclick = () => hide($('lightbox'));
  $('closeTeacher').onclick = () => hide($('teacherOverlay'));
  $('printBtn').onclick = printKey;
  $('shareKeyBtn').onclick = shareKey;
  $('jokerReveal').addEventListener('click', finishJokerReveal);
  $('puReveal').addEventListener('click', tapPuReveal);
  $('resultsBack').onclick = hideResults;
  $('resultsNewGame').onclick = newGameFlow;
  $('resultsEnd').onclick = endGame;
  $('snackUndo').onclick = undo;
  $('importInput').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; importFile(f); });
  [$('quizOverlay'), $('teacherOverlay')].forEach(el => el.addEventListener('click', e => { if (e.target === el) { if (el === $('quizOverlay')) closeQuestion(); else hide(el); } }));
  $('resultsOverlay').addEventListener('click', e => { if (e.target === $('resultsOverlay')) hideResults(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (modalClose) { modalCancel(); return; }
      if ($('lightbox').classList.contains('active')) { hide($('lightbox')); return; }
      if ($('jokerReveal').classList.contains('visible')) { finishJokerReveal(); return; }
      if ($('puReveal').classList.contains('visible')) { finishPuReveal(); return; }
      if ($('resultsOverlay').classList.contains('visible')) { hideResults(); return; }
      if ($('quizOverlay').classList.contains('active')) { closeQuestion(); return; }
      if ($('teacherOverlay').classList.contains('active')) { hide($('teacherOverlay')); return; }
      if (drawer.isOpen()) { if (drawer.stack.length > 1) drawer.back(); else drawer.close(); }
      return;
    }
    if ((e.key === ' ' || e.key === 'Enter') && activeItem && !modalClose && !drawer.isOpen() && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !(e.key === 'Enter' && $('quizOverlay').contains(e.target))) { e.preventDefault(); flipCard(); }
  });
}
// Always light (Tim, Dec. 2026): color-scheme "only light" keeps browsers from darkening the page and
// darkreader-lock stops Dark Reader. If some other viewer still inverts the page with a filter, switch it off.
function undoHostInversion() {
  try {
    [document.documentElement, document.body].forEach(el => {
      if (/invert/i.test(getComputedStyle(el).filter || '') && el.style.getPropertyValue('filter') !== 'none') el.style.setProperty('filter', 'none', 'important');
    });
  } catch (e) {}
}
async function boot() {
  try { await Store.init(); } catch (e) {}
  let all = {};
  try { all = await Store.getAll(); } catch (e) {}
  const meta = all.meta && typeof all.meta === 'object' ? all.meta : {};
  // First start: German, 30-second countdown.
  settings.sound = typeof meta.sound === 'boolean' ? meta.sound : true;
  settings.timer = TIMER_STEPS.includes(meta.timer) ? meta.timer : TIMER_DEFAULT;
  settings.jokers = typeof meta.jokers === 'boolean' ? meta.jokers : true;
  settings.allAnswer = meta.allAnswer === true;
  settings.powerUps = typeof meta.powerUps === 'boolean' ? meta.powerUps : true;
  (Array.isArray(meta.order) ? meta.order : []).forEach(id => {
    if (quizzes[id]) return;
    const q = sanitizeQuiz(all['quiz:' + id]);
    if (q && q.id === id) { quizzes[id] = q; store.order.push(id); games[id] = sanitizeGame(all['game:' + id], q); }
  });
  // Default quizzes: all of them on a new device; on an existing one only those it does not have yet (matched by title), once.
  const seeded = Number.isInteger(meta.seed) ? meta.seed : 0;
  if (seeded < SEED_VERSION || !store.order.length) {
    const have = new Set(Object.values(quizzes).map(q => q.topic.trim().toLowerCase()));
    defaultQuizzes().forEach(q => {
      const key = q.topic.trim().toLowerCase();
      if (have.has(key) || (SEED_OLD_TOPICS[key] || []).some(o => have.has(o))) return;
      quizzes[q.id] = q; games[q.id] = newGame(q); store.order.push(q.id); markQuiz(q.id); markGame(q.id);
    });
  }
  store.activeId = quizzes[meta.activeId] ? meta.activeId : sortedQuizIds()[0];
  quiz = quizzes[store.activeId]; game = games[quiz.id]; ensureTurn(game); reindex(); ensureJokers(quiz, game); puFitMode(game);
  markMeta(); markGame();
  bindStatic(); renderAll(); renderBoard(true); resetLead(); updateFullIcon();
  document.body.classList.add('ready');
  undoHostInversion(); setTimeout(undoHostInversion, 1200);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  // Offline start (home screen app, bad school Wi-Fi): sw.js keeps a copy of the app files. Not for a copy opened from disk.
  try { if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
  window.__cq = { get quiz() { return quiz; }, get game() { return game; }, get settings() { return settings; }, parseTable, ensureJokers, jokerCount, flush, store, quizzes, games, teamScore, isComplete, startGame, keyPages, get mode() { return Store.mode; },
    puCheck, roundsDone, valueFor, swapCandidates, decidedWinner, showPuReveal, quizGrade, sortedQuizIds, frameLayout, fxParse, fxText, fx, fitFx, htmlTableToTsv, aiPrompt, molFromSmiles, molToSmiles, molHCount, MOL_LIST, render() { renderTeams(); renderBoard(); } };
}
boot();
