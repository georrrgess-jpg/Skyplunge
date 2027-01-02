'use strict';
// He has just said how long the eggs take, and hears "right, they're in": the time runs at once, without a model, and he says
// how long it is. Whatever is not clear goes on to the model as before. See sense/begun.js.
const { lengthIn, begun, bare, forWhat, spanText } = require('../sense/begun');
const { voice } = require('../daily/common');

const FRESH_MS = 12 * 60e3, LONG_MS = 45 * 60e3; // water has to boil first

module.exports = (ctx) => {
  const { talk, agent } = ctx;
  /** The last answer that named a length, if nothing else has been spoken of since. */
  function last() {
    const h = (agent.history || []).filter((x) => x.role === 'user' || x.role === 'bob');
    for (let i = h.length - 1, left = 2; i > 0 && left; i--) {
      if (h[i].role !== 'bob' || h[i - 1]?.role !== 'user') continue;
      left--;
      const length = lengthIn(h[i - 1].text, h[i].text);
      if (length) return { ...length, question: h[i - 1].text, at: h[i].at, next: left === 1 };
    }
    return null;
  }
  let started = 0; // the answer whose time runs already

  voice(talk, 'begun', {
    order: 0.513, brief: 'start the time that he has just named',
    match(text, info = {}) {
      if (info.running || info.wasAsked || agent.running || agent.approval) return null;
      const short = bare(text);
      if (short) return { care: 'certain', run: async () => (await talk.submit(`set a timer for ${spanText(short.ms)} for the ${short.what}`), true) };
      const is = begun(text), a = is && last(), age = a && Date.now() - a.at;
      if (!a || a.at === started || age > (is.plain || a.next ? LONG_MS : FRESH_MS)) return null;
      const ms = Math.round((a.ms - is.ago) / 1000) * 1000;
      if (ms < 5000) return null;
      return { care: 'certain', run: async () => {
        started = a.at;
        const what = forWhat(a.question);
        await talk.submit(`set a timer for ${spanText(ms)}${what ? ` for the ${what}` : ''}`);
        return true;
      } };
    },
  });
  return { last };
};
