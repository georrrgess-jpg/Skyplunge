'use strict';
// The commands of the packs together: each name has one meaning, and what the model reads about them is what they understand.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PACKS, OPS } = require('../src/main/ops');
const { parseLine } = require('../src/main/parser');
const { INSTRUCTIONS, NOTES } = require('../src/main/prompt');

test('no command name stands in two packs, and none is one of the parser’s own', () => {
  const where = new Map();
  for (const p of PACKS) for (const name of Object.keys(p.ops || {})) where.set(name, [...(where.get(name) || []), p.name]);
  assert.deepEqual([...where].filter(([, packs]) => packs.length > 1), []);
  assert.equal(OPS.size, where.size);
  // Those are read by the parser itself, so a pack would never get them.
  for (const [name, op] of OPS) {
    const { parse } = op;
    let asked = false;
    op.parse = () => ((asked = true), {});
    try { parseLine(`${name} something`); } catch {} finally { op.parse = parse; }
    assert.ok(asked, name);
  }
});

test('no pack says when its lines go along without having any that wait for it', () => {
  assert.deepEqual(PACKS.filter((p) => p.when && !p.section).map((p) => p.name), []);
});

test('windows are arranged and what Bob has made is placed, each just as the model is told', () => {
  const text = (name) => NOTES.find((n) => n.key === name).text;
  const lines = (name, op) => text(name).split('\n').filter((l) => l.startsWith(`${op} `)).map((l) => l.split(/ {2,}/)[0]);
  const windows = lines('desk.js', 'arrange'), own = lines('arrange.js', 'place');
  assert.ok(windows.length >= 5 && own.length >= 2);
  for (const l of windows) assert.ok(parseLine(l).how, l);
  for (const l of own) assert.ok(parseLine(l).items.length, l);
  assert.doesNotMatch(text('arrange.js'), /^arrange |: arrange /m);
  assert.doesNotMatch(INSTRUCTIONS, /\barrange [A-Za-z ]+: /);
  assert.deepEqual(parseLine('place explanation: left, 45%'), { op: 'place', name: 'explanation', items: ['left', '45%'] });
  assert.equal(parseLine('arrange Excel | right half, main').how, 'put');
  assert.throws(() => parseLine('arrange explanation: left, 45%'), /place NAME: left/, 'the one for the other says so');
});
