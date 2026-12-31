'use strict';
// The one question before something of theirs is written down: may it be? Not when they keep no history, not in a private
// session, and not in what is left of the account before. Then it stays in memory until Bob is closed, and on the disk is
// only what was made. Whoever keeps something asks here, so that nobody forgets one of the three.
module.exports = ({ settings, agent, talk } = {}) => () =>
  settings?.get('keepUndo') === 0 || !!agent?.assistPrivate?.() || !!talk?.fromPreviousAccount?.();
