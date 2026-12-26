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
  hideSnack(); stopPassRoll();
  // a joker the radar found is known already: no surprise reveal (Tim, 16.12.2026), the card shows the doubled value
  if (isJoker(id) && !game.played[id] && !skipReveal && !radarFoundAt(ruleState(), id)) {
    if (fromEl) { fromEl.classList.add('wiggle'); setTimeout(() => fromEl.classList.remove('wiggle'), 520); }
    Flow.after('open', 420, () => showJokerReveal(() => openQuestion(id, null, true)));
    return;
  }
  activeItem = id; if (!backSide) qTiming = { id, open: Date.now(), flip: 0 };
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const { item, c, r } = pos, joker = isJoker(id), base = quiz.points[r], val = cardValue(id);
  const card = $('qcard'); card.classList.remove('flipped', 'shake'); card.setAttribute('style', sliceVars(c, quiz.categories.length));
  $('questionCategory').textContent = catLabel(c); $('answerCategory').textContent = catLabel(c);
  // A joker shows its doubled value in gold with a star (Tim, 15.12.2026: instead of the pill "Doppelte Punkte").
  ['questionValue', 'answerValue'].forEach(k => {
    const el = $(k); el.textContent = tng('pointsN', val); el.classList.toggle('joker', joker); el.title = joker ? tg('jokerX2') : '';
    if (joker) el.prepend(icon('star', 'qstar'));
  });
  renderTurnNotice();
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
    sizeClass(at, fxText(item.a).length);
  } else {
    const right = item.type === 'tf' ? (item.tf === null ? '' : tg(item.tf ? 'trueWord' : 'falseWord')) : mcOptions(item).filter(o => o.ok).map(o => o.t).join(' · ');
    if (right) setFx(at, right); else at.textContent = tg('noAnswer');
    at.classList.remove('hidden'); sizeClass(at, fxText(right).length);
  }
  // the right option is also marked in the list below: structures in it stay moderate, so the explanation still fits
  at.classList.toggle('from-opts', item.type === 'mc');
  // The explanation (A3) under the solution, smaller and not bold. The answer picture belongs to the solution of an open
  // question (before the explanation) and to the explanation of the other types (after it), as in the editor.
  const ex = itemExpl(item), aimg = $('answerImage');
  if (ex.trim()) setFx(note, ex); else note.replaceChildren();
  note.classList.toggle('hidden', !ex.trim());
  if (item.type === 'open') note.before(aimg); else note.after(aimg);
  renderOptions($('answerOpts'), item, true);
  setImg(aimg, item.aimg);
  $('customAward').classList.add('hidden');
  show($('quizOverlay')); renderCardState();
  fitCardFx();
  $('qbodyFront').scrollTop = 0; $('qbodyBack').scrollTop = 0;
  if (backSide) { card.classList.add('flipped'); startTimer(); stopTimer(true); zoomIn(card, null); return; }
  zoomIn(card, fromEl); Sound.play('open');
  startTimer();
}
// "Team 2 ist dran" on the card (B16), in the team's colour; only when one team answers (with "all answer" everyone does).
// After a pass (Etappe 7) it names the team that has the question now.
// The card gets a frame in that team's colour (Tim, 16.12.2026; like the team card on turn and the played tiles).
function renderTurnNotice() {
  const el = $('turnNotice'), card = $('qcard'), tm = turnsActive() && !gameMode().pick && activeItem ? holdingTeam(activeItem) : null;
  el.classList.toggle('hidden', !tm); card.classList.toggle('framed', !!tm); if (!tm) return;
  card.setAttribute('style', teamVars(tm));
  el.textContent = tg('turnOf', { name: tm.name });
}
// The team holding the question: after the answer the last team it was passed to, or the team on turn then.
function holdingTeam(id) {
  const e = game.played[id]; if (!e) return answeringTeam(id);
  const t = e.ps && e.ps.length ? e.ps[e.ps.length - 1] : e.turn;
  return game.teams.find(x => x.id === t) || null;
}
// Formulas on both sides of the card fit their lines (again once the formula fonts are there, and after a resize).
function fitCardFx() {
  const card = $('qcard'); if (!card.querySelector('.fx-m')) return;
  fitFx(card);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (layerOpen('question')) fitFx(card); });
}
window.addEventListener('resize', debounce(() => { if (layerOpen('question')) fitCardFx(); }, 150));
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
// Closing the card after a tapped answer (Etappe 7) brings the board, the flying points and the messages that waited.
function closeQuestion() {
  const from = pendingShow ? $('qcard').getBoundingClientRect() : null;
  stopTimer(); stopPassRoll(); hide($('quizOverlay')); activeItem = null;
  if (from) runPendingShow(from);
}
function flipCard(toBack) {
  const card = $('qcard'), on = toBack == null ? !card.classList.contains('flipped') : toBack;
  if (card.classList.contains('flipped') === on || passRolling) return;
  card.classList.toggle('flipped', on); stopTimer(true);
  if (on && qTiming && qTiming.id === activeItem && !qTiming.flip) qTiming.flip = Date.now();
  renderCardState();
  Sound.play('flip');
}
// Countdown (one switch, the seconds per question from timerSecondsAt): a thin line along the card header in the colour of the team whose turn it is, the seconds as plain
// text beside "Team 2 ist dran"; the last 5 seconds show as a big number above the card (B9, Etappe 5). Turning the card stops
// it; back on the question it waits with the time that was left. Pause and "+15 s" were dropped (Tim, 16.12.2026: "zu selten
// genutzt"; more time is only needed when a question is passed on, which gets its own countdown in Etappe 7).
let timerRAF = null, clock = null;
function startTimer(ms) {
  // Other values than 0 and TIMER_DEFAULT only come from tests (a short fixed countdown).
  stopTimer(); let secs = !settings.timer ? 0 : settings.timer === TIMER_DEFAULT ? timerSeconds(activeItem) : settings.timer;
  // after a pass (Etappe 7): half the time, at least 10 s (the others have thought along already)
  const ps = activeItem ? passOf(ruleState(), activeItem) : null; if (ps && ps.teams.length) secs = passSeconds(secs);
  $('qtimer').classList.toggle('hidden', !secs); $('qclock').classList.toggle('hidden', !secs);
  if (!secs) { clock = null; return; }
  const total = ms || secs * 1000;
  clock = { total: Math.max(total, secs * 1000), left: total, paused: false, over: false };
  runClock(500);
}
// Runs from clock.left; the first call waits half a second, so the time starts once the card has zoomed in.
function runClock(delay) {
  const c = clock; if (!c) return;
  const t0 = performance.now() + (delay || 0), from = c.left;
  c.paused = false; c.over = false; drawClock();
  // The ticks and the end sound are one recording, started in its silent part 3 s before the first tick (Sound.countdown);
  // started again at the right place if it was stopped meanwhile (app in the background).
  let heard = null;
  const step = now => {
    if (clock !== c || c.paused) return;
    c.left = Math.max(0, from - Math.max(0, now - t0));
    drawClock();
    if (c.left <= 8000 && c.left > 0 && (!heard || heard.over)) heard = Sound.countdown(t0 + from);
    if (c.left <= 0) { c.over = true; drawClock(); const card = $('qcard'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); timerRAF = null; renderCardState(); return; }
    timerRAF = requestAnimationFrame(step);
  };
  timerRAF = requestAnimationFrame(step);
}
function drawClock() {
  const c = clock, bar = $('qtimer'), big = $('qcount'); if (!c) return;
  const s = Math.ceil(c.left / 1000), warn = !c.over && c.left <= 5000;
  // only when the line gets shorter by a pixel of the screen (about 25 to 60 times a second): every change draws a new picture
  const px = Math.ceil(Math.min(1080, innerWidth) * (devicePixelRatio || 1)), len = 'scaleX(' + Math.ceil(c.left / c.total * px) / px + ')', line = $('qtimerBar');
  if (line.style.transform !== len) line.style.transform = len;
  bar.classList.toggle('t-warn', warn && !c.paused); bar.classList.toggle('t-over', c.over); bar.classList.toggle('t-paused', c.paused);
  $('qclock').classList.toggle('c-paused', c.paused); $('qclock').classList.toggle('c-over', c.over); $('qclock').classList.toggle('c-warn', warn);
  const num = $('qclock'); if (num.textContent !== String(s)) num.textContent = String(s);
  // The big number: last 5 seconds, also while paused there; a fresh pop each second.
  const show = warn && $('quizOverlay').classList.contains('active') && !$('qcard').classList.contains('flipped');
  big.classList.toggle('show', show); big.classList.toggle('paused', c.paused);
  if (show && big.textContent !== String(s)) { big.textContent = String(s); big.classList.remove('tick'); void big.offsetWidth; big.classList.add('tick'); }
  if (!show) big.textContent = '';
}
// keepVisible: the card is turned (the line stays as it was); the countdown then waits paused.
function stopTimer(keepVisible) {
  if (timerRAF) cancelAnimationFrame(timerRAF); timerRAF = null;
  if (!clock || !clock.over) Sound.stopCountdown();   // the end sound already playing is left to finish
  if (keepVisible && clock && !clock.over) { clock.paused = true; drawClock(); }
  if (!keepVisible) { clock = null; $('qtimer').classList.remove('t-warn', 't-paused'); $('qcount').classList.remove('show'); }
  $('qcount').classList.remove('show');
}

function allocFor(map) { const a = {}; game.teams.forEach(tm => { a[tm.id] = map[tm.id] || 0; }); return a; }
function renderAwards() {
  if (!activeItem) return;
  const bar = $('awardBar'); bar.replaceChildren(); const val = valueOf(activeItem);
  if (pendingShow && pendingShow.id === activeItem) { renderTapResult(bar); return; }
  if (gameMode().pick) { renderAllAwards(bar, val); return; }
  // the main button goes to the team that has the question (after a pass: the team it went to, Etappe 7)
  const active = !turnsActive() ? null : game.played[activeItem] ? game.teams.find(tm => tm.id === game.turn) : answeringTeam(activeItem);
  const main = h('div', { class: 'award-main' });
  (active ? [active] : game.teams).forEach(tm => { const v = valueFor(activeItem, tm.id), tb = turboDoubles(activeItem, tm.id); main.append(h('button', { class: 'award-btn', style: teamVars(tm), onclick: () => record(allocFor({ [tm.id]: v })) },
    tb ? puEmblem('turbo') : null, h('span', { class: 'award-pts' }, '+' + v), h('span', { class: 'award-name' }, active ? tg('giveTo', { name: tm.name }) : tm.name))); });
  bar.append(main);
  const rest = h('div', { class: 'award-rest' });
  // Stealing: with a turbo on the question the chips show their (doubled) points too, so it is clear what stealing brings
  // (Tim, Dec 2026: "200 on the card, but only 100 flew over" — the turbo now counts for stealing teams as well).
  const differ = turboTeams(activeItem).length > 0;
  if (active) game.teams.filter(tm => tm !== active).forEach(tm => { const v = valueFor(activeItem, tm.id); rest.append(h('button', { class: 'achip', style: teamVars(tm), onclick: () => record(allocFor({ [tm.id]: v })) },
    tm.name, differ ? h('span', { class: 'achip-pts' }, '+' + v) : null)); });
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
let lastLeaderId = null, undoState = null;
// Points given (D8, Etappe 4): first the rule step settles the answer (settleAnswer in 04e: points, turn, power-ups and the
// events that follow), then showAnswer only shows it: board, flying points, sounds, undo bar and the messages in order.
function record(alloc) {
  if (!activeItem) return;
  for (const k in alloc) if (!Number.isSafeInteger(alloc[k])) { uiAlert(tg('wholeNumbers')); return; }
  const id = activeItem, from = $('qcard').getBoundingClientRect();
  showAnswer(id, alloc, commitAnswer(id, alloc), from);
}
// Books the answer and keeps a copy of the game before it for undo. A correction keeps everything recorded with the first
// answer (joker, power-ups, whose turn it was).
// A tapped option (Etappe 7) brings the copy from before the tap and the timing of then, so undo goes back to the question.
function commitAnswer(id, alloc, snap, kind, timing0) {
  const timing = timing0 !== undefined ? timing0 : qTiming && qTiming.id === id ? Object.assign({}, qTiming) : null;
  Flow.cancel('answer');
  undoState = { kind: kind || 'award', snap: snap || gameSnapshot(), id, timing };
  const r = settleAnswer(ruleState(), id, alloc, { at: Date.now(), timing, leader: lastLeaderId });
  const pu = answerEvent(r, 'powerUps');
  puHidden = pu ? pu.gifts.map(x => x.tm.id) : [];   // new badges wait for their big moment
  markGame(); flush();
  return r;
}
// The events on screen. Timing as before Etappe 4: points fly at once, the messages start after 1.3 s (0.2 s without points)
// one after the other (new leader 2.6 s, extra turn 2.6 s, a joker radar turned turbo 3.2 s, then the Endspurt and the power-ups);
// the award ceremony after 2 s or the
// "decided" message after 2.6 s run beside them.
// later: after a tapped answer, when the card closes (sound and undo bar came with the tap).
function showAnswer(id, alloc, r, from, later) {
  const pts = answerEvent(r, 'points'), deltas = pts ? pts.deltas : [], moved = deltas.length > 0;
  closeQuestion();
  justPlayed = id; renderBoard();
  renderTeams({ delay: moved ? 820 : 0 });
  if (moved) flyPoints(from, deltas, !!(pts && pts.double));
  if (!later) {
    if (r.prev) Sound.play('soft');
    else Sound.play(pts && pts.double ? 'jokerWin' : deltas.some(x => x.d > 0) ? 'award' : 'none');
    showSnack(() => r.prev ? tg('pointsCorrected') : snackText(alloc));
  }
  const lead = answerEvent(r, 'lead'), ov = answerEvent(r, 'overtake'), extra = answerEvent(r, 'extra'), pu = answerEvent(r, 'powerUps'), decided = answerEvent(r, 'decided');
  const fin = answerEvent(r, 'finale'), gone = answerEvent(r, 'radarGone');
  Flow.chain('answer', moved ? 1300 : 200, [
    () => { lastLeaderId = r.leader; if (!lead) return 0; banner(lead.tm, tg('newLead', { name: lead.tm.name }), 'crown'); Sound.play('lead'); return 2600; },
    () => { if (!ov) return 0; banner(ov.tm, overtakeText(ov), 'up'); showPlace(ov.tm, ov.place); Sound.play('turn'); return 2600; },
    () => { if (!extra) return 0; puBanner(extra.tm, tg('puExtraNow', { name: extra.tm.name }), 'extra', 2600); Sound.play('turn'); return 2600; },
    () => { if (!gone) return 0; puBanner(gone.teams[0], tg('puRadarToTurbo', { name: gone.teams.map(x => x.name).join(', ') }), 'turbo', 3200); Sound.play('radarLost'); return 3200; },
    // the Endspurt first, then the new power-ups (both use the full-screen scene, one after the other)
    () => { const go = () => { if (pu) announcePowerUps(pu.gifts); }; if (fin) showFinale(fin.n, go); else go(); return 0; }
  ]);
  if (answerEvent(r, 'finished')) Flow.after('answer', moved ? 2000 : 600, showResults);
  else if (decided) Flow.after('answer', moved ? 2600 : 900, () => showDecided(decided.tm));
}
// "Team 3 zieht an Team 2 vorbei!" – one or two names, from three teams the count.
function overtakeText(ov) {
  return ov.passed.length > 2 ? tg('overtakeMany', { name: ov.tm.name, n: ov.passed.length })
    : tg('overtake', { name: ov.tm.name, other: ov.passed.map(x => x.name).join(' & ') });
}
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
// B16 (Etappe 5): on wide screens it sits in the header next to the menu button instead of over the bottom row of fields;
// where it would touch the title, the title steps back for these 5 seconds (like for the banner). Phones: at the bottom.
function showSnack(label) {
  const el = $('snack'); snackLabel = label; $('snackText').textContent = label();
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  el.classList.remove('show'); placeSnack(); void el.offsetWidth; el.classList.add('show');
  clearTimeout(snackTimer); snackTimer = setTimeout(hideSnack, 5000);
}
function placeSnack() {
  const el = $('snack'), top = matchMedia('(min-width: 931px)').matches;
  el.classList.toggle('in-head', top); document.body.classList.remove('snack-on');
  if (!top) return;
  const m = $('menuBtn').getBoundingClientRect();
  el.style.setProperty('--snx', Math.round(m.right + 14) + 'px'); el.style.setProperty('--sny', Math.round(m.top + m.height / 2) + 'px');
  const r = el.getBoundingClientRect(), right = m.right + 14 + r.width + 12;
  const near = [$('quizTitle'), $('quizSubtitle')].some(x => !x.classList.contains('hidden') && x.textContent && x.getBoundingClientRect().left < right);
  document.body.classList.toggle('snack-on', near);
}
function hideSnack() { clearTimeout(snackTimer); $('snack').classList.remove('show', 'held'); document.body.classList.remove('snack-on'); undoState = null; snackLabel = null; }
// While the points race runs, the undo bar waits unseen and its 5 seconds stand still (Tim, 17.12.2026: undo only after the
// race); afterwards it comes back with its full 5 seconds, so the last answer can still be taken back.
function holdSnack(on) {
  const el = $('snack');
  if (on) { if (el.classList.contains('show')) { clearTimeout(snackTimer); el.classList.add('held'); } return; }
  if (!el.classList.contains('held')) return;
  el.classList.remove('held', 'show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(snackTimer); snackTimer = setTimeout(hideSnack, 5000);
}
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
  stopShows();
  if (modalClose) modalCancel();
  hideResults();
  restoreGame(u.snap); puFitMode(game); puHidden = [];
  markGame(); flush();
  Sound.play('undo');
  renderBoard(); renderTeams();
  // Back to the answer side, so the points can be given again straight away. A tapped option, a struck one or a pass
  // (Etappe 7): back to the question as it was before.
  qTiming = u.timing;
  if (u.kind === 'tap' || u.kind === 'step') { openQuestion(u.id, null, true); if (u.timing) { qTiming = u.timing; renderCardState(); startTimer(); } return; }
  openQuestion(u.id, null, true, true);
}
async function showDecided(tm) {
  // Never interrupt an open question: the check simply runs again after the next award.
  if (!game.teams.includes(tm) || activeItem || layerOpen('modal', 'joker', 'results') || game.decidedShown || decidedWinner() !== tm) return;
  game.decidedShown = true; markGame(); flush();
  Sound.play('lead');
  const body = h('div', { class: 'decided', style: teamVars(tm) }, h('div', { class: 'decided-badge' }, icon('trophy')), h('h3', null, tg('decidedTitle')), h('p', { class: 'modal-text' }, tg('decidedText', { name: tm.name })));
  const go = await modal({ body, dismiss: false,
    actions: [{ label: tg('keepPlaying'), value: false }, { label: tg('ceremony'), kind: 'primary', value: true }] });
  if (go) endGame();
}
function endGame() { hideSnack(); game.ended = true; markGame(); flush(); hideResults(); showResults(); }

