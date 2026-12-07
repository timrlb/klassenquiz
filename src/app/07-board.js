// ------------------------------------------------------------ rendering
function renderAll() { applyStaticI18n(); renderHeader(); renderTeams(); renderBoard(); }
function renderHeader() {
  $('quizTitle').textContent = APP_NAME;
  const topic = quiz.topic.trim(), sub = $('quizSubtitle'); sub.textContent = topic;
  sub.classList.toggle('hidden', !topic);
  document.title = APP_NAME + (topic ? ' – ' + topic : '');
}
function updateProgress() {
  const used = playedCount(), total = itemIndex.size, C = 2 * Math.PI * 19, arc = $('progressArc');
  arc.style.strokeDasharray = String(C); arc.style.strokeDashoffset = String(C * (1 - (total ? used / total : 0)));
  const label = tg('progressLabel', { n: used, total }) + ' · ' + tg('results');
  $('resultsBtn').setAttribute('aria-label', label); $('resultsBtn').title = label;
}
// Each category column shows its own slice of the brand gradient.
function sliceVars(ci, cols) { const pos = cols > 1 ? (ci / (cols - 1)) * 100 : 50; return '--gs:' + (cols * 100) + '% 100%;--gp:' + pos + '% 0'; }

const shownScores = new Map();
function countUp(el, from, to, ms) {
  if (from === to || reducedMotion()) { el.textContent = String(to); return; }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = String(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = String(from); requestAnimationFrame(step);
}
function turnsActive() { return game.teams.length > 1; }
function leaders() {
  const scores = game.teams.map(teamScore), max = Math.max(...scores);
  return max > 0 && scores.some(v => v !== max) ? game.teams.filter((tm, i) => scores[i] === max) : [];
}
function renderTeams(opts) {
  opts = opts || {};
  const sb = $('scorebar'), ids = game.teams.map(tm => tm.id).join(',');
  if (sb.dataset.ids !== ids) {
    sb.replaceChildren(); sb.dataset.ids = ids;
    game.teams.forEach(tm => {
      const id = tm.id;
      sb.append(h('button', { class: 'team', 'data-team': id, onclick: () => { const x = game.teams.find(z => z.id === id); if (x) teamActions(x); } },
        h('span', { class: 'team-turn' }, tg('turnLabel')),
        h('span', { class: 'team-name' }, h('span', { class: 'crown' }, icon('crown')), h('span', { class: 'team-name-text' })),
        h('span', { class: 'team-score' }, String(teamScore(tm)))));
    });
  }
  sb.classList.toggle('many', game.teams.length > 4);
  const turnOn = turnsActive(); sb.classList.toggle('turns', turnOn);
  game.teams.forEach(tm => {
    const card = sb.querySelector('[data-team="' + tm.id + '"]'); if (!card) return;
    card.setAttribute('style', teamVars(tm));
    card.querySelector('.team-name-text').textContent = tm.name;
    card.querySelector('.team-turn').textContent = tg('turnLabel');
    card.classList.toggle('active', turnOn && game.started && game.turn === tm.id && !rolling);
    renderPuBadge(card, tm);
    const sc = teamScore(tm), el = card.querySelector('.team-score'), prev = shownScores.has(tm.id) ? shownScores.get(tm.id) : sc;
    card.setAttribute('aria-label', tm.name + ': ' + sc + ' ' + tg('pointsWord') + (turnOn && game.turn === tm.id ? ', ' + tg('turnLabel') : ''));
    if (sc !== prev) {
      const run = () => { countUp(el, prev, sc, 800); if (sc > prev) bump(card); };
      if (opts.delay && !reducedMotion()) { el.textContent = String(prev); setTimeout(run, opts.delay); } else run();
    } else el.textContent = String(sc);
    shownScores.set(tm.id, sc);
  });
  sb.classList.toggle('has-pu', !!sb.querySelector('.pu-badge')); // room above the cards for the badges
  requestAnimationFrame(fitTeamNames);
  const sm = $('board').querySelector('.startmeta');
  if (sm) sm.textContent = tng('teamsN', game.teams.length) + ' · ' + tng('questionsN', filledCount(quiz));
  // The crown moves only once the numbers have finished counting.
  const crown = () => { const lead = leaders(); game.teams.forEach(tm => { const card = sb.querySelector('[data-team="' + tm.id + '"]'); if (card) card.classList.toggle('lead', lead.includes(tm)); }); };
  clearTimeout(renderTeams.crownTm);
  if (opts.delay && !reducedMotion()) renderTeams.crownTm = setTimeout(crown, opts.delay + 760); else crown();
}
// Long team names shrink a little (down to 72 %) before they are cut off with "…".
function shrinkToFit(el, min) {
  el.style.fontSize = '';
  const base = parseFloat(getComputedStyle(el).fontSize);
  for (let k = 0.94; k >= (min || 0.72) && el.scrollWidth > el.clientWidth + 1; k -= 0.04) el.style.fontSize = (base * k) + 'px';
}
function fitTeamNames() {
  $('scorebar').querySelectorAll('.team-name-text').forEach(el => {
    const key = el.textContent + '|' + el.closest('.team').clientWidth;
    if (el.dataset.fit !== key) { shrinkToFit(el); el.dataset.fit = key; }
  });
}
window.addEventListener('resize', debounce(fitTeamNames, 150));
function bump(el) {
  if (reducedMotion() || !el.animate) return;
  const base = getComputedStyle(el).transform, b = base && base !== 'none' ? base + ' ' : '';
  el.animate([{ transform: b + 'translateY(0)' }, { transform: b + 'translateY(-3px) scale(1.06)' }, { transform: b + 'translateY(0)' }], { duration: 600, easing: 'cubic-bezier(.2,1.4,.3,1)' });
}
// Who starts? A short "roulette" glow runs across the teams and stops on the (already chosen) starting team.
let rolling = false, rollTimers = [];
function rollStart() {
  rollTimers.forEach(clearTimeout); rollTimers = [];
  const sb = $('scorebar'), cards = game.teams.map(tm => sb.querySelector('[data-team="' + tm.id + '"]'));
  const target = game.teams.findIndex(tm => tm.id === game.turn), starter = game.teams[target];
  const announce = () => {
    rolling = false; sb.classList.remove('rolling'); cards.forEach(c => c && c.classList.remove('pick')); renderTeams();
    Sound.play('lead'); if (starter) banner(starter, tg('startsFirst', { name: starter.name }), 'next', 3000);
    if (cards[target]) bump(cards[target]);
  };
  if (!turnsActive() || target < 0) return;
  rolling = true; sb.classList.add('rolling'); renderTeams();
  banner(null, tg('whoStarts'), 'shuffle', 8000);
  // A few full rounds, slowing down like a wheel, ending on the starting team.
  const n = cards.length, rounds = n === 2 ? 4 : n === 3 ? 3 : 2, steps = rounds * n + target;
  let tAcc = 450;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps, idx = i % n;
    rollTimers.push(setTimeout(() => { cards.forEach((c, j) => c && c.classList.toggle('pick', j === idx)); Sound.play('roll', k); }, tAcc));
    tAcc += 95 + Math.pow(k, 2.4) * 420;
  }
  rollTimers.push(setTimeout(announce, tAcc + 450));
}

// Back of a played tile: pale team tint(s). Shared points: diagonal bands, first team top left, last team bottom right,
// each band's area in proportion to the team's points (at least 4 % so a small share stays visible), with a thin white seam.
function playedBackground(entry) {
  const parts = game.teams.map(tm => ({ c: rgba(teamColor(tm), 0.36), p: allocOf(entry, tm.id) })).filter(x => x.p > 0);
  if (!parts.length) return 'none';
  if (parts.length === 1) return 'linear-gradient(' + parts[0].c + ',' + parts[0].c + ')';
  const total = parts.reduce((s, x) => s + x.p, 0), MIN = 0.04;
  const shares = parts.map(x => Math.max(x.p / total, MIN)), sum = shares.reduce((s, x) => s + x, 0);
  // A diagonal gradient position t covers the area 2t² up to the middle (and 1 - 2(1-t)² after it): invert that.
  const pos = a => a <= 0.5 ? Math.sqrt(a / 2) : 1 - Math.sqrt((1 - a) / 2);
  const stops = [], n = parts.length, seam = 'rgba(255,255,255,.85)';
  let acc = 0;
  parts.forEach((x, i) => {
    const a = pos(acc) * 100; acc += shares[i] / sum; const b = i < n - 1 ? pos(acc) * 100 : 100;
    stops.push(x.c + ' ' + (i ? a + 0.6 : a).toFixed(2) + '%', x.c + ' ' + (i < n - 1 ? b - 0.6 : b).toFixed(2) + '%');
    if (i < n - 1) stops.push(seam + ' ' + (b - 0.4).toFixed(2) + '%', seam + ' ' + (b + 0.4).toFixed(2) + '%');
  });
  return 'linear-gradient(to bottom right,' + stops.join(',') + ')';
}
let justPlayed = null;
function renderBoard(intro) {
  const b = $('board'); b.replaceChildren();
  b.classList.toggle('intro', !!intro && !reducedMotion());
  const cols = quiz.categories.length, rows = quiz.points.length;
  b.style.gridTemplateColumns = 'repeat(' + cols + ',minmax(0,1fr))';
  // Category row: room for two lines of large labels (the teams choose by category).
  b.style.gridTemplateRows = 'clamp(54px,' + (rows > 6 ? 13 : 16) + '%,132px) repeat(' + rows + ',minmax(0,1fr))';
  b.style.setProperty('--cols', cols); b.style.setProperty('--rows', rows);
  b.style.setProperty('--digits', Math.max(1, ...quiz.points.map(p => String(p).length)));
  quiz.categories.forEach((c, ci) => b.append(h('div', { class: 'category', style: sliceVars(ci, cols) }, h('span', { class: 'cat-text' }, c.name.trim() || '—'))));
  let n = 0, flipEl = null;
  quiz.points.forEach((p, r) => quiz.categories.forEach((c, ci) => {
    const it = c.items[r], entry = game.played[it.id], done = !!entry, empty = !it.q.trim() && !it.img;
    // Swapped away with "Frage tauschen": still open, but everybody has seen it already.
    const seen = !done && settings.powerUps && game.seen.includes(it.id);
    const winners = done ? game.teams.filter(tm => allocOf(entry, tm.id) > 0) : [];
    const btn = h('button', {
      class: 'tile' + (done ? ' used' : '') + (empty && !done ? ' empty' : '') + (seen ? ' seen' : ''), 'data-id': it.id,
      style: '--i:' + (n++) + ';' + sliceVars(ci, cols) + (done ? ';--back:' + playedBackground(entry) : ''),
      'aria-label': (c.name || '—') + ', ' + p + ' ' + tg('pointsWord') + (done ? ', ' + tg('played') + (winners.length ? ': ' + winners.map(w => w.name).join(', ') : '') : '') + (seen ? ', ' + tg('puSeen') : ''),
      disabled: !game.started, onclick: e => { if (game.started) openQuestion(it.id, e.currentTarget); }
    }, h('span', { class: 'tile-num' }, String(p)), seen ? h('span', { class: 'tile-seen pk-swap', title: tg('puSeen') }, icon('eye')) : null);
    if (it.id === justPlayed) flipEl = btn;
    b.append(btn);
  }));
  justPlayed = null;
  // Before the game starts: categories readable, tiles faded, one big start button in the middle.
  b.classList.toggle('prestart', !game.started);
  if (!game.started) {
    b.append(h('div', { class: 'startpanel' }, h('div', { class: 'startcard' },
      h('button', { class: 'startbtn', onclick: startGame }, h('span', { class: 'startplay' }, icon('play')), h('span', { class: 'startlabel' }, tg('startGame'))),
      h('div', { class: 'startfoot' },
        h('div', { class: 'startmeta' }, tng('teamsN', game.teams.length) + ' · ' + tng('questionsN', filledCount(quiz)) + ' · ' + (settings.allAnswer ? tg('allAnswer') : tg('modeOne'))),
        h('div', { class: 'startlinks' },
          h('button', { class: 'startlink', onclick: () => drawer.open('teams') }, icon('users'), tg('editTeams')),
          h('button', { class: 'startlink', onclick: () => drawer.open('jokers') }, icon('star'), tg('gameMode')))))));
  }
  if (flipEl && !reducedMotion() && flipEl.animate) flipEl.animate([{ transform: 'perspective(700px) rotateY(-180deg) scale(1.05)' }, { transform: 'perspective(700px) rotateY(0) scale(1)' }], { duration: 850, easing: 'cubic-bezier(.3,1.25,.4,1)' });
  updateProgress();
  requestAnimationFrame(fitBoard);
}
const renderBoardSoon = debounce(() => renderBoard(), 180);

// Category labels: balanced lines, no hyphenation; shrink the font until the label fits its tile.
const catOverflow = new Set(); let onFit = null;
function fitBoard() {
  const cells = $('board').querySelectorAll('.category'); catOverflow.clear();
  cells.forEach((el, i) => {
    const span = el.firstElementChild; if (!span) return;
    el.style.fontSize = ''; el.classList.remove('cramped');
    const cs = getComputedStyle(el), base = parseFloat(cs.fontSize);
    const availH = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const fits = () => span.scrollWidth <= span.clientWidth + 1 && span.offsetHeight <= availH + 1;
    if (fits()) return;
    let lo = Math.max(9, base * 0.55), hi = base;
    for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2; el.style.fontSize = mid + 'px'; if (fits()) lo = mid; else hi = mid; }
    el.style.fontSize = lo + 'px';
    if (!fits()) el.classList.add('cramped');
    if ((!fits() || lo < base * 0.72) && quiz.categories[i]) catOverflow.add(quiz.categories[i].id);
  });
  if (onFit) onFit();
}
window.addEventListener('resize', debounce(fitBoard, 150));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (quiz) fitBoard(); });
async function renameTeam(team) {
  const n = await uiPrompt(t('teamName'), team.name, { maxlength: LIMITS.team });
  if (n == null || !n.trim()) return;
  team.name = n.trim().slice(0, LIMITS.team); markGame(); renderTeams(); if (activeItem) renderAwards();
}
function teamActions(tm) {
  const list = h('div', { class: 'action-list' });
  if (turnsActive()) list.append(h('button', { class: 'btn', onclick: () => { setTurn(tm.id); modalCancel(); } }, icon('next'), t('makeActive')));
  list.append(h('button', { class: 'btn', onclick: () => { modalCancel(); renameTeam(tm); } }, icon('edit'), t('renameTeam2')));
  list.append(h('button', { class: 'btn', onclick: () => { modalCancel(); openScoreEditor(); } }, icon('trophy'), t('editScores')));
  modal({ title: tm.name, body: list, actions: [{ label: t('close'), value: null }], dismiss: null });
}
function setTurn(id) { if (game.turn === id) return; stopRoll(); game.turn = id; if (!game.started) game.turnSet = true; markGame(); renderTeams(); Sound.play('turn'); }
function stopRoll() {
  rollTimers.forEach(clearTimeout); rollTimers = []; if (!rolling) return;
  rolling = false; $('scorebar').classList.remove('rolling'); $('scorebar').querySelectorAll('.pick').forEach(c => c.classList.remove('pick')); hideBanner();
}
function advanceTurn() { const i = game.teams.findIndex(tm => tm.id === game.turn); game.turn = game.teams[(i + 1) % game.teams.length].id; }

