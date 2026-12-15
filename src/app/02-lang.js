// @ts-check
// ----------------------------------------------------------------- i18n
// The app's name is the same in every language.
const APP_NAME = 'Klassenquiz';
// Two languages: the menu (and every teacher dialog) is always German; the game itself
// (board, question card, banners, ceremony) speaks the language of the current quiz.
const lang = 'de';
const LANG_NAMES_DE = { de: 'Deutsch', en: 'Englisch', fr: 'Französisch', es: 'Spanisch' };
function gameLang() { return typeof quiz !== 'undefined' && quiz && LANGS.includes(quiz.lang) ? quiz.lang : 'de'; }
function tr(l, key, vars) {
  let s = I18N[l] && I18N[l][key];
  if (s == null) s = I18N.de[key];
  if (s == null) s = key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return s;
}
function trn(l, key, n, vars) {
  const one = n === 1 && ((I18N[l] && I18N[l][key + '_1'] != null) || I18N.de[key + '_1'] != null);
  return tr(l, one ? key + '_1' : key, Object.assign({ n }, vars || {}));
}
function t(key, vars) { return tr(lang, key, vars); }
function tn(key, n, vars) { return trn(lang, key, n, vars); }
function tg(key, vars) { return tr(gameLang(), key, vars); }
function tng(key, n, vars) { return trn(gameLang(), key, n, vars); }
function applyStaticI18n() {
  const gl = gameLang();
  document.documentElement.lang = lang;
  /** @param {string} sel */
  const all = sel => /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(sel));
  all('[data-game]').forEach(el => { el.lang = gl; });
  /** @param {HTMLElement} el */
  const pick = el => (el.closest('[data-game]') ? tg : t);
  all('[data-i18n]').forEach(el => { el.textContent = pick(el)(el.dataset.i18n); });
  all('[data-i18n-title]').forEach(el => { el.title = pick(el)(el.dataset.i18nTitle); });
  all('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', pick(el)(el.dataset.i18nAria)); });
}
// Language of a quiz without a stored language (older files): a quick look at its most common little words.
const LANG_HINTS = {
  de: 'der die das und ist nicht ein eine mit von zu den im auf für sich auch wie wer was welche welcher welches wird sind oder',
  en: 'the and is are of to in you was were what which who this that with for it does do how why your',
  fr: 'le les et est une des du qui dans pour pas avec au ce sont où quel quelle vrai faux',
  es: 'el los las y es una del por para con se lo no está son cuál qué verdadero falso'
};
function guessLang(q) {
  const words = (q.topic + ' ' + q.categories.map(c => c.name + ' ' + c.items.map(it => fxText(it.q) + ' ' + (it.opts || []).map(o => fxText(o.t)).join(' ')).join(' ')).join(' ')).toLowerCase().match(/[a-zäöüßàâçéèêëîïôûùœñáíóú]+/g) || [];
  const score = {}, sets = {};
  LANGS.forEach(l => { score[l] = 0; sets[l] = new Set(LANG_HINTS[l].split(' ')); });
  words.forEach(w => LANGS.forEach(l => { if (sets[l].has(w)) score[l]++; }));
  const best = LANGS.slice().sort((a, b) => score[b] - score[a])[0];
  return score[best] > 0 ? best : 'de';
}

