// ------------------------------------------------------ catch-up power-ups
// A team that falls clearly behind gets a power-up now and then. After every (questions / 5)th played question (at least 3),
// while at least 2 × teams questions are still open, the teams are checked from the last one upwards: the first team without a
// power-up that trails the leader by at least one average question gets one, a strong one from 2.5 questions behind.
// One per check, at most one per team (held or switched on). One switch for all quizzes, on by default.
// Game state: pu {teamId: kind} (held), puDone (checks done), turbo [teamIds] and extra teamId (switched on, not used yet),
// seen [itemIds] (swapped away, open and known), swap {from, to, base, team} (the swapped-in question, until it is played).
// Each kind has its own colours (CSS class pk-<kind>), emblem, animation and sound.
const PU = {
  swap: { strong: false, all: true, name: 'puSwap', short: 'puSwapShort', desc: 'puSwapDesc', when: 'puWhenCard' },
  second: { strong: false, all: false, name: 'puSecond', short: 'puSecondShort', desc: 'puSecondDesc', when: 'puWhenCard' },
  turbo: { strong: true, all: true, name: 'puTurbo', short: 'puTurbo', desc: 'puTurboDesc', when: 'puWhenBoard' },
  extra: { strong: true, all: false, name: 'puExtra', short: 'puExtraShort', desc: 'puExtraDesc', when: 'puWhenBoard' }
};
// Filled emblem glyphs (24 grid, white on the coloured coin). Parts with a class are animated.
const PU_GLYPH = {
  swap: '<path class="g-a1" d="M3.5 6.9h10V4.2l6 4-6 4V9.5h-10z"/><path class="g-a2" d="M20.5 14.5h-10v-2.7l-6 4 6 4v-2.7h10z"/>',
  second: '<path fill-rule="evenodd" d="M12 20.6c-.5 0-8.6-5-8.6-11 0-3 2.2-5.1 4.9-5.1 1.6 0 3 .8 3.7 2.1.7-1.3 2.1-2.1 3.7-2.1 2.7 0 4.9 2.1 4.9 5.1 0 6-8.1 11-8.6 11zM11 8.4h2v2.3h2.3v2H13V15h-2v-2.3H8.7v-2H11z"/>',
  turbo: '<g transform="rotate(45 12 12)"><path fill-rule="evenodd" d="M12 2.2c3.3 2.4 4.5 6.4 4 12.8H8C7.5 8.6 8.7 4.6 12 2.2zM12 7.2a2 2 0 1 0 0 4 2 2 0 1 0 0-4z"/><path d="M8.2 11.2 4.8 14.8v3.8l3.5-2.5zM15.8 11.2l3.4 3.6v3.8l-3.5-2.5z"/><path class="g-flame" d="M9.5 16.3h5l-1.2 5.9-1.3-1.9-1.3 1.9z"/></g>',
  extra: '<g class="g-spin"><path class="g-ring" d="M5.5 12A6.5 6.5 0 1 0 7.82 7.02"/><path d="M5.9 8.6 10 8.3 6.9 4.5z"/></g><path d="M10.2 9.2v5.6l4.8-2.8z"/>'
};
function puEmblem(kind, cls) {
  const s = h('span', { class: 'pu-emb pk-' + kind + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
  s.innerHTML = '<svg viewBox="0 0 24 24">' + PU_GLYPH[kind] + '</svg>';
  return s;
}
const PU_KINDS = Object.keys(PU), TURBO_FACTOR = 2;
const PU_LIGHT = 1, PU_STRONG = 2.5; // deficit to the leader, in average question values
function clearPowerUps(g) { g.pu = {}; g.puDone = 0; g.turbo = []; g.extra = null; g.seen = []; g.swap = null; }
// Saved games without power-ups (older versions) simply start without any.
function readPowerUps(raw, g) {
  clearPowerUps(g);
  if (!raw) return;
  if (raw.pu && typeof raw.pu === 'object') for (const k of Object.keys(raw.pu)) if (PU[raw.pu[k]]) g.pu[k] = raw.pu[k];
  if (Number.isSafeInteger(raw.puDone) && raw.puDone > 0) g.puDone = raw.puDone;
  if (Array.isArray(raw.turbo)) g.turbo = raw.turbo.filter(x => typeof x === 'string');
  if (typeof raw.extra === 'string') g.extra = raw.extra;
  if (Array.isArray(raw.seen)) g.seen = raw.seen.filter(x => typeof x === 'string');
  const sw = raw.swap;
  if (sw && typeof sw.from === 'string' && typeof sw.to === 'string' && Number.isSafeInteger(sw.base) && sw.base > 0) g.swap = { from: sw.from, to: sw.to, base: sw.base, team: typeof sw.team === 'string' ? sw.team : null };
  cleanPowerUps(g);
}
// Power-ups of teams that no longer exist are dropped.
function cleanPowerUps(g) {
  const ids = new Set(g.teams.map(tm => tm.id));
  for (const k of Object.keys(g.pu)) if (!ids.has(k)) delete g.pu[k];
  g.turbo = g.turbo.filter((x, i, a) => ids.has(x) && a.indexOf(x) === i);
  if (g.extra && !ids.has(g.extra)) g.extra = null;
}
function puName(kind) { return tg(PU[kind].name); }
// Messages about power-ups: the usual banner, with the power-up's emblem.
function puBanner(tm, text, kind, ms) { banner(tm, text, 'refresh', ms); const ic = $('leadBanner').querySelector('.lb-icon'); if (ic) ic.replaceWith(puEmblem(kind, 'lb')); }
// Big moment like the joker reveal: when a team gets a power-up and when it uses one. Tap (or wait) to go on.
let puRevealNext = null, puRevealTimer = null;
function showPuReveal(kind, kicker, sub, next, ms) {
  const ov = $('puReveal');
  ov.className = 'pu-reveal pk-' + kind;
  $('puRevealKicker').textContent = kicker; $('puRevealTitle').textContent = puName(kind); $('puRevealSub').textContent = sub;
  $('puRevealEmb').replaceChildren(puEmblem(kind, 'huge'));
  puRevealFx(kind);
  puRevealNext = next || null;
  void ov.offsetWidth; ov.classList.add('visible');
  Sound.play('pu_' + kind);
  clearTimeout(puRevealTimer); puRevealTimer = setTimeout(finishPuReveal, reducedMotion() ? 1300 : (ms || 2400));
}
function finishPuReveal() {
  clearTimeout(puRevealTimer); const ov = $('puReveal'); if (!ov.classList.contains('visible')) return;
  ov.classList.remove('visible'); $('puRevealFx').replaceChildren();
  const n = puRevealNext; puRevealNext = null; if (n) n();
}
// Particles that fit the kind: speed streaks (turbo), rings (extra turn), rising hearts (second chance), two cards changing places (swap).
function puRevealFx(kind) {
  const box = $('puRevealFx'); box.replaceChildren();
  if (reducedMotion()) return;
  const rnd = (a, b) => a + Math.random() * (b - a), add = (cls, vars, html) => { const e = h('span', { class: cls }); Object.keys(vars).forEach(k => e.style.setProperty(k, vars[k])); if (html) e.innerHTML = html; box.append(e); };
  if (kind === 'turbo') for (let i = 0; i < 16; i++) add('fx-streak', { '--y': rnd(4, 96) + '%', '--d': rnd(0, 0.6).toFixed(2) + 's', '--w': rnd(18, 42) + '%' });
  else if (kind === 'extra') for (let i = 0; i < 3; i++) add('fx-ring', { '--d': (i * 0.45) + 's' });
  else if (kind === 'second') for (let i = 0; i < 14; i++) add('fx-heart', { '--x': rnd(6, 94) + '%', '--d': rnd(0, 1.2).toFixed(2) + 's', '--s': rnd(0.6, 1.3).toFixed(2), '--r': rnd(-25, 25) + 'deg' }, '<svg viewBox="0 0 24 24">' + PU_GLYPH.second + '</svg>');
  else if (kind === 'swap') { add('fx-card a', {}, '?'); add('fx-card b', {}, '?'); }
}
function puInterval(total) { return Math.max(3, Math.round(total / 5)); }
// The power-up a team has: held (ready to use) or already switched on (turbo, extra turn).
function puOf(tm) {
  if (!settings.powerUps || !tm) return null;
  if (game.pu[tm.id]) return { kind: game.pu[tm.id], armed: false };
  if (game.turbo.includes(tm.id)) return { kind: 'turbo', armed: true };
  if (game.extra === tm.id) return { kind: 'extra', armed: true };
  return null;
}
// Teams whose points for this question are doubled by a turbo. A turbo never doubles a joker: it stays for later.
function turboTeams(id) {
  const e = game.played[id];
  if (e) return e.tb || [];
  if (!settings.powerUps || isJoker(id)) return [];
  return settings.allAnswer ? game.turbo.slice() : game.turbo.filter(x => x === game.turn);
}
function valueFor(id, tid) { return valueOf(id) * (turboTeams(id).includes(tid) ? TURBO_FACTOR : 1); }

// The check after an answer. Returns { tm, kind } when a team gets a power-up (already stored in the game).
function puCheck() {
  if (!settings.powerUps || game.teams.length < 2) return null;
  const total = itemIndex.size, played = playedCount(), due = Math.floor(played / puInterval(total));
  if (due <= game.puDone) return null;
  game.puDone = due;
  if (total - played < 2 * game.teams.length) return null;
  const avg = quiz.points.reduce((s, p) => s + p, 0) / quiz.points.length;
  const ranked = shuffle(game.teams.map(tm => ({ tm, s: teamScore(tm) }))).sort((a, b) => a.s - b.s);
  const lead = ranked[ranked.length - 1].s;
  for (const x of ranked) {
    const behind = (lead - x.s) / avg;
    if (behind < PU_LIGHT) return null;
    if (puOf(x.tm)) continue;
    const strong = behind >= PU_STRONG;
    const pool = PU_KINDS.filter(k => PU[k].strong === strong && (!settings.allAnswer || PU[k].all));
    const kind = pool[Math.floor(Math.random() * pool.length)];
    game.pu[x.tm.id] = kind;
    return { tm: x.tm, kind };
  }
  return null;
}

// Open questions the swap may draw: same point row first, then the nearest cheaper row, then the nearest dearer one.
// Questions already seen (swapped away before) and empty fields only when nothing else is left. Never a joker (no double bonus).
function swapCandidates(from) {
  const pos = itemIndex.get(from); if (!pos) return [];
  const open = []; itemIndex.forEach((p, id) => { if (id !== from && !game.played[id] && !isJoker(id)) open.push({ id, r: p.r, item: p.item }); });
  const rows = [pos.r]; for (let r = pos.r - 1; r >= 0; r--) rows.push(r); for (let r = pos.r + 1; r < quiz.points.length; r++) rows.push(r);
  const tiers = [x => !game.seen.includes(x.id) && (x.item.q.trim() || x.item.img), x => x.item.q.trim() || x.item.img, () => true];
  for (const ok of tiers) for (const r of rows) { const c = open.filter(x => x.r === r && ok(x)); if (c.length) return c.map(x => x.id); }
  return [];
}
function questionOpen() { return !!activeItem && $('quizOverlay').classList.contains('active'); }
// Can this team use its power-up right now? { ok } or { ok: false, why }.
function puUsable(tm, kind) {
  const onTurn = game.turn === tm.id, busy = rolling || !game.started || $('resultsOverlay').classList.contains('visible');
  if ((kind === 'second' || kind === 'extra') && settings.allAnswer) return { ok: false, why: tg('puWhyMode') };
  if (kind === 'turbo' || kind === 'extra') {
    const ok = !busy && !activeItem && (onTurn || (kind === 'turbo' && settings.allAnswer));
    return ok ? { ok } : { ok: false, why: kind === 'turbo' && settings.allAnswer ? tg('puWhyBoard') : tg('puWhyTurn', { name: tm.name }) };
  }
  // Swap and second chance: on the question card, while the question shows and before the solution was seen.
  const q = questionOpen() && !game.played[activeItem] && !(qTiming && qTiming.id === activeItem && qTiming.flip) && !$('qcard').classList.contains('flipped');
  if (!q || !onTurn || busy) return { ok: false, why: tg('puWhyQuestion', { name: tm.name }) };
  const it = itemIndex.get(activeItem).item;
  if (kind === 'second' && (it.type === 'tf' || (it.type === 'mc' && mcOptions(it).length < 3))) return { ok: false, why: tg('puWhyTf') };
  if (kind === 'swap') {
    if (isJoker(activeItem)) return { ok: false, why: tg('puWhyJoker') };
    if (!swapCandidates(activeItem).length) return { ok: false, why: tg('puWhyNone') };
  }
  return { ok: true };
}

// Tapping a badge (team card or question card): what it does, and "Use now" when the moment fits.
async function openPowerUp(tm) {
  const p = puOf(tm); if (!p) return;
  const u = p.armed ? { ok: false, why: tg('puArmed') } : puUsable(tm, p.kind);
  // Short and big: readable on the projector from the back of the room.
  const body = h('div', { class: 'pu-modal pk-' + p.kind },
    puEmblem(p.kind, 'big idle'),
    h('div', { class: 'pu-modal-team', style: teamVars(tm) }, tm.name),
    h('h3', null, puName(p.kind)),
    h('p', { class: 'pu-modal-desc' }, tg(PU[p.kind].desc)),
    h('p', { class: 'pu-modal-when' + (u.ok ? '' : ' why') }, u.ok ? tg(PU[p.kind].when) : u.why));
  const actions = u.ok ? [{ label: tg('puLater'), value: null }, { label: tg('puUseNow'), kind: 'primary', value: 'use' }]
    : p.armed ? [{ label: tg('puTakeBack'), value: 'back' }, { label: tg('close'), kind: 'primary', value: null }]
    : [{ label: tg('close'), kind: 'primary', value: null }];
  const v = await modal({ body, actions, dismiss: null, cls: 'pu-box' });
  if (v === 'use') usePowerUp(tm, p.kind);
  else if (v === 'back') takeBackPowerUp(tm);
}
// Switched on by mistake: turbo and extra turn go back to the team as long as they have not worked yet.
function takeBackPowerUp(tm) {
  const p = puOf(tm); if (!p || !p.armed || game.pu[tm.id]) return;
  if (p.kind === 'turbo') game.turbo = game.turbo.filter(x => x !== tm.id); else game.extra = null;
  game.pu[tm.id] = p.kind; markGame(); flush(); renderTeams(); Sound.play('undo');
}
let secondUsed = null;
function usePowerUp(tm, kind) {
  if (game.pu[tm.id] !== kind || !puUsable(tm, kind).ok) return;
  delete game.pu[tm.id];
  if (kind === 'swap') { doSwap(tm); return; }
  let next = null;
  if (kind === 'turbo') game.turbo.push(tm.id);
  else if (kind === 'extra') game.extra = tm.id;
  else if (kind === 'second') {
    // The countdown starts again once the animation is over.
    secondUsed = { id: activeItem, team: tm.id }; stopTimer();
    next = () => { if (secondUsed && activeItem === secondUsed.id && questionOpen() && !$('qcard').classList.contains('flipped')) startTimer(); };
  }
  markGame(); flush(); renderTeams(); renderPuCard();
  showPuReveal(kind, tm.name, tg(PU[kind].desc), next, 2300);
}
// The first question stays open (everybody should get to it) and is marked as seen; the new one counts the first one's value.
function doSwap(tm) {
  const from = activeItem, cands = swapCandidates(from); if (!cands.length) return;
  const to = cands[Math.floor(Math.random() * cands.length)], base = baseValue(from);
  if (!game.seen.includes(from)) game.seen.push(from);
  game.swap = { from, to, base, team: tm.id };
  markGame(); flush();
  closeQuestion(); renderBoard(); renderTeams();
  const tile = $('board').querySelector('.tile[data-id="' + to + '"]');
  showPuReveal('swap', tm.name, tg('puSwapOn', { n: base }), () => openQuestion(to, tile), 2300);
}
// Fields of a power-up recorded with the answer (called before the turn moves on).
function puRecord(id, e) {
  const tb = turboTeams(id);
  if (tb.length) { e.tb = tb; game.turbo = game.turbo.filter(x => !tb.includes(x)); }
  if (game.swap && game.swap.to === id) { e.base = game.swap.base; e.sw = game.swap.from; }
  game.swap = null; // a swap ends with the next answer, whichever question it was
  game.seen = game.seen.filter(x => x !== id);
  if (secondUsed && secondUsed.id === id) e.sc = secondUsed.team;
  secondUsed = null;
}
// Extra turn: the team that switched it on stays on turn once.
function puKeepsTurn(e) {
  if (!settings.powerUps || !game.extra || game.extra !== game.turn) return false;
  game.extra = null; e.xt = true; return true;
}
function puSnapshot() { return { pu: clone(game.pu), puDone: game.puDone, turbo: game.turbo.slice(), extra: game.extra, seen: game.seen.slice(), swap: game.swap ? clone(game.swap) : null, second: secondUsed }; }
function puRestore(s) { game.pu = s.pu; game.puDone = s.puDone; game.turbo = s.turbo; game.extra = s.extra; game.seen = s.seen; game.swap = s.swap; secondUsed = s.second; }

// Badge on the team card: a pill on the top edge (icon only when the cards are narrow).
let puHiddenFor = null; // a power-up that was just given shows only together with its announcement
function renderPuBadge(card, tm) {
  let b = card.querySelector('.pu-badge');
  const p = tm.id === puHiddenFor ? null : puOf(tm);
  if (!p) { if (b) b.remove(); return; }
  if (!b) {
    b = h('span', { class: 'pu-badge', role: 'button', tabindex: '0' });
    const open = e => { e.stopPropagation(); e.preventDefault(); const x = game.teams.find(z => z.id === card.dataset.team); if (x) openPowerUp(x); };
    b.addEventListener('click', open);
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') open(e); });
    card.append(b);
  }
  // The label is in the game language: a language switch mid-game must redraw it.
  const key = gameLang() + ':' + p.kind + (p.armed ? ':on' : '');
  if (b.dataset.key !== key) {
    b.dataset.key = key;
    b.className = 'pu-badge pk-' + p.kind + (p.armed ? ' armed' : '');
    b.replaceChildren(puEmblem(p.kind), h('span', { class: 'pu-label' }, tg(PU[p.kind].short) + (p.armed ? ' · ' + tg('puArmedShort') : '')));
  }
  b.setAttribute('aria-label', tm.name + ': ' + puName(p.kind) + (p.armed ? ' (' + tg('puArmedShort') + ')' : ''));
}
// A new power-up: the big reveal first, then the badge lands on the team card.
function announcePowerUp(gift) {
  if (!game.teams.includes(gift.tm) || puHiddenFor !== gift.tm.id) return;
  showPuReveal(gift.kind, tg('puGotKicker', { name: gift.tm.name }), tg(PU[gift.kind].desc), () => {
    if (puHiddenFor !== gift.tm.id) return;
    puHiddenFor = null; renderTeams();
    const b = $('scorebar').querySelector('[data-team="' + gift.tm.id + '"] .pu-badge');
    if (b && b.animate && !reducedMotion()) b.animate([{ transform: 'scale(0) rotate(-20deg)', opacity: 0 }, { transform: 'scale(1.35) rotate(6deg)', opacity: 1, offset: 0.6 }, { transform: 'scale(1) rotate(0)', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2,1.3,.4,1)' });
  }, 3000);
}
// Question card: turbo notice in the header, swap / second chance as a button next to "Show answer".
function renderPuCard() {
  const note = $('puNotice'), act = $('puAction');
  note.classList.add('hidden'); act.replaceChildren();
  if (!activeItem) return;
  const id = activeItem, e = game.played[id], tb = turboTeams(id);
  const names = ids => ids.map(x => game.teams.find(tm => tm.id === x)).filter(Boolean).map(tm => tm.name).join(', ');
  if (tb.length) { note.replaceChildren(puEmblem('turbo'), h('span', null, puName('turbo') + ' · ' + names(tb))); note.classList.remove('hidden'); }
  else if (!e && settings.powerUps && isJoker(id)) {
    const kept = settings.allAnswer ? game.turbo : game.turbo.filter(x => x === game.turn);
    if (kept.length) { note.replaceChildren(puEmblem('turbo'), h('span', null, tg('puTurboKept'))); note.classList.remove('hidden'); }
  }
  const tm = game.teams.find(x => x.id === game.turn), p = puOf(tm);
  if (!e && p && !p.armed && (p.kind === 'swap' || p.kind === 'second') && puUsable(tm, p.kind).ok)
    act.append(h('button', { class: 'qpu-act pk-' + p.kind, onclick: () => openPowerUp(tm) }, puEmblem(p.kind), h('span', null, puName(p.kind)), h('small', null, tm.name)));
}
// Menu switch (all quizzes). Held power-ups only hide while it is off and come back when it is switched on again.
function setPowerUps(on) {
  settings.powerUps = !!on; markMeta();
  // Switched on in a running game: the next check comes at the next step, not at once for all the questions already played.
  if (on) game.puDone = Math.max(game.puDone, Math.floor(playedCount() / puInterval(itemIndex.size)));
  markGame(); flush(); renderTeams(); drawer.refresh();
  toast(on ? t('puOnToast') : t('puOffToast'));
}
