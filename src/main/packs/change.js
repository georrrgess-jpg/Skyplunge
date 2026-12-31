'use strict';
// One word instead of another in a text that is there already, see ../reword.js.
const { change } = require('../reword');

module.exports = {
  order: 21,
  when: /\b(?:change|replace|correct|swap)\b.{1,80}\b(?:to|with|into|for|by|say)\b|\b(?:typos?|misspel\w*|instead of|wrong word|spelling mistakes?)\b|\b(?:take|cut|leave|cross|strike) out\b|\b(?:remove|delete)\b.{0,30}\b(?:words?|sentences?|commas?|line)\b/i,
  section: '# Changing words\nchange OLD => NEW   only those words in the text that has the cursor, checked; nothing behind => takes them out, +all takes every one. Do not write a text anew for a few words.',
  ops: {
    change: {
      hands: true,
      keys: true,
      parse(rest, unescapeText) {
        const all = /\s\+all\s*$/i.test(rest), m = /^\s*([^]+?)\s*=>\s*([^]*?)\s*$/.exec(rest.replace(/\s\+all\s*$/i, ''));
        if (!m) throw new Error('change needs the words that are there, =>, and the new ones');
        const plain = (s) => { const q = /^(?:"([^"]+)"|“([^”]+)”)$/.exec(s); return (unescapeText || String)(q ? q[1] || q[2] : s); };
        return { old: plain(m[1]), text: m[2] ? plain(m[2]) : '', every: all };
      },
      describe: ({ old }) => `Changing “${old.replace(/\s+/g, ' ').slice(0, 30)}”`,
      async run(bob, { old, text, every }, { batch, at }) {
        await bob.landed();
        await change(bob, old, text, { signal: batch.signal, notes: batch.notes, at, every });
      },
    },
  },
};
