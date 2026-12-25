'use strict';
// Several things for learning may be open at once: an explanation on the board, a quiz, an exam, a worksheet, a guide. "Next",
// "why" and "B" could be about each of them, so the one they had to do with last is asked first.
const all = new WeakMap(); // by agent: there is one of him

/** @returns { add, later } for the parts of one Bob */
module.exports = (agent) => {
  if (!all.has(agent)) {
    const open = new Map();
    let asking = false;
    all.set(agent, {
      /** @param at() when they last had to do with it, 0 while it is not open  @param takes(text, about) whether a sentence means something to it */
      add: (name, one) => void open.set(name, one),
      has: (name) => open.has(name),
      /** Whether something else, that they had to do with after `name`, takes this sentence. */
      later(name, text, about = {}) {
        if (asking) return false; // the others ask each other as well
        asking = true;
        try {
          const mine = open.get(name)?.at() || 0;
          return [...open].some(([other, one]) => other !== name && one.at() > mine && one.takes(text, about));
        } finally {
          asking = false;
        }
      },
    });
  }
  return all.get(agent);
};
