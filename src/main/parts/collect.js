'use strict';
// Keeps the wishes that wait for their "go", see ../talk/collect.js. Nothing of it is saved: closing Bob ends the waiting.
const { Collect } = require('../talk/collect');
const { isQuestion } = require('../quick');

module.exports = (ctx) => {
  const { talk } = ctx;
  const collect = new Collect({ asks: (text) => /^(?:what|who|when|where|why|how|which|is|are|does|did)\b/i.test(text) && (/\?\s*$/.test(text) || isQuestion(text)) });
  talk.collects = (text) => collect.hear(text);
  Object.defineProperty(talk, 'collecting', { configurable: true, get: () => collect.on });
  talk.on?.('stopped', () => collect.drop());
  return { collect };
};
