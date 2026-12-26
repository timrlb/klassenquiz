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
  if (from === to) { el.textContent = String(to); return; }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = String(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = String(from); requestAnimationFrame(step);
}
function renderTeams(opts) {
  opts = opts || {};
  const sb = $('scorebar'), ids = game.teams.map(tm => tm.id).join(',');
  if (sb.dataset.ids !== ids) {
    sb.replaceChildren(); sb.dataset.ids = ids;
    game.teams.forEach(tm => {
      const id = tm.id;
      // A div acting as a button: the name can turn into a text field in place (B13), which a <button> cannot hold.
      const tap = e => {
        const x = game.teams.find(z => z.id === id); if (!x || (e.target instanceof Element && e.target.closest('.team-name-inp'))) return;
        // Before the game the name is edited right on the card; otherwise the team actions.
        if (!game.started && e.target instanceof Element && e.target.closest('.team-name')) editTeamName(x); else teamActions(x);
      };
      sb.append(h('div', { class: 'team', role: 'button', tabindex: '0', 'data-team': id, onclick: tap,
        onkeydown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); const x = game.teams.find(z => z.id === id); if (x) teamActions(x); } } },
        h('span', { class: 'team-turn' }, tg('turnLabel')),
        h('span', { class: 'team-place' }),
        h('span', { class: 'team-name' }, h('span', { class: 'crown' }, icon('crown')), h('span', { class: 'team-name-text' }), icon('edit', 'team-name-pen')),
        h('span', { class: 'team-score' }, String(teamScore(tm))),
        // Etappe 9 (Tim, 16.12.2026: "an jeder Ecke runde Knöpfe"): streak and power-up sit in one status line inside the card.
        h('span', { class: 'team-status' }, h('span', { class: 'team-streak hidden' }, icon('fire'), h('b')))));
    });
  }
  sb.classList.toggle('many', game.teams.length > 4);
  sb.classList.toggle('naming', !game.started);   // before the game: names editable on the card, with a pencil
  const turnOn = turnsActive(); sb.classList.toggle('turns', turnOn);
  const streaks = game.started ? streaksIn(ruleState()) : {};
  game.teams.forEach(tm => {
    const card = sb.querySelector('[data-team="' + tm.id + '"]'); if (!card) return;
    card.setAttribute('style', teamVars(tm));
    card.querySelector('.team-name-text').textContent = tm.name;
    card.querySelector('.team-name').title = game.started ? '' : tg('renameHint');
    card.querySelector('.team-turn').textContent = tg('turnLabel');
    card.classList.toggle('active', turnOn && game.started && game.turn === tm.id && !rolling);
    renderPuBadge(card, tm);
    const sc = teamScore(tm), el = card.querySelector('.team-score'), prev = shownScores.has(tm.id) ? shownScores.get(tm.id) : sc;
    card.setAttribute('aria-label', tm.name + ': ' + sc + ' ' + tg('pointsWord') + (turnOn && game.turn === tm.id ? ', ' + tg('turnLabel') : ''));
    const n = streaks[tm.id] || 0;
    if (sc !== prev) {
      const run = () => { countUp(el, prev, sc, 800); if (sc > prev) bump(card); showStreak(card, n, true); };
      if (opts.delay) { el.textContent = String(prev); setTimeout(run, opts.delay); } else run();
    } else { el.textContent = String(sc); showStreak(card, n, !!opts.delay); }
    shownScores.set(tm.id, sc);
  });
  statusRoom();
  requestAnimationFrame(fitTeamNames);
  updateStartCard();
  // The crown moves only once the numbers have finished counting.
  const crown = () => { const lead = leaders(); game.teams.forEach(tm => { const card = sb.querySelector('[data-team="' + tm.id + '"]'); if (card) card.classList.toggle('lead', lead.includes(tm)); }); };
  clearTimeout(renderTeams.crownTm);
  if (opts.delay) renderTeams.crownTm = setTimeout(crown, opts.delay + 760); else crown();
}
// Live streak (C1, Etappe 8): a flame with the count in the status line of the card from 3 right answers in a row (own turn).
// It flares up when it starts or grows, burns brighter from 5 and dies down when the streak breaks. Not gold (that is the lead)
// and not orange-red (the turbo): the team colour. animate: the number changed with this answer.
function showStreak(card, n, animate) {
  const el = card.querySelector('.team-streak'); if (!el) return;
  const was = Number(el.dataset.n || 0), on = n >= STREAK_MIN;
  el.dataset.n = String(n);
  el.title = on ? tg('streakLabel', { n }) : '';
  if (on) {
    /** @type {HTMLElement} */ (el.querySelector('b')).textContent = String(n);
    el.classList.remove('hidden', 'out'); el.classList.toggle('hot', n >= 5);
    if (animate && n > was) { el.classList.remove('flare'); void el.offsetWidth; el.classList.add('flare'); el.onanimationend = () => el.classList.remove('flare'); }
  } else if (!el.classList.contains('hidden') && !el.classList.contains('out')) {
    if (animate) { el.classList.add('out'); setTimeout(() => { if (el.classList.contains('out')) el.classList.add('hidden'); }, 900); }
    else el.classList.add('hidden');
  }
  statusRoom();
}
// All cards get the status line as soon as one card shows something, so the cards keep one height.
function statusRoom() {
  const sb = $('scorebar');
  sb.classList.toggle('has-status', !!sb.querySelector('.pu-badge, .team-streak:not(.hidden)'));
}
// Overtaking (C1): the card shows its new place for a moment, together with the banner. Since 17.12.2026 (Tim chose a line
// with arrows over the filled bar "Platz 2 ↑"): the name gives way to "Platz 2" in the team colour, small arrows on both sides
// run upwards. It stands on the name line: under the score a card without power-up or streak has no room.
function showPlace(tm, place) {
  const card = $('scorebar').querySelector('[data-team="' + tm.id + '"]'); if (!card) return;
  const el = /** @type {HTMLElement} */ (card.querySelector('.team-place'));
  const arrows = () => h('span', { class: 'tp-arrows' }, icon('chevup'), icon('chevup'));
  el.replaceChildren(arrows(), h('span', { class: 'tp-text' }, tg('placeLabel', { n: place })), arrows());
  el.classList.remove('show'); card.classList.remove('placing'); void el.offsetWidth; el.classList.add('show'); card.classList.add('placing');
  clearTimeout(showPlace.tm.get(tm.id));
  showPlace.tm.set(tm.id, setTimeout(() => { el.classList.remove('show'); card.classList.remove('placing'); }, 2600));
}
showPlace.tm = new Map();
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
  if (!el.animate) return;
  const base = getComputedStyle(el).transform, b = base && base !== 'none' ? base + ' ' : '';
  el.animate([{ transform: b + 'translateY(0)' }, { transform: b + 'translateY(-3px) scale(1.06)' }, { transform: b + 'translateY(0)' }], { duration: 600, easing: 'cubic-bezier(.2,1.4,.3,1)' });
}
// Who starts? A short "roulette" glow runs across the teams and stops on the (already chosen) starting team.
let rolling = false;
function rollStart() {
  Flow.cancel('roll');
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
    Flow.after('roll', tAcc, () => { cards.forEach((c, j) => c && c.classList.toggle('pick', j === idx)); Sound.play('roll', k); });
    tAcc += 95 + Math.pow(k, 2.4) * 420;
  }
  Flow.after('roll', tAcc + 450, announce);
}

// Played tile: light field with a frame in the colours of the teams that scored (Tim, Dec 2026: full-colour fields were
// too busy, pale tints looked milky). One team: plain frame. Several: one section per team, as long as its share of the
// points (a short minimum keeps 10 % visible), clockwise from the bottom middle, so with two teams the first is on the
// left like on the team cards; with three it starts at the left middle (Tim liked that split better). Equal gaps between
// all sections, never in a rounded corner. Lengths depend on the tile's size, so the frame is painted after layout.
function frameLayout(w, hgt, rad, shares) {
  const n = shares.length, P = 2 * (w + hgt), gap = Math.max(4, w * 0.022), minLen = 2 * gap + 12;
  const total = shares.reduce((x, y) => x + y, 0), free = Math.max(0, P - n * minLen);
  const s0 = n === 3 ? P - hgt / 2 : 1.5 * w + hgt, want = [];
  shares.reduce((s, x) => { want.push(s); return s + minLen + free * x / total; }, s0);
  // Perimeter positions run clockwise from the top left corner; corners at 0, w, w + h, 2w + h. A low field (9-10 questions
  // per category) has room for one gap on its sides, in the middle: a second one moves to the top or bottom edge.
  // First choice: well away from the corners, every section at least minLen; tiny fields (phone) get closer step by step.
  for (const [zone, dist] of [[rad + 2 * gap + 4, minLen], [rad + gap, minLen], [rad + gap, 2 * gap + 2], [rad, 2 * gap + 2], [0, 2 * gap + 2]]) {
    const seams = placeSeams(want, w, hgt, zone, dist); if (seams) return { P, gap, seams };
  }
  return { P, gap, seams: want };
}
// The places nearest to the wanted ones (least squares) that keep the zone at every corner and the distance to each other.
// The first gap stays where it is (the middle of an edge). null = no room.
function placeSeams(want, w, hgt, zone, dist) {
  const P = 2 * (w + hgt), s0 = want[0], spots = [];
  for (const lap of [0, P]) for (const [from, len] of [[0, w], [w, hgt], [w + hgt, w], [2 * w + hgt, hgt]]) {
    const m = Math.min(zone, len / 2), steps = Math.floor(len - 2 * m);
    for (let i = 0; i <= steps; i++) spots.push(lap + from + m + (steps ? i * (len - 2 * m) / steps : 0));
  }
  const free = spots.filter(x => x >= s0 + dist && x <= s0 + P - dist);
  let best = [{ x: s0, cost: 0, prev: null }];   // cheapest way to put the gaps so far, by the place of the last one
  for (let i = 1; i < want.length; i++) {
    const next = []; let k = 0, low = null;
    for (const x of free) {
      while (k < best.length && best[k].x <= x - dist + 1e-6) { if (!low || best[k].cost < low.cost) low = best[k]; k++; }
      if (low) next.push({ x, cost: low.cost + (x - want[i]) ** 2, prev: low });
    }
    best = next;
  }
  if (!best.length) return null;
  const seams = [];
  for (let e = best.reduce((x, y) => y.cost < x.cost ? y : x); e; e = e.prev) seams.unshift(e.x);
  return seams;
}
function paintFrame(el) {
  const e = game.played[el.dataset.id]; if (!e) return;
  const parts = game.teams.map(tm => ({ c: teamColor(tm), p: allocOf(e, tm.id) })).filter(x => x.p > 0), n = parts.length;
  if (n < 2) { el.style.setProperty('--back', n ? 'linear-gradient(' + parts[0].c + ',' + parts[0].c + ')' : 'none'); return; }
  const w = el.offsetWidth, hgt = el.offsetHeight; if (!w || !hgt) return;
  const cs = getComputedStyle(el), rad = parseFloat(cs.borderTopLeftRadius) || 0, R = Math.ceil(Math.max(rad, parseFloat(cs.borderTopWidth) || 0)) + 1;
  const { P, gap, seams } = frameLayout(w, hgt, rad, parts.map(x => x.p));
  // Coloured stretches along the perimeter, each team between two gaps.
  const runs = parts.map((x, i) => ({ c: x.c, a: seams[i] + gap, b: (i < n - 1 ? seams[i + 1] : seams[0] + P) - gap }));
  // One strip per edge (as thick as the corner radius, under the light field), so the gaps are cut straight across.
  const edges = [[0, w, 'to right', 'top', '100% ' + R + 'px'], [w, hgt, 'to bottom', 'right', R + 'px 100%'],
    [w + hgt, w, 'to left', 'bottom', '100% ' + R + 'px'], [2 * w + hgt, hgt, 'to top', 'left', R + 'px 100%']];
  const layers = edges.map(([from, len, dir, pos, size]) => {
    const stops = [];
    runs.forEach(r => [-P, 0, P].forEach(k => {
      const a = Math.max(0, r.a + k - from), b = Math.min(len, r.b + k - from);
      if (b > a) stops.push([a / len * 100, b / len * 100, r.c]);
    }));
    stops.sort((x, y) => x[0] - y[0]);
    const g = ['transparent 0%'];
    stops.forEach(([a, b, c]) => g.push('transparent ' + a.toFixed(2) + '%', c + ' ' + a.toFixed(2) + '%', c + ' ' + b.toFixed(2) + '%', 'transparent ' + b.toFixed(2) + '%'));
    return 'linear-gradient(' + dir + ',' + g.concat('transparent 100%').join(',') + ') ' + pos + ' / ' + size + ' no-repeat border-box';
  });
  el.style.setProperty('--back', layers.join(','));
}
function paintFrames() { $('board').querySelectorAll('.tile.won').forEach(paintFrame); }
let justPlayed = null;
function renderBoard(intro) {
  const b = $('board'); b.replaceChildren();
  b.classList.toggle('intro', !!intro);
  const cols = quiz.categories.length, rows = quiz.points.length;
  b.style.gridTemplateColumns = 'repeat(' + cols + ',minmax(0,1fr))';
  // Category row: room for two lines of large labels (the teams choose by category).
  b.style.gridTemplateRows = 'var(--head,clamp(54px,' + (rows > 6 ? 13 : 16) + '%,132px)) repeat(' + rows + ',minmax(0,1fr))';
  b.style.setProperty('--cols', cols); b.style.setProperty('--rows', rows);
  b.style.setProperty('--digits', Math.max(1, ...quiz.points.map(p => String(p).length)));
  quiz.categories.forEach((c, ci) => b.append(h('div', { class: 'category', style: sliceVars(ci, cols) }, h('span', { class: 'cat-text' }, c.name.trim() || '—'))));
  let n = 0, flipEl = null;
  // Endspurt: the open fields show their doubled value, the board gets a frame in the Endspurt's indigo
  const fin = game.started && inFinale(ruleState());
  b.classList.toggle('finale', fin);
  // the doubled values of the Endspurt and of jokers found by the radar need room for one more digit
  const big = (fin ? FINALE_FACTOR : 1) * (game.radar.some(x => radarFoundAt(ruleState(), x.id)) ? JOKER_FACTOR : 1);
  if (big > 1) b.style.setProperty('--digits', Math.max(1, ...quiz.points.map(p => String(p * big).length)));
  quiz.points.forEach((p0, r) => quiz.categories.forEach((c, ci) => {
    const it = c.items[r], entry = game.played[it.id], done = !!entry, empty = !filledItem(it), p = done || !fin ? p0 : p0 * FINALE_FACTOR;
    // Swapped away with "Frage tauschen": still open, but everybody has seen it already.
    const seen0 = !done && settings.powerUps && game.seen.includes(it.id);
    // Found with the joker radar: shows as a joker (gold, star, doubled value) until it is answered (Tim, 16.12.2026)
    const found = !done && radarFoundAt(ruleState(), it.id), shown = found ? p * JOKER_FACTOR : p;
    // a found joker that was swapped away shows the joker only: one symbol per field (Tim, 16.12.2026: not two coins in a corner)
    const seen = seen0 && !found;
    const winners = done ? game.teams.filter(tm => allocOf(entry, tm.id) > 0) : [];
    const btn = h('button', {
      class: 'tile' + (done ? ' used' : '') + (winners.length ? ' won' : '') + (empty && !done ? ' empty' : '') + (seen ? ' seen' : '') + (found ? ' found' : ''), 'data-id': it.id,
      style: '--i:' + (n++) + ';' + sliceVars(ci, cols),
      'aria-label': (c.name || '—') + ', ' + shown + ' ' + tg('pointsWord') + (done ? ', ' + tg('played') + (winners.length ? ': ' + winners.map(w => w.name).join(', ') : '') : '') + (seen ? ', ' + tg('puSeen') : '') + (found ? ', ' + tg('jokerX2') : ''),
      // Empty fields cannot be opened (Tim, 17.12.2026); they are not part of the game (filledItem in 04b-rules.js).
      disabled: !game.started || (empty && !done), onclick: e => { if (game.started && (done || !empty)) openQuestion(it.id, e.currentTarget); }
    }, h('span', { class: 'tile-num' }, String(shown)), seen ? h('span', { class: 'tile-seen pk-swap', title: tg('puSeen') }, icon('eye')) : null,
      found ? h('span', { class: 'tile-joker', title: tg('jokerX2') }, icon('star')) : null);
    if (it.id === justPlayed) flipEl = btn;
    b.append(btn);
  }));
  justPlayed = null;
  // Before the game starts: categories readable, tiles faded, one big start button in the middle.
  b.classList.toggle('prestart', !game.started);
  if (!game.started) { b.append(startCard()); updateStartCard(); }
  if (flipEl && flipEl.animate) flipEl.animate([{ transform: 'perspective(700px) rotateY(-180deg) scale(1.05)' }, { transform: 'perspective(700px) rotateY(0) scale(1)' }], { duration: 850, easing: 'cubic-bezier(.3,1.25,.4,1)' });
  updateProgress();
  requestAnimationFrame(fitBoard);
}
const renderBoardSoon = debounce(() => renderBoard(), 180);

// Start card as the start centre (B1, B7, Etappe 5): start, number of teams, mode, change quiz, and a line when the quiz still
// has gaps. Team names are typed right on the team cards (B13). At most three lines under the button plus the check line.
// On the very first start of the app on a device (no saved settings yet) a welcome line points to "So geht's" (B12).
let firstStart = false;
function startCard() {
  const count = h('div', { class: 'teamcount', role: 'radiogroup', 'aria-label': tg('teamsLabel') }, h('span', { class: 'teamcount-label' }, tg('teamsLabel')),
    [2, 3, 4, 5, 6].map(n => h('button', { class: 'tc-btn', role: 'radio', 'data-n': n, onclick: () => setTeamCount(n) }, String(n))));
  const issues = quizIssues(quiz);
  return h('div', { class: 'startpanel' }, h('div', { class: 'startcard' },
    // A quiz without any question cannot be started (Tim, 17.12.2026): the button opens the editor instead.
    filledCount(quiz) ? h('button', { class: 'startbtn', onclick: startGame }, h('span', { class: 'startplay' }, icon('play')), h('span', { class: 'startlabel' }, tg('startGame')))
      : h('button', { class: 'startbtn startbtn-empty', onclick: () => drawer.open('edit') }, h('span', { class: 'startplay' }, icon('edit')), h('span', { class: 'startlabel' }, tg('startEmpty'))),
    h('div', { class: 'startfoot' },
      count,
      h('div', { class: 'startmeta' }),
      h('div', { class: 'startlinks' },
        h('button', { class: 'startlink', onclick: openQuizSwitch }, icon('folder'), tg('switchQuiz')),
        h('button', { class: 'startlink', onclick: () => drawer.open('jokers') }, icon('star'), tg('gameRules'))),
      firstStart ? h('button', { class: 'startwelcome', onclick: () => drawer.open('help') }, icon('help'), tg('welcomeLink')) : null,
      issues.list.length ? h('div', { class: 'startcheck', role: 'note' }, icon('alert'), h('span', { class: 'startcheck-text' }, issues.list.join(' · ')),
        h('button', { class: 'startcheck-go', onclick: () => drawer.open('edit', issues.focus ? { focus: issues.focus } : {}) }, tg('checkShow'))) : null)));
}
function updateStartCard() {
  const card = $('board').querySelector('.startcard'); if (!card) return;
  card.querySelectorAll('.tc-btn').forEach(b => { const on = Number(/** @type {HTMLElement} */ (b).dataset.n) === game.teams.length; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
  const sm = card.querySelector('.startmeta'); if (sm) sm.textContent = tng('questionsN', filledCount(quiz)) + ' · ' + tg(gameMode().label);
}
// Quiz check before the start (B7): questions without an answer, empty fields, categories without a name. "Ansehen" opens the
// editor at the first question with a gap (in the order of the editor: category by category).
function quizIssues(q) {
  let noAns = 0, empty = 0, noCat = 0, focus = null, firstEmpty = null;
  q.categories.forEach(c => {
    if (!c.name.trim()) noCat++;
    c.items.forEach(it => {
      if (!isFilled(it)) { empty++; if (!firstEmpty) firstEmpty = it.id; }
      else if (!answerReady(it)) { noAns++; if (!focus) focus = it.id; }
    });
  });
  const list = [];
  if (noAns) list.push(tng('checkNoAnswer', noAns));
  if (empty) list.push(tng('checkEmpty', empty));
  if (noCat) list.push(tng('checkNoCat', noCat));
  return { list, focus: focus || firstEmpty };
}
// Number of teams on the start card. Teams taken away are kept for this session, so 4 → 2 → 4 brings the same names back.
let parkedTeams = null;
async function setTeamCount(n) {
  n = clamp(n, 1, MAX_TEAMS); const cur = game.teams.length; if (n === cur || game.started) return;
  if (n < cur) {
    const gone = game.teams.slice(n), scored = gone.filter(tm => teamScore(tm) !== 0);
    if (scored.length && !(await uiConfirm(t('teamsRemoveConfirm', { list: scored.map(tm => tm.name + ' (' + teamScore(tm) + ')').join(', ') }), { title: t('deleteTeam'), ok: t('delete'), danger: true }))) return;
    const kept = parkedTeams && parkedTeams.game === game ? parkedTeams.list : [];
    parkedTeams = { game, list: gone.map(tm => ({ id: tm.id, name: tm.name })).concat(kept) };
    game.teams = game.teams.slice(0, n);
  } else {
    while (game.teams.length < n) {
      const back = parkedTeams && parkedTeams.game === game ? parkedTeams.list.shift() : null;
      game.teams.push(back && !game.teams.some(tm => tm.id === back.id) ? { id: back.id, name: back.name, adjust: 0 } : { id: uid('t'), name: tg('teamN', { n: game.teams.length + 1 }), adjust: 0 });
    }
  }
  dropUndo(); ensureTurn(game); cleanPowerUps(game); markGame(); flush();
  Sound.play('soft'); renderTeams(); drawer.refresh();
}
// "Quiz wechseln" on the start card: the quizzes as a list, the open one first, then the most recently played.
function lastPlayed(id) { const g = games[id]; let m = 0; if (g) for (const k in g.played) m = Math.max(m, g.played[k].at || 0); return m; }
async function openQuizSwitch() {
  const base = sortedQuizIds(), rank = id => (id === quiz.id ? 1 : 0);
  const ids = base.slice().sort((a, b) => rank(b) - rank(a) || lastPlayed(b) - lastPlayed(a) || base.indexOf(a) - base.indexOf(b));
  const list = h('div', { class: 'qzlist qswitch' });
  ids.forEach(id => {
    const q = quizzes[id], g = games[id], active = id === quiz.id, ql = LANGS.includes(q.lang) ? q.lang : 'de';
    const total = filledCount(q), done = g ? Object.keys(g.played).length : 0;
    const meta = (active ? '● ' + t('active') + ' · ' : '') + (g && g.started && !g.ended && done ? t('quizRunning', { n: done, total }) : t('questionsN', { n: total }));
    list.append(h('div', { class: 'qz' + (active ? ' active' : '') },
      h('span', { class: 'qz-lang', role: 'img', 'aria-label': t('gameLanguage') + ': ' + LANG_NAMES_DE[ql], style: 'background-image:url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CORNER_FLAGS[ql]) + '")' }),
      h('button', { class: 'qz-main', onclick: () => { modalCancel(); if (!active) { activate(id); toast(t('quizOpened', { title: quizName(q) })); } } },
        h('div', { class: 'qz-title' + (q.topic.trim() ? '' : ' untitled') }, quizName(q)), h('div', { class: 'qz-meta' }, meta))));
  });
  const v = await modal({ title: t('switchQuiz'), text: t('quizSwitchHint'), body: list, cls: 'qswitch-box', dismiss: null,
    actions: [{ label: t('myQuizzes'), value: 'lib' }, { label: t('close'), kind: 'primary', value: null }] });
  if (v === 'lib') drawer.open('quizzes');
}

// Category labels: balanced lines; shrink the font until the label fits its tile. A long word that would make the label much
// smaller breaks once at its best syllable instead (Tim, 20.12.2026, hyphenateLabel in 07a-hyphen.js), at least 4 letters
// on each side; it stays whole where it fits. A hyphen typed in the name is the break where one is needed, else the word
// stays on one line (Tim: "KI-Tools" not on two lines).
const catOverflow = new Set(); let onFit = null;
function fitLabel(el, span) {
  el.style.fontSize = ''; el.classList.remove('cramped');
  const cs = getComputedStyle(el), base = parseFloat(cs.fontSize);
  const availH = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const fits = () => span.scrollWidth <= span.clientWidth + 1 && span.offsetHeight <= availH + 1;
  if (fits()) return { size: base, base, ok: true };
  let lo = Math.max(9, base * 0.55), hi = base;
  for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2; el.style.fontSize = mid + 'px'; if (fits()) lo = mid; else hi = mid; }
  el.style.fontSize = lo + 'px';
  const ok = fits(); if (!ok) el.classList.add('cramped');
  return { size: lo, base, ok };
}
// Rows on whole pixels, all fields equally high: with fractions the browser rounds every row differently, and the numbers sat up
// to 1 px higher or lower from field to field (Tim, 26.12.2026). What is left over goes to the category row. Low fields get
// smaller corners, so their sides keep a straight piece for a gap of the frame.
function snapRows() {
  const b = $('board'), head = b.querySelector('.category'), rows = quiz.points.length; if (!head) return;
  for (const k of ['--head', 'row-gap', 'padding-top', 'padding-bottom', '--tile-r']) b.style.removeProperty(k);
  const r = b.getBoundingClientRect(), cs = getComputedStyle(b), gap = Math.round(parseFloat(cs.rowGap)), pad = parseFloat(cs.paddingTop);
  const top = Math.ceil(r.top + pad - 0.01), room = Math.floor(r.bottom - pad + 0.01) - top - rows * gap;
  const tile = Math.floor((room - Math.round(head.getBoundingClientRect().height)) / rows); if (!(tile > 0)) return;
  b.style.setProperty('--head', room - rows * tile + 'px'); b.style.rowGap = gap + 'px';
  b.style.paddingTop = top - r.top + 'px'; b.style.paddingBottom = r.bottom - top - room - rows * gap + 'px';
  b.style.setProperty('--tile-r', (tile * 0.32).toFixed(1) + 'px');
}
function fitBoard() {
  snapRows();
  const cells = $('board').querySelectorAll('.category'); catOverflow.clear();
  cells.forEach((el, i) => {
    const span = el.firstElementChild, c = quiz.categories[i]; if (!span) return;
    const name = (c && c.name.trim()) || '—', hy = hyphenateLabel(name, gameLang());
    // first whole: words with a hyphen of their own ("KI-Tools") stay on one line as well
    const whole = () => span.replaceChildren(...name.split(/(\S*-\S*)/).map((x, k) => k % 2 ? h('span', { class: 'nowrap' }, x) : x));
    whole();
    let r = fitLabel(el, span);
    if ((hy !== name || name.includes('-')) && (!r.ok || r.size < r.base * 0.9)) {
      span.textContent = hy; const r2 = fitLabel(el, span);
      // keep the break only where it makes the label clearly bigger
      if (!r.ok || r2.size >= r.size * 1.08) r = r2; else { whole(); r = fitLabel(el, span); }
    }
    if ((!r.ok || r.size < r.base * 0.72) && c) catOverflow.add(c.id);
  });
  paintFrames();
  if (onFit) onFit();
}
window.addEventListener('resize', debounce(fitBoard, 150));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (quiz) fitBoard(); });
// Team names right on the card (B13): the name becomes a text field; Enter or tapping elsewhere keeps it, Escape keeps the
// old one, Tab goes on to the next team. Before the game a tap on the name is enough, in the game "Umbenennen".
function editTeamName(tm) {
  const card = $('scorebar').querySelector('[data-team="' + tm.id + '"]'); if (!card || card.querySelector('.team-name-inp')) return;
  const inp = /** @type {HTMLInputElement} */ (h('input', { class: 'team-name-inp', value: tm.name, maxlength: String(Math.max(LIMITS.team, tm.name.length)), enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', 'aria-label': t('teamName') }));
  let done = false;
  const finish = save => {
    if (done) return; done = true;
    const n = inp.value.trim().slice(0, LIMITS.team);
    if (save && n && n !== tm.name) { tm.name = n; markGame(); flush(); }
    card.classList.remove('editing'); inp.remove(); renderTeams(); if (activeItem) renderAwards();
  };
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    else if (e.key === 'Tab') { e.preventDefault(); finish(true); const next = game.teams[(game.teams.indexOf(tm) + (e.shiftKey ? game.teams.length - 1 : 1)) % game.teams.length]; if (next && next !== tm) editTeamName(next); }
  });
  inp.addEventListener('blur', () => finish(true));
  inp.addEventListener('click', e => e.stopPropagation());
  card.classList.add('editing'); card.querySelector('.team-name').append(inp);
  try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); }
  inp.select();
}
function teamActions(tm) {
  // Same rows as the menu (icon tile, label, arrow), Etappe 9 second pass
  const list = h('div', { class: 'mlist action-list' });
  if (turnsActive()) list.append(mitem('next', t('makeActive'), null, () => { setTurn(tm.id); modalCancel(); }, { chevron: false }));
  list.append(mitem('edit', t('renameTeam2'), null, () => { modalCancel(); editTeamName(tm); }));
  list.append(mitem('trophy', t('editScores'), null, () => { modalCancel(); openScoreEditor(); }));
  modal({ title: tm.name, body: list, actions: [{ label: t('close'), value: null }], dismiss: null });
}
function setTurn(id) { if (game.turn === id) return; stopRoll(); game.turn = id; if (!game.started) game.turnSet = true; markGame(); renderTeams(); Sound.play('turn'); }
function stopRoll() {
  Flow.cancel('roll'); if (!rolling) return;
  rolling = false; $('scorebar').classList.remove('rolling'); $('scorebar').querySelectorAll('.pick').forEach(c => c.classList.remove('pick')); hideBanner();
}

