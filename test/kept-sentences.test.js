'use strict';
// Old sentences go where they went before Bob could make things himself. Each of these once went to a new tool, which took it
// in garbled words or only half of it. What the new tools are for stands beside them and has to stay theirs.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { hear } = require('./meaning-bench');
const { loses } = require('./all-parts') && require('../src/main/sense/kept');

const goes = async (say, windows) => { const r = await hear({ say, windows }); return { ...r, model: r.handed.filter((h) => h.to === 'model').map((h) => h.text).join(), all: r.handed.map((h) => h.text).join(' ') }; };

const HIS = [
  ['make a powerpoint, well, a word thing I mean, one page, about our holiday rules, plain, no logo'],
  ['make a kahoot, no what\'s it called, a quizlet set from my Spanish list and share it with Lena and Paul'],
  ['record enable the midi track, count me in with one bar, better two, and as soon as I\'ve stopped playing quantize it to sixteenths', ['Track 4 - Ableton Live 12']],
  ['yo I need a drill beat, one forty, keep it to eight bars for now, then loop it, and name the project night bus or something so I find it again', ['Untitled - FL Studio']],
  ['fade out the music at the end, brighten the forest clip, scrap the intro, no wait, don\'t scrap it, just shorten it to five seconds', ['Bike trip - Premiere Pro']],
];
for (const [say, windows] of HIS) test(`goes to the model in their own words: ${say.slice(0, 60)}`, async () => assert.equal((await goes(say, windows)).model, say));

const WHOLE = [
  ['put the jingle in front, fade it under my voice for four seconds at most, and add the length of the episode to the show notes', ['Podcast ep 12 - Audacity']],
  ['get the hum out of this recording first, then cut the silences, and in the end bring it all to the same loudness', ['interview_raw.wav - Audacity']],
  ['grade all the clips so they match the first one, apart from the night shots', ['skate_edit.prproj - Adobe Premiere Pro']],
  ['Google? No, Bing.'],
  ['find papers on microplastics in freshwater fish since twenty eighteen, let\'s say since twenty twenty, reviews only, five is plenty'],
  ['add a Redis to this compose file, bring the whole lot up, and jot down in the read me how to start it, because Tomasz asks me every single week', ['docker-compose.yml - shop - Visual Studio Code']],
  ['fill this form in from my CV, leave the salary bit blank and don\'t sign it, I\'ll do that myself', ['Application form.pdf - Adobe Acrobat Reader']],
  ['add ten to every region, update the total, and save only when the total is right', ['Regions.xlsx - Excel']],
  ['make a little low poly island in Blender with a lighthouse and give it warm evening light', ['(Unsaved) - Blender']],
];
for (const [say, windows] of WHOLE) test(`is for somebody who hears all of it: ${say.slice(0, 60)}`, async () => {
  const { model, all } = await goes(say, windows);
  assert.ok(model || all.includes(say)); // the model, or the one who makes it on a computer that has Blender: with every word
});

test('what is made is made from their own words, and a limit is never taken for a change of mind', async () => {
  const r = await goes('make a python script that renames all the photos in my downloads by date, year first, hmm no, day first, then month, then year');
  assert.match(r.all, /year first.*day first|day first/);
  assert.equal(loses('switch the lights off, no music', 'switch the music'), true);
  assert.equal(loses('an alarm for 7, wait, no, 7:30', 'an alarm for 7:30'), false);
});

test('the new wishes still reach their tools', async () => {
  for (const say of ['make a powerpoint about our q3 results', 'make me a chill lo-fi loop', 'design me a phone stand I can print']) assert.ok((await goes(say)).handed.some((h) => h.to === 'beside'), say);
});

test('"show me" about what was said before is still asked back, without the model', async () => {
  for (const say of ['words aren\'t doing it for me, show me', 'okay but what does that actually look like when it happens']) assert.equal((await goes(say)).model, '', say);
});
