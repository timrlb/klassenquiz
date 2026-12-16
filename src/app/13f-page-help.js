// ------------------------------------------------------ menu page "So geht's" (B12, Etappe 9)
// The whole game on one page for colleagues who open the app for the first time, in short steps; the keyboard shortcuts (B10)
// are only explained here. Menu texts, German only. The start card links here on the very first start (welcome line).
PAGES.help = function () {
  const step = (ic, title, text) => h('div', { class: 'help-step' }, icon(ic), h('div', null, h('div', { class: 'help-title' }, title), h('p', null, text)));
  const keys = [[t('keySpaceName'), t('keySpace')], ['1 – 6', t('keyTeam')], ['0', t('keyNone')], ['A – F', t('keyOpt')], ['W', t('keyPass')], ['N', t('keyNoAns')], ['Z', t('keyUndo')], ['Esc', t('keyEsc')]];
  const body = h('div', { class: 'help' },
    h('div', { class: 'msec' }, h('div', { class: 'mlist help-list' },
      step('play', t('helpStartT'), t('helpStart')),
      step('next', t('helpTurnT'), t('helpTurn')),
      step('undo', t('helpFixT'), t('helpFix')),
      step('trophy', t('helpEndT'), t('helpEnd')))),
    h('div', { class: 'msec' }, h('div', { class: 'msec-head' }, h('div', { class: 'msec-title' }, t('helpMoreTitle'))), h('div', { class: 'mlist help-list' },
      step('star', t('helpRulesT'), t('helpRules')),
      step('eye', t('helpBeamerT'), t('helpBeamer')),
      step('folder', t('helpDataT'), t('helpData')))),
    h('div', { class: 'msec' }, h('div', { class: 'msec-head' }, h('div', { class: 'msec-title' }, t('helpKeysTitle'))),
      h('div', { class: 'mlist help-keys' }, keys.map(([key, what]) => h('div', { class: 'help-key' }, h('kbd', null, key), h('span', null, what))))));
  return { title: t('help'), body };
};
