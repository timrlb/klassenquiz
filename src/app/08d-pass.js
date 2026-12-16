// ------------------------------------------------------ passing on, tapping options: on screen (Etappe 7)
// The rules are in 04f-rules-pass.js. Here: the options on the front of the card as buttons (one team on turn), the button
// "Weitergeben" with a short roulette in the card header, the countdown with half the time, and the answer by tapping:
// right gives the points at once and turns the card to the solution and its explanation; the board, the flying points and
// the messages follow when the card is closed (pendingShow). Wrong strikes the option out; when nothing is left to try, the
// card turns with "no points". Every step has the 5 s undo.
let passRolling = false;
/** @type {{ id: string, alloc: Record<string, number>, r: AnswerResult, game: Game } | null} */
let pendingShow = null;
function answeringTeam(id) { const t = answeringAt(ruleState(), id); return game.teams.find(tm => tm.id === t) || null; }
// The solution was shown (the card was turned): nothing is tapped or passed on any more.
function answerSeen() { return !!(qTiming && qTiming.id === activeItem && qTiming.flip) || $('qcard').classList.contains('flipped'); }
function optionLabels(item) { return item.type === 'tf' ? [tg('trueWord'), tg('falseWord')] : mcOptions(item).map(o => o.t); }
// The front of the card: options (buttons while they can be tapped), whose turn, the pass button, power-up buttons.
function renderCardState() {
  renderPuCard();
  const id = activeItem, pos = id ? itemIndex.get(id) : null; if (!pos) return;
  renderFrontOptions(pos.item);
  if (!passRolling) renderTurnNotice();
  const st = ruleState(), seen = answerSeen(), can = !passRolling && !seen && canPassAt(st, id);
  // Tapping questions (Tim, 16.12.2026): at first only the options (and "Keine Antwort"), so it is clear that the team's
  // answer is tapped; "Weitergeben" and "Antwort zeigen" come after a wrong tap or no answer.
  const p = passOf(st, id), tapping = !seen && tapsOptionsAt(st, id) && !(p && p.miss);
  $('passBtn').classList.toggle('hidden', !can);
  // "Keine Antwort" only once the time is up (Tim, 16.12.2026: a team that answers too slowly; before that every team
  // guesses rather than give up); without a countdown from the start.
  const timeUp = !settings.timer || !!(clock && clock.over);
  $('noAnsBtn').classList.toggle('hidden', !tapping || passRolling || !timeUp || !canNoAnswerAt(st, id));
  $('revealBtn').classList.toggle('hidden', tapping);
  $('revealBtn').disabled = passRolling;
  renderAwards();
}
function renderFrontOptions(item, hit) {
  const box = $('questionOpts'), id = activeItem, st = ruleState();
  const taps = !!id && tapsOptionsAt(st, id) && !answerSeen();
  if (!taps) { renderOptions(box, item, false); const p = passOf(st, id); if (p && !game.played[id]) markStruck(box, p.struck); return; }
  const ok = optionsOk(item), labels = optionLabels(item), tf = item.type === 'tf', p = passOf(st, id);
  box.replaceChildren(); box.className = 'qopts taps' + (tf ? ' tf' : '');
  labels.forEach((t, i) => {
    const struck = !!p && p.struck.includes(i), on = hit === i, can = !passRolling && hit == null && canTapAt(st, id, i);
    const b = h('button', { class: 'qopt' + (struck ? ' struck' : '') + (on ? ' hit' : ''), type: 'button', 'data-opt': String(i), disabled: !can,
      style: '--ac:' + (tf ? ['#10b981', '#ef4444'][i] : ANSWER_COLORS[i]), onclick: () => tapOption(i) },
      tf ? null : h('span', { class: 'qopt-key' }, 'ABCDEF'[i]), h('span', { class: 'qopt-text' }, tf ? t : fx(t)),
      struck ? icon('x', 'qopt-x') : on && ok[i] ? icon('check', 'qopt-ok') : null);
    if (struck) b.setAttribute('aria-label', 'ABCDEF'[i] + ' ✗');
    box.append(b);
  });
}
// Options struck before the card was turned stay struck on its front (also for a question with options that is not tapped).
function markStruck(box, struck) { box.querySelectorAll('.qopt').forEach((el, i) => { if (struck.includes(i)) { el.classList.add('struck'); el.append(icon('x', 'qopt-x')); } }); }

// A tapped option. Right: points at once, the card turns to the solution. Wrong: struck out; nothing left to try: no points.
function tapOption(i) {
  const id = activeItem; if (!id || passRolling || answerSeen() || !canTapAt(ruleState(), id, i)) return;
  const snap = gameSnapshot(), tm = answeringTeam(id), timing = qTiming && qTiming.id === id ? Object.assign({}, qTiming) : null;
  const r = tapOptionAt(ruleState(), id, i); if (!r || !tm) return;
  stopTimer(true);
  const item = itemIndex.get(id).item;
  if (r.right) {
    renderFrontOptions(item, i);
    finishOnCard(id, allocFor({ [tm.id]: valueFor(id, tm.id) }), snap, timing);
    return;
  }
  markGame(); flush();
  renderCardState(); bumpStruck(i); Sound.play('none');
  if (r.end) { finishOnCard(id, allocFor({}), snap, timing, 900); return; }
  undoState = { kind: 'step', snap, id, timing };
  showSnack(() => tg('snackMiss', { name: tm.name }));
}
// "Keine Antwort": the team holding a question with options says nothing (or the time is up); then it can go on.
function noAnswer() {
  const id = activeItem; if (!id || passRolling || answerSeen()) return;
  const snap = gameSnapshot(), tm = answeringTeam(id), timing = qTiming && qTiming.id === id ? Object.assign({}, qTiming) : null;
  const r = noAnswerAt(ruleState(), id); if (!r || !tm) return;
  stopTimer(true); markGame(); flush(); renderCardState(); Sound.play('none');
  if (r.end) { finishOnCard(id, allocFor({}), snap, timing, 700); return; }
  undoState = { kind: 'step', snap, id, timing };
  showSnack(() => tg('snackNoAnswer', { name: tm.name }));
}
function bumpStruck(i) {
  const el = $('questionOpts').querySelector('[data-opt="' + i + '"]');
  if (el && el.animate) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-5px)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
}
// The answer is booked at once (with the undo bar); the card turns to the solution and its explanation after a moment. The
// rest (board, team cards, flying points, messages) comes when the card is closed.
function finishOnCard(id, alloc, snap, timing, delay) {
  if (qTiming && qTiming.id === id && !qTiming.flip) qTiming.flip = Date.now();
  const r = commitAnswer(id, alloc, snap, 'tap', timing);
  pendingShow = { id, alloc, r, game };
  const pts = answerEvent(r, 'points'), deltas = pts ? pts.deltas : [];
  Sound.play(pts && pts.double ? 'jokerWin' : deltas.some(x => x.d > 0) ? 'award' : 'none');
  showSnack(() => snackText(alloc));
  Flow.after('pass', delay || 650, () => { if (activeItem === id && pendingShow && pendingShow.id === id) flipCard(true); });
}
// The card is closed: now the board and the messages, as after any award.
function runPendingShow(from) {
  const p = pendingShow; pendingShow = null;
  if (!p) return;
  if (p.game !== game || !itemIndex.has(p.id)) { puHidden = []; return; }
  showAnswer(p.id, p.alloc, p.r, from, true);
}
// Back of the card after a tapped answer: who got what, and "Weiter" (Enter) back to the board.
function renderTapResult(bar) {
  const p = /** @type {NonNullable<typeof pendingShow>} */ (pendingShow);
  const won = game.teams.find(tm => allocOf(game.played[p.id], tm.id) > 0);
  const v = won ? allocOf(game.played[p.id], won.id) : 0;
  bar.append(h('div', { class: 'award-done' + (won ? '' : ' none'), style: won ? teamVars(won) : '' },
    won ? h('span', { class: 'award-done-pts' }, '+' + v) : icon('ban'),
    h('span', { class: 'award-done-name' }, won ? won.name : tg('noPoints')),
    h('button', { class: 'btn cta award-done-go', onclick: closeQuestion }, h('span', null, tg('cardDone')), icon('next'))));
  $('previousAward').textContent = '';
}

// "Weitergeben": a team that has not tried it yet is drawn in the card header, then its countdown starts (half the time).
function passQuestion() {
  const id = activeItem; if (!id || passRolling || answerSeen() || !canPassAt(ruleState(), id)) return;
  const snap = gameSnapshot(), timing = qTiming && qTiming.id === id ? Object.assign({}, qTiming) : null;
  const pool = passPoolAt(ruleState(), id).map(x => game.teams.find(tm => tm.id === x)).filter(Boolean);
  const to = passOnAt(ruleState(), id); if (!to) return;
  const tm = game.teams.find(x => x.id === to);
  markGame(); flush();
  hideSnack();   // a bar still showing (e.g. the wrong tap) must not end this undo when its time runs out
  undoState = { kind: 'step', snap, id, timing };
  stopTimer(); rollPass(pool, tm);
}
// A slot-machine reel over the card (Tim, 16.12.2026: the header flashing in team colours, the text jumping and the sudden
// return to indigo looked restless): the names of the teams still in the draw run through a window that fades out at the
// top and bottom, slow down and stop on the team that gets it. The card's frame fades out meanwhile and comes back in that
// team's colour. Ticks: one per name passing the middle.
function rollPass(pool, tm) {
  const reel = $('qreel'), card = $('qcard');
  passRolling = true; renderCardState(); card.classList.remove('framed');
  $('turnNotice').classList.add('hidden'); $('qclock').classList.add('hidden'); $('qtimer').classList.add('hidden');   // the new countdown comes with the team
  if (pool.length < 2) return showPassTo(tm);
  const target = pool.indexOf(tm), n = pool.length, steps = (n === 2 ? 4 : n === 3 ? 3 : 2) * n + target;
  const at = i => pool[((i % n) + n) % n] || tm, line = x => h('div', { class: 'qreel-name', style: teamVars(x) }, x.name);
  const strip = h('div', { class: 'qreel-strip' }); for (let i = -1; i <= steps + 1; i++) strip.append(line(at(i)));
  reel.replaceChildren(h('div', { class: 'qreel-label' }, tg('passOn')), h('div', { class: 'qreel-win' }, h('div', { class: 'qreel-mask' }, strip)));
  const head = card.querySelector('.qfront .qhead'); if (head) reel.style.setProperty('--qht', /** @type {HTMLElement} */ (head).offsetHeight + 'px');
  reel.classList.remove('hidden', 'out'); reel.classList.add('in');
  const L = strip.firstElementChild ? /** @type {HTMLElement} */ (strip.firstElementChild).offsetHeight : 0;
  // when each name reaches the middle: quick at first, slowing down like a wheel
  const times = [0]; let t = 250;
  for (let i = 1; i <= steps; i++) { const k = i / steps; t += 55 + Math.pow(k, 2.6) * 330; times.push(t); }
  const T = t + 420;
  if (strip.animate && L) {
    const frames = times.map((x, i) => ({ offset: x / T, transform: 'translateY(' + (-i * L) + 'px)' }));
    frames.push({ offset: (t + 150) / T, transform: 'translateY(' + (-(steps + 0.16) * L) + 'px)' }, { offset: 1, transform: 'translateY(' + (-steps * L) + 'px)' });
    strip.animate(frames, { duration: T, fill: 'forwards', easing: 'linear' });
  } else strip.style.transform = 'translateY(' + (-steps * L) + 'px)';
  for (let i = 1; i <= steps; i++) Flow.after('pass', times[i], () => Sound.play('roll', i / steps));
  Flow.after('pass', T, () => {
    const won = strip.children[steps + 1]; if (won) won.classList.add('won');
    Sound.play('turn');
    card.setAttribute('style', teamVars(tm)); card.classList.add('framed');
  });
  Flow.after('pass', T + 750, () => endPassRoll(tm));
}
// Only one team left that can take it (Tim, 16.12.2026): nothing to draw, the same window shows its name at once and stays
// a moment, so the class sees that the question has changed hands.
function showPassTo(tm) {
  const reel = $('qreel'), card = $('qcard');
  const name = h('div', { class: 'qreel-name', style: teamVars(tm) }, tm.name);
  const strip = h('div', { class: 'qreel-strip' }, h('div', { class: 'qreel-name' }), name, h('div', { class: 'qreel-name' }));
  reel.replaceChildren(h('div', { class: 'qreel-label' }, tg('passOn')), h('div', { class: 'qreel-win' }, h('div', { class: 'qreel-mask' }, strip)));
  const head = card.querySelector('.qfront .qhead'); if (head) reel.style.setProperty('--qht', /** @type {HTMLElement} */ (head).offsetHeight + 'px');
  reel.classList.remove('hidden', 'out'); reel.classList.add('in');
  Flow.after('pass', 250, () => { name.classList.add('won'); Sound.play('turn'); card.setAttribute('style', teamVars(tm)); card.classList.add('framed'); });
  Flow.after('pass', 1700, () => endPassRoll(tm));
}
function endPassRoll(tm) {
  const reel = $('qreel');
  reel.classList.remove('in'); reel.classList.add('out');
  passRolling = false; renderCardState(); startTimer();
  // the undo bar only now, so it does not give the draw away (undo works from the tap on)
  if (undoState && undoState.kind === 'step') showSnack(() => tg('snackPass', { name: tm.name }));
  Flow.after('pass', 300, () => { reel.classList.add('hidden'); reel.classList.remove('out'); reel.replaceChildren(); });
}
function stopPassRoll() {
  Flow.cancel('pass');
  const reel = $('qreel'); reel.classList.add('hidden'); reel.classList.remove('in', 'out'); reel.replaceChildren();
  passRolling = false;
}
// Keys on the front (B10): A–F tap an option, N = no answer, W passes on.
function passKey(e) {
  const k = e.key.toLowerCase();
  if (k === 'w') { e.preventDefault(); passQuestion(); return true; }
  if (k === 'n') { e.preventDefault(); noAnswer(); return true; }
  const i = 'abcdef'.indexOf(k);
  if (i < 0 || k.length !== 1) return false;
  e.preventDefault(); tapOption(i); return true;
}
