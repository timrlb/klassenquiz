// ------------------------------------------------- effects & results
function spawnConfetti(box, n) {
  box.replaceChildren();
  const colors = ['#f5b301', '#fde68a', '#3b71f3', '#94bafd', '#f25c54', '#00b2d0', '#e5508f'];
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
  Flow.cancel('podium'); Flow.clear(raceTimer); raceTimer = null; cancelAnimationFrame(raceFrame); raceFrame = 0;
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
  $('resultsPanel').classList.toggle('final', complete);   // the end: the heading says it all, no "Endstand" line (Tim, 17.12.2026)
  $('resultsHeading').textContent = heading;
  let podiumEntries = entries.filter(e => e.rank <= 3);
  if (podiumEntries.length > 5) podiumEntries = podiumEntries.slice(0, 5);
  const arranged = podiumOrder(podiumEntries);
  const pods = arranged.map(e => {
    const se = h('div', { class: 'pod-score' }, complete ? '0' : String(e.score));
    const el = h('div', { class: 'pod r' + e.rank, style: teamVars(e.team) }, h('div', { class: 'pod-name' }, h('span', null, e.team.name)), se, h('div', { class: 'pod-block' }, String(e.rank)));
    return { e, el, se };
  });
  $('podium').replaceChildren(...pods.map(p => p.el));
  const inPodium = new Set(podiumEntries);
  $('resultsRest').replaceChildren(...entries.filter(e => !inPodium.has(e)).map(e => h('li', { style: teamVars(e.team) }, h('span', null, e.rank + '. ', h('span', { class: 'rest-name' }, e.team.name)), h('b', null, String(e.score)))));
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
    $('resultsPanel').classList.remove('racing'); holdSnack(false);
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
// Points race (C3, Etappe 8; lines chosen by Tim, 16.12.2026, over bars): before the podium every team's line is drawn from left
// to right, answer by answer, the team name with its score rides at the tip. Calm on purpose, so the class can follow it: each
// new score is reached in a calm rise over up to one round (raceCurve), about 0.45 s per answer (7–14 s), the y axis starts at
// the first round's scale and grows a little ahead of the lines, the name tags glide when they make room for each other. A
// small gold star pops up where a team won a joker, a power-up's emblem where a team used one. A tap skips to the end.
let raceFrame = 0, raceTimer = null, raceSkip = null;
// Monotone cubic interpolation (Fritsch–Carlson) through the points (xs, ys): passes through every point and never swings
// above or below its neighbours, so a line never shows a score the team didn't have.
function monotone(xs, ys) {
  const n = xs.length - 1, w = xs.slice(1).map((x, k) => x - xs[k]), d = ys.slice(1).map((y, k) => (y - ys[k]) / w[k]);
  const m = ys.map((_, k) => k === 0 ? d[0] || 0 : k === n ? d[n - 1] : d[k - 1] * d[k] <= 0 ? 0 : (d[k - 1] + d[k]) / 2);
  for (let k = 0; k < n; k++) {
    if (!d[k]) { m[k] = m[k + 1] = 0; continue; }
    const a = m[k] / d[k], b = m[k + 1] / d[k], q = a * a + b * b;
    if (q > 9) { const t = 3 / Math.sqrt(q); m[k] = t * a * d[k]; m[k + 1] = t * b * d[k]; }
  }
  return x => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n]) return ys[n];
    let k = 0; while (xs[k + 1] < x) k++;
    const u = (x - xs[k]) / w[k], u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[k] + (u3 - 2 * u2 + u) * w[k] * m[k] + (-2 * u3 + 3 * u2) * ys[k + 1] + (u3 - u2) * w[k] * m[k + 1];
  };
}
// One team's line through the race: it reaches each new score exactly at the answer that brought it, but starts to climb up to
// one round earlier (or right after its previous change), so the class sees a calm rise instead of a jump.
function raceCurve(steps, t, ramp) {
  const xs = [0], ys = [steps[0][t]], n = steps.length - 1;
  for (let k = 1; k <= n; k++) if (steps[k][t] !== steps[k - 1][t]) {
    const from = Math.max(xs[xs.length - 1], k - ramp);
    if (from > xs[xs.length - 1]) { xs.push(from); ys.push(steps[k - 1][t]); }
    xs.push(k); ys.push(steps[k][t]);
  }
  if (xs[xs.length - 1] < n) { xs.push(n); ys.push(steps[n][t]); }
  return xs.length > 1 ? monotone(xs, ys) : () => ys[0];
}
function runRace(steps, then) {
  const panel = $('resultsPanel'), box = $('race'), n = steps.length - 1, dur = clamp(n * 450, 7000, 14000);
  const ids = game.teams.map(tm => tm.id);
  panel.classList.add('racing'); holdSnack(true);
  $('resultsKicker').textContent = tg('raceTitle');
  const W = 720, H = 330, L = 50, R = 160, T = 18, B = 16, NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, String(attrs[k])); return e; };
  const svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'rl-svg' });
  const grid = svgEl('g', { class: 'rl-grid' }), lines = svgEl('g', {}), stars = svgEl('g', {});
  svg.append(grid, lines, stars);
  const ramp = clamp(ids.length, 2, 4), curve = new Map(ids.map(t => [t, raceCurve(steps, t, ramp)]));
  const teams = new Map(game.teams.map(tm => {
    const line = svgEl('path', { class: 'rl-line', stroke: teamColor(tm) }), dot = svgEl('circle', { r: 7, class: 'rl-dot', fill: teamColor(tm) });
    const num = h('b', null, '0'), el = h('div', { class: 'rl-label', style: teamVars(tm) }, h('span', { class: 'crown' }, icon('crown')), h('span', { class: 'rl-name' }, tm.name), num);
    lines.append(line, dot);
    return [tm.id, { line, dot, num, el, ly: NaN }];
  }));
  // marks along the lines: a gold star where a team won a joker, the power-up's emblem where a team used one; several on the
  // same spot stack upwards
  /** @type {Map<string, number>} */ const stack = new Map();
  const marks = raceMarksIn(ruleState()).map(m => { const key = m.i + '|' + m.t, j = stack.get(key) || 0; stack.set(key, j + 1); return Object.assign({ j, el: /** @type {Element | null} */ (null) }, m); });
  const stage = h('div', { class: 'rl-stage' }, svg, ...[...teams.values()].map(o => o.el));
  // a tag's height plus a gap in chart units (narrow screens draw the chart smaller), asked again only when the window changes:
  // asking for every picture made the browser lay everything out anew each time
  let tagFor = '', tagUnits = 0;
  const tagH = () => { const k = innerWidth + 'x' + innerHeight; if (k !== tagFor) { tagFor = k; tagUnits = (teams.values().next().value.el.offsetHeight + 5) * H / (stage.clientHeight || H); } return tagUnits; };
  box.replaceChildren(stage, h('div', { class: 'race-skip' }, tg('raceSkip')));
  const lo = Math.min(0, ...steps.map(s => Math.min(...ids.map(t => s[t])))), top = Math.max(100, ...steps.map(s => Math.max(...ids.map(t => s[t]))));
  const gridStep = niceStep((top - lo) / 4);   // fixed for the whole race: the lines move, the numbers on the axis don't change
  const first = Math.max(100, ...steps.slice(0, ids.length + 1).map(s => Math.max(...ids.map(t => s[t]))));
  let yMax = first * 1.1, lead = null, t0 = performance.now() + 500, last = t0 - 500, finished = false;
  const X = x => L + (W - L - R) * x / n, Y = v => T + (H - T - B) * (1 - (v - lo) / (yMax - lo || 1));
  const frame = now => {
    const dt = Math.max(0, now - last); last = now;   // slow frames (busy device) catch up at once
    const x = clamp((now - t0) / dur, 0, 1) * n, ease = k => 1 - Math.exp(-dt / k);
    // the axis grows a little ahead of the lines (a line climbs up to `ramp` answers early, plus half an answer), smoothly and
    // never back down
    const ahead = Math.min(n, x + ramp + 0.5), target = Math.max(100, ...ids.map(t => Math.max(...steps.slice(0, Math.floor(ahead) + 1).map(s => s[t]))));
    yMax = Math.max(yMax, yMax + (target * 1.1 - yMax) * ease(500));
    grid.replaceChildren();
    for (let v = gridStep; v < yMax; v += gridStep) { const y = Y(v); grid.append(svgEl('line', { x1: L, x2: W - R + 10, y1: y, y2: y }), Object.assign(svgEl('text', { x: L - 8, y: y + 4, 'text-anchor': 'end' }), { textContent: String(v) })); }
    grid.append(svgEl('line', { x1: L, x2: W - R + 10, y1: Y(0), y2: Y(0), class: 'rl-zero' }));
    const cur = t => /** @type {(x: number) => number} */ (curve.get(t))(x);
    ids.forEach(t => {
      const f = /** @type {(x: number) => number} */ (curve.get(t)), o = teams.get(t);
      let d = 'M' + X(0) + ' ' + Y(f(0));
      for (let q = 0.25; q < x; q += 0.25) d += 'L' + X(q).toFixed(1) + ' ' + Y(f(q)).toFixed(1);
      d += 'L' + X(x).toFixed(1) + ' ' + Y(f(x)).toFixed(1);
      o.line.setAttribute('d', d); o.dot.setAttribute('cx', X(x).toFixed(1)); o.dot.setAttribute('cy', Y(f(x)).toFixed(1));
      o.num.textContent = String(Math.round(cur(t) / 10) * 10);
    });
    // name tags beside the tips: wanted heights pushed apart so they never cover each other, then glided there
    const order = ids.map(t => ({ t, y: Y(cur(t)) })).sort((a, b) => a.y - b.y), gap = Math.max(27, tagH());
    for (let k = 1; k < order.length; k++) if (order[k].y - order[k - 1].y < gap) order[k].y = order[k - 1].y + gap;
    const over = order.length ? order[order.length - 1].y - (H - 6) : 0; if (over > 0) order.forEach(o => { o.y -= over; });
    order.forEach((o, k) => {
      const tm = teams.get(o.t); tm.el.style.zIndex = String(order.length - k);   // a team that overtakes glides past in front
      tm.ly = isNaN(tm.ly) ? o.y : tm.ly + (o.y - tm.ly) * ease(120);
      tm.el.style.left = (X(x) + 14) / W * 100 + '%'; tm.el.style.top = tm.ly / H * 100 + '%';
    });
    // the crown goes with the numbers on the tags
    const sc = new Map(ids.map(t => [t, Math.round(cur(t) / 10)])), best = ids.slice().sort((a, b) => sc.get(b) - sc.get(a));
    const alone = best.length > 1 && sc.get(best[0]) > 0 && sc.get(best[1]) < sc.get(best[0]) ? best[0] : null;
    ids.forEach(t => teams.get(t).el.classList.toggle('lead', t === alone));
    if (alone && alone !== lead && lead) Sound.play('roll'); if (alone) lead = alone;
    marks.forEach(m => {
      if (!m.el && x >= m.i - 0.3) {
        if (m.kind === 'joker') { m.el = svgEl('g', { class: 'rl-star' }); m.el.innerHTML = '<path d="M0 -11 3.2 -3.6 11 -3.4 4.8 1.6 6.8 9.4 0 5 -6.8 9.4 -4.8 1.6 -11 -3.4 -3.2 -3.6Z"/>'; stars.append(m.el); }
        else { m.el = puEmblem(m.kind, 'rl-pu'); stage.append(m.el); }
        Sound.play('tick');
      }
      if (!m.el) return;
      const mx = X(m.i), my = Y(steps[m.i][m.t]) - m.j * 26;
      if (m.kind === 'joker') m.el.setAttribute('transform', 'translate(' + mx.toFixed(1) + ' ' + my.toFixed(1) + ')');
      else { const st = /** @type {HTMLElement} */ (m.el).style; st.left = mx / W * 100 + '%'; st.top = my / H * 100 + '%'; }
    });
    if (x >= n && !finished) {
      finished = true; panel.removeEventListener('click', raceSkip); raceSkip = null;
      raceTimer = Flow.after('podium', 1600, () => { cancelAnimationFrame(raceFrame); raceFrame = 0; box.classList.add('gone'); Flow.after('podium', 450, () => { box.replaceChildren(); box.classList.remove('gone'); then(); }); });
    }
    raceFrame = requestAnimationFrame(frame);
  };
  Sound.play('tease');
  raceFrame = requestAnimationFrame(frame);
  raceSkip = e => { if (e.target instanceof Element && e.target.closest('button')) return; t0 = -1e9; };
  panel.addEventListener('click', raceSkip);
}
function niceStep(v) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))), m = v / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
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
function hideResults() { holdSnack(false); cancelAnimationFrame(raceFrame); raceFrame = 0; Flow.cancel('podium'); Flow.clear(raceTimer); raceTimer = null; if (raceSkip) $('resultsPanel').removeEventListener('click', raceSkip); raceSkip = null; $('resultsPanel').classList.remove('racing'); $('race').replaceChildren(); $('resultsOverlay').classList.remove('visible'); $('resultsConfetti').replaceChildren(); }

