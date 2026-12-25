'use strict';
// "Type it out like a person": gives the typing its keyboard, shows on the bar how long it still
// takes, and hears "faster", "pause" or "put the rest in" meanwhile. The typing is in ../pen.
const { Pen } = require('../pen/pen');
const { steering } = require('../pen/steer');
const { isBrowser } = require('../apps');
const { toRich } = require('../markup');
const pack = require('../packs/live-typing');

const SAID = { faster: 'Faster.', slower: 'Slower.', wait: 'I’ll wait. Say go on.', on: '', rest: '' };

module.exports = (ctx) => {
  const { agent, input, settings, talk, uia } = ctx;
  const pen = new Pen({
    input, settings,
    before: (text) => uia?.before?.(text) ?? null,
    // The shortcuts of Word are others where Windows speaks another language.
    english: () => /^en\b/i.test(Intl.DateTimeFormat().resolvedOptions().locale),
    agent: {
      app: () => agent.appInFront(),
      inBrowser: () => isBrowser(agent.front()),
      insert: (text, signal) => agent.insert(toRich(text), signal),
    },
  });
  pen.on('state', (label) => agent.running && agent.emit('state', 'acting', label));
  talk.use?.({
    order: 13, // before anything else that "pause", "go on" or "faster" could mean
    match(text) {
      if (!pen.now) return null;
      const how = steering(text);
      return how ? { care: 'now', run: async () => (pen.steer(how) ? { answer: SAID[how] } : null) } : null;
    },
  });
  pack.pen = pen;
  return { pen };
};
