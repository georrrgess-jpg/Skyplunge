'use strict';
// What "the other one" means goes to the model with the sentence, see ../sense/refs.js.
const { lineOf } = require('../sense/refs');

module.exports = ({ agent, input }) => {
  agent?.lore?.push(({ texts }) => {
    const text = texts.join(' ');
    return /\bother\b/i.test(text) ? lineOf(text, input.listWindows()) : '';
  });
};
