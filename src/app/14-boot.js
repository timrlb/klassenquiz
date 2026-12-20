// ============================================================== BOOT
function bindStatic() {
  $('menuBtn').onclick = () => drawer.open();
  $('drawerClose').onclick = () => drawer.close();
  $('drawerBack').onclick = () => drawer.back();
  $('scrim').onclick = () => drawer.close();
  $('resultsBtn').onclick = () => showResults();
  $('fullBtn').onclick = toggleFullscreen;
  // B16: in the Home Screen app the page is full screen already, the button would do nothing.
  $('fullBtn').classList.toggle('hidden', isAppMode());
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, updateFullIcon));
  $('revealBtn').onclick = () => flipCard(true);
  $('noAnsBtn').onclick = noAnswer;
  $('passBtn').onclick = passQuestion;
  $('flipBackBtn').onclick = () => flipCard(false);
  $('closeQuestion').onclick = closeQuestion;
  // B2: from a question that is still open in a running game, the answer of this question is covered until tapped.
  $('editQuestionBtn').onclick = () => { const id = activeItem, veil = game.started && !game.played[id] && !$('qcard').classList.contains('flipped'); drawer.open('edit', { focus: id, veil }); };
  ['questionImage', 'answerImage'].forEach(k => { $(k).onclick = () => { $('lightboxImg').src = $(k).src; show($('lightbox')); }; });
  $('lightbox').onclick = () => hide($('lightbox'));
  $('closeTeacher').onclick = () => hide($('teacherOverlay'));
  $('printBtn').onclick = printKey;
  $('shareKeyBtn').onclick = shareKey;
  $('revealAllBtn').onclick = unveilAll;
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
      closeTopLayer();   // the table of layers in 06b-flow.js, topmost first
      return;
    }
    gameKey(e);
  });
}
// Keyboard (B10, Etappe 5; iPad with keyboard, school PC): Space/Enter turns the card, on the answer side 1–6 give the points
// to team 1–6 (with "all answer": tick the team, Enter confirms), 0 = nobody, Z = undo while the undo bar shows; on the
// question side A–F tap an option and W passes the question on (Etappe 7). Nothing on screen for it; never while typing or
// while something lies over the card.
function gameKey(e) {
  const el = /** @type {HTMLElement} */ (e.target);
  if (e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || drawer.isOpen()) return;
  if ((e.key === 'z' || e.key === 'Z') && undoState && !e.shiftKey && !$('snack').classList.contains('held')) { e.preventDefault(); undo(); return; }
  if (e.metaKey || e.ctrlKey || !activeItem) return;
  const top = topLayer(); if (!top || top.id !== 'question') return;
  const back = $('qcard').classList.contains('flipped');
  // "All answer": Enter gives the points to the ticked teams, also when a click left the focus on a team toggle or on "Antwort
  // zeigen" (Windows, Mac: Enter then ticked that team off again or turned the card back; found by tests/test_fuzz_games.py,
  // 17.12.2026). Only the buttons under the toggles and the free points keep their own Enter.
  if (e.key === 'Enter' && back && gameMode().pick && !el.closest('#awardBar .award-rest, #customAward')) {
    const ok = /** @type {HTMLButtonElement | null} */ ($('awardBar').querySelector('.achip.primary'));
    e.preventDefault(); if (ok && !ok.disabled) ok.click(); return;
  }
  if (e.key === 'Enter' && $('quizOverlay').contains(el) && el !== document.body) return;   // a focused button does its own thing
  // after a tapped answer (Etappe 7) the back only says who got what: Space/Enter closes the card
  if (back && pendingShow && pendingShow.id === activeItem) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); closeQuestion(); } return; }
  if (!back && passKey(e)) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flipCard(); return; }
  if (!back || !/^[0-9]$/.test(e.key)) return;
  e.preventDefault();
  const n = Number(e.key);
  if (n === 0) { record(allocFor({})); return; }
  const tm = game.teams[n - 1]; if (!tm) return;
  if (gameMode().pick) { const b = /** @type {HTMLElement | null} */ ($('awardBar').querySelector('.award-btn[data-team="' + tm.id + '"]')); if (b) b.click(); return; }
  record(allocFor({ [tm.id]: valueFor(activeItem, tm.id) }));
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
  firstStart = !all.meta;
  // First start: German, countdown on. Older saved times (15 … 120 s) mean on: the time now follows the question.
  settings.sound = typeof meta.sound === 'boolean' ? meta.sound : true;
  settings.timer = meta.timer === 0 ? 0 : TIMER_DEFAULT;
  settings.jokers = typeof meta.jokers === 'boolean' ? meta.jokers : true;
  settings.allAnswer = meta.allAnswer === true;
  settings.powerUps = typeof meta.powerUps === 'boolean' ? meta.powerUps : true;
  settings.finale = typeof meta.finale === 'boolean' ? meta.finale : true;   // Endspurt (Dec 2026): on unless switched off
  (Array.isArray(meta.order) ? meta.order : []).forEach(id => {
    if (quizzes[id]) return;
    const q = sanitizeQuiz(all['quiz:' + id]);
    if (q && q.id === id) { quizzes[id] = q; store.order.push(id); games[id] = sanitizeGame(all['game:' + id], q); }
  });
  // Default quizzes: all of them on a new device; on an existing one only those it does not have yet (matched by title), once.
  const seeded = Number.isInteger(meta.seed) ? meta.seed : 0;
  if (seeded < SEED_VERSION || !store.order.length) {
    const have = new Set(Object.values(quizzes).map(q => q.topic.trim().toLowerCase()));
    const added = {};
    defaultQuizzes().forEach(q => {
      const key = q.topic.trim().toLowerCase();
      if (have.has(key) || (SEED_OLD_TOPICS[key] || []).some(o => have.has(o))) return;
      quizzes[q.id] = q; games[q.id] = newGame(q); store.order.push(q.id); markQuiz(q.id); markGame(q.id); added[q.id] = q.updated;
    });
    Store.seeded(added);
  }
  store.activeId = quizzes[meta.activeId] ? meta.activeId : sortedQuizIds()[0];
  quiz = quizzes[store.activeId]; game = games[quiz.id]; ensureTurn(game); reindex(); ensureJokers(quiz, game); puFitMode(game);
  markMeta(); markGame();
  bindStatic(); renderAll(); renderBoard(true); resetLead(); updateFullIcon();
  document.body.classList.add('ready');
  // Never silently on the wrong storage (D1): say so, and say when changes of such a session were handed over.
  if (Store.fellBack) toast(t('storageFallback'), 10000);
  else if (Store.merged) toast(t('storageMerged'), 5000);
  undoHostInversion(); setTimeout(undoHostInversion, 1200);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  // Offline start (home screen app, bad school Wi-Fi): sw.js keeps a copy of the app files. Not for a copy opened from disk.
  try { if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
  window.__cq = { podiumOrder, Sound, get quiz() { return quiz; }, get game() { return game; }, get settings() { return settings; }, parseTable, ensureJokers, jokerCount, flush, store, quizzes, games, teamScore, isComplete, startGame, keyPages, get mode() { return Store.mode; },
    sanitizeQuiz, sanitizeGame, puCheck, roundsDone, valueFor, swapCandidates, decidedWinner, showPuReveal, quizGrade, sortedQuizIds, frameLayout, fxParse, fxText, fx, fitFx, htmlTableToTsv, aiPrompt, aiLink, timerSeconds, MOL_LIST, smilesFormula, valenceMarkup, smilesGraph, fxCodeGuess, fxPasteKind, fxErrors, render() { renderTeams(); renderBoard(); },
    idle: screenIdle, markGame, get flowPending() { return Flow.pending(); }, keyPdfReady: () => !!(keyPdf && (keyPdf.file || keyPdf.error)), layerOpen, hyphenPoint, hyphenateLabel, settleAnswer, answerEvent, resetLead };
}
boot();
