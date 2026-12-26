// ------------------------------------------------------ catch-up power-ups: on screen
// The rules (when a team gets one, what it does to the points) are in 04c-rules-powerups.js, the big moment in
// 08c-pu-reveal.js. Here: emblem, badge on the team card, the window behind it and the buttons on the question card.
// Each kind has its own colours (CSS class pk-<kind>), emblem, animation and sound.
// Filled emblem glyphs (24 grid, white on the coloured coin), split into the parts that move on their own in the big moment.
// The Endspurt flag (frame and checker squares as one even-odd path) with every edge bent by a travelling wave that grows away
// from the pole. flagWave() makes it flutter (Tim, 16.12.2026: "nicht steif rechteckig, sondern ein wenig wehen"): a SMIL morph
// between the phases, so it also runs inside the pictures that are set as HTML (the big scene and the flight).
function flagPath(phase, amp) {
  const x0 = 6.2, w = 13.8, dy = x => amp * ((x - x0) / w) * Math.sin(2 * Math.PI * (x - x0) / 11 - phase);
  const n = v => v.toFixed(2);
  const rect = (a, b, y0, y1) => {
    const k = Math.max(2, Math.round((b - a) / 0.5)), top = [], bot = [];
    for (let i = 0; i <= k; i++) { const x = a + (b - a) * i / k; top.push(n(x) + ' ' + n(y0 + dy(x))); bot.unshift(n(x) + ' ' + n(y1 + dy(x))); }
    return 'M' + top.join('L') + 'L' + bot.join('L') + 'Z';
  };
  return rect(6.2, 20, 3.5, 13.5) + rect(7.1, 19.1, 4.4, 12.6) + rect(7.1, 11.1, 4.4, 8.5) + rect(15.1, 19.1, 4.4, 8.5) + rect(11.1, 15.1, 8.5, 12.6);
}
const FLAG_WAVE = '<animate attributeName="d" dur="1.2s" repeatCount="indefinite" values="' +
  Array.from({ length: 13 }, (_, i) => flagPath(2 * Math.PI * i / 12, 1.3)).join(';') + '"/>';
/** Lets the Endspurt flag inside el flutter. @param {Element} el */
function flagWave(el) { el.querySelectorAll('.g-flag path').forEach(p => p.insertAdjacentHTML('beforeend', FLAG_WAVE)); }
const PU_PARTS = {
  swap: ['<path d="M3.5 6.9h10V4.2l6 4-6 4V9.5h-10z"/>', '<path d="M20.5 14.5h-10v-2.7l-6 4 6 4v-2.7h10z"/>'],
  second: ['<path fill-rule="evenodd" d="M12 20.6c-.5 0-8.6-5-8.6-11 0-3 2.2-5.1 4.9-5.1 1.6 0 3 .8 3.7 2.1.7-1.3 2.1-2.1 3.7-2.1 2.7 0 4.9 2.1 4.9 5.1 0 6-8.1 11-8.6 11zM11 8.4h2v2.3h2.3v2H13V15h-2v-2.3H8.7v-2H11z"/>'],
  turbo: ['<g transform="rotate(45 12 12)"><path fill-rule="evenodd" d="M12 2.2c3.3 2.4 4.5 6.4 4 12.8H8C7.5 8.6 8.7 4.6 12 2.2zM12 7.2a2 2 0 1 0 0 4 2 2 0 1 0 0-4z"/><path d="M8.2 11.2 4.8 14.8v3.8l3.5-2.5zM15.8 11.2l3.4 3.6v3.8l-3.5-2.5z"/></g>'],
  extra: ['<g><path class="g-ring" pathLength="1" d="M5.5 12A6.5 6.5 0 1 0 7.82 7.02"/><path class="g-head" d="M5.9 8.6 10 8.3 6.9 4.5z"/></g>', '<path d="M10.2 9.2v5.6l4.8-2.8z"/>'],
  // joker radar: a radar scope (rings, crosshair), its beam with a fading trail, the joker found as a blip off-centre
  radar: ['<g class="g-scope"><circle cx="12" cy="12" r="9.6" fill-opacity=".1"/><path fill-rule="evenodd" d="M12 1.6a10.4 10.4 0 1 0 0 20.8a10.4 10.4 0 1 0 0-20.8zM12 2.4a9.6 9.6 0 1 1 0 19.2a9.6 9.6 0 1 1 0-19.2z"/><g fill="none" stroke="#fff" stroke-opacity=".5"><circle cx="12" cy="12" r="6.4" stroke-width=".7"/><circle cx="12" cy="12" r="3.2" stroke-width=".6"/><path d="M12 2.4v19.2M2.4 12h19.2" stroke-width=".5"/></g></g>', '<g class="g-sweep" transform="rotate(40 12 12)"><path d="M12 12L2.73 9.52A9.6 9.6 0 0 1 5.83 4.65Z" fill-opacity=".12"/><path d="M12 12L5.83 4.65A9.6 9.6 0 0 1 9.52 2.73Z" fill-opacity=".25"/><path d="M12 12L9.52 2.73A9.6 9.6 0 0 1 12.00 2.40Z" fill-opacity=".45"/><path d="M11.6 12V2.4h.8V12z"/></g>', '<g><path d="M7.32 12.50L7.88 13.93L9.41 14.02L8.22 14.99L8.61 16.48L7.32 15.65L6.03 16.48L6.42 14.99L5.23 14.02L6.76 13.93Z"/></g>'],
  // Endspurt (not a power-up, the same kind of big moment): pole and chequered flag
  finale: ['<rect x="4" y="2.5" width="2.2" height="19" rx="1.1"/>', '<g class="g-flag"><path fill-rule="evenodd" d="' + flagPath(0, 0) + '"/></g>']
};
const PU_GLYPH = {};
Object.keys(PU_PARTS).forEach(k => { PU_GLYPH[k] = PU_PARTS[k].join(''); });
const PU_FLAME = '<path d="M9.5 16.3h5l-1.2 5.9-1.3-1.9-1.3 1.9z"/>';
PU_GLYPH.turbo = PU_GLYPH.turbo.replace('</g>', PU_FLAME + '</g>');
// The radar's emblem (badge, button, flight): the scope drawn bolder, so it reads small, and no beam (Tim, 16.12.2026: the
// beam stuck out at the top right like a stray line); the beam only sweeps in the big scene.
PU_GLYPH.radar = '<circle cx="12" cy="12" r="9.4" fill-opacity=".18"/><path fill-rule="evenodd" d="M12 1.2a10.8 10.8 0 1 0 0 21.6a10.8 10.8 0 1 0 0-21.6zM12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z"/>' +
  '<g fill="none" stroke="#fff" stroke-linecap="round"><circle cx="12" cy="12" r="3.6" stroke-width="1.4"/><path d="M12 4.6v14.8M4.6 12h14.8" stroke-width="1.2" stroke-opacity=".75"/></g>' + PU_PARTS.radar[2];
// The rocket in the big scene, in flight and in the badge window: the flickering flame is a picture of its own. Inside the
// rocket's drawing every flicker painted the whole rocket with its glow anew (docs/design.md, "Flüssig und sparsam"). The rocket
// lies there twice: with its glow behind the flame, plain in front of it, so the flame's glow does not tint it; the ember under the flame is the glow that shines through it.
const PU_ROCKET = (body => '<svg class="rk-body glow" viewBox="0 0 24 24">' + body + '</svg><span class="rk-tail"><svg class="rk-ember" viewBox="0 0 24 24">' + PU_FLAME + '</svg><svg class="rk-flame" viewBox="0 0 24 24">' + PU_FLAME + '</svg></span>' +
  '<svg class="rk-body" viewBox="0 0 24 24">' + body + '</svg>')(PU_PARTS.turbo[0]);
// The emblem in the badge window: every moving part is a picture of its own, for the same reason.
/** @type {Partial<Record<PuKind, string[]>>} */ const PU_IDLE = { swap: PU_PARTS.swap, extra: PU_PARTS.extra, radar: [PU_GLYPH.radar.replace(PU_PARTS.radar[2], ''), PU_PARTS.radar[2]] };
/** @param {PuKind} kind */
function puIdleEmblem(kind) {
  const s = puEmblem(kind, 'big idle');
  if (kind === 'turbo') s.innerHTML = '<span class="pu-lay">' + PU_ROCKET + '</span>';
  else if (PU_IDLE[kind]) s.innerHTML = PU_IDLE[kind].map((g, i) => '<svg class="pu-lay l' + (i + 1) + '" viewBox="0 0 24 24">' + g + '</svg>').join('');
  return s;
}
function puEmblem(kind, cls) {
  const s = h('span', { class: 'pu-emb pk-' + kind + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
  s.innerHTML = '<svg viewBox="0 0 24 24">' + PU_GLYPH[kind] + '</svg>';
  return s;
}
function puName(kind) { return tg(PU[kind].name); }
// Messages about power-ups: the usual banner, with the power-up's emblem.
function puBanner(tm, text, kind, ms) { banner(tm, text, 'refresh', ms); const ic = $('leadBanner').querySelector('.lb-icon'); if (ic) ic.replaceWith(puEmblem(kind, 'lb')); }
function questionOpen() { return !!activeItem && layerOpen('question'); }
// Can this team use its power-up right now? { ok } or { ok: false, why } (the reason as text). The rule is puUsableAt; here
// only what the screen shows: busy (drawing who starts, before the start, award ceremony), the open question as long as its
// answer was not seen.
function puUsable(tm, kind) {
  const busy = rolling || !game.started || layerOpen('results');
  const question = questionOpen() && !(qTiming && qTiming.id === activeItem && qTiming.flip) && !$('qcard').classList.contains('flipped') ? activeItem : null;
  const u = puUsableAt(ruleState(), tm, kind, { busy, board: !activeItem, question });
  return u.ok ? u : { ok: false, why: tg(u.why, { name: tm.name }) };
}

// Tapping a badge (team card or question card): what it does, and "Use now" when the moment fits.
async function openPowerUp(tm) {
  const p = puOf(tm); if (!p) return;
  const u = p.armed ? { ok: false, why: tg('puArmed') } : puUsable(tm, p.kind);
  // Short and big: readable on the projector from the back of the room. A line below only if it does not work now (one reason)
  // or if a joker would be given up (Tim, 26.12.2026: when it works, the button says enough).
  const note = !u.ok ? u.why : p.kind === 'swap' && isJoker(activeItem) ? tg('puSwapJoker', { n: baseValue(activeItem) }) : '';
  const body = h('div', { class: 'pu-modal pk-' + p.kind },
    puIdleEmblem(p.kind),
    h('div', { class: 'pu-modal-team', style: teamVars(tm) }, tm.name),
    h('h3', null, puName(p.kind)),
    h('p', { class: 'pu-modal-desc' }, tg(puDescKey(p.kind))),
    note ? h('p', { class: 'pu-modal-when' + (u.ok ? '' : ' why') }, note) : null);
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
function usePowerUp(tm, kind) {
  if (game.pu[tm.id] !== kind || !puUsable(tm, kind).ok) return;
  delete game.pu[tm.id];
  if (kind === 'swap') { doSwap(tm); return; }
  if (kind === 'radar') { doRadar(tm); return; }
  let next = null;
  if (kind === 'turbo') game.turbo.push(tm.id);
  else if (kind === 'extra') game.extra = tm.id;
  else if (kind === 'second') {
    // The countdown starts again once the animation is over.
    game.second = { id: activeItem, team: tm.id }; retryAt(ruleState(), activeItem); stopTimer();
    next = () => { if (game.second && activeItem === game.second.id && questionOpen() && !$('qcard').classList.contains('flipped')) startTimer(); };
  }
  markGame(); flush(); renderTeams(); renderCardState();
  // Turbo and extra turn fly to the team's badge (now "active"); the second chance dissolves over the question.
  const badge = () => { const x = $('scorebar').querySelector('[data-team="' + tm.id + '"] .pu-badge'); return x && x.querySelector('.pu-emb'); };
  showPuReveal(kind, tm.name, puShowText(kind), { read: 2400, fly: kind === 'second' ? null : badge, arrive: on => { if (on) puBounce(badge()); }, next });
}
function puBounce(el) { if (el && el.animate) el.animate([{ transform: 'scale(.5)' }, { transform: 'scale(1.35)', offset: 0.55 }, { transform: 'none' }], { duration: 550, easing: 'ease-out' }); }
// The first question stays open (everybody should get to it) and is marked as seen; the new one counts the first one's value.
function doSwap(tm) {
  const from = activeItem, cands = swapCandidates(from); if (!cands.length) return;
  const to = cands[Math.floor(Math.random() * cands.length)], base = swapIn(ruleState(), tm, from, to);
  markGame(); flush();
  closeQuestion(); renderBoard(); renderTeams();
  const tile = $('board').querySelector('.tile[data-id="' + to + '"]');
  // the coin flies to the new question, which then opens from there
  showPuReveal('swap', tm.name, tg('puSwapOn', { n: base }), { read: 2400, fly: () => tile, next: () => openQuestion(to, tile) });
}
// Joker radar: the beam finds one of the hidden jokers, the symbol flies to that field, which shows the joker from then on
// (gold with a star). The team then picks freely (Tim, 16.12.2026: the category may not suit them).
// (it opens from there, with the usual joker moment).
function doRadar(tm) {
  const id = radarFind(ruleState(), tm); if (!id) return;
  markGame(); flush(); renderTeams();
  const tile = $('board').querySelector('.tile[data-id="' + id + '"]');
  showPuReveal('radar', tm.name, tg('puRadarOn'), { read: 2400, fly: () => tile,
    arrive: () => { renderBoard(); const t = $('board').querySelector('.tile[data-id="' + id + '"]'); if (t) { t.classList.add('found-in'); Flow.after('pu', 1300, () => t.classList.remove('found-in')); } Sound.play('soft'); } });
}
// Endspurt: the same kind of big moment as a power-up (flag in indigo), then the open fields show their doubled values.
function showFinale(n, next) {
  showPuReveal('finale', tg('finaleKicker', { n }), tg('finaleSub'), { title: tg('finaleTitle'), read: 2600,
    arrive: () => { renderBoard(); $('board').querySelectorAll('.tile:not(.used)').forEach((x, i) => { if (x.animate) x.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)', offset: 0.4 }, { transform: 'none' }], { duration: 650, delay: i * 40, easing: 'ease-out' }); }); },
    next });
}
// Badge on the team card: the power-up's own symbol as the button, without text, a soft wave in its outline (Tim, 17.12.2026);
// the name is in the window behind it. The wave is a second copy of the symbol behind it (after it in the DOM, so
// querySelector('.pu-emb') still finds the symbol itself).
let puHidden = [], puGradN = 0; // teams whose power-up was just given: it shows only together with its announcement
function renderPuBadge(card, tm) {
  let b = card.querySelector('.pu-badge');
  const p = puHidden.includes(tm.id) ? null : puOf(tm);
  if (!p) { if (b) b.remove(); return; }
  if (!b) {
    b = h('span', { class: 'pu-badge', role: 'button', tabindex: '0' });
    const open = e => { e.stopPropagation(); e.preventDefault(); const x = game.teams.find(z => z.id === card.dataset.team); if (x) openPowerUp(x); };
    b.addEventListener('click', open);
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') open(e); });
    /** @type {HTMLElement} */ (card.querySelector('.team-status')).append(b);
  }
  const key = p.kind + (p.armed ? ':on' : '');
  if (b.dataset.key !== key) {
    b.dataset.key = key;
    b.className = 'pu-badge pk-' + p.kind + (p.armed ? ' armed' : '');
    // filled with a gradient in its colours (Tim: "minimal kräftiger"), one id per badge
    // and one white outline around the whole symbol (a white copy underneath), so that parts touching each other (the
    // circle arrow and its head) do not get outlines of their own (Tim, 17.12.2026: it looked like two triangles)
    const main = puEmblem(p.kind), id = 'pug' + (++puGradN);
    /** @type {SVGElement} */ (main.querySelector('svg')).innerHTML = '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" style="stop-color:var(--kp1)"/><stop offset="1" style="stop-color:var(--k2)"/></linearGradient></defs>' +
      '<g class="pu-out">' + PU_GLYPH[p.kind] + '</g><g class="pu-in">' + PU_GLYPH[p.kind] + '</g>';
    main.style.setProperty('--pug', 'url(#' + id + ')');
    b.replaceChildren(main, puEmblem(p.kind, 'pu-wave'));
  }
  // the name only for screen readers, in the game language (a language switch mid-game redraws it)
  b.setAttribute('aria-label', tm.name + ': ' + puName(p.kind) + (p.armed ? ' (' + tg('puArmedShort') + ')' : ''));
}
// New power-ups: one after the other, the big moment first, then the symbol flies to the team card and becomes its badge.
function announcePowerUps(gifts) {
  const go = i => { if (i < gifts.length) announcePowerUp(gifts[i], () => go(i + 1)); };
  go(0);
}
// Line under the big moment: only what the power-up does, no special rules (Tim, 17.12.2026: the animation should stand out, not a
// long text); the window behind the badge keeps the full explanation (puDescKey).
const PU_SHOW = { puTurboDesc: 'puTurboShow', puTurboDescAll: 'puTurboShow', puExtraDesc: 'puExtraShow', puSecondDescAll: 'puSecondShowAll' };
/** @param {PuKind} kind */
function puShowText(kind) { const d = puDescKey(kind); return tg(PU_SHOW[d] || d); }
function announcePowerUp(gift, next) {
  if (!game.teams.includes(gift.tm) || !puHidden.includes(gift.tm.id)) { if (next) next(); return; }
  const badge = () => $('scorebar').querySelector('[data-team="' + gift.tm.id + '"] .pu-badge');
  const place = () => { if (!puHidden.includes(gift.tm.id)) return; puHidden = puHidden.filter(x => x !== gift.tm.id); renderTeams(); };
  showPuReveal(gift.kind, tg('puGotKicker', { name: gift.tm.name }), puShowText(gift.kind), {
    read: 3000, next,
    fly: () => { place(); const b = badge(); if (!b) return null; b.classList.add('incoming'); return b.querySelector('.pu-emb'); },
    arrive: on => { place(); const b = badge(); if (!b) return; b.classList.remove('incoming'); if (on) puBounce(b); }
  });
}
// Question card: Endspurt and turbo notices in a quiet line under the header (Etappe 9: the header itself only has category,
// points, team and time), swap / second chance as a button next to "Show answer".
function renderPuCard() {
  const note = $('puNotice'), act = $('puAction');
  note.classList.add('hidden'); $('finNotice').classList.add('hidden'); act.replaceChildren();
  renderPuCard.line();
  if (!activeItem) return;
  const id = activeItem, e = game.played[id], tb = turboTeams(id);
  const names = ids => ids.map(x => game.teams.find(tm => tm.id === x)).filter(Boolean).map(tm => tm.name).join(', ');
  // Endspurt: a notice of its own next to the turbo notice (the value in the header is already doubled)
  if (finaleAt(ruleState(), id)) { const fin = $('finNotice'); fin.replaceChildren(puEmblem('finale'), h('span', null, tg('finaleShort'))); fin.classList.remove('hidden'); }
  if (tb.length) { note.replaceChildren(puEmblem('turbo'), h('span', null, puName('turbo') + ' · ' + names(tb))); note.classList.remove('hidden'); }
  else if (!e && settings.powerUps && isJoker(id)) {
    const kept = gameMode().turboAnyTurn ? game.turbo : game.turbo.filter(x => x === game.turn);
    if (kept.length) { note.replaceChildren(puEmblem('turbo'), h('span', null, tg('puTurboKept'))); note.classList.remove('hidden'); }
  }
  renderPuCard.line();
  const tm = game.teams.find(x => x.id === game.turn), p = puOf(tm);
  if (!e && p && !p.armed && (p.kind === 'swap' || p.kind === 'second') && puUsable(tm, p.kind).ok)
    act.append(h('button', { class: 'qpu-act pk-' + p.kind, onclick: () => openPowerUp(tm) }, puEmblem(p.kind), h('span', null, puName(p.kind)), h('small', null, tm.name)));
}
renderPuCard.line = () => $('qmods').classList.toggle('hidden', $('puNotice').classList.contains('hidden') && $('finNotice').classList.contains('hidden'));
// Menu switch (all quizzes). Held power-ups only hide while it is off and come back when it is switched on again.
function setPowerUps(on) {
  settings.powerUps = !!on; markMeta();
  // Switched on in a running game: the next check comes at the next round end, not at once for the rounds already played.
  if (on) game.puDone = Math.max(game.puDone, roundsDone());
  markGame(); flush(); renderTeams(); drawer.refresh();
  toast(on ? t('puOnToast') : t('puOffToast'));
}
