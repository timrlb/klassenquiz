// ------------------------------------------------------ catch-up power-ups: the big moment
// Split from 08b-powerups.js (D8, Etappe 4): the full-screen scene when a team gets or uses a power-up and the flight of its
// symbol. Emblems, badge, window and buttons: 08b-powerups.js; rules: 04c-rules-powerups.js. Timers run in the flow ('pu').
// The big moment when a team gets a power-up or uses one: a full-screen scene in the power-up's colours, no card and no coin.
// The symbol itself does the show (each kind its own way) and settles at PUR_FORM with a flash, then name and effect follow.
// After the reading time the symbol flies to where it acts: the team's badge or the swapped-in question.
// Tap: straight to the flight; tap again (or Escape): done. Always fully animated, also when the device asks for reduced
// motion (Tim, Dec 2026: school PCs often have that on, and the class should see the show).
// o: { read: ms the text stays, fly: () => element the symbol flies to (none: it fades out), arrive(animated), next(),
//      title: instead of the power-up's name (the Endspurt uses the same scene) }
const PUR_FORM = 1400, PUR_TEXT = 1450, PUR_FLY = 1200;
let pur = null;
function showPuReveal(kind, kicker, sub, o) {
  o = o || {};
  if (pur) cancelPuReveal();
  const ov = $('puReveal');
  ov.className = 'pu-reveal pk-' + kind;
  $('puRevealKicker').textContent = kicker; $('puRevealTitle').textContent = o.title || puName(kind); $('puRevealSub').textContent = sub;
  $('puRevealStage').replaceChildren(...puStage(kind)); $('puRevealStage').style.visibility = '';
  puRevealFx(kind);
  pur = { kind, o, flying: false, timer: Flow.after('pu', PUR_TEXT + (o.read || 3000), () => puRevealFly()), stop: [] };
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
  // radar: one sonar ring goes out from the centre with the ping; where the beam passes the joker, the star flashes up once
  // and a ring goes out from there (Tim, 16.12.2026: no bracket ring around the star)
  if (kind === 'radar') [['pur-ping', 0.3], ['pur-blink', 1.08], ['pur-ping at', 1.12]].forEach(([c, d]) => { const w = el(c); w.style.setProperty('--d', d + 's'); out.push(w); });
  if (kind === 'second') out.push(el('pur-ecg', '<svg viewBox="0 0 1000 200" preserveAspectRatio="none"><path pathLength="1" d="M0 100H320l16 0 14-60 16 128 14-92 10 24H690l16 0 14-60 16 128 14-92 10 24H1000"/></svg>'));
  const parts = el('pur-parts');
  PU_PARTS[kind].forEach((g, i) => parts.insertAdjacentHTML('beforeend', '<svg class="pur-part p' + (i + 1) + '" viewBox="0 0 24 24">' + g + '</svg>'));
  if (kind === 'finale') flagWave(parts);
  out.push(parts);
  for (let i = 0; i < 12; i++) { const k = el('pur-spark'); k.style.setProperty('--a', (i * 30 + Math.random() * 14) + 'deg'); k.style.setProperty('--d', (Math.random() * 0.12).toFixed(2) + 's'); out.push(k); }
  return out;
}
// Across the whole screen: speed streaks (turbo, Endspurt), hearts floating up (second chance).
function puRevealFx(kind) {
  const box = $('puRevealFx'); box.replaceChildren();
  const rnd = (a, b) => a + Math.random() * (b - a), add = (cls, vars, html) => { const e = h('span', { class: cls }); Object.keys(vars).forEach(k => e.style.setProperty(k, vars[k])); if (html) e.innerHTML = html; box.append(e); };
  if (kind === 'turbo' || kind === 'finale') for (let i = 0; i < 18; i++) add('fx-streak', { '--y': rnd(4, 96) + '%', '--d': rnd(0, 0.7).toFixed(2) + 's', '--w': rnd(18, 42) + '%' });
  else if (kind === 'second') for (let i = 0; i < 14; i++) add('fx-heart', { '--x': rnd(6, 94) + '%', '--d': (PUR_FORM / 1000 + rnd(0, 1.6)).toFixed(2) + 's', '--s': rnd(0.6, 1.3).toFixed(2), '--r': rnd(-25, 25) + 'deg' }, '<svg viewBox="0 0 24 24">' + PU_GLYPH.second + '</svg>');
}
// The symbol leaves the scene: it flies to its target on a curve with a sparkling trail, or fades out when there is none.
function puRevealFly(quick) {
  if (!pur || pur.flying) return;
  const r = pur, ov = $('puReveal'), st = $('puRevealStage');
  Flow.clear(r.timer); r.flying = true;
  const tgt = r.o.fly ? r.o.fly() : null;
  ov.classList.add('leaving');
  const parts = st.querySelector('.pur-parts');
  if (!st.animate || !parts) { r.timer = Flow.after('pu', 300, () => endPuReveal(true)); return; }
  const a = parts.getBoundingClientRect();
  if (!tgt) {
    r.stop.push(parts.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 550, easing: 'ease-in', fill: 'forwards' }));
    r.timer = Flow.after('pu', 550, () => endPuReveal(true)); return;
  }
  // the symbol itself flies (no coin) and shrinks to the symbol size of the badge (64 % of its coin) or of a question tile
  const t = tgt.getBoundingClientRect(), z = tgt.classList.contains('pu-emb') ? t.width * 0.64 : Math.min(t.width, t.height) * 0.5;
  const b = { left: t.left + (t.width - z) / 2, top: t.top + (t.height - z) / 2, width: z, height: z };
  const fly = h('span', { class: 'pur-flyer pk-' + r.kind, 'aria-hidden': 'true' }); fly.innerHTML = '<svg viewBox="0 0 24 24">' + PU_GLYPH[r.kind] + '</svg>'; if (r.kind === 'finale') flagWave(fly);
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
  pur = null; Flow.clear(r.timer); r.stop.forEach(x => { try { x.cancel(); } catch (e) {} });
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
