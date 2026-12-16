// ------------------------------------------------- effects & results
function spawnConfetti(box, n) {
  box.replaceChildren();
  const colors = ['#f5b301', '#fde68a', '#506cf3', '#9cb7fd', '#f25c54', '#14a8b8', '#e5508f'];
  for (let i = 0; i < n; i++) {
    const p = h('span', { class: 'confetti-piece' });
    const angle = (i / n) * Math.PI * 2, dist = 190 + Math.random() * 330;
    p.style.setProperty('--dx', (Math.cos(angle) * dist) + 'px');
    p.style.setProperty('--dy', (Math.sin(angle) * dist * 0.65 + 90) + 'px');
    p.style.setProperty('--rotation', ((Math.random() - 0.5) * 900) + 'deg');
    p.style.setProperty('--delay', (Math.random() * 0.18) + 's');
    p.style.setProperty('--piece-color', colors[i % colors.length]);
    box.append(p);
  }
}
function flyPoints(from, deltas, joker) {
  const layer = $('fxLayer');
  deltas.forEach((x, i) => {
    const card = $('scorebar').querySelector('[data-team="' + x.tm.id + '"]'); if (!card) return;
    const to = card.getBoundingClientRect();
    const el = h('div', { class: 'flyer' + (joker ? ' joker' : ''), style: teamVars(x.tm) }, (x.d > 0 ? '+' : '') + x.d);
    layer.append(el);
    const w = el.offsetWidth, hh = el.offsetHeight;
    const sx = from.left + from.width / 2 - w / 2 + (i - (deltas.length - 1) / 2) * (w + 16), sy = from.top + from.height / 2 - hh / 2;
    const ex = to.left + to.width / 2 - w / 2, ey = to.top + to.height / 2 - hh / 2;
    const a = el.animate([
      { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(.5)', opacity: 0 },
      { transform: 'translate(' + sx + 'px,' + (sy - 24) + 'px) scale(1.2)', opacity: 1, offset: 0.25 },
      { transform: 'translate(' + ex + 'px,' + ey + 'px) scale(.45)', opacity: 0.85 }
    ], { duration: 950, delay: i * 90, easing: 'cubic-bezier(.55,0,.35,1)', fill: 'forwards' });
    a.onfinish = () => { el.remove(); if (x.d > 0) burst(to, teamColor(x.tm), joker); };
  });
}
function burst(rect, color, joker) {
  const layer = $('fxLayer'), cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2, n = joker ? 26 : 16;
  for (let i = 0; i < n; i++) {
    const c = joker && i % 2 ? '#f5b301' : color, sp = h('i', { class: 'spark', style: '--c:' + c });
    layer.append(sp);
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4, dist = 40 + Math.random() * (joker ? 120 : 80), size = 0.5 + Math.random() * 0.8;
    const a = sp.animate([
      { transform: 'translate(' + (cx - 5) + 'px,' + (cy - 5) + 'px) scale(' + size + ')', opacity: 1 },
      { transform: 'translate(' + (cx - 5 + Math.cos(ang) * dist) + 'px,' + (cy - 5 + Math.sin(ang) * dist) + 'px) scale(0)', opacity: 0 }
    ], { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' });
    a.onfinish = () => sp.remove();
  }
}
// Pill that drops in at the top, next to the team cards (new leader, who starts).
function banner(tm, text, ic, ms) {
  const el = $('leadBanner'), again = el.classList.contains('show');
  el.setAttribute('style', tm ? teamVars(tm) : ''); el.classList.toggle('team-ic', !!tm && ic !== 'crown'); el.classList.toggle('neutral', !tm);
  el.replaceChildren(h('span', { class: 'lb-icon' }, icon(ic)), h('span', null, text));
  if (!again) { el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  else if (el.animate) el.animate([{ transform: 'translate(-50%,0) scale(1)' }, { transform: 'translate(-50%,0) scale(1.08)' }, { transform: 'translate(-50%,0) scale(1)' }], { duration: 450, easing: 'cubic-bezier(.2,1.4,.3,1)' });
  document.body.classList.add('banner-on');
  clearTimeout(banner.tm); banner.tm = setTimeout(hideBanner, ms || 2600);
}
function hideBanner() { clearTimeout(banner.tm); $('leadBanner').classList.remove('show'); document.body.classList.remove('banner-on'); }
function resetLead() { const lead = leaders(); lastLeaderId = lead.length === 1 ? lead[0].id : null; }

let revealTimer = null, revealNext = null;
function showJokerReveal(next) {
  const ov = $('jokerReveal');
  $('jokerRevealTitle').textContent = tg('jokerRevealTitle');
  $('jokerRevealSub').textContent = tg('jokerX2');
  revealNext = next; ov.classList.add('visible');
  spawnConfetti($('jokerRevealConfetti'), 26);
  Sound.play('tease');
  Flow.clear(revealTimer); revealTimer = Flow.after('joker', 1700, finishJokerReveal);
}
function finishJokerReveal() {
  Flow.clear(revealTimer); revealTimer = null; if (!layerOpen('joker')) return; const ov = $('jokerReveal');
  ov.classList.remove('visible'); $('jokerRevealConfetti').replaceChildren();
  const n = revealNext; revealNext = null; if (n) n();
}
// Highest in the middle, lower places outwards (Tim, 16.12.2026: 1, 2, 3, 3 in a row looked wrong, expected 3, 1, 2, 3).
// Odd number: the familiar 2-1-3 (first in the middle, then left, right, …); even number: first and second in the two middle
// places (first left of the middle), then outwards (left, right). Entries come sorted, best first.
/** @template T @param {T[]} list @returns {T[]} */
function podiumOrder(list) {
  const n = list.length, out = new Array(n); if (!n) return out;
  let l = Math.floor((n - 1) / 2), r = l + 1, i = 0;
  out[l--] = list[i++];
  if (n % 2 === 0) out[r++] = list[i++];
  while (i < n) { out[l--] = list[i++]; if (i < n) out[r++] = list[i++]; }
  return out;
}
function showResults() {
  Flow.cancel('podium');
  const complete = isComplete() || game.ended;
  const entries = game.teams.map(tm => ({ team: tm, score: teamScore(tm) })).sort((a, b) => b.score - a.score);
  entries.forEach(e => { e.rank = 1 + entries.filter(x => x.score > e.score).length; });
  const top = entries.filter(e => e.rank === 1);
  let heading;
  if (top.length === 1) heading = complete ? tg('winner', { name: top[0].team.name }) : tg('leader', { name: top[0].team.name });
  else if (top.length === entries.length) heading = tg('tieAll');
  else heading = tg('tieTop', { names: top.map(e => e.team.name).join(' & ') });
  $('resultsKicker').textContent = complete ? tg('finalScore') : tg('standings');
  $('resultsHeading').textContent = heading;
  let podiumEntries = entries.filter(e => e.rank <= 3);
  if (podiumEntries.length > 5) podiumEntries = podiumEntries.slice(0, 5);
  const arranged = podiumOrder(podiumEntries);
  const pods = arranged.map(e => {
    const se = h('div', { class: 'pod-score' }, complete ? '0' : String(e.score));
    const el = h('div', { class: 'pod r' + e.rank, style: teamVars(e.team) }, h('div', { class: 'pod-name' }, h('i', { class: 'dot' }), h('span', null, e.team.name)), se, h('div', { class: 'pod-block' }, String(e.rank)));
    return { e, el, se };
  });
  $('podium').replaceChildren(...pods.map(p => p.el));
  requestAnimationFrame(() => $('podium').querySelectorAll('.pod-name span').forEach(el => shrinkToFit(el, 0.7)));
  const inPodium = new Set(podiumEntries);
  $('resultsRest').replaceChildren(...entries.filter(e => !inPodium.has(e)).map(e => h('li', { style: teamVars(e.team) }, h('span', null, e.rank + '.', h('i', { class: 'dot' }), e.team.name), h('b', null, String(e.score)))));
  $('resultsNewGame').classList.toggle('hidden', !complete);
  $('resultsEnd').classList.toggle('hidden', complete || !game.started);
  const stats = complete ? highlights(entries) : [];
  const statEls = stats.map(x => h('div', { class: 'stat', style: x.tm ? teamVars(x.tm) : '' }, h('span', { class: 'sic' + (x.tm ? '' : ' gold') }, icon(x.ic)), h('div', null, h('b', null, x.title), h('span', null, x.text))));
  $('resultsStats').replaceChildren(...statEls);
  $('resultsConfetti').replaceChildren();
  $('resultsOverlay').classList.add('visible');
  const showStats = delay => statEls.forEach((el, i) => Flow.after('podium', delay + i * 260, () => el.classList.add('in')));
  if (complete) {
    // Build the podium from third place up, with a drum roll before the winner.
    const order = pods.slice().sort((a, b) => b.e.rank - a.e.rank), lastDelay = 400 + (order.length - 1) * 750;
    Sound.play('drumroll', lastDelay / 1000);
    order.forEach((p, i) => Flow.after('podium', 400 + i * 750, () => {
      p.el.classList.add('in'); countUp(p.se, 0, p.e.score, 900);
      if (i === order.length - 1) { spawnConfetti($('resultsConfetti'), 48); Sound.play('fanfare'); }
    }));
    showStats(lastDelay + 1400);
  } else { pods.forEach(p => { p.el.classList.add('in'); p.se.textContent = String(p.e.score); }); statEls.forEach(el => el.classList.add('in')); }
}
// Fun facts for the award ceremony: everything that applies is collected, up to three are shown at random.
function highlights(entries) {
  const byId = new Map(game.teams.map(tm => [tm.id, tm])), out = [];
  const plays = []; itemIndex.forEach((pos, id) => { const e = game.played[id]; if (e) plays.push({ id, pos, e }); });
  plays.sort((a, b) => (a.e.at || 0) - (b.e.at || 0));
  const soleWinner = e => { const w = game.teams.filter(tm => allocOf(e, tm.id) > 0); return w.length === 1 ? w[0] : null; };
  // Per mode of the answer (MODES): with "all answer" every team with points answered correctly; otherwise only a sole winner
  // counts as having won the question. Answers without turns do not count for "fast answer" and "steal".
  const modeAt = e => entryMode(e, settings);
  const winnersOf = e => modeAt(e).winners === 'all' ? game.teams.filter(tm => allocOf(e, tm.id) > 0) : soleWinner(e) ? [soleWinner(e)] : [];
  const strictStreak = plays.some(p => !modeAt(p.e).sharedStreak);
  const winnerTeam = entries.length > 1 && entries[0].score > entries[1].score ? entries[0].team : null;
  // Fastest answer (question opened -> answer shown)
  // (a question passed on to another team does not count: Etappe 7)
  const fast = plays.filter(p => modeAt(p.e).countsTurns && !p.e.ps && p.e.rt >= 2000 && p.e.rt < 600000 && soleWinner(p.e)).sort((a, b) => a.e.rt - b.e.rt)[0];
  if (fast) out.push({ ic: 'bolt', tm: soleWinner(fast.e), title: tg('statFastT'), text: tg('statFastX', { name: soleWinner(fast.e).name, n: Math.round(fast.e.rt / 1000) }) });
  // Biggest single catch
  const big = plays.filter(p => soleWinner(p.e)).map(p => ({ p, v: allocOf(p.e, soleWinner(p.e).id) })).sort((a, b) => b.v - a.v)[0];
  if (big && big.v >= Math.max(...quiz.points)) out.push({ ic: 'gem', tm: soleWinner(big.p.e), title: tg('statBigT'), text: tg('statBigX', { name: soleWinner(big.p.e).name, n: big.v, cat: catLabel(big.p.pos.c) }) });
  // Joker luck
  const jk = new Map(); plays.forEach(p => { const w = soleWinner(p.e); if (p.e.jk && w) jk.set(w.id, (jk.get(w.id) || 0) + 1); });
  const jBest = [...jk.entries()].sort((a, b) => b[1] - a[1])[0];
  if (jBest && (jk.size === 1 || jBest[1] > [...jk.values()].sort((a, b) => b - a)[1])) out.push({ ic: 'star', tm: byId.get(jBest[0]), title: tg('statJokerT'), text: tng('statJokerX', jBest[1], { name: byId.get(jBest[0]).name }) });
  // Winning streak (with "all answer": correct answers in a row, only if no other team was as good)
  const runs = new Map(), longest = new Map(); let best = { n: 0, tm: null };
  plays.forEach(p => { const ws = winnersOf(p.e); game.teams.forEach(tm => { const n = ws.includes(tm) ? (runs.get(tm.id) || 0) + 1 : 0; runs.set(tm.id, n); longest.set(tm.id, Math.max(n, longest.get(tm.id) || 0)); if (n > best.n) best = { n, tm }; }); });
  const streakShared = strictStreak && [...longest.values()].filter(n => n === best.n).length > 1;
  if (best.n >= 3 && !streakShared) out.push({ ic: 'fire', tm: best.tm, title: tg('statStreakT'), text: tg('statStreakX', { name: best.tm.name, n: best.n }) });
  // Category expert
  let cat = null;
  quiz.categories.forEach((c, ci) => {
    const counts = new Map(); let total = 0;
    c.items.forEach(it => { const e = game.played[it.id]; if (!e) return; total++; winnersOf(e).forEach(w => counts.set(w.id, (counts.get(w.id) || 0) + 1)); });
    const top = [...counts.entries()].filter(([, n]) => n >= 3 && n / c.items.length > 0.5);
    if (top.length !== 1) return; // with "all answer" several teams can be strong in one category: then nobody is singled out
    const [tid, n] = top[0];
    if (!cat || n / c.items.length > cat.share) cat = { tm: byId.get(tid), n, total: c.items.length, ci, share: n / c.items.length };
  });
  if (cat) out.push({ ic: 'target', tm: cat.tm, title: tg('statCatT'), text: tg(cat.n === cat.total ? 'statCatAllX' : 'statCatX', { name: cat.tm.name, n: cat.n, total: cat.total, cat: catLabel(cat.ci) }) });
  // Points "stolen" on another team's turn
  const steal = new Map(); plays.forEach(p => { if (!p.e.turn || !modeAt(p.e).countsTurns) return; game.teams.forEach(tm => { if (tm.id !== p.e.turn && allocOf(p.e, tm.id) > 0) steal.set(tm.id, (steal.get(tm.id) || 0) + 1); }); });
  const sBest = [...steal.entries()].sort((a, b) => b[1] - a[1])[0];
  if (sBest && sBest[1] >= 2) out.push({ ic: 'swap', tm: byId.get(sBest[0]), title: tg('statStealT'), text: tng('statStealX', sBest[1], { name: byId.get(sBest[0]).name }) });
  // Comeback and lead changes (replaying the awarded points in order)
  const run2 = new Map(game.teams.map(tm => [tm.id, 0])); let leader = null, changes = 0, deficit = 0;
  plays.forEach(p => {
    game.teams.forEach(tm => run2.set(tm.id, run2.get(tm.id) + allocOf(p.e, tm.id)));
    const vals = [...run2.entries()].sort((a, b) => b[1] - a[1]);
    if (vals[0][1] > vals[1][1] && vals[0][0] !== leader) { if (leader) changes++; leader = vals[0][0]; }
    if (winnerTeam) deficit = Math.max(deficit, vals[0][1] - run2.get(winnerTeam.id));
  });
  if (winnerTeam && deficit >= Math.max(...quiz.points)) out.push({ ic: 'up', tm: winnerTeam, title: tg('statComebackT'), text: tg('statComebackX', { name: winnerTeam.name, n: deficit }) });
  if (changes >= 3) out.push({ ic: 'bolt', tm: null, title: tg('statLeadT'), text: tg('statLeadX', { n: changes }) });
  // Spread the glory: prefer facts about teams that have not been mentioned yet.
  const pick = [], seen = new Set();
  shuffle(out).forEach(x => { if (pick.length < 3 && (!x.tm || !seen.has(x.tm.id))) { pick.push(x); if (x.tm) seen.add(x.tm.id); } });
  out.forEach(x => { if (pick.length < 3 && !pick.includes(x)) pick.push(x); });
  // Playing time as a calm fallback
  const times = plays.map(p => p.e.at).filter(Boolean);
  if (pick.length < 3 && times.length >= 3) { const min = Math.max(1, Math.round((Math.max(...times) - Math.min(...times)) / 60000)); pick.push({ ic: 'clock', tm: null, title: tg('statTimeT'), text: tg('statTimeX', { n: plays.length, m: min }) }); }
  return pick;
}
function hideResults() { Flow.cancel('podium'); $('resultsOverlay').classList.remove('visible'); $('resultsConfetti').replaceChildren(); }

