// ------------------------------------------------------------ game flow
// "Spiel zurücksetzen": back to the start screen.
async function newGameFlow() {
  if (!(await uiConfirm(t('newGameConfirm'), { title: t('startNewGame'), ok: t('newGameOk') }))) return;
  hideSnack(); clearFollowUps(); stopRoll();
  resetGame(game); ensureJokers(quiz, game); markGame(); flush();
  hideResults(); closeQuestion(); drawer.close(); shownScores.clear(); lastLeaderId = null; renderAll();
}
// "Spiel starten": the board comes to life and the starting team is drawn.
function startGame() {
  if (game.started) return;
  game.started = true;
  if (!game.turnSet) game.turn = randomTeam(game);
  game.turnSet = false; markGame(); flush();
  Sound.play('open');
  const go = () => { renderBoard(true); renderTeams(); if (turnsActive()) rollTimers.push(setTimeout(rollStart, 450)); else toast(tg('newGameStarted')); };
  const panel = $('board').querySelector('.startcard');
  if (panel && panel.animate && !reducedMotion()) panel.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.92)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' }).onfinish = go;
  else go();
}
function openScoreEditor() {
  const list = h('div', { class: 'score-edit-list' });
  game.teams.forEach(tm => list.append(h('label', { class: 'score-edit-row' }, h('span', null, tm.name),
    h('input', { class: 'inp', type: 'number', step: '1', 'data-team': tm.id, value: String(teamScore(tm)), 'aria-label': t('newTotalFor', { name: tm.name }) }))));
  modal({
    title: t('editScores'), text: t('scoreHelp'), body: list, dismiss: false, select: true,
    actions: [{ label: t('cancel'), value: false }, { label: t('save'), kind: 'primary', value: true, onClick: () => {
      const inputs = [...list.querySelectorAll('input')]; const vals = inputs.map(x => Number(x.value));
      if (inputs.some((x, i) => x.value.trim() === '' || !Number.isSafeInteger(vals[i]))) { toast(t('wholeNumbers')); return false; }
      inputs.forEach((x, i) => { const tm = game.teams.find(z => z.id === x.dataset.team); if (tm) tm.adjust = vals[i] - awardedTo(tm.id); });
      markGame(); flush(); renderTeams(); resetLead(); toast(t('scoresSaved'));
    } }]
  });
}
function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function updateFullIcon() { $('fullIcon').innerHTML = '<svg viewBox="0 0 24 24">' + ICONS[isFullscreen() ? 'shrink' : 'expand'] + '</svg>'; }
function toggleFullscreen() {
  const d = document, el = d.documentElement;
  if (isFullscreen()) { const ex = d.exitFullscreen || d.webkitExitFullscreen; if (ex) ex.call(d); return; }
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  const fail = () => uiAlert(t('fullscreenUnavailable'));
  if (!req) { fail(); return; }
  try { const p = req.call(el); if (p && p.catch) p.catch(fail); } catch (e) { fail(); }
}
function openCountdownPicker() {
  const seg = h('div', { class: 'seg wrap' });
  TIMER_STEPS.forEach(s => seg.append(h('button', { class: 'segbtn' + (settings.timer === s ? ' active' : ''), onclick: () => { settings.timer = s; markMeta(); modalCancel(); drawer.refresh(); } }, s ? t('seconds', { n: s }) : t('off'))));
  modal({ title: t('countdown'), text: t('countdownHint'), body: seg, actions: [{ label: t('close'), value: null }], dismiss: null });
}

