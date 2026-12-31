'use strict';
// Beats among all that listens: a wish for music goes to the studio, a word about the beat just made too, and the rest stays where it was.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');

test('wishes for music, words about the beat, and what only sounds like it', async (t) => {
  const b = await everyone(t), { craft } = b.ctx.parts, begun = [], shelf = [];
  const matches = async (said) => { begun.length = 0; const { who, said: answer } = await b.route(said); return { studio: begun.length > 0, producer: who === 'producer', answer: answer || '' }; };
  const { wanted } = craft.craft; craft.craft.wanted = (text) => { const tool = wanted.call(craft.craft, text); if (tool?.key === 'music') begun.push(text); return tool; };
  for (const said of ['make me a trap beat', 'compose a sad piano piece', 'make a beat that fits vocals.wav', 'make some background music for my video']) assert.equal((await matches(said)).studio, true, said);
  for (const said of ['play some lo-fi', 'make the music louder', 'write a poem about music', 'what is a trap beat', 'beat him at chess']) { const r = await matches(said); assert.ok(!r.studio && !r.producer, said); }
  for (const said of ['what key is loop.wav in', 'explain song.mid']) assert.match((await matches(said)).answer, /can’t find/, said);
  assert.match((await matches('turn my humming into a song')).answer, /Which file/);
  assert.equal((await matches('what are the key points in meeting.mp3')).producer, false);

  craft.shelf.list = () => shelf; craft.shelf.get = () => shelf[0];
  assert.doesNotMatch((await matches('make the drums harder')).answer, /Night Drive/, 'nothing was made yet');
  shelf.push({ id: 'p1', tool: 'music', title: 'Night Drive', at: Date.now(), files: [], folder: '/nowhere', facts: {}, source: '{}' });
  for (const said of ['make the drums harder', 'without the melody', 'only the stems', 'transpose to A minor']) assert.match((await matches(said)).answer, /change “Night Drive”/, said);
  for (const said of ['put it into FL Studio', 'open the beat in Reaper']) assert.equal((await matches(said)).producer, true, said);
  for (const said of ['clean up the old versions of my beat', 'delete the earlier versions of Night Drive', 'remove the old stems of my song']) { const r = await matches(said); assert.ok(r.producer && /nothing to clean up/.test(r.answer), `${said}: ${r.answer}`); }
  for (const said of ['delete the old versions of my essay', 'delete my beat', 'clean up my desktop']) assert.equal((await matches(said)).producer, false, said);
  for (const said of ['turn it down', 'next', 'add milk to the list']) assert.doesNotMatch((await matches(said)).answer, /Night Drive/, said);
});
