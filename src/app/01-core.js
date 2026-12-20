// @ts-check
// ======================================================================
// Classroom Quiz – a configurable team quiz board for live lessons.
// Everything is stored locally in the browser (IndexedDB, falling back to
// localStorage). No data leaves the device.
// ======================================================================

const MAX_CATS = 8, MAX_ROWS = 10, MAX_TEAMS = 6, MAX_POINTS = 99999;
// Input limits shown as counters in the editor (stored data may be longer, e.g. from imports).
const LIMITS = { topic: 60, cat: 40, q: 300, a: 500, ex: 500, team: 20, opt: 120 };
// Vivid, clearly distinct team colours: glow on the scoreboard, pale tints on won tiles.
// Team colours are deliberately far from the indigo structure colour and from the gold reward colour.
// Fixed order: team 1 coral, 2 sky blue, 3 green, 4 orange, 5 teal, 6 violet.
const TEAM_COLORS = ['#f25c54', '#3b9bf5', '#4cb944', '#f7902a', '#00b2d0', '#b851c9'];
const ANSWER_COLORS = ['#1b53e7', '#1b53e7', '#1b53e7', '#1b53e7'];
// Countdown setting: 0 = off, TIMER_DEFAULT = on (time per question: timerSecondsAt). Saved as a number, so an older app
// reading the same storage still sees off or 30 s.
const TIMER_DEFAULT = 30;
const TRUE_WORDS = ['wahr', 'richtig', 'true', 'vrai', 'verdadero', 'cierto', 'ja', 'yes', 'oui', 'sí', 'si', 'w', 't', 'v'];
const FALSE_WORDS = ['falsch', 'false', 'faux', 'falso', 'nein', 'no', 'non', 'f'];
const LANGS = ['de', 'en', 'fr', 'es'];
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- utils
function uid(p) { return p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 8); }
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function debounce(fn, ms) { let tm; return (...args) => { clearTimeout(tm); tm = setTimeout(() => fn(...args), ms); }; }
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled') el[k] = !!v;
    else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat(3)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const ICONS = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.3 19.5c.6-3.3 2.9-5.2 5.7-5.2s5.1 1.9 5.7 5.2"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.2 14.4c2.3.3 3.9 1.9 4.5 5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  backspace: '<path d="M21 5H9l-6 7 6 7h12z"/><path d="M17 9l-6 6M11 9l6 6"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 4M16 6h2.5a2.5 2.5 0 0 1-2.6 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.5H15"/>',
  type: '<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
  grid: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 9.5h16M4 14.8h16M9.3 4v16M14.7 4v16"/>',
  list: '<path d="M9.5 7H20M9.5 12H20M9.5 17H20"/><circle cx="5" cy="7" r="1.1"/><circle cx="5" cy="12" r="1.1"/><circle cx="5" cy="17" r="1.1"/>',
  // Same shape as the joker star in the game.
  star: '<path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  table: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M3.5 14.5h17M10 10v9"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  book: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z"/><path d="M5 20.5A2.5 2.5 0 0 1 7.5 18H19v3H7.5"/>',
  volume: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  expand: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  chevup: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8.5 8"/>',
  sqrt: '<path d="M3 13h3l3 7 5-16h7"/>',
  flask: '<path d="M9 3h6"/><path d="M10 3v6l-5.2 9.1A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-2.9L14 9V3"/><path d="M7 15h10"/>',
  code: '<path d="M8 7l-5 5 5 5"/><path d="M16 7l5 5-5 5"/><path d="M13.5 4l-3 16"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  sparkle: '<path d="M12 3.5l1.9 4.6 4.6 1.9-4.6 1.9L12 16.5l-1.9-4.6L5.5 10l4.6-1.9z"/><path d="M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  shuffle: '<path d="M4 7h3c4.5 0 5.5 10 10 10h3M17 14l3 3-3 3M4 17h3c1.6 0 2.6-1.3 3.5-3M13.5 10c.9-1.7 1.9-3 3.5-3h3M17 4l3 3-3 3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  // Two ticks: "all answer", every team that got it right gets the points.
  checks: '<path d="M2.5 12.5l4 4L15 8"/><path d="M11.5 16l.5.5L21.5 7"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  next: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  crown: '<path d="M4 8l4.2 3.6L12 5l3.8 6.6L20 8l-1.6 10H5.6z"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 0 1 4.9.7c0 1.7-2.5 2.1-2.5 3.7"/><path d="M12 17.3v.2"/>',
  more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.4 1.8M9.5 3h5"/>',
  shrink: '<path d="M9 4v5H4M15 4v5h5M15 20v-5h5M9 20v-5H4"/>',
  handshake: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  half: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  // Power-ups: second chance (an extra life), a seen question (swapped away).
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  gem: '<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18M9.5 4L8 9l4 11 4-11-1.5-5"/>',
  flag: '<path d="M5 21V4M5 4h12l-2.5 4.5L17 13H5"/>',
  fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.2 3.6-8.3.4 2 1.6 3.1 2.6 3.6.2-2.8 1.6-5.2 3.8-6.6-.4 3 1.4 4.7 2.4 6.4.9 1.5 1.1 2.8 1.1 4.9C19 18.4 15.9 21 12 21z"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".9"/>',
  swap: '<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pause: '<path d="M9 6v12M15 6v12"/>'
};
// Flag corners for the quiz list: colour bands drawn for a triangle (corner at the top left).
const CORNER_FLAGS = (() => {
  const band = (a, b, c) => '<polygon points="' + [a, 0, b, 0, 0, b, 0, a].join(' ') + '" fill="' + c + '"/>';
  const svg = inner => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 34">' + inner + '</svg>';
  return {
    de: svg(band(0, 17, '#000') + band(17, 25.5, '#dd0000') + band(25.5, 34, '#ffce00')),
    // France: stripes run from the corner outwards (blue | white | red along the edge), unlike Germany and Spain.
    fr: svg('<rect width="34" height="34" fill="#fff"/><path d="M0 34L34 0" stroke="#181c40" stroke-opacity=".22" stroke-width="2.4"/><polygon points="0 11.3 0 34 22.7 34" fill="#0055a4"/><polygon points="11.3 0 34 0 34 22.7" fill="#ef4135"/>'),
    es: svg(band(0, 15.5, '#c60b1e') + band(15.5, 28, '#ffc400') + band(28, 34, '#c60b1e')),
    // Union Jack centred on the corner's edge: the red of the second diagonal shows by half, its outer white not at all.
    en: svg('<rect width="34" height="34" fill="#012169"/><path d="M-5-5L39 39M-5 39L39-5" stroke="#fff" stroke-width="6"/><path d="M-5-5L39 39M-5 39L39-5" stroke="#c8102e" stroke-width="2.6"/>'
      + '<path d="M17 0V34M0 17H34" stroke="#fff" stroke-width="8"/><path d="M17 0V34M0 17H34" stroke="#c8102e" stroke-width="4.4"/>')
  };
})();
function flagImg(l) { return h('img', { class: 'flag', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(FLAGS[l]), alt: '', width: '36', height: '24', draggable: 'false' }); }
function icon(name, cls) { const s = document.createElement('span'); s.className = 'ico' + (cls ? ' ' + cls : ''); s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<svg viewBox="0 0 24 24">' + (ICONS[name] || '') + '</svg>'; return s; }
const FLAGS = {
  de: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 3" preserveAspectRatio="xMidYMid slice"><rect width="5" height="3" fill="#000"/><rect width="5" height="2" y="1" fill="#DD0000"/><rect width="5" height="1" y="2" fill="#FFCE00"/></svg>',
  en: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice"><clipPath id="ukS"><path d="M0,0v30h60V0z"/></clipPath><clipPath id="ukT"><path d="M30,15h30v15zv15H0zH0V0zV0h30z"/></clipPath><g clip-path="url(#ukS)"><path d="M0,0v30h60V0z" fill="#012169"/><path d="M0,0 60,30M60,0 0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 60,30M60,0 0,30" clip-path="url(#ukT)" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/></g></svg>',
  fr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2" preserveAspectRatio="xMidYMid slice"><rect width="1" height="2" fill="#002654"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#CE1126"/></svg>',
  es: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2" preserveAspectRatio="xMidYMid slice"><rect width="3" height="2" fill="#C60B1E"/><rect y=".5" width="3" height="1" fill="#FFC400"/></svg>'
};

