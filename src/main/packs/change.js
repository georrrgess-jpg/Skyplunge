'use strict';
// One word instead of another in a text that is there already, see ../reword.js.
const { change, mark } = require('../reword');

const plain = (s, unescapeText) => { const q = /^(?:"([^"]+)"|“([^”]+)”)$/.exec(s); return (unescapeText || String)(q ? q[1] || q[2] : s); };

module.exports = {
  order: 21,
  when: /\b(?:change|replace|correct|swap)\b.{1,80}\b(?:to|with|into|for|by|say)\b|\b(?:typos?|misspel\w*|instead of|wrong word|spelling mistakes?)\b|\b(?:take|cut|leave|cross|strike) out\b|\b(?:remove|delete)\b.{0,30}\b(?:words?|sentences?|commas?|line)\b|\b(?:it|this|that|there|here|letter|text|title|heading|paragraph) (?:says|reads|said)\b.{1,120}\b(?:wrong|not|should|instead|but it['’]?s|must)\b|\bshould (?:be|say|read)\b.{1,60}\b(?:not|instead|and not)\b|\bit should (?:say|read)\b|\bspel(?:led|t|ling)\b.{1,60}\bnot\b|\bit(?: is|['’]s) (?!not\b)[^,?]{1,40} not [\w-]{1,20}[.!]?$|\b(?:is|are|was|be|it['’]s|says)\b[^,]{1,60}, (?:and )?not (?:the |on |at |in )?[\w-]{2,20}[.!]?$|\b(?:mark|select|highlight|underline)\b.{1,120}\b(?:from|until|till|to|through|words?|sentences?|paragraph)\b|\b(?:make|put|set)\b.{1,60}\b(?:bold|fat|italic|underlined?)\b/i,
  section: '# Changing words\nchange OLD => NEW   only those words in the text that has the cursor, checked; nothing behind => takes them out, +all takes every one. Do not write a text anew for a few words.\nmark WORDS ... WORDS   selects from the first words to the last, checked; then a key such as ctrl+b. No dragging over text. A date in a form’s box is no text: set it there.',
  ops: {
    mark: {
      hands: true,
      keys: true,
      parse(rest, unescapeText) {
        const m = /^\s*([^]+?)(?:\s*(?:\.\.\.|…)\s*([^]+?))?\s*$/.exec(rest);
        if (!m) throw new Error('mark needs the first words, ..., and the last ones');
        return { first: plain(m[1], unescapeText), last: m[2] ? plain(m[2], unescapeText) : '' };
      },
      describe: ({ first }) => `Marking “${first.replace(/\s+/g, ' ').slice(0, 30)}”`,
      async run(bob, { first, last }, { batch }) {
        await bob.landed();
        await mark(bob, first, last, { signal: batch.signal, notes: batch.notes });
      },
    },
    change: {
      hands: true,
      keys: true,
      parse(rest, unescapeText) {
        const all = /\s\+all\s*$/i.test(rest), m = /^\s*([^]+?)\s*=>\s*([^]*?)\s*$/.exec(rest.replace(/\s\+all\s*$/i, ''));
        if (!m) throw new Error('change needs the words that are there, =>, and the new ones');
        return { old: plain(m[1], unescapeText), text: m[2] ? plain(m[2], unescapeText) : '', every: all };
      },
      describe: ({ old }) => `Changing “${old.replace(/\s+/g, ' ').slice(0, 30)}”`,
      async run(bob, { old, text, every }, { batch, at }) {
        await bob.landed();
        await change(bob, old, text, { signal: batch.signal, notes: batch.notes, at, every });
      },
    },
  },
};
