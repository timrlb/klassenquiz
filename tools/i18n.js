// Edits src/i18n.js and writes it back with sorted keys (the file's canonical form).
//   node tools/i18n.js set <key> "<de>" "<en>" "<fr>" "<es>"
//   node tools/i18n.js del <key> [<key> ...]
//   node tools/i18n.js get <key>
// For plural forms add a second key with the suffix _1 (used by tn()/tng() when n === 1).
const fs = require('fs'), path = require('path');
const file = path.join(__dirname, '..', 'src', 'i18n.js');
const I18N = new Function(fs.readFileSync(file, 'utf8') + '; return I18N;')();
const LANGS = ['de', 'en', 'fr', 'es'];
const [cmd, key, ...rest] = process.argv.slice(2);
if (cmd === 'get') { LANGS.forEach(l => console.log(l + ': ' + JSON.stringify(I18N[l][key]))); process.exit(0); }
if (cmd === 'set') {
  if (rest.length !== 4) { console.error('set needs four texts: de en fr es'); process.exit(1); }
  LANGS.forEach((l, i) => { I18N[l][key] = rest[i]; });
} else if (cmd === 'del') {
  [key, ...rest].forEach(k => LANGS.forEach(l => { delete I18N[l][k]; }));
} else { console.error('usage: set|del|get'); process.exit(1); }
fs.writeFileSync(file, 'const I18N = {\n' + LANGS.map(l => l + ': {\n' + Object.keys(I18N[l]).sort().map(k => '  ' + k + ': ' + JSON.stringify(I18N[l][k])).join(',\n') + '\n}').join(',\n') + '\n};\n');
console.log(cmd, key, 'ok');
