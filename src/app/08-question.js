// ------------------------------------------------------ question card
let activeItem = null;
function catLabel(c) { return quiz.categories[c].name.trim() || '—'; }
function renderOptions(box, item, reveal) {
  box.replaceChildren();
  if (item.type === 'open') { box.classList.add('hidden'); return; }
  const tf = item.type === 'tf';
  const list = tf ? [{ t: tg('trueWord'), ok: item.tf === true }, { t: tg('falseWord'), ok: item.tf === false }] : mcOptions(item);
  if (!list.length) { box.classList.add('hidden'); return; }
  box.className = 'qopts' + (reveal ? ' reveal' : '') + (tf ? ' tf' : '');
  list.forEach((o, i) => box.append(h('div', { class: 'qopt' + (reveal ? (o.ok ? ' right' : ' wrong') : ''), style: '--ac:' + (tf ? ['#10b981', '#ef4444'][i] : ANSWER_COLORS[i]) },
    tf ? null : h('span', { class: 'qopt-key' }, 'ABCD'[i]), h('span', { class: 'qopt-text' }, tf ? o.t : fx(o.t)), reveal && o.ok ? icon('check', 'qopt-ok') : null)));
}
let qTiming = null;
function openQuestion(id, fromEl, skipReveal, backSide) {
  const pos = itemIndex.get(id); if (!pos) return;
  hideSnack();
  if (isJoker(id) && !game.played[id] && !skipReveal) {
    if (fromEl) { fromEl.classList.add('wiggle'); setTimeout(() => fromEl.classList.remove('wiggle'), 520); }
    setTimeout(() => showJokerReveal(() => openQuestion(id, null, true)), 420);
    return;
  }
  activeItem = id; if (!backSide) qTiming = { id, open: Date.now(), flip: 0 };
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const { item, c, r } = pos, joker = isJoker(id), base = quiz.points[r], val = cardValue(id);
  const card = $('qcard'); card.classList.remove('flipped', 'shake'); card.setAttribute('style', sliceVars(c, quiz.categories.length));
  $('questionCategory').textContent = catLabel(c); $('answerCategory').textContent = catLabel(c);
  const valText = tng('pointsN', val);
  $('questionValue').textContent = valText; $('answerValue').textContent = valText;
  $('jokerNotice').textContent = '★ ' + tg('jokerX2'); $('jokerNotice').classList.toggle('hidden', !joker);
  const qt = $('questionText'), hasQ = !!item.q.trim();
  if (hasQ) setFx(qt, item.q); else qt.textContent = item.img ? '' : tg('emptyQuestion');
  qt.classList.toggle('placeholder', !hasQ); qt.classList.toggle('hidden', !hasQ && !!item.img);
  sizeClass(qt, fxText(item.q).length);
  setImg($('questionImage'), item.img);
  renderOptions($('questionOpts'), item, false);
  // Back side
  const at = $('answerText'), note = $('answerNote'); $('answerLabel').textContent = tg('solution');
  if (item.type === 'open') {
    if (item.a.trim()) setFx(at, item.a); else at.textContent = item.aimg ? '' : tg('noAnswer');
    at.classList.toggle('hidden', !item.a.trim() && !!item.aimg);
    sizeClass(at, fxText(item.a).length); note.classList.add('hidden');
  } else {
    const right = item.type === 'tf' ? (item.tf === null ? '' : tg(item.tf ? 'trueWord' : 'falseWord')) : mcOptions(item).filter(o => o.ok).map(o => o.t).join(' · ');
    if (right) setFx(at, right); else at.textContent = tg('noAnswer');
    at.classList.remove('hidden'); sizeClass(at, fxText(right).length);
    setFx(note, item.a); note.classList.toggle('hidden', !item.a.trim());
  }
  renderOptions($('answerOpts'), item, true);
  setImg($('answerImage'), item.aimg);
  $('customAward').classList.add('hidden');
  renderAwards(); show($('quizOverlay')); renderPuCard();
  fitCardFx();
  $('qbodyFront').scrollTop = 0; $('qbodyBack').scrollTop = 0;
  if (backSide) { card.classList.add('flipped'); startTimer(); stopTimer(true); zoomIn(card, null); return; }
  zoomIn(card, fromEl); Sound.play('open');
  startTimer();
}
// Formulas on both sides of the card fit their lines (again once the formula fonts are there, and after a resize).
function fitCardFx() {
  const card = $('qcard'); if (!card.querySelector('.fx-m')) return;
  fitFx(card);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if ($('quizOverlay').classList.contains('active')) fitFx(card); });
}
window.addEventListener('resize', debounce(() => { if ($('quizOverlay').classList.contains('active')) fitCardFx(); }, 150));
// Question and answer share the same three text sizes.
function sizeClass(el, len) { el.classList.toggle('long', len > 140 && len <= 240); el.classList.toggle('xlong', len > 240); }
function setImg(el, src) { if (src) { el.src = src; el.classList.remove('hidden'); } else { el.removeAttribute('src'); el.classList.add('hidden'); } }
function zoomIn(el, fromEl) {
  if (!el.animate) return;
  try {
    const to = el.getBoundingClientRect(); let frames;
    if (fromEl) {
      const f = fromEl.getBoundingClientRect();
      const dx = (f.left + f.width / 2) - (to.left + to.width / 2), dy = (f.top + f.height / 2) - (to.top + to.height / 2);
      frames = [{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + (f.width / to.width) + ',' + (f.height / to.height) + ')', opacity: 0.4 }, { transform: 'none', opacity: 1 }];
    } else frames = [{ transform: 'scale(.9) translateY(20px)', opacity: 0 }, { transform: 'none', opacity: 1 }];
    el.animate(frames, { duration: fromEl ? 520 : 380, easing: 'cubic-bezier(.2,1.1,.3,1)' });
  } catch (e) {}
}
function closeQuestion() { stopTimer(); hide($('quizOverlay')); activeItem = null; }
function flipCard(toBack) {
  const card = $('qcard'), on = toBack == null ? !card.classList.contains('flipped') : toBack;
  if (card.classList.contains('flipped') === on) return;
  card.classList.toggle('flipped', on); stopTimer(true);
  if (on && qTiming && qTiming.id === activeItem && !qTiming.flip) qTiming.flip = Date.now();
  renderPuCard();
  Sound.play('flip');
}
// Countdown (optional): a thin line along the card header, very quiet until the last 5 s.
let timerRAF = null;
function startTimer() {
  stopTimer(); const bar = $('qtimer'), secs = settings.timer;
  bar.classList.toggle('hidden', !secs); bar.classList.remove('t-warn', 't-over'); $('qtimerBar').style.transform = 'scaleX(1)';
  if (!secs) return;
  const total = secs * 1000, t0 = performance.now() + 500; let lastSec = null;
  const step = now => {
    const left = Math.max(0, total - Math.max(0, now - t0)), s = Math.ceil(left / 1000);
    $('qtimerBar').style.transform = 'scaleX(' + (left / total) + ')';
    if (left <= 5000 && left > 0) { bar.classList.add('t-warn'); if (s !== lastSec) { lastSec = s; Sound.play('tick'); } }
    if (left <= 0) { bar.classList.remove('t-warn'); bar.classList.add('t-over'); Sound.play('timeup'); const card = $('qcard'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); timerRAF = null; return; }
    timerRAF = requestAnimationFrame(step);
  };
  timerRAF = requestAnimationFrame(step);
}
function stopTimer(keepVisible) { if (timerRAF) cancelAnimationFrame(timerRAF); timerRAF = null; if (!keepVisible) $('qtimer').classList.remove('t-warn'); }

function allocFor(map) { const a = {}; game.teams.forEach(tm => { a[tm.id] = map[tm.id] || 0; }); return a; }
function renderAwards() {
  if (!activeItem) return;
  const bar = $('awardBar'); bar.replaceChildren(); const val = valueOf(activeItem);
  if (settings.allAnswer) { renderAllAwards(bar, val); return; }
  const active = turnsActive() ? game.teams.find(tm => tm.id === game.turn) : null;
  const main = h('div', { class: 'award-main' });
  (active ? [active] : game.teams).forEach(tm => { const v = valueFor(activeItem, tm.id), tb = turboDoubles(activeItem, tm.id); main.append(h('button', { class: 'award-btn', style: teamVars(tm), onclick: () => record(allocFor({ [tm.id]: v })) },
    tb ? puEmblem('turbo') : null, h('span', { class: 'award-pts' }, '+' + v), h('span', { class: 'award-name' }, active ? tg('giveTo', { name: tm.name }) : tm.name))); });
  bar.append(main);
  const rest = h('div', { class: 'award-rest' });
  // Stealing: with a turbo on the question the chips show their (doubled) points too, so it is clear what stealing brings
  // (Tim, Dec 2026: "200 on the card, but only 100 flew over" — the turbo now counts for stealing teams as well).
  const differ = turboTeams(activeItem).length > 0;
  if (active) game.teams.filter(tm => tm !== active).forEach(tm => { const v = valueFor(activeItem, tm.id); rest.append(h('button', { class: 'achip', style: teamVars(tm), onclick: () => record(allocFor({ [tm.id]: v })) },
    h('i', { class: 'dot' }), tm.name, differ ? h('span', { class: 'achip-pts' }, '+' + v) : null)); });
  rest.append(h('button', { class: 'achip neutral', onclick: () => record(allocFor({})) }, icon('ban'), tg('noPoints')));
  rest.append(h('button', { class: 'achip neutral', 'aria-label': tg('morePoints'), title: tg('morePoints'), onclick: toggleCustomAward }, icon('more')));
  bar.append(rest);
  showPreviousAward(game.played[activeItem]);
}
// "All answer": tap every team that got it right (each gets the full value, jokers double for all), then confirm.
function renderAllAwards(bar, val) {
  const prev = game.played[activeItem];
  const picked = new Set(prev ? game.teams.filter(tm => allocOf(prev, tm.id) > 0).map(tm => tm.id) : []);
  const n = game.teams.length, main = h('div', { class: 'award-main all', style: '--cols:' + (n <= 3 ? n : n === 4 ? 2 : 3) });
  const confirm = h('button', { class: 'achip primary', onclick: () => { const m = {}; picked.forEach(id => { m[id] = valueFor(activeItem, id); }); record(allocFor(m)); } }, icon('check'), tg('allAward'));
  const sync = () => {
    main.querySelectorAll('.award-btn').forEach(b => { const on = picked.has(b.dataset.team); b.classList.toggle('picked', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    confirm.disabled = !picked.size;
  };
  game.teams.forEach(tm => main.append(h('button', { class: 'award-btn', 'data-team': tm.id, style: teamVars(tm), onclick: () => { if (picked.has(tm.id)) picked.delete(tm.id); else picked.add(tm.id); sync(); } },
    h('span', { class: 'award-tick' }, icon('check')), h('span', { class: 'award-name' }, tm.name), h('span', { class: 'award-pts' }, '+' + valueFor(activeItem, tm.id)))));
  const rest = h('div', { class: 'award-rest' }, confirm,
    h('button', { class: 'achip neutral', onclick: () => record(allocFor({})) }, icon('ban'), tg('noPoints')),
    h('button', { class: 'achip neutral', 'aria-label': tg('morePoints'), title: tg('morePoints'), onclick: toggleCustomAward }, icon('more')));
  bar.append(h('div', { class: 'award-hint' }, tg('allHint')), main, rest);
  sync();
  showPreviousAward(prev);
}
function showPreviousAward(prev) {
  if (prev) {
    const parts = game.teams.map(tm => ({ n: tm.name, p: allocOf(prev, tm.id) })).filter(x => x.p !== 0);
    $('previousAward').textContent = tg('previousAward', { list: parts.length ? parts.map(x => x.n + ' ' + (x.p > 0 ? '+' : '') + x.p).join(' · ') : tg('noPoints') });
  } else $('previousAward').textContent = '';
}
function toggleCustomAward() {
  const panel = $('customAward');
  if (!panel.classList.contains('hidden')) { panel.classList.add('hidden'); return; }
  const val = cardValue(activeItem), prev = game.played[activeItem]; panel.replaceChildren();
  panel.append(h('h3', null, tg('customTitle')), h('p', null, tg('customHelp', { val })));
  const grid = h('div', { class: 'custom-award-grid' });
  game.teams.forEach(team => grid.append(h('label', { class: 'custom-field' }, h('span', null, team.name),
    h('input', { type: 'number', step: '1', 'data-team': team.id, value: String(allocOf(prev, team.id)), 'aria-label': tg('pointsFor', { name: team.name }) }))));
  panel.append(grid);
  const row = h('div', { class: 'btnrow' },
    h('button', { class: 'btn primary', onclick: () => {
      const map = {}; let ok = true;
      grid.querySelectorAll('input').forEach(inp => { const v = inp.value.trim() === '' ? 0 : Number(inp.value); if (!Number.isSafeInteger(v)) ok = false; map[inp.dataset.team] = v; });
      if (!ok) { uiAlert(tg('wholeNumbers')); return; }
      record(allocFor(map));
    } }, tg('applyPoints')));
  if (game.teams.length >= 2) {
    const share = Math.round(val / game.teams.length);
    row.append(h('button', { class: 'btn', onclick: () => { const m = {}; game.teams.forEach(tm => { m[tm.id] = share; }); record(allocFor(m)); } }, icon('half'), tg('splitAll', { n: share })));
  }
  row.append(h('button', { class: 'btn', onclick: () => panel.classList.add('hidden') }, tg('cancel')));
  panel.append(row); panel.classList.remove('hidden');
  setTimeout(() => { try { panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }, 30);
}
let lastLeaderId = null, undoState = null, followUps = [];
function record(alloc) {
  if (!activeItem) return;
  for (const k in alloc) if (!Number.isSafeInteger(alloc[k])) { uiAlert(tg('wholeNumbers')); return; }
  const id = activeItem, prev = game.played[id] ? clone(game.played[id]) : null;
  const from = $('qcard').getBoundingClientRect();
  clearFollowUps();
  undoState = { kind: 'award', snap: gameSnapshot(), id, timing: qTiming && qTiming.id === id ? Object.assign({}, qTiming) : null };
  let keepTurn = false;
  // A correction keeps everything recorded with the first answer (joker, power-ups, whose turn it was).
  if (prev) game.played[id] = Object.assign({}, prev, { alloc });
  else {
    const e = { alloc, at: Date.now() };
    if (qTiming && qTiming.id === id) e.rt = Math.max(0, (qTiming.flip || e.at) - qTiming.open);
    if (isJoker(id)) e.jk = true;
    if (turnsActive() && game.turn) e.turn = game.turn;
    if (settings.allAnswer) e.all = true;
    puRecord(id, e);
    keepTurn = turnsActive() && puKeepsTurn(e);
    game.played[id] = e; game.ended = false;
  }
  if (!prev && turnsActive() && !keepTurn) advanceTurn();
  const justCompleted = isComplete() && !game.finishedShown;
  if (justCompleted) game.finishedShown = true;
  const decided = !justCompleted && !game.decidedShown && !game.ended ? decidedWinner() : null;
  // Catch-up power-up: checked after new answers only, not while the game is over or decided.
  const gifts = !prev && !justCompleted && !decided && !game.ended ? puCheck() : null;
  puHidden = gifts ? gifts.map(x => x.tm.id) : [];
  markGame(); flush();
  const deltas = game.teams.map(tm => ({ tm, d: (alloc[tm.id] || 0) - allocOf(prev, tm.id) })).filter(x => x.d !== 0);
  const cur = game.played[id], joker = !prev && (isJoker(id) || !!(cur.tb && cur.tb.length)) && deltas.some(x => x.d > 0);
  closeQuestion();
  justPlayed = id; renderBoard();
  renderTeams({ delay: deltas.length ? 820 : 0 });
  if (deltas.length) flyPoints(from, deltas, joker);
  if (prev) Sound.play('soft');
  else Sound.play(joker ? 'jokerWin' : deltas.some(x => x.d > 0) ? 'award' : 'none');
  showSnack(() => prev ? tg('pointsCorrected') : snackText(alloc));
  // One message after the other: new leader, extra turn, new power-up.
  const keeper = keepTurn ? game.teams.find(tm => tm.id === game.turn) : null;
  const steps = [() => checkLead() ? 2600 : 0, () => keeper ? (puBanner(keeper, tg('puExtraNow', { name: keeper.name }), 'extra', 2600), Sound.play('turn'), 2600) : 0, () => { if (gifts) announcePowerUps(gifts); return 0; }];
  const runStep = i => { if (i < steps.length) { const d = steps[i](); followUps.push(setTimeout(() => runStep(i + 1), d)); } };
  followUps.push(setTimeout(() => runStep(0), deltas.length ? 1300 : 200));
  if (justCompleted) followUps.push(setTimeout(showResults, deltas.length ? 2000 : 600));
  else if (decided) followUps.push(setTimeout(() => showDecided(decided), deltas.length ? 2600 : 900));
}
function clearFollowUps() { followUps.forEach(clearTimeout); followUps = []; }
function snackText(alloc) {
  const won = game.teams.filter(tm => (alloc[tm.id] || 0) !== 0);
  if (!won.length) return tg('snackNone');
  if (won.length === 1) { const v = alloc[won[0].id]; return tg('snackAward', { n: (v > 0 ? '+' : '') + v, name: won[0].name }); }
  const v = alloc[won[0].id];
  if (v > 0 && won.every(tm => alloc[tm.id] === v)) return tg('snackMany', { n: '+' + v, count: won.length });
  return tg('snackSplit');
}
// Undo bar: visible for 5 seconds after points were given. Its text is a function, so a language switch can redraw it.
let snackTimer = null, snackLabel = null;
function showSnack(label) {
  const el = $('snack'); snackLabel = label; $('snackText').textContent = label();
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(snackTimer); snackTimer = setTimeout(hideSnack, 5000);
}
function hideSnack() { clearTimeout(snackTimer); $('snack').classList.remove('show'); undoState = null; snackLabel = null; }
function refreshSnack() { if (snackLabel) $('snackText').textContent = snackLabel(); }
// Undo (D2, Dec 2026): a copy of the whole game before the change, written back in place (other code keeps its reference to
// `game`). New fields of the game are covered automatically. Team names typed in the meantime stay.
function gameSnapshot() { return { game, data: clone(game), lastLeaderId }; }
function restoreGame(s) {
  const names = new Map(game.teams.map(tm => [tm.id, tm.name]));
  Object.keys(game).forEach(k => { delete game[k]; });
  Object.assign(game, clone(s.data));
  game.teams.forEach(tm => { if (names.has(tm.id)) tm.name = names.get(tm.id); });
  lastLeaderId = s.lastLeaderId;
}
// Changes that the copy must not overwrite (teams added or removed, totals typed in) end the undo window.
function dropUndo() { if (undoState) hideSnack(); }
function undo() {
  const u = undoState; hideSnack();
  if (!u || u.snap.game !== game || (u.id && !itemIndex.has(u.id))) return;
  clearFollowUps(); stopRoll();
  if (modalClose) modalCancel();
  hideResults(); hideBanner();
  restoreGame(u.snap); puFitMode(game); puHidden = []; cancelPuReveal();
  markGame(); flush();
  Sound.play('undo');
  if (u.kind === 'reset') { closeQuestion(); shownScores.clear(); renderAll(); return; }
  renderBoard(); renderTeams();
  // Back to the answer side, so the points can be given again straight away.
  qTiming = u.timing;
  openQuestion(u.id, null, true, true);
}
// The winner is certain once no other team can catch up with the points still on the board.
function remainingPoints() { let s = 0; itemIndex.forEach((v, id) => { if (!game.played[id]) s += valueOf(id); }); return s; }
function decidedWinner() {
  if (game.teams.length < 2) return null;
  const rest = remainingPoints(); if (rest <= 0) return null;
  const ranked = game.teams.map(tm => ({ tm, s: teamScore(tm) })).sort((a, b) => b.s - a.s);
  // A turbo (held or switched on) could double the dearest open question once more: for its own team, and with one team on
  // turn for any team that answers it (stealing counts double too). Never a joker: there the turbo stays for later.
  let maxOpen = 0; itemIndex.forEach((v, id) => { if (!game.played[id] && !isJoker(id)) maxOpen = Math.max(maxOpen, valueOf(id)); });
  const turboOf = tm => { const p = puOf(tm); return !!p && p.kind === 'turbo'; };
  const anyTurbo = !settings.allAnswer && game.teams.some(turboOf);
  const bonus = tm => anyTurbo || turboOf(tm) ? maxOpen * (TURBO_FACTOR - 1) : 0;
  return ranked.slice(1).every(x => ranked[0].s - x.s > rest + bonus(x.tm)) ? ranked[0].tm : null;
}
async function showDecided(tm) {
  // Never interrupt an open question: the check simply runs again after the next award.
  if (!game.teams.includes(tm) || activeItem || modalClose || game.decidedShown || $('jokerReveal').classList.contains('visible') || $('resultsOverlay').classList.contains('visible') || decidedWinner() !== tm) return;
  game.decidedShown = true; markGame(); flush();
  Sound.play('lead');
  const body = h('div', { class: 'decided', style: teamVars(tm) }, h('div', { class: 'decided-badge' }, icon('trophy')), h('h3', null, tg('decidedTitle')), h('p', { class: 'modal-text' }, tg('decidedText', { name: tm.name })));
  const go = await modal({ body, dismiss: false,
    actions: [{ label: tg('keepPlaying'), value: false }, { label: tg('ceremony'), kind: 'primary', value: true }] });
  if (go) endGame();
}
function endGame() { hideSnack(); game.ended = true; markGame(); flush(); hideResults(); showResults(); }

