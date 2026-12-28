'use strict';
// What is said about the browser in front: certain tabs of it, closed and brought back.
// The pieces are ../desk/tab-talk.js and ../desk/sure-tabs.js.
const { TabTalk } = require('../desk/tab-talk');
const { told } = require('../desk/sure-tabs');

module.exports = (ctx) => {
  const { agent, talk } = ctx, tabs = new TabTalk({ talk, agent });
  talk.use(tabs);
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
  // "Go to the tab with the invoice" can fit several as well, and the answer comes here.
  const desk = ctx.parts?.desk?.tabs;
  if (desk) desk.many = (name, hits) => told(tabs.tabs.asks('go', name, hits.map(({ w, tab }) => ({ ...tab, w }))));
  return { tabs };
};
