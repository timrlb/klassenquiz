// ------------------------------------------------------ catch-up power-ups: on screen
// The rules (when a team gets one, what it does to the points) are in 04c-rules-powerups.js. Here: emblem, big moment,
// badge on the team card, the window behind it and the buttons on the question card.
// Each kind has its own colours (CSS class pk-<kind>), emblem, animation and sound.
// Filled emblem glyphs (24 grid, white on the coloured coin), split into the parts that move on their own in the big moment.
const PU_PARTS = {
  swap: ['<path class="g-a1" d="M3.5 6.9h10V4.2l6 4-6 4V9.5h-10z"/>', '<path class="g-a2" d="M20.5 14.5h-10v-2.7l-6 4 6 4v-2.7h10z"/>'],
  second: ['<path fill-rule="evenodd" d="M12 20.6c-.5 0-8.6-5-8.6-11 0-3 2.2-5.1 4.9-5.1 1.6 0 3 .8 3.7 2.1.7-1.3 2.1-2.1 3.7-2.1 2.7 0 4.9 2.1 4.9 5.1 0 6-8.1 11-8.6 11zM11 8.4h2v2.3h2.3v2H13V15h-2v-2.3H8.7v-2H11z"/>'],
  turbo: ['<g transform="rotate(45 12 12)"><path fill-rule="evenodd" d="M12 2.2c3.3 2.4 4.5 6.4 4 12.8H8C7.5 8.6 8.7 4.6 12 2.2zM12 7.2a2 2 0 1 0 0 4 2 2 0 1 0 0-4z"/><path d="M8.2 11.2 4.8 14.8v3.8l3.5-2.5zM15.8 11.2l3.4 3.6v3.8l-3.5-2.5z"/><path class="g-flame" d="M9.5 16.3h5l-1.2 5.9-1.3-1.9-1.3 1.9z"/></g>'],
  extra: ['<g class="g-spin"><path class="g-ring" pathLength="1" d="M5.5 12A6.5 6.5 0 1 0 7.82 7.02"/><path class="g-head" d="M5.9 8.6 10 8.3 6.9 4.5z"/></g>', '<path d="M10.2 9.2v5.6l4.8-2.8z"/>']
};
const PU_GLYPH = {};
Object.keys(PU_PARTS).forEach(k => { PU_GLYPH[k] = PU_PARTS[k].join(''); });
function puEmblem(kind, cls) {
  const s = h('span', { class: 'pu-emb pk-' + kind + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
  s.innerHTML = '<svg viewBox="0 0 24 24">' + PU_GLYPH[kind] + '</svg>';
  return s;
}
function puName(kind) { return tg(PU[kind].name); }
// Messages about power-ups: the usual banner, with the power-up's emblem.
function puBanner(tm, text, kind, ms) { banner(tm, text, 'refresh', ms); const ic = $('leadBanner').querySelector('.lb-icon'); if (ic) ic.replaceWith(puEmblem(kind, 'lb')); }
// The big moment when a team gets a power-up or uses one: a full-screen scene in the power-up's colours, no card and no coin.
// The symbol itself does the show (each kind its own way) and settles at PUR_FORM with a flash, then name and effect follow.
// After the reading time the symbol flies to where it acts: the team's badge or the swapped-in question.
// Tap: straight to the flight; tap again (or Escape): done. Always fully animated, also when the device asks for reduced
// motion (Tim, Dec 2026: school PCs often have that on, and the class should see the show).
// o: { read: ms the text stays, fly: () => element the symbol flies to (none: it fades out), arrive(animated), next() }
const PUR_FORM = 1400, PUR_TEXT = 1450, PUR_FLY = 1200;
let pur = null;
function showPuReveal(kind, kicker, sub, o) {
  o = o || {};
  if (pur) cancelPuReveal();
  const ov = $('puReveal');
  ov.className = 'pu-reveal pk-' + kind;
  $('puRevealKicker').textContent = kicker; $('puRevealTitle').textContent = puName(kind); $('puRevealSub').textContent = sub;
  $('puRevealStage').replaceChildren(...puStage(kind)); $('puRevealStage').style.visibility = '';
  puRevealFx(kind);
  pur = { kind, o, flying: false, timer: setTimeout(puRevealFly, PUR_TEXT + (o.read || 3000)), stop: [] };
  void ov.offsetWidth; ov.classList.add('visible');
  Sound.play('pu_' + kind);
}
// The symbol in parts, with rays and glow behind it and sparks when it settles, plus what the kind needs
// (swooshes of the circling arrows, ripples of the extra turn, the heart line of the second chance).
function puStage(kind) {
  const el = (cls, html) => { const e = h('span', { class: cls }); if (html) e.innerHTML = html; return e; };
  const out = [el('pur-rays'), el('pur-glow'), el('pur-burst')];
  if (kind === 'swap') out.push(el('pur-swoosh s1'), el('pur-swoosh s2'));
  if (kind === 'extra') for (let i = 0; i < 3; i++) { const w = el('pur-wave'); w.style.setProperty('--d', (i * 0.5) + 's'); out.push(w); }
  if (kind === 'second') out.push(el('pur-ecg', '<svg viewBox="0 0 1000 200" preserveAspectRatio="none"><path pathLength="1" d="M0 100H320l16 0 14-60 16 128 14-92 10 24H690l16 0 14-60 16 128 14-92 10 24H1000"/></svg>'));
  const parts = el('pur-parts');
  PU_PARTS[kind].forEach((g, i) => parts.insertAdjacentHTML('beforeend', '<svg class="pur-part p' + (i + 1) + '" viewBox="0 0 24 24">' + g + '</svg>'));
  out.push(parts);
  for (let i = 0; i < 12; i++) { const k = el('pur-spark'); k.style.setProperty('--a', (i * 30 + Math.random() * 14) + 'deg'); k.style.setProperty('--d', (Math.random() * 0.12).toFixed(2) + 's'); out.push(k); }
  return out;
}
// Across the whole screen: speed streaks (turbo) and hearts floating up (second chance).
function puRevealFx(kind) {
  const box = $('puRevealFx'); box.replaceChildren();
  const rnd = (a, b) => a + Math.random() * (b - a), add = (cls, vars, html) => { const e = h('span', { class: cls }); Object.keys(vars).forEach(k => e.style.setProperty(k, vars[k])); if (html) e.innerHTML = html; box.append(e); };
  if (kind === 'turbo') for (let i = 0; i < 18; i++) add('fx-streak', { '--y': rnd(4, 96) + '%', '--d': rnd(0, 0.7).toFixed(2) + 's', '--w': rnd(18, 42) + '%' });
  else if (kind === 'second') for (let i = 0; i < 14; i++) add('fx-heart', { '--x': rnd(6, 94) + '%', '--d': (PUR_FORM / 1000 + rnd(0, 1.6)).toFixed(2) + 's', '--s': rnd(0.6, 1.3).toFixed(2), '--r': rnd(-25, 25) + 'deg' }, '<svg viewBox="0 0 24 24">' + PU_GLYPH.second + '</svg>');
}
// The symbol leaves the scene: it flies to its target on a curve with a sparkling trail, or fades out when there is none.
function puRevealFly(quick) {
  if (!pur || pur.flying) return;
  const r = pur, ov = $('puReveal'), st = $('puRevealStage');
  clearTimeout(r.timer); r.flying = true;
  const tgt = r.o.fly ? r.o.fly() : null;
  ov.classList.add('leaving');
  const parts = st.querySelector('.pur-parts');
  if (!st.animate || !parts) { r.timer = setTimeout(() => endPuReveal(true), 300); return; }
  const a = parts.getBoundingClientRect();
  if (!tgt) {
    r.stop.push(parts.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 550, easing: 'ease-in', fill: 'forwards' }));
    r.timer = setTimeout(() => endPuReveal(true), 550); return;
  }
  // the symbol itself flies (no coin) and shrinks to the symbol size of the badge (64 % of its coin) or of a question tile
  const t = tgt.getBoundingClientRect(), z = tgt.classList.contains('pu-emb') ? t.width * 0.64 : Math.min(t.width, t.height) * 0.5;
  const b = { left: t.left + (t.width - z) / 2, top: t.top + (t.height - z) / 2, width: z, height: z };
  const fly = h('span', { class: 'pur-flyer pk-' + r.kind, 'aria-hidden': 'true' }); fly.innerHTML = '<svg viewBox="0 0 24 24">' + PU_GLYPH[r.kind] + '</svg>';
  Object.assign(fly.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
  document.body.append(fly); st.style.visibility = 'hidden'; r.flyer = fly;
  // quadratic curve, bulging downwards, so the way to the team is easy to follow
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len, ny = dx / len; if (ny < 0) { nx = -nx; ny = -ny; }
  const cx = dx / 2 + nx * len * 0.35, cy = dy / 2 + ny * len * 0.35, end = Math.max(0.08, b.width / a.width), frames = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, x = 2 * (1 - t) * t * cx + t * t * dx, y = 2 * (1 - t) * t * cy + t * t * dy;
    frames.push({ transform: 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (Math.sin(t * Math.PI) * -18).toFixed(1) + 'deg) scale(' + (1 + (end - 1) * t).toFixed(3) + ')' });
  }
  const dur = quick ? 900 : PUR_FLY, anim = fly.animate(frames, { duration: dur, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'forwards' });
  r.stop.push(anim);
  const trail = setInterval(() => {
    const q = fly.getBoundingClientRect(), d = h('span', { class: 'pur-trail pk-' + r.kind }), s = Math.max(10, q.width * 0.45);
    Object.assign(d.style, { left: (q.left + q.width / 2 - s / 2) + 'px', top: (q.top + q.height / 2 - s / 2) + 'px', width: s + 'px', height: s + 'px' });
    document.body.append(d);
    d.animate([{ opacity: 0.9, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.2)' }], { duration: 600, easing: 'ease-out', fill: 'forwards' }).onfinish = () => d.remove();
  }, 45);
  r.stop.push({ cancel: () => clearInterval(trail) });
  anim.onfinish = () => { if (pur !== r) return; clearInterval(trail); puLand(tgt, r.kind); endPuReveal(true, true); };
}
// Where the symbol lands: a ring bursts and the team card (or the question) lights up in the power-up's colour.
function puLand(tgt, kind) {
  if (!tgt) return;
  const b = tgt.getBoundingClientRect(), s = Math.max(60, b.width * 1.6), ring = h('span', { class: 'pur-land pk-' + kind });
  Object.assign(ring.style, { left: (b.left + b.width / 2 - s / 2) + 'px', top: (b.top + b.height / 2 - s / 2) + 'px', width: s + 'px', height: s + 'px' });
  document.body.append(ring);
  ring.animate([{ opacity: 1, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(2.2)' }], { duration: 650, easing: 'ease-out', fill: 'forwards' }).onfinish = () => ring.remove();
  const host = tgt.closest('.team, .tile');
  if (host) { host.classList.add('pu-hit', 'pk-' + kind); setTimeout(() => host.classList.remove('pu-hit', 'pk-' + kind), 1000); }
}
// Done: the scene goes away, arrive() puts things in place (animated after a flight), then next().
function endPuReveal(run, landed) {
  const r = pur; if (!r) return;
  pur = null; clearTimeout(r.timer); r.stop.forEach(x => { try { x.cancel(); } catch (e) {} });
  if (r.flyer) r.flyer.remove();
  const ov = $('puReveal'); ov.classList.remove('visible', 'leaving'); $('puRevealFx').replaceChildren(); $('puRevealStage').replaceChildren();
  if (!run) return;
  if (r.o.arrive) r.o.arrive(!!landed);
  if (r.o.next) r.o.next();
}
function tapPuReveal() { if (!pur) return; if (pur.flying) finishPuReveal(); else puRevealFly(true); }
function finishPuReveal() { if (pur && !pur.flying && pur.o.fly) pur.o.fly(); endPuReveal(true); }
function cancelPuReveal() {
  endPuReveal(false); document.querySelectorAll('.pu-badge.incoming').forEach(x => x.classList.remove('incoming'));
  if (puHidden.length) { puHidden = []; renderTeams(); }   // announcements cut short: the badges show right away
}
function questionOpen() { return !!activeItem && $('quizOverlay').classList.contains('active'); }
// Can this team use its power-up right now? { ok } or { ok: false, why } (the reason as text). The rule is puUsableAt; here
// only what the screen shows: busy (drawing who starts, before the start, award ceremony), the open question as long as its
// answer was not seen.
function puUsable(tm, kind) {
  const busy = rolling || !game.started || $('resultsOverlay').classList.contains('visible');
  const question = questionOpen() && !(qTiming && qTiming.id === activeItem && qTiming.flip) && !$('qcard').classList.contains('flipped') ? activeItem : null;
  const u = puUsableAt(ruleState(), tm, kind, { busy, board: !activeItem, question });
  return u.ok ? u : { ok: false, why: tg(u.why, { name: tm.name }) };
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
    h('p', { class: 'pu-modal-desc' }, tg(puDescKey(p.kind))),
    h('p', { class: 'pu-modal-when' + (u.ok ? '' : ' why') }, !u.ok ? u.why
      : p.kind === 'swap' && isJoker(activeItem) ? tg('puSwapJoker', { n: baseValue(activeItem) }) : tg(PU[p.kind].when)));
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
  let next = null;
  if (kind === 'turbo') game.turbo.push(tm.id);
  else if (kind === 'extra') game.extra = tm.id;
  else if (kind === 'second') {
    // The countdown starts again once the animation is over.
    game.second = { id: activeItem, team: tm.id }; stopTimer();
    next = () => { if (game.second && activeItem === game.second.id && questionOpen() && !$('qcard').classList.contains('flipped')) startTimer(); };
  }
  markGame(); flush(); renderTeams(); renderPuCard();
  // Turbo and extra turn fly to the team's badge (now "active"); the second chance dissolves over the question.
  const badge = () => { const x = $('scorebar').querySelector('[data-team="' + tm.id + '"] .pu-badge'); return x && x.querySelector('.pu-emb'); };
  showPuReveal(kind, tm.name, tg(puDescKey(kind)), { read: 2400, fly: kind === 'second' ? null : badge, arrive: on => { if (on) puBounce(badge()); }, next });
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
// Badge on the team card: a pill on the top edge (icon only when the cards are narrow).
let puHidden = []; // teams whose power-up was just given: it shows only together with its announcement
function renderPuBadge(card, tm) {
  let b = card.querySelector('.pu-badge');
  const p = puHidden.includes(tm.id) ? null : puOf(tm);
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
// New power-ups: one after the other, the big moment first, then the symbol flies to the team card and becomes its badge.
function announcePowerUps(gifts) {
  const go = i => { if (i < gifts.length) announcePowerUp(gifts[i], () => go(i + 1)); };
  go(0);
}
function announcePowerUp(gift, next) {
  if (!game.teams.includes(gift.tm) || !puHidden.includes(gift.tm.id)) { if (next) next(); return; }
  const badge = () => $('scorebar').querySelector('[data-team="' + gift.tm.id + '"] .pu-badge');
  const place = () => { if (!puHidden.includes(gift.tm.id)) return; puHidden = puHidden.filter(x => x !== gift.tm.id); renderTeams(); };
  showPuReveal(gift.kind, tg('puGotKicker', { name: gift.tm.name }), tg(puDescKey(gift.kind)), {
    read: 3000, next,
    fly: () => { place(); const b = badge(); if (!b) return null; b.classList.add('incoming'); return b.querySelector('.pu-emb'); },
    arrive: on => { place(); const b = badge(); if (!b) return; b.classList.remove('incoming'); if (on) puBounce(b); }
  });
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
    const kept = gameMode().turboAnyTurn ? game.turbo : game.turbo.filter(x => x === game.turn);
    if (kept.length) { note.replaceChildren(puEmblem('turbo'), h('span', null, tg('puTurboKept'))); note.classList.remove('hidden'); }
  }
  const tm = game.teams.find(x => x.id === game.turn), p = puOf(tm);
  if (!e && p && !p.armed && (p.kind === 'swap' || p.kind === 'second') && puUsable(tm, p.kind).ok)
    act.append(h('button', { class: 'qpu-act pk-' + p.kind, onclick: () => openPowerUp(tm) }, puEmblem(p.kind), h('span', null, puName(p.kind)), h('small', null, tm.name)));
}
// Menu switch (all quizzes). Held power-ups only hide while it is off and come back when it is switched on again.
function setPowerUps(on) {
  settings.powerUps = !!on; markMeta();
  // Switched on in a running game: the next check comes at the next round end, not at once for the rounds already played.
  if (on) game.puDone = Math.max(game.puDone, roundsDone());
  markGame(); flush(); renderTeams(); drawer.refresh();
  toast(on ? t('puOnToast') : t('puOffToast'));
}
