'use strict';
// A skill that says nothing to what is only practice must not seem to have heard every part of a wish.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { heard } = require('../src/main/sense/covers');
const { meant } = require('../src/main/crew/phrases');

test('what a skill leaves out is noticed, whether it answers to practice or not', () => {
  const text = 'do the website table “Lamps” again every Monday at 9 and email it to Dana', takes = (t) => (/website table/.test(t) ? { run() {} } : null);
  for (const match of [(t, { practice }) => (practice ? null : takes(t)), takes]) assert.equal(heard({ match }, text, { spoken: true }, takes(text)), false);
  // The one that does answer to it is only ever asked like that, so that nothing it waits for is forgotten.
  const asked = [];
  heard({ match: (t, about) => (asked.push(!!about.practice), takes(t)) }, text, { spoken: true }, takes(text));
  assert.ok(asked.length && asked.every(Boolean));
});

test('the essay is the essay, and not the slides that were made of it', () => {
  const slides = { title: 'essay into slides', text: 'turn the essay into slides' }, essay = { title: 'Essay about foxes', text: 'Write an essay about foxes' };
  assert.equal(meant('essay', [slides, essay]), essay);
  assert.equal(meant('slides', [slides, essay]), slides);
  assert.equal(meant('essay', [slides]), slides);
});
