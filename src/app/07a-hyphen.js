// @ts-check
// ---------------------------------------------------------------- hyphenation of category labels
// Tim, 20.12.2026: a long word like "Naturwissenschaften" in a narrow category head goes on two lines ("Naturwissen-schaften")
// instead of shrinking to a tiny font; never a short rest like "Actionfil-me": at least 4 letters on each side. Our own rules
// instead of the browser's `hyphens:auto`, so the iPad, Windows and Firefox break the same way and the break can be chosen
// for the whole word (the browser breaks as late as the line allows, e.g. "Naturwissenschaf-ten"). Syllable rules of the
// quiz language: between vowels the last consonant (or an onset like "tr", "schr", "sp") starts the next syllable, doubled
// consonants are split (Spanish keeps "ll" and "rr", French "gn"); never between vowels. Of all syllable breaks the one at
// the largest consonant cluster wins (in compounds the parts meet there: "Welt|geschichte", "Wirtschafts|lehre"), then the
// one that splits the word most evenly. Only used where a label would otherwise shrink a lot (fitBoard in 07-board.js).
const HY_VOWELS = 'aeiouyäöüéèêëàâáíìîïóòôúùûœæ', HY_MIN = 4;
const HY_OBSTRUENT = ['b', 'c', 'd', 'f', 'g', 'k', 'p', 't', 'v', 'ph', 'th', 'sch'];
/** Splits a lowercase word into units: vowel groups and consonants ("sch", "ch", "ck", "ph", "th", "qu" as one), doubled
 * consonants marked. @param {string} w @param {string} lang @returns {{ s: string, v: boolean, dbl?: boolean, at: number }[]} */
function hyUnits(w, lang) {
  const out = []; let i = 0;
  const multi = ['sch', 'ch', 'ck', 'ph', 'th', 'qu'].concat(lang === 'es' ? ['ll', 'rr'] : lang === 'fr' ? ['gn'] : []);
  while (i < w.length) {
    if (HY_VOWELS.includes(w[i])) { let j = i; while (j < w.length && HY_VOWELS.includes(w[j])) j++; out.push({ s: w.slice(i, j), v: true, at: i }); i = j; continue; }
    const m = multi.find(x => w.startsWith(x, i));
    if (m) { out.push({ s: m, v: false, at: i }); i += m.length; continue; }
    out.push({ s: w[i], v: false, at: i, dbl: w[i + 1] === w[i] }); i++;
  }
  return out;
}
/** Where a word breaks best, as the number of letters before the break, or 0 if nowhere (too short, or no good break with
 * at least 4 letters on each side). @param {string} word @param {string} [lang] */
function hyphenPoint(word, lang) {
  const w = word.toLowerCase(), n = w.length;
  if (n < 2 * HY_MIN || !/^[\p{L}]+$/u.test(w)) return 0;
  const u = hyUnits(w, lang || 'de');
  let best = 0, bestScore = -Infinity;
  for (let a = 0; a < u.length; a++) {
    if (!u[a].v) continue;
    let b = a + 1; while (b < u.length && !u[b].v) b++;
    if (b >= u.length) break;
    const cl = u.slice(a + 1, b); if (!cl.length) continue;   // the consonants between two vowel groups
    let k = cl.length - 1;                                    // the last one starts the next syllable ...
    const last = cl[k].s, prev = cl[k - 1] && cl[k - 1].s;
    if ((last === 'r' || last === 'l') && prev && HY_OBSTRUENT.includes(prev)) k--;   // ... or an onset like "tr", "bl", "schr"
    if (cl[k - 1] && cl[k - 1].s === 's' && ['p', 't'].includes(cl[k].s)) k--;      // "sp", "st", "spr", "str"
    let at = cl[k].at, units = cl.length, dbl = false;
    // a doubled consonant at the end of the cluster is split in the middle ("wis-sen", "Ret-ter") and counts once
    if (k === cl.length - 1 && cl[k].s.length === 1 && cl[k - 1] && cl[k - 1].s === cl[k].s) { dbl = true; units--; }
    cl.forEach((c, i) => { if (c.dbl && cl[i + 1] && cl[i + 1].s === c.s && !(dbl && i === cl.length - 2)) units--; });
    if (at < HY_MIN || n - at < HY_MIN) continue;
    const score = units - (dbl ? 0.5 : 0) - 0.2 * Math.abs(at + 1 - (n - at));
    if (score > bestScore) { bestScore = score; best = at; }
  }
  return best;
}
/** The label with one soft hyphen in each long word, where it breaks best; the browser only breaks there when the word does
 * not fit, and then shows the hyphen. A word with a hyphen of its own ("Lieblings-essen") breaks only there: whoever
 * does not like a break sets it like that (Tim, 20.12.2026: "einfach selbst mit Bindestrich trennen"). @param {string} text
 * @param {string} [lang] */
function hyphenateLabel(text, lang) {
  return text.split(/(\s+)/).map(tok => tok.includes('-') ? tok
    : tok.replace(/[\p{L}]{8,}/gu, wd => { const p = hyphenPoint(wd, lang); return p ? wd.slice(0, p) + '\u00ad' + wd.slice(p) : wd; })).join('');
}
