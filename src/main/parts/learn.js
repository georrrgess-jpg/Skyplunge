'use strict';
// What study cards, worksheets and study guides have in common: where the material comes from, one question to the model
// answered as data, how a subject looks, and drawings among the words. It has no page and hears nothing itself.
const { Once } = require('../text/once');
const { subject, figure } = require('../learn/look');
const { plain, spoken } = require('../learn/words');

module.exports = (ctx) => {
  const { agent, talk, settings } = ctx;
  const once = new Once({ socket: agent.socket, settings, session: () => agent.thrift?.session, spend: (usd, kind, session) => talk.addCost(usd, true, null, kind, session) });
  return { once, source: require('../learn/source')(ctx), subject, figure, plain, spoken };
};
