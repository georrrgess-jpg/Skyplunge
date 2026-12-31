'use strict';
// Ordinary sentences that were written down rightly are not "put right": what somebody wrote does not become what they read.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { someone } = require('./a-turn');

const DO = ['open', 'delete', 'show me', 'find', 'copy', 'search for', 'read'];
const WHAT = ['the paragraph I wrote', 'the bear picture', 'the mail from Ben', 'the invoice we sent', 'the tax form', 'the right column', 'the red dress', 'the sale numbers', 'the second week', 'the plane tickets', 'the video of the race', 'the wine list', 'the note for Kate',
  'the word document about leeks', 'the letter to the council', 'the song by Cher', 'the desert recipe', 'the sheet with the hours', 'the file called sweet', 'the thing I was reading', 'the photo of the whale', 'the piece about Rome', 'the part about the war', 'the link Neil sent',
  'the slack in the schedule', 'the steam engine article', 'the note on the paint', 'the car we sold', 'the shelf I built', 'the picture she drew', 'the book I lent him', 'the song they sang', 'the poem he has written', 'the money we spent'];

test('what is right stays as it is', async (t) => {
  const { b } = await someone(t), changed = [];
  for (const v of DO) for (const o of WHAT) { const s = `${v} ${o}`, { text } = b.talk.heardAs(s); if (text !== s) changed.push(`${s} -> ${text}`); }
  for (const s of ['delete the last sentence I wrote', 'summarise what I wrote yesterday', 'where is the letter I sold the car with', 'make the thing I drew bigger']) if (b.talk.heardAs(s).text !== s) changed.push(s);
  assert.deepEqual(changed, []);
});

test('and what sounds wrong is still put right', async (t) => {
  const { b } = await someone(t);
  for (const [was, is] of [['opener edge', /open/i], ['tern the sound off', /turn/i]]) assert.match(b.talk.heardAs(was).text, is, was);
});
