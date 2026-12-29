'use strict';
// Keep this distinct from remembered facts and requests about the whole PC.
const { voice } = require('../daily/common');
module.exports = ({ app, talk, electron }) => {
  function usage() {
    const { current, answer } = require('../pc/footprint');
    try { return answer(current(app, (electron || require('electron')).BrowserWindow)); }
    catch { return answer(null); }
  }
  voice(talk, 'footprint', { order: 1.01, brief: 'report Bob’s private RAM use', match(text, info = {}) {
    if (info.wasAsked || info.practice) return;
    const words = text.trim().replace(/^(?:(?:hey )?bob[ ,]+|please )+/i, '').replace(/[.?!]+$/, '');
    if (/^(?:how much (?:ram|memory) (?:are you using|do you use|is bob using|does bob use)(?: right now)?|(?:show me |what(?:’s|'s| is) )?(?:your|bob's) (?:ram|memory) (?:usage|use|footprint))$/i.test(words))
      return { care:'certain', run:() => ({ answer:usage() }) };
  } });
  return { usage };
};
