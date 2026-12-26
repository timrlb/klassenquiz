const fs = require('fs'), path = require('path');
// Large blurs slow the game down: Safari works some of them out anew for every picture, and backdrop-filter on full-screen layers took
// up to 2 GB in Firefox (Dec 2026, docs/design.md "Flüssig und sparsam"). Usage: node tools/check_css.js
// Reports every backdrop-filter and every blur of LIMIT px or more in src/style/*.css, except the rules in ALLOWED.
const LIMIT = 8;
// file + end of the selector: why it may stay
const ALLOWED = [
  ['04-question.css', '.modal.open) .app', 'the board behind an open layer; it stands still there'],
  ['08-teacher-key.css', '.k-veil>.k-sol,.qe-veil>.qe-veil-in', 'small covered solutions, nothing moves'],
];
const dir = path.join(__dirname, '..', 'src', 'style'), found = [];
// a size without px (vmax, var(--x)) cannot be judged and counts as large
const large = v => { const px = v.match(/([\d.]+)px/); return !px || parseFloat(px[1]) >= LIMIT; };
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.css')).sort()) {
  const css = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, sel, body] of css.matchAll(/([^{};]*)\{([^{}]*)\}/g)) {
    const s = sel.trim(), blurs = [...body.matchAll(/\bblur\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g)].map(m => m[1]);
    if (!/backdrop-filter\s*:/.test(body) && !blurs.some(large)) continue;
    if (/backdrop-filter\s*:/.test(body) || !ALLOWED.some(([file, end]) => file === f && s.endsWith(end))) found.push([f, s]);
  }
}
for (const [f, s] of found) console.log('FEHLER: Große Unschärfe in ' + f + ', ' + s + ': Safari rechnet sie womöglich bei jedem Bild neu. Als Farbverlauf malen (Beispiel: .aurora) oder in tools/check_css.js mit Begründung erlauben.');
if (!found.length) console.log('Keine neuen großen Unschärfen');
process.exit(found.length ? 1 : 0);
