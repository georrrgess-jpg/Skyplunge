'use strict';
// A complaint about the PC with a question behind it gets the figures of this very PC, as the plain question does.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { understand } = require('../src/main/pc/phrases');
const { day } = require('./helpful-rig');

test('slow, loud or hot, however it is said, and nothing that is about something else', () => {
  for (const t of ['This thing’s so slow I could scream. Do I need a new one?', 'is it normal that my laptop is this loud?', 'My PC is getting really hot, should I worry?', 'why is the fan so loud', 'the fans are so noisy today',
    'My laptop takes forever to do anything. Is it time for a new laptop?', 'my computer sounds like a jet', 'This laptop has become so sluggish lately', 'my pc keeps freezing, is it dying?', 'The computer is crawling today']) assert.equal(understand(t)?.act, 'slow', t);
  for (const t of ['My old laptop is slow, write a mail to Ana about the plan', 'What laptop should I buy?', 'My laptop is loud', 'Chrome is so slow', 'my brother is slow', 'the music is too loud', 'make my pc faster', 'the coffee is hot', 'Write a story about why my laptop is so slow'])
    assert.notEqual(understand(t)?.act, 'slow', t);
});

test('the answer has the figures, and says whether it takes a new one', async (t) => {
  const b = await day(t), got = await b.tell('This thing’s so slow I could scream. Do I need a new one?');
  assert.match(got.said.join(' '), /\d+%.*without a new one|speaks for a new one/);
  assert.equal(got.asked.length, 0);
  assert.match((await b.tell('Is it normal that my laptop is this loud?')).said.join(' '), /\d+%.*fan/);
});
