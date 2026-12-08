const fs = require('fs');
// Checks that every key used in src/app/*.js and template.html exists in all four languages, lists unused keys,
// and compares {placeholders} with English. Usage: node tools/check_i18n.js
const path = require('path'), dir = path.join(__dirname, '..', 'src');
const src = fs.readdirSync(path.join(dir, 'app')).filter(f => f.endsWith('.js')).sort().map(f => fs.readFileSync(path.join(dir, 'app', f), 'utf8')).join('\n');
const I18N = new Function(fs.readFileSync(path.join(dir, 'i18n.js'), 'utf8') + '; return I18N;')();
const tpl = fs.readFileSync(path.join(dir, 'template.html'), 'utf8');
const used = new Set();
for (const m of src.matchAll(/\b(?:t|tg)\('([A-Za-z0-9_]+)'/g)) used.add(m[1]);
for (const m of src.matchAll(/\btr\([a-zA-Z.' |]+, '([A-Za-z0-9_]+)'/g)) used.add(m[1]);
for (const m of src.matchAll(/\b(?:tn|tng)\('([A-Za-z0-9_]+)'/g)) { used.add(m[1]); used.add(m[1] + '_1'); }
// Power-up texts are named in the PU table (src/app/08b-powerups.js): name, short label, description.
for (const m of src.matchAll(/(?:name|short|desc|descAll|when): '(pu[A-Z][A-Za-z0-9_]*)'/g)) used.add(m[1]);
for (const m of tpl.matchAll(/data-i18n(?:-aria|-title)?="([A-Za-z0-9_]+)"/g)) used.add(m[1]);
['jokerX2','langSelf','aiPrompt','aiPromptMixed','trueWord','falseWord','typeOpen','typeMC','typeTF','statCatX','statCatAllX'].forEach(k=>used.add(k)); used.delete('jokerX');
let bad = 0;
for (const l of Object.keys(I18N)) {
  const missing = [...used].filter(k => I18N[l][k] == null);
  const extra = Object.keys(I18N[l]).filter(k => !used.has(k));
  if (missing.length) { bad++; console.log(l, 'MISSING', missing.join(' ')); }
  if (extra.length) console.log(l, 'unused', extra.join(' '));
  // placeholder consistency vs en
  for (const k of Object.keys(I18N.en)) { const a = (I18N.en[k].match(/\{\w+\}/g)||[]).sort().join(); const b = ((I18N[l][k]||'').match(/\{\w+\}/g)||[]).sort().join(); if (a !== b) { bad++; console.log(l, 'placeholder mismatch', k, a, '|', b); } }
}
console.log('keys used:', used.size, bad ? 'PROBLEMS' : 'all languages complete');
