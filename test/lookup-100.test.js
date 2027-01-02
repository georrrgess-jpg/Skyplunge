'use strict';
// One plain thing to look up is a question: it goes to the small model, which may search, and not to the one with the picture
// of the screen. And "whether" is heard as the weather only where the weather can be meant.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { isQuestion } = require('../src/main/quick');
const { mend } = require('../src/main/heard');

test('"find out whether …" is the question behind it', () => {
  for (const s of ['Look up whether campfires are allowed at lakes in Sweden.', 'find out whether it’s legal to park on grass', 'Can you find out how long a passport takes to renew?', 'find out what time zone Nepal is in', 'Find out when the school holidays start', 'find out how to get rid of moths']) assert.ok(isQuestion(s), s);
  for (const s of ['find out if Anna has answered', 'find out which of these is cheapest', 'find out why my printer isn’t working', 'find out who sent this mail', 'find out what’s in the folder', 'find out when the train goes and book it', 'find my keys', 'find out more']) assert.ok(!isQuestion(s), s);
});

test('"whether campfires are allowed" says nothing about the weather', () => {
  const heard = (s) => mend(s, { names: [], knows: (t) => /\bweather\b/i.test(t) })?.text || s;
  for (const s of ['Look up whether campfires are allowed at lakes in Sweden', 'google whether dogs can eat plums', 'check whether we need a visa']) assert.equal(heard(s), s);
  for (const s of ['what’s the whether in London', 'how is the whether today', 'show me the whether']) assert.equal(heard(s), s.replace('whether', 'weather'));
});
