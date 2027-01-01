'use strict';
// What is said about the window in front: certain tabs of a browser, closed and brought back, and a search with the
// box that a site or a program has itself. The pieces are ../desk/tab-talk.js, ../desk/sure-tabs.js and ../talk/here-search.js.
const { TabTalk } = require('../desk/tab-talk');
const { told } = require('../desk/sure-tabs');
const { HereSearch } = require('../talk/here-search');
const { plan } = require('../local');
const { short } = require('../outline');

module.exports = (ctx) => {
  const { agent, talk } = ctx, tabs = new TabTalk({ talk, agent });
  talk.use(tabs);
  const search = new HereSearch({ talk, agent, knows: (text) => plan(text, talk.env).steps.length > 0 });
  talk.use(search);
  // "This tab" is the one that was in front when they had said it, and not the one that is there once it is understood.
  const { speechEnd, submit } = talk;
  talk.speechEnd = function (...args) {
    if (this.speaking) tabs.tabs.listen();
    return speechEnd.apply(this, args);
  };
  talk.submit = function (text, about = {}, ...rest) {
    if (!about?.spoken) tabs.tabs.listen();
    tabs.tabs.said = String(text || '');
    return submit.call(this, text, about, ...rest);
  };
  // "Undo that" has one order for everything he did (see last.js), and there a closed tab is brought back by what is known of it here.
  const { keep } = tabs.tabs;
  let turn = null;
  tabs.tabs.keep = function (it) {
    keep.call(this, it);
    if (agent.running || (turn !== null && turn === this.turn)) return; // several at once come back at once
    turn = this.turn;
    ctx.parts?.last?.note({ tab: true, label: `open “${short(it.name, 50)}” again`, back: async () => {
      const done = await tabs.doing('Bringing the tab back', async (signal) => tabs.back(await this.reopen({ signal })));
      return done?.answer || 'I couldn’t bring that tab back.';
    } });
  };
  // "The wrong one", said of a tab that he has just closed, needs no question what was wrong with it.
  const { wrong } = talk, hear = wrong?.hear;
  if (hear) wrong.hear = (text, about) => (!talk.asked && tabs.brings(text) ? null : hear.call(wrong, text, about));
  // "Go to the tab with the invoice" can fit several as well, and the answer comes here.
  const desk = ctx.parts?.desk?.tabs;
  if (desk) desk.many = (name, hits) => told(tabs.tabs.asks('go', name, hits.map(({ w, tab }) => ({ ...tab, w }))));
  return { tabs, search };
};
