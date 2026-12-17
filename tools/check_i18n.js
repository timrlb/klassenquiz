const fs = require('fs');
// Checks the texts in src/i18n.js against their use in src/app/*.js and template.html. Usage: node tools/check_i18n.js
// Game texts (game screen, shown in the quiz language) must exist in all four languages with the same {placeholders}.
// Menu texts (menu and teacher dialogs, always German, Tim Dec 2026) exist in German only: a translation of a menu-only
// text is reported, so none creep back. Keys that are used nowhere are listed as unused.
const path = require('path'), dir = path.join(__dirname, '..', 'src');
const src = fs.readdirSync(path.join(dir, 'app')).filter(f => f.endsWith('.js')).sort().map(f => fs.readFileSync(path.join(dir, 'app', f), 'utf8')).join('\n');
const I18N = new Function(fs.readFileSync(path.join(dir, 'i18n.js'), 'utf8') + '; return I18N;')();
const tpl = fs.readFileSync(path.join(dir, 'template.html'), 'utf8');
const LANGS = ['de', 'en', 'fr', 'es'];
const game = new Set(), menu = new Set();
// Game language: tg()/tng(), tr(<language>, 'key'), I18N[<language>].key, the PU table (04c-rules-powerups.js), and keys chosen in code.
for (const m of src.matchAll(/\btg\('([A-Za-z0-9_]+)'/g)) game.add(m[1]);
for (const m of src.matchAll(/\btng\('([A-Za-z0-9_]+)'/g)) { game.add(m[1]); game.add(m[1] + '_1'); }
for (const m of src.matchAll(/\btrn?\([^,()]+(?:\([^()]*\))?, '([A-Za-z0-9_]+)'/g)) game.add(m[1]);
for (const m of src.matchAll(/\bI18N\[\w+\]\.([A-Za-z0-9_]+)/g)) game.add(m[1]);
for (const m of src.matchAll(/(?:name|short|desc|when|why): '(pu[A-Z][A-Za-z0-9_]*)'/g)) game.add(m[1]);   // why: reasons of puUsableAt
['trueWord', 'falseWord', 'statCatX', 'statCatAllX', 'puTurboShow', 'puExtraShow', 'puSecondShowAll'].forEach(k => game.add(k));   // PU_SHOW in 08b-powerups.js
// Mode table (04a-modes.js): the name is shown on the start card (game), short name and explanation in the menu only;
// the mode's own power-up texts (puDesc) on the game screen.
const modes = fs.readFileSync(path.join(dir, 'app', '04a-modes.js'), 'utf8');
for (const m of modes.matchAll(/\blabel: '([A-Za-z0-9_]+)'/g)) game.add(m[1]);
for (const m of modes.matchAll(/\b(?:short|desc): '([A-Za-z0-9_]+)'/g)) menu.add(m[1]);
for (const m of modes.matchAll(/\bpuDesc: \{([^}]*)\}/g)) for (const k of m[1].matchAll(/'([A-Za-z0-9_]+)'/g)) game.add(k[1]);
// Menu (always German): t()/tn() and keys chosen in code.
for (const m of src.matchAll(/\bt\('([A-Za-z0-9_]+)'/g)) menu.add(m[1]);
for (const m of src.matchAll(/\btn\('([A-Za-z0-9_]+)'/g)) { menu.add(m[1]); menu.add(m[1] + '_1'); }
['aiPrompt', 'aiPromptMixed', 'typeOpen', 'typeMC', 'typeTF'].forEach(k => menu.add(k));
// Editor bar (13b-fxedit.js): t('fxKind_' + kind)
['formula', 'chem', 'code', 'music'].forEach(k => menu.add('fxKind_' + k));
['formula', 'chem'].forEach(k => menu.add('fxAsk_' + k));
// Template: elements inside a data-game section follow the game language (applyStaticI18n), all others are menu.
const re = /<(\/?)([a-z][a-z0-9]*)\b([^>]*?)(\/?)>/gi, stack = [], VOID = new Set(['img', 'input', 'br', 'meta', 'link', 'source', 'hr']);
let m;
while ((m = re.exec(tpl))) {
  const [, close, tag, attrs, self] = m;
  if (close) { while (stack.length && stack.pop().tag !== tag.toLowerCase()); continue; }
  const inGame = /\sdata-game\b/.test(attrs) || stack.some(x => x.game);
  for (const k of attrs.matchAll(/data-i18n(?:-aria|-title)?="([A-Za-z0-9_]+)"/g)) (inGame ? game : menu).add(k[1]);
  if (!self && !VOID.has(tag.toLowerCase())) stack.push({ tag: tag.toLowerCase(), game: /\sdata-game\b/.test(attrs) });
}
let bad = 0;
const problem = (...x) => { bad++; console.log(...x); };
const missDe = [...new Set([...game, ...menu])].filter(k => I18N.de[k] == null);
if (missDe.length) problem('de MISSING', missDe.join(' '));
for (const l of LANGS.slice(1)) {
  const missing = [...game].filter(k => I18N[l][k] == null);
  if (missing.length) problem(l, 'MISSING game text', missing.join(' '));
  const menuOnly = Object.keys(I18N[l]).filter(k => !game.has(k) && menu.has(k));
  if (menuOnly.length) problem(l, 'menu text is German only, delete:', menuOnly.join(' '));
  // placeholders of every translation compared with German
  for (const k of Object.keys(I18N[l])) {
    const a = ((I18N.de[k] || '').match(/\{\w+\}/g) || []).sort().join(), b = (I18N[l][k].match(/\{\w+\}/g) || []).sort().join();
    if (a !== b) problem(l, 'PLACEHOLDER', k, a, '|', b);
  }
}
for (const l of LANGS) {
  const unused = Object.keys(I18N[l]).filter(k => !game.has(k) && !menu.has(k));
  if (unused.length) console.log(l, 'unused', unused.join(' '));
}
console.log('game texts:', game.size, '(de/en/fr/es) · menu texts:', [...menu].filter(k => !game.has(k)).length, '(de)', bad ? '· PROBLEMS' : '· all complete');
process.exitCode = bad ? 1 : 0;
