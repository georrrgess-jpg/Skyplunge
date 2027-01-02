'use strict';
// Short notes for wishes that his command list is silent about: what he cannot do and what there is instead (../sense/able.js),
// how their favourites are opened, and that what a person lists in one breath may need a way of its own for each part.
const { LIMITS } = require('../sense/able');

module.exports = {
  order: 63.6,
  notes: [
    ...LIMITS.map((l) => ({ key: l.key, asked: l.on, text: `${l.text}.` })),
    {
      key: 'favourites',
      asked: /\b(?:favou?rites|bookmarks|bookmarked)\b/i,
      text: 'Their favourites: in the browser `key ctrl+shift+o` shows them all with a box to search in. Open each that they want in a tab of its own (ctrl and click, or copy its address into `open`), never over a page that holds something half written. Is one not there, open the others and name the one that is missing; do not search the web for it unasked.',
    },
  ],
};
