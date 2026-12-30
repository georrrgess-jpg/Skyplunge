'use strict';
// What "the other one" means, and that "the speech" is open behind what is in front, goes to the model with the sentence, see ../sense/refs.js.
const { lineOf } = require('../sense/refs');

module.exports = ({ agent, input }) => {
  agent?.lore?.push(({ texts }) => {
    const text = texts.join(' ');
    return text ? lineOf(text, input.listWindows()) : '';
  });
};
