'use strict';
// Between the tools that make things: a sentence that one of them was built for goes to that one and to no other, and what the
// skills of before know stays with them. The sentences are those of each tool's own tests, read from there, so that a list
// that grows tomorrow is held against all the others as well.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Craft, TOOLS } = require('../src/main/craft');
const maker = require('./maker-wishes');

const split = (s) => s.trim().split(/[|\n]/).map((x) => x.trim()).filter(Boolean);
/** The sentences of a list in a test file, whether it is written as a text with a line for each or as an array. */
function sentences(file, name, lines = split) {
  const text = fs.readFileSync(path.join(__dirname, file), 'utf8'), from = new RegExp(`^ *const ${name} = `, 'm').exec(text);
  assert.ok(from, `${file} has no ${name}`);
  const rest = text.slice(from.index + from[0].length), [end] = /[^]*?(?:`\)?|\]\)?)(?=;\r?\n|\.(?:split|trim)\()/.exec(rest);
  const found = vm.runInNewContext(end, { list: split });
  return typeof found === 'string' ? lines(found) : [...found];
}
const of = (file, ...names) => names.flatMap((n) => sentences(file, n));

const FOR = {
  blender: of('blender-wish.test.js', 'YES'),
  music: of('music-wishes.test.js', 'YES'),
  picture: sentences('picture-wishes.test.js', 'YES', (s) => s.split('\n')).filter((s) => s && !s.endsWith('|no')), // “|no”: left to the model
  film: of('film-wishes.test.js', 'FILM', 'MORE_FILM'),
  motion: of('craft-motion.test.js', 'YES'),
  audio: of('film-wishes.test.js', 'AUDIO', 'MORE_AUDIO'),
  slides: of('slides-wishes.test.js', 'FOR_IT'),
  program: of('program-wishes.test.js', 'YES'),
  shape: maker.shape,
  circuit: maker.circuit,
  cards: of('craft-cards.test.js', 'FOR'),
  latex: of('craft-latex.test.js', 'yes'),
  document: ['make me an invoice for 6 hours of gardening', 'write a one page CV for a carpenter', 'make a newsletter for our club', 'create a handout about first aid', 'write a report on bees as a PDF', 'make a brochure for my dog hotel'],
  notebook: of('craft-notebook.test.js', 'yes'),
  photo: ['Brighten the photo cat.jpg in GIMP', 'crop my picture with gimp', 'Use GIMP to resize all pictures in my Trip folder', 'gimp: sharpen the last photo'],
};
const takers = (text) => [...TOOLS.values()].filter((t) => t.wants(text)).map((t) => t.key);

test('what one tool is for goes to it, and to no other', () => {
  const wrong = [];
  for (const [key, list] of Object.entries(FOR)) {
    assert.ok(TOOLS.has(key), key);
    for (const text of list) { const by = takers(text); if (by.join() !== key) wrong.push(`${key}: ${text} -> ${by.join(' and ') || 'nobody'}`); }
  }
  assert.deepEqual(wrong, []);
});

test('every tool is in the list above', () => {
  assert.deepEqual([...TOOLS.keys()].filter((k) => !FOR[k]), []);
});

test('what the skills of before know stays with them', () => {
  const { SAID } = require('./corpus/parts'), plain = (t) => t.replace(/^\[[^\]]*\]\s*/, ''), wrong = [];
  const everyday = ['everyday', 'tuned', 'held', 'fresh', 'traps'].flatMap((f) => { const x = require(`./corpus/${f}.json`), first = (v) => (typeof v === 'string' ? v : v[0]); return Array.isArray(x) ? x.map(first) : Object.values(x).flat().map(first); });
  for (const [who, list] of [...Object.entries(SAID).filter(([k]) => k !== 'craft'), ['everyday', everyday]]) {
    for (const text of list.map(plain)) { const by = takers(text); if (by.length) wrong.push(`${who}: ${text} -> ${by.join(' and ')}`); }
  }
  assert.ok(everyday.length > 500, String(everyday.length));
  assert.deepEqual(wrong, []);
});

module.exports = { takers, FOR };
