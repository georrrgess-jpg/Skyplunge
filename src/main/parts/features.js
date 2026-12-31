'use strict';
// Opens what Bob has under whatever name they give it, see ../features.js, and lets the model do so as well.
const { FEATURES, understand, helpFor } = require('../features');
const { voice } = require('../daily/common');
const pack = require('../packs/features');
const { fitting } = require('../packs/abilities');

// What only the user may ask for in their own words: a page or a mail that the model has read must not get at it this way.
const THEIRS = /(?:^|\b(?:and|then|please|also)\s+|,\s*)(?:delet\w*|remov\w*|eras\w*|forget|clear|empty|wipe|trash|bin|get rid|throw|cancel|send|e?-?mail|text|call|share|invite|buy|pay|order|book|sign|log ?in|password|install|uninstall|turn off|shut ?down|restart|format|reset|undo|move|rename|copy)\b/i;

module.exports = (ctx) => {
  const { talk, home, agent } = ctx;
  const heard = new Set(); // against going round in circles

  // The private route runs before general questions and keeps the exchange
  // out of model history. Home also calls run() directly, ignoring its return.
  voice(talk, 'featureHelp', {
    order: 7.2, brief: true, own: true,
    match(text, { wasAsked, practice } = {}) {
      if (wasAsked || practice) return null;
      const answer = helpFor(text);
      if (!answer) return null;
      return { care: 'soon', run: () => {
        talk.emit('caption', { kind: 'done', text: answer, voice: '' });
        return true;
      } };
    },
  });

  function open(f) {
    if (!f.page) return { answer: f.says };
    home.open(f.page);
    ctx.parts.placing?.about('home');
    agent.remember?.('bob', `(${f.name.charAt(0).toUpperCase()}${f.name.slice(1)} is open in my window)`);
    return { answer: f.says };
  }

  talk.use({
    heeds: 'all', order: 70, // whoever knows better what it is about has been asked before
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
  let done = null; // the job that spoke, and what it has said: once each, and never in circles
  /** One plain sentence of the model's, for the quick ways of this PC. @returns a note for the model */
  pack.say = async (sentence) => {
    const goal = agent.wish || '', at = done?.of === talk.request && done?.goal === goal ? done : (done = { of: talk.request, goal, said: new Set() }), key = sentence.toLowerCase();
    if (THEIRS.test(sentence) || !fitting(sentence).length) throw new Error('bob say is only for what stands in its list, and never deletes, sends or pays. Do it the usual way');
    if (at.said.has(key) || at.said.size > 3 || at.busy) throw new Error('that was tried already. Do it another way');
    at.said.add(key);
    at.busy = true;
    try {
      for (const skill of talk.skillsFor(sentence, { running: false, wasAsked: false, spoken: false, brought: true })) {
        const told = await skill.run();
        if (!told) continue;
        const line = told === true ? '' : String(told.answer || told.given || '').replace(/\s+/g, ' ').slice(0, 500);
        if (/^Ask me directly/.test(line)) break;
        return line ? `Your own tool did it and says: “${line}”` : 'Your own tool has it now.';
      }
    } finally {
      at.busy = false;
    }
    throw new Error('none of your own tools understood that sentence. Do it the usual way');
  };
  return { open };
};
