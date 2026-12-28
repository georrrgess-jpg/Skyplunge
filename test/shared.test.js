'use strict';
// "Turn off wifi and bluetooth", "open Excel, Word and Chrome": one verb for several things, and other everyday wordings that used to go to the model.
const test = require('node:test');
const assert = require('node:assert/strict');
const { shared, inOrder } = require('../src/main/talk/shared');
const { readings } = require('../src/main/plainer');
const { clicksOf } = require('../src/main/pace');
const { everyone } = require('./all-parts');

const NAMES = ['excel', 'word', 'chrome', 'spotify', 'discord', 'visual studio code', 'google drive', 'notepad'];
const named = (n) => NAMES.includes(n.toLowerCase());

test('one verb is given to each of the things', () => {
  assert.deepEqual(shared('turn off wifi and bluetooth', named), ['turn off wifi', 'turn off bluetooth']);
  assert.deepEqual(shared('turn the wifi and the bluetooth on', named), ['turn on wifi', 'turn on bluetooth']);
  assert.deepEqual(shared('close Spotify and Discord.', named), ['close Spotify', 'close Discord']);
  assert.deepEqual(shared('can you open Excel, Word and Chrome please', named), ['open Excel', 'open Word', 'open Chrome']);
  assert.deepEqual(shared('open excel word and chrome', named), ['open excel', 'open word', 'open chrome']);
  assert.deepEqual(shared('open visual studio code google drive and word', named), ['open visual studio code', 'open google drive', 'open word']);
});

test('what is one thing, or more than names, stays whole', () => {
  for (const s of ['open the bread and butter recipe', 'open word and write a letter', 'close the tab and open word', 'open chrome', 'turn off the lights and lock the door for the night when I leave', 'open word and excel for me and dana', 'open the terms and conditions', 'close everything and shut down', 'turn it off and on', 'open word and word', 'open word and that file', 'start excel and paste the numbers', 'turn on the news and weather channel for me at 6'])
    assert.equal(shared(s, named), null, s);
});

test('what cuts the way for the rest comes last, unless they said an order', () => {
  assert.deepEqual(inOrder(['turn off wifi', "what's the weather"], "turn off wifi and what's the weather"), ["what's the weather", 'turn off wifi']);
  assert.deepEqual(inOrder(['lock the pc', 'set a timer for 5 minutes'], 'lock the pc and set a timer for 5 minutes'), ['set a timer for 5 minutes', 'lock the pc']);
  assert.deepEqual(inOrder(['turn off wifi', "what's the weather"], "turn off wifi and then what's the weather"), ['turn off wifi', "what's the weather"]);
  assert.deepEqual(inOrder(['turn on dark mode', 'dim the screen'], 'x'), ['turn on dark mode', 'dim the screen']);
});

test('everyday wordings have a usual one', () => {
  const about = { named: (n) => named(n) || n === 'calculator', title: 'Quarterly report' }, reads = (s) => readings(s, about);
  for (const [s, want] of Object.entries({
    'shut down the calculator': 'close calculator', 'put spotify in the corner': 'put spotify in the top right corner', 'search my computer for the lease': 'search my files for the lease', 'look for the lease on my laptop': 'search my files for the lease',
    'new tab and search for train times': 'google train times', "I can't hear anything": 'why is there no sound', 'take a note that the bins go out on friday': 'make a note that the bins go out on friday', 'write this down: dentist on the 14th': 'make a sticky note that says dentist on the 14th',
    'add eggs and bread to the list': 'add eggs and bread to my list', 'set a time or for 5 minutes': 'set a timer for 5 minutes', 'kill the sound': 'mute', 'free up some space': "what's taking up space on my pc", 'my hard drive is almost full': "what's taking up space on my pc", 'remind me about this in an hour': 'remind me in an hour to look at “Quarterly report” again',
  })) assert.ok(reads(s).includes(want), `${s}: ${reads(s).join(' / ')}`);
  for (const [s, not] of Object.entries({
    'shut down the computer': /close/, 'shut down everything': /close/, 'put the logo in the corner': /top right/, 'search my computer science notes': /my files/, "I can't hear anything he says": /no sound/, 'write this down in the letter': /sticky/,
    'take a note that I need milk': /make a note that/, 'add this to the list': /to my list/, 'set a time for the meeting': /timer/, 'free up some space in my calendar': /taking up/, 'make some room for the title': /taking up/, 'my inbox is full': /taking up/, 'remind me about this': /look at/, 'open a new tab': /google/,
  })) assert.ok(!reads(s).some((r) => not.test(r)), `${s}: ${reads(s).join(' / ')}`);
  assert.ok(!readings('remind me about this in an hour', { ...about, title: '' }).some((r) => /look at/.test(r)), 'with nothing to name');
  assert.deepEqual([clicksOf('click ok'), clicksOf('press okay'), clicksOf('ok'), clicksOf('click it')], [['OK'], ['OK'], [], []]);
});

test('several in one sentence are done here, one after the other', async (t) => {
  const b = await everyone(t, { ctx: {} });
  for (const s of ['turn on dark mode and set a timer for 5 minutes', 'turn off wifi and bluetooth', 'empty the bin and clean up my downloads']) {
    const read = b.talk.reading(s);
    assert.equal(read.parts?.length, 2, `${s}: ${JSON.stringify(read)}`);
  }
  // A wish that takes a while, or whose result the next one is about, is not cut off from it.
  for (const s of ['zip these files and mail the zip to dana', 'empty the bin and write a letter to dana about it', 'shut down the computer and tell dana']) assert.ok(!b.talk.reading(s).parts, s);
});
