// ------------------------------------------------------ catch-up power-ups
// A team that falls clearly behind gets a power-up now and then. After every (questions / 5)th played question (at least 3),
// while at least 2 × teams questions are still open, the teams are checked from the last one upwards: the first team without a
// power-up that trails the leader by at least one average question gets one, a strong one from 2.5 questions behind.
// One per check, at most one per team (held or switched on). One switch for all quizzes, on by default.
// Game state: pu {teamId: kind} (held), puDone (checks done), turbo [teamIds] and extra teamId (switched on, not used yet),
// seen [itemIds] (swapped away, open and known), swap {from, to, base, team} (the swapped-in question, until it is played).
const PU = {
  swap: { ic: 'swap', strong: false, all: true, name: 'puSwap', short: 'puSwapShort', desc: 'puSwapDesc' },
  second: { ic: 'heart', strong: false, all: false, name: 'puSecond', short: 'puSecondShort', desc: 'puSecondDesc' },
  turbo: { ic: 'bolt', strong: true, all: true, name: 'puTurbo', short: 'puTurbo', desc: 'puTurboDesc' },
  extra: { ic: 'refresh', strong: true, all: false, name: 'puExtra', short: 'puExtraShort', desc: 'puExtraDesc' }
};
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
// Messages about power-ups: the usual banner, with the icon in the power-up colours.
function puBanner(tm, text, ic, ms) { banner(tm, text, ic, ms); $('leadBanner').classList.add('pu-ic'); }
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
  const body = h('div', { class: 'pu-modal' },
    h('div', { class: 'pu-modal-ic' }, icon(PU[p.kind].ic)),
    h('div', { class: 'pu-modal-team', style: teamVars(tm) }, tm.name),
    h('h3', null, puName(p.kind)),
    h('p', { class: 'modal-text' }, tg(PU[p.kind].desc)),
    u.ok ? null : h('p', { class: 'pu-why' }, u.why));
  const actions = u.ok ? [{ label: tg('puLater'), value: null }, { label: tg('puUseNow'), kind: 'primary', value: 'use' }]
    : p.armed ? [{ label: tg('puTakeBack'), value: 'back' }, { label: tg('close'), kind: 'primary', value: null }]
    : [{ label: tg('close'), kind: 'primary', value: null }];
  const v = await modal({ body, actions, dismiss: null });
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
  Sound.play('power');
  if (kind === 'turbo') { game.turbo.push(tm.id); puBanner(tm, tg('puTurboOn', { name: tm.name }), 'bolt', 3400); }
  else if (kind === 'extra') { game.extra = tm.id; puBanner(tm, tg('puExtraOn', { name: tm.name }), 'refresh', 3400); }
  else if (kind === 'second') { secondUsed = { id: activeItem, team: tm.id }; startTimer(); puBanner(tm, tg('puSecondOn', { name: tm.name }), 'heart', 3400); }
  else if (kind === 'swap') { doSwap(tm); return; }
  markGame(); flush(); renderTeams(); renderPuCard();
}
// The first question stays open (everybody should get to it) and is marked as seen; the new one counts the first one's value.
function doSwap(tm) {
  const from = activeItem, cands = swapCandidates(from); if (!cands.length) return;
  const to = cands[Math.floor(Math.random() * cands.length)], base = baseValue(from);
  if (!game.seen.includes(from)) game.seen.push(from);
  game.swap = { from, to, base, team: tm.id };
  markGame(); flush();
  closeQuestion(); renderBoard(); renderTeams();
  puBanner(tm, tg('puSwapOn', { n: base }), 'swap', 3000);
  const tile = $('board').querySelector('.tile[data-id="' + to + '"]');
  setTimeout(() => openQuestion(to, tile), reducedMotion() ? 0 : 380);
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
  const key = p.kind + (p.armed ? ':on' : '');
  if (b.dataset.key !== key) {
    b.dataset.key = key;
    b.replaceChildren(icon(PU[p.kind].ic), h('span', { class: 'pu-label' }, tg(PU[p.kind].short)));
  }
  b.classList.toggle('armed', p.armed);
  b.setAttribute('aria-label', tm.name + ': ' + puName(p.kind) + (p.armed ? ' (' + tg('puArmedShort') + ')' : ''));
}
function announcePowerUp(gift) {
  if (!game.teams.includes(gift.tm) || puHiddenFor !== gift.tm.id) return;
  puHiddenFor = null; renderTeams();
  puBanner(gift.tm, tg('puGot', { name: gift.tm.name, pu: puName(gift.kind) }), PU[gift.kind].ic, 4200);
  Sound.play('power');
  const b = $('scorebar').querySelector('[data-team="' + gift.tm.id + '"] .pu-badge');
  if (b && b.animate && !reducedMotion()) b.animate([{ transform: 'scale(0) rotate(-20deg)', opacity: 0 }, { transform: 'scale(1.35) rotate(6deg)', opacity: 1, offset: 0.6 }, { transform: 'scale(1) rotate(0)', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2,1.3,.4,1)' });
}
// Question card: turbo notice in the header, swap / second chance as a button next to "Show answer".
function renderPuCard() {
  const note = $('puNotice'), act = $('puAction');
  note.classList.add('hidden'); act.replaceChildren();
  if (!activeItem) return;
  const id = activeItem, e = game.played[id], tb = turboTeams(id);
  const names = ids => ids.map(x => game.teams.find(tm => tm.id === x)).filter(Boolean).map(tm => tm.name).join(', ');
  if (tb.length) { note.replaceChildren(icon('bolt'), h('span', null, puName('turbo') + ' · ' + names(tb))); note.classList.remove('hidden'); }
  else if (!e && settings.powerUps && isJoker(id)) {
    const kept = settings.allAnswer ? game.turbo : game.turbo.filter(x => x === game.turn);
    if (kept.length) { note.replaceChildren(icon('bolt'), h('span', null, tg('puTurboKept'))); note.classList.remove('hidden'); }
  }
  const tm = game.teams.find(x => x.id === game.turn), p = puOf(tm);
  if (!e && p && !p.armed && (p.kind === 'swap' || p.kind === 'second') && puUsable(tm, p.kind).ok)
    act.append(h('button', { class: 'qpu-act', style: teamVars(tm), onclick: () => openPowerUp(tm) }, icon(PU[p.kind].ic), h('span', null, puName(p.kind)), h('small', null, tm.name)));
}
// Menu switch (all quizzes). Held power-ups only hide while it is off and come back when it is switched on again.
function setPowerUps(on) {
  settings.powerUps = !!on; markMeta();
  // Switched on in a running game: the next check comes at the next step, not at once for all the questions already played.
  if (on) game.puDone = Math.max(game.puDone, Math.floor(playedCount() / puInterval(itemIndex.size)));
  markGame(); flush(); renderTeams(); drawer.refresh();
  toast(on ? t('puOnToast') : t('puOffToast'));
}
