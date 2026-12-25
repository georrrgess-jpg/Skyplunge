'use strict';
// Opens what Bob has under whatever name they give it, see ../features.js, and lets the model do so as well.
const { FEATURES, understand } = require('../features');
const pack = require('../packs/features');

module.exports = (ctx) => {
  const { talk, home, agent } = ctx;
  const heard = new Set(); // against going round in circles

  function open(f) {
    if (!f.page) return { answer: f.says };
    home.open(f.page);
    ctx.parts.placing?.about('home');
    agent.remember?.('bob', `(${f.name.charAt(0).toUpperCase()}${f.name.slice(1)} is open in my window)`);
    return { answer: f.says };
  }

  talk.use({
    order: 70, // whoever knows better what it is about has been asked before
    match(text, about = {}) {
      if (about.wasAsked || heard.has(text)) return null;
      const got = understand(text);
      if (!got) return null;
      if (!got.rest) return { care: 'soon', run: async () => open(got.feature) };
      // "...and make one on cells": whoever does that, does it.
      heard.add(got.rest);
      try {
        const other = [...talk.skillsFor(got.rest, about)][0];
        if (other) return other;
      } finally {
        heard.delete(got.rest);
      }
      return { care: 'soon', run: async () => {
        open(got.feature);
        agent.note(`They named your own feature ${got.feature.name}, which is open in your window now. What they want of it: “${got.rest}”`);
        return null; // the model goes on with it
      } };
    },
  });

  pack.open = (key) => {
    const f = FEATURES.find((x) => x.key === key || x.page === key);
    if (!f?.page) throw new Error(`there is no page "${key}". There are: ${FEATURES.filter((x) => x.page).map((x) => x.page).join(', ')}`);
    open(f);
    return f;
  };
  return { open };
};
