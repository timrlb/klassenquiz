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
  Flow.cancel('podium'); Flow.clear(raceTimer); raceTimer = null;
  const complete = isComplete() || game.ended;
  const entries = game.teams.map(tm => ({ team: tm, score: teamScore(tm) })).sort((a, b) => b.score - a.score);
  entries.forEach(e => { e.rank = 1 + entries.filter(x => x.score > e.score).length; });
  const top = entries.filter(e => e.rank === 1);
  let heading;
  if (top.length === 1) heading = complete ? tg('winner', { name: top[0].team.name }) : tg('leader', { name: top[0].team.name });
  else if (top.length === entries.length) heading = tg('tieAll');
  else heading = tg('tieTop', { names: top.map(e => e.team.name).join(' & ') });
  const kicker = complete ? tg('finalScore') : tg('standings');
  $('resultsKicker').textContent = kicker;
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
  const inPodium = new Set(podiumEntries);
  $('resultsRest').replaceChildren(...entries.filter(e => !inPodium.has(e)).map(e => h('li', { style: teamVars(e.team) }, h('span', null, e.rank + '.', h('i', { class: 'dot' }), e.team.name), h('b', null, String(e.score)))));
  $('resultsNewGame').classList.toggle('hidden', !complete);
  $('resultsEnd').classList.toggle('hidden', complete || !game.started);
  // C3 (Etappe 8): after the game every team gets one award, in the order of the final places.
  const awards = complete && game.teams.length > 1 ? new Map(awardsIn(ruleState()).map(a => [a.tm.id, a])) : new Map();
  const statEls = entries.filter(e => awards.has(e.team.id)).map(e => awardCard(awards.get(e.team.id)));
  $('resultsStats').replaceChildren(...statEls);
  $('resultsStats').classList.toggle('awards', statEls.length > 0);
  $('resultsStats').style.setProperty('--cols', String(statEls.length === 4 ? 2 : Math.min(3, statEls.length || 1)));
  $('resultsConfetti').replaceChildren();
  $('resultsOverlay').classList.add('visible');
  const podium = () => {
    $('resultsPanel').classList.remove('racing');
    $('resultsKicker').textContent = kicker;
    requestAnimationFrame(() => $('podium').querySelectorAll('.pod-name span').forEach(el => shrinkToFit(el, 0.7)));
    const showStats = delay => statEls.forEach((el, i) => Flow.after('podium', delay + i * 320, () => el.classList.add('in')));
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
  };
  // The race runs once per final result: reopening the ceremony with the trophy goes straight to the podium.
  const steps = complete && game.teams.length > 1 ? raceIn(ruleState()) : [];
  const sig = quiz.id + '|' + JSON.stringify(steps[steps.length - 1] || {}) + '|' + steps.length;
  if (steps.length > 2 && sig !== raceSeen) { raceSeen = sig; runRace(steps, podium); } else { $('race').replaceChildren(); podium(); }
}
let raceSeen = '';
// Points race (C3, Etappe 8): before the podium the scores grow answer by answer in fast motion, the bars change places when a
// team overtakes, the leader wears the crown. About 9 s in all (0.18–0.6 s per answer); a tap skips to the end.
let raceTimer = null, raceSkip = null;
function runRace(steps, then) {
  const panel = $('resultsPanel'), box = $('race'), n = steps.length - 1, ms = clamp(Math.round(9000 / n), 180, 600);
  const max = Math.max(1, ...steps.map(s => Math.max(...Object.values(s))));
  panel.classList.add('racing');
  $('resultsKicker').textContent = tg('raceTitle');
  const rows = new Map(game.teams.map(tm => {
    const bar = h('i', { class: 'race-bar' }), num = h('b', { class: 'race-num' }, '0');
    const el = h('div', { class: 'race-row', style: teamVars(tm) }, h('span', { class: 'race-name' }, h('span', { class: 'crown' }, icon('crown')), h('span', null, tm.name)), h('span', { class: 'race-track' }, bar, num));
    return [tm.id, { el, bar, num }];
  }));
  box.style.setProperty('--rows', String(game.teams.length));
  box.style.setProperty('--step', ms + 'ms');
  box.replaceChildren(...[...rows.values()].map(r => r.el), h('div', { class: 'race-skip' }, tg('raceSkip')));
  let lead = null;
  const show = (s, i) => {
    const order = game.teams.slice().sort((a, b) => s[b.id] - s[a.id] || game.teams.indexOf(a) - game.teams.indexOf(b));
    const best = s[order[0].id], alone = order.length > 1 && best > 0 && s[order[1].id] < best ? order[0].id : null;
    order.forEach((tm, k) => {
      const r = rows.get(tm.id);
      r.el.style.setProperty('--y', String(k));
      r.bar.style.width = (Math.max(0, s[tm.id]) / max * 100) + '%';
      r.num.textContent = String(s[tm.id]);
      r.el.classList.toggle('lead', tm.id === alone);
    });
    if (alone && alone !== lead && i > 0) { Sound.play('roll'); const r = rows.get(alone); r.el.classList.remove('flash'); void r.el.offsetWidth; r.el.classList.add('flash'); }
    if (alone) lead = alone;
  };
  let i = 0;
  const done = () => {
    Flow.clear(raceTimer); raceTimer = null; panel.removeEventListener('click', raceSkip); raceSkip = null;
    show(steps[n], n);
    Flow.after('podium', 900, () => { box.classList.add('gone'); Flow.after('podium', 450, () => { box.replaceChildren(); box.classList.remove('gone'); then(); }); });
  };
  const next = () => { i++; show(steps[i], i); if (i >= n) done(); else raceTimer = Flow.after('podium', ms, next); };
  show(steps[0], 0);
  Sound.play('tease');
  raceTimer = Flow.after('podium', 700, next);
  raceSkip = e => { if (e.target instanceof Element && e.target.closest('button')) return; if (raceTimer != null) { box.classList.add('skip'); done(); } };
  panel.addEventListener('click', raceSkip);
}
// One award card per team (C3): icon in the team colour, title and one sentence.
const AWARD_VIEW = {
  fast: { ic: 'bolt', t: () => tg('statFastT'), x: a => tg('statFastX', { name: a.tm.name, n: a.n }) },
  big: { ic: 'gem', t: () => tg('statBigT'), x: a => tg('statBigX', { name: a.tm.name, n: a.n, cat: catLabel(a.x.cat) }) },
  joker: { ic: 'star', t: () => tg('statJokerT'), x: a => tng('statJokerX', a.n, { name: a.tm.name }) },
  streak: { ic: 'fire', t: () => tg('statStreakT'), x: a => tg('statStreakX', { name: a.tm.name, n: a.n }) },
  cat: { ic: 'book', t: () => tg('statCatT'), x: a => tg(a.n === a.x.total ? 'statCatAllX' : 'statCatX', { name: a.tm.name, n: a.n, total: a.x.total, cat: catLabel(a.x.cat) }) },
  steal: { ic: 'swap', t: () => tg('statStealT'), x: a => tng('statStealX', a.n, { name: a.tm.name }) },
  rescue: { ic: 'handshake', t: () => tg('statRescueT'), x: a => tng('statRescueX', a.n, { name: a.tm.name }) },
  brave: { ic: 'target', t: () => tg('statBraveT'), x: a => tg('statBraveX', { name: a.tm.name, n: a.n, v: Math.max(...quiz.points) }) },
  accurate: { ic: 'checks', t: () => tg('statAccurateT'), x: a => tg('statAccurateX', { name: a.tm.name, n: a.n, total: a.x.total }) },
  comeback: { ic: 'up', t: () => tg('statComebackT'), x: a => a.x.won ? tg('statComebackX', { name: a.tm.name, n: a.x.gap }) : tg('statClimbX', { name: a.tm.name, n: a.n }) },
  finish: { ic: 'flag', t: () => tg('statFinishT'), x: a => tg('statFinishX', { name: a.tm.name, n: a.n }) },
  moment: { ic: 'sparkle', t: () => tg('statMomentT'), x: a => tg('statMomentX', { name: a.tm.name, n: a.n, cat: catLabel(a.x.cat) }) },
  spirit: { ic: 'heart', t: () => tg('statSpiritT'), x: a => tg('statSpiritX', { name: a.tm.name }) }
};
function awardCard(a) {
  const v = AWARD_VIEW[a.kind];
  return h('div', { class: 'stat', style: teamVars(a.tm), 'data-kind': a.kind }, h('span', { class: 'sic' }, icon(v.ic)), h('div', null, h('b', null, v.t()), h('span', null, v.x(a))));
}
function hideResults() { Flow.cancel('podium'); Flow.clear(raceTimer); raceTimer = null; if (raceSkip) $('resultsPanel').removeEventListener('click', raceSkip); raceSkip = null; $('resultsPanel').classList.remove('racing'); $('race').replaceChildren(); $('resultsOverlay').classList.remove('visible'); $('resultsConfetti').replaceChildren(); }

