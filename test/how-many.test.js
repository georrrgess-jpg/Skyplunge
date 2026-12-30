'use strict';
// "A presentation about volcanoes, 8 slides" is one presentation of that length, not one more with eight slides.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');

test('how many slides there should be is no second presentation', async (t) => {
  const b = await everyone(t, { real: true }), { talk } = b.ctx;
  const first = (said) => talk.skills.map((s) => { try { return s.match(said, {}); } catch { return null; } }).find(Boolean)?.by;
  for (const said of ['Make a presentation about volcanoes for my class, 8 slides', 'make a presentation about volcanoes, 8 slides, dark theme', 'Make a presentation about volcanoes for my class, 8 slides, with notes for five minutes']) {
    assert.equal(b.parts.crew.several(said), false, said);
    assert.equal(first(said), 'craft', said);
  }
  assert.equal(b.parts.crew.several('make a pitch deck for a bakery, and a poster'), true, 'two things stay two');
});
