// @ts-check
// ------------------------------------------------------------ flow: timed sequences and the layers over the board (D11)
// Ablaufplan (Etappe 4, Dec 2026): everything that happens later in a game (the messages after an award, drawing who starts,
// the podium, the joker and power-up moments) is scheduled here in named groups instead of loose timers, so one call stops
// a group (or all of them) and the tests can ask whether the screen is calm (`__cq.idle()`). Short display times of
// toast, banner and undo bar are not part of it: they only hide something.
/** @typedef {'answer' | 'roll' | 'podium' | 'joker' | 'pu' | 'open' | 'pass'} FlowGroup */
const Flow = {
  /** @type {Map<number, FlowGroup>} */ timers: new Map(),
  /** Runs fn after ms, in a group. @param {FlowGroup} group @param {number} ms @param {() => void} fn @returns {number} */
  after(group, ms, fn) {
    const id = window.setTimeout(() => { this.timers.delete(id); fn(); }, ms);
    this.timers.set(id, group); return id;
  },
  /** Steps one after the other, starting after ms: each step returns how long its message stays before the next one
   *  (0: straight on). @param {FlowGroup} group @param {number} ms @param {(() => number)[]} steps */
  chain(group, ms, steps) {
    /** @param {number} i */
    const run = i => { if (i < steps.length) { const d = steps[i](); this.after(group, d, () => run(i + 1)); } };
    this.after(group, ms, () => run(0));
  },
  /** Stops one timer. @param {number | null | undefined} id */
  clear(id) { if (id != null && this.timers.has(id)) { clearTimeout(id); this.timers.delete(id); } },
  /** Stops every timer of these groups (none given: all). @param {...FlowGroup} groups */
  cancel(...groups) {
    this.timers.forEach((g, id) => { if (!groups.length || groups.includes(g)) { clearTimeout(id); this.timers.delete(id); } });
  },
  /** Timers waiting, in these groups or in all. @param {...FlowGroup} groups */
  pending(...groups) { let n = 0; this.timers.forEach(g => { if (!groups.length || groups.includes(g)) n++; }); return n; }
};

// The layers over the board, topmost first: one table for "is it open?", Escape (closes the top one) and "do not
// interrupt" (a message waits while one of them is open), instead of asking CSS classes all over the code.
/** @typedef {'popmenu' | 'modal' | 'lightbox' | 'joker' | 'pu' | 'results' | 'question' | 'teacher' | 'drawer'} LayerId */
/** @param {string} id */
const elOf = id => /** @type {HTMLElement} */ ($(id));
/** @param {string} id @param {string} cls */
const byClass = (id, cls) => () => elOf(id).classList.contains(cls);
/** @type {{ id: LayerId, open: () => boolean, close: () => void }[]} */
const LAYERS = [
  { id: 'popmenu', open: () => !!popClose, close: () => { if (popClose) popClose(); } },
  { id: 'modal', open: () => !!modalClose, close: () => modalCancel() },
  { id: 'lightbox', open: byClass('lightbox', 'active'), close: () => hide(elOf('lightbox')) },
  { id: 'joker', open: byClass('jokerReveal', 'visible'), close: () => finishJokerReveal() },
  { id: 'pu', open: byClass('puReveal', 'visible'), close: () => finishPuReveal() },
  { id: 'results', open: byClass('resultsOverlay', 'visible'), close: () => hideResults() },
  { id: 'question', open: byClass('quizOverlay', 'active'), close: () => closeQuestion() },
  { id: 'teacher', open: byClass('teacherOverlay', 'active'), close: () => hide(elOf('teacherOverlay')) },
  { id: 'drawer', open: () => drawer.isOpen(), close: () => { if (drawer.stack.length > 1) drawer.back(); else drawer.close(); } }
];
/** Is any of these layers open? @param {...LayerId} ids */
function layerOpen(...ids) { return LAYERS.some(l => ids.includes(l.id) && l.open()); }
/** The topmost open layer, or null. */
function topLayer() { return LAYERS.find(l => l.open()) || null; }
/** Escape: closes the topmost layer (the drawer goes back one page first). Returns false when nothing was open. */
function closeTopLayer() { const l = topLayer(); if (l) l.close(); return !!l; }

// One stop for everything that is still to come in a game: messages after an award, drawing who starts, the podium, the
// power-up moment and the banner. Undo and "reset game" call it before they change the game.
function stopShows() {
  Flow.cancel('answer', 'roll', 'podium', 'open', 'pass');
  stopRoll(); stopPassRoll(); pendingShow = null; hideBanner(); puHidden = []; cancelPuReveal();   // the caller draws the team cards again
}
// Calm screen (for tests): nothing scheduled, no big moment, no roulette, no flying points, no finite animation running
// (endless ones such as a pulsing badge do not count, nor the undo bar's countdown line). The animations themselves always
// run in full.
function screenIdle() {
  if (Flow.pending() || raceFrame || pur || rolling || passRolling || layerOpen('joker', 'pu')) return false;
  if (elOf('fxLayer').childElementCount || document.querySelector('.pur-flyer, .pur-trail, .pur-land')) return false;
  return !document.getAnimations || document.getAnimations().every(a => {
    const fx = /** @type {KeyframeEffect | null} */ (a.effect), t = fx && fx.getComputedTiming(), el = fx && fx.target;
    // the undo bar's 5-second line and the toast only show how long they stay, like the banner's timer
    return a.playState !== 'running' || !t || t.iterations === Infinity || !!(el && el.closest('#snack, #toast'));
  });
}
