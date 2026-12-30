'use strict';
// One thing that one tool makes stays one job, however often its wish says "and": two jobs cost twice, and a question to the model on top.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const planner = require('../src/main/crew/plan');
const { made } = require('../src/main/crew/made');
const { Craft } = require('../src/main/craft');

const craft = new Craft();
const kinds = (t) => {
  planner.maker = { tools: () => [...craft.tools.values()], wanted: (x) => craft.wanted(x)?.key || '', part: (x) => craft.part(x)?.key || '', name: (k) => k, makes: () => '' };
  try { const r = made(t); return r && r.parts.map((p) => p.kind).join(' + '); } finally { planner.maker = null; }
};

test('what the tool does on the way is no job of its own', () => {
  for (const [said, kind] of [
    ['analyze sales_2024.xlsx and tell me what stands out', 'craft:notebook'], ['read chapter 3 of bio.pdf and make Anki cards', 'craft:cards'],
    ['make 15 basic and 10 cloze Anki cards on glycolysis', 'craft:cards'], ['make 5 red and 3 blue boxes in blender', 'craft:blender'],
  ]) assert.equal(kinds(said), kind, said);
});

test('two things are two jobs all the same', () => {
  assert.equal(kinds('make a poster and a beat'), 'craft:picture + craft:music');
  assert.match(kinds('build a fox in blender and write an essay on foxes'), /^craft:blender \+ think$/);
  assert.match(kinds('compare three phones and make a poster about the winner'), / \+ /);
  assert.match(kinds('make a beat and remind me to call Sam'), / \+ /);
});
