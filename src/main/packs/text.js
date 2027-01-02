'use strict';
// Lets the model change a selected text without reading and typing it. What is said about a
// selection by itself never gets here: ../text/lane.js handles that on the spot.
const pack = (module.exports = {
  reword: null, // (wish, { signal }) => what came of it, from ../parts/text
  adopt: null, // ({ text, win, … }): what was just written into a document, so that "simpler" is about it
  order: 66,
  // A level, a dialect or a number of versions may be about anything, so those count only beside a word for a text.
  when: /\b(?:re-?(?:word|write|phrase)|friendlier|more (?:formal|casual|polite)|grammar|spelling|typos?|translate|proof-?read|shorten|(?:selected|highlighted) (?:text|words?|part)|run-?ons?|(?:plain|simpler?|british|american|canadian|australian) (?:english|words)|(?:split|join|merge|combine|vary|reorder|shorter|longer) (?:\w+ ){0,3}sentences?)\b|^(?=.*\b(?:(?:this|my|the) text|sentences?|paragraphs?|wording|passage|(?:make|put|change|turn|use|get) (?:this|that|it))\b)(?=.*\b(?:grade \d+|\w+ grade|reading level|(?:british|american|canadian|australian|irish|indian|brazilian|austrian|swiss|mexican)|flows?|structure|(?:two|three|four|some|different|other) (?:versions|ways)|simpler|academic|expert)\b)/is,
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
