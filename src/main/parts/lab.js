'use strict';
// Discover: pictures one can go into, with handles that drive a small true model. What the topics tell is in ../lab/topics,
// how one is made for any other topic in ../lab/maker, what is said about them in ../lab/phrases. Here they get their page
// and their voice; the picture itself is drawn and reckoned in the window (renderer/home/lab.js), which tells what one sees.
const path = require('path');
const lab = require('../lab');
const { Kept } = require('../lab/store');

module.exports = (ctx) => {
  const { app, home, settings, onQuit } = ctx;
  const kept = new Kept(path.join(app.getPath('userData'), 'discover.json'), ctx.lab);
  const made = () => [];
  const topicOf = (id) => lab.topics().find((x) => x.id === id) || made().find((x) => x.id === id) || null;
  const card = (x) => { const s = kept.of(x.id); return { ...x, tour: undefined, notice: undefined, simple: undefined, tries: (x.tries || []).length, seen: s?.at || 0, done: s?.tries.length || 0, words: x.words || '' }; };
  const view = () => ({ topics: lab.topics().map(card), made: made().map(card), making: null, hasKey: !!settings.key(), undo: !!kept.bin, show: null });
  home.page('lab', {
    view,
    topic(id) { const x = topicOf(String(id)); return x && { ...lab.ready(x), kept: kept.of(x.id) }; },
    here() {}, left() {}, done() {},
  });
  onQuit?.(() => kept.close());
  return { kept, view };
};
