// What a change of mind in the middle of a sentence leaves, where the wrong reading would do the very opposite.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { wish } = require('../src/main/sense/wish');
const { outlineOf } = require('../src/main/sense/outline');

test('“to Jonas and Mira, no, just Mira”: Mira is what is left, and not what was taken back', () => {
  for (const [said, left] of [['email this to Jonas and Mira, no, just Mira', 'Mira'], ['send the report to Jonas and Mira, no, only Mira, and then print it', 'Mira'], ['make it red and bold, no, just bold, and save it', 'bold'], ['close Word and Excel, no wait, just Excel', 'Excel']]) {
    const w = wish(said);
    assert.deepEqual(w.off, [], said);
    assert.ok(w.parts.some((p) => p.text.endsWith(`or rather only ${left}`)), said);
    assert.doesNotMatch(outlineOf(said).text, /Taken back/);
  }
  assert.deepEqual(wish('set a timer for ten minutes, no, just five').parts.map((p) => p.text), ['set a timer for five minutes']);
});
