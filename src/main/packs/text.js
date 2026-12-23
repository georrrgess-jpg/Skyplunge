'use strict';
// Lets the model change a selected text without reading and typing it. What is said about a
// selection by itself never gets here: ../text/lane.js handles that on the spot.
const pack = (module.exports = {
  reword: null, // (wish, { signal }) => what came of it, from ../parts/text
  order: 66,
  when: /\b(?:re-?(?:word|write|phrase)|friendlier|more (?:formal|casual|polite)|grammar|spelling|typos?|translate|proof-?read|shorten|(?:selected|highlighted) (?:text|words?|part))\b/i,
  section: '`reword WISH` rewrites the text that is selected, unread and in place: `reword friendlier`, `reword in Spanish`.',
  ops: {
    reword: {
      parse: (rest) => {
        const wish = rest.trim();
        if (!wish) throw new Error('reword needs to know how: reword friendlier');
        return { wish: wish.slice(0, 400) };
      },
      describe: ({ wish }) => `Rewriting it: ${wish.length > 40 ? `${wish.slice(0, 39)}…` : wish}`,
      run: async (agent, { wish }, { batch, signal }) => {
        if (!pack.reword) throw new Error('that is not possible here');
        batch.notes.push(await pack.reword(wish, { signal }));
        batch.touched = true;
      },
    },
  },
});
