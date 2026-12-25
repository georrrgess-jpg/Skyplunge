'use strict';
// How rows move: what is new comes in, what has its place elsewhere slides there, and what is only drawn again stays.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

Object.assign(globalThis, { innerHeight: 800, getComputedStyle: () => ({ opacity: '1' }) });
const load = (f) => import(pathToFileURL(path.join(__dirname, '../src/renderer', f)).href);
/** An element of so many pixels in a box where one stands below the other. */
const thing = (box, height = 40) => {
  const el = { moves: [], getBoundingClientRect: () => ({ left: 0, top: box.children.slice(0, box.children.indexOf(el)).reduce((n, k) => n + k.height, 0) }), height };
  el.animate = (frames) => (el.moves.push(frames[0]), { finished: Promise.resolve(), cancel() {} });
  return el;
};

test('a row that is new comes in, one below it slides, and one that is only drawn again stays where it is', async () => {
  const { glide } = await load('motion.js'), box = { children: [], animate() {} };
  const a = thing(box), b = thing(box), c = thing(box);
  box.children = [a, b];
  glide(box, () => (box.children = [a, c, b]));
  assert.deepEqual([a.moves.length, c.moves[0].opacity, b.moves[0].transform], [0, 0, 'translate(0px, -40px)']);
  const taller = thing(box, 140);
  b.moves.length = 0;
  glide(box, () => (box.children = [taller, c, b]), new Map([[taller, a], [c, c], [b, b]]));
  assert.deepEqual([taller.moves.length, b.moves[0].transform], [0, 'translate(0px, -100px)']);
});
