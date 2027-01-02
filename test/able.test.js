'use strict';
// What he can do is said truly and at once, what he cannot is known to whoever answers, and each part of a wish brings its own commands.
const test = require('node:test'), assert = require('node:assert/strict');
const { day } = require('./helpful-rig');
const { asksAbout, whatWith, kindsOf, limitsFor, KINDS } = require('../src/main/sense/able');
const { notesFor } = require('../src/main/prompt');
const { afterMidnight, twoDays, aboutDay, spanOf } = require('../src/main/crew/day');

const keys = (text) => notesFor({ text }).map((n) => n.key);

test('"what can you do with these?" is told apart from other questions', () => {
  for (const [s, points, kind] of [['What can you do with these?', true, undefined], ['what could you do with those photos', true, 'picture'], ['So what can you do with pdfs?', false, 'pdf'], ['What are my options with the selected spreadsheets?', true, 'sheet'], ['what can I do with heic files', false, 'raw']]) {
    const a = asksAbout(s);
    assert.ok(a, s);
    assert.equal(a.points, points, s);
    assert.equal(a.kind?.key, kind, s);
  }
  for (const s of ['what can you do with this recipe idea', 'what can I do with leftover rice', 'what do you do for a living', 'what can you do', 'do something with these', 'what did you do with the files']) assert.equal(asksAbout(s)?.kind || null, null, s);
});

test('what he says fits the number and the kind, and one thing is offered', () => {
  const heic = whatWith(null, ['a.heic', 'b.HEIC', 'c.heic']);
  assert.match(heic.answer, /^Those are three photos/);
  assert.equal(heic.request, 'convert these pictures to jpg');
  const one = whatWith(null, ['C:\\x\\plan.pdf']);
  assert.match(one.answer, /^That is a PDF\. I can sum it up/);
  assert.ok(!/join|them/.test(one.answer), one.answer);
  assert.match(whatWith(null, ['a.pdf', 'b.docx']).answer, /two files of different kinds/);
  assert.equal(kindsOf(['a.pdf', 'b.pdf', 'c.zip'])[0].count, 2);
  for (const k of KINDS) for (const n of [1, 3]) { const [q, r] = k.offer(n); assert.ok(/\?/.test(q) && r.length > 5, k.key); }
});

test('the selected files are looked at, the answer is his own, and "the first thing you said" does it', async (t) => {
  const b = await day(t, { bare: true });
  b.input.windows = [{ id: 10, title: 'Pictures - File Explorer', exe: 'explorer', front: true }];
  const { found } = b.ctx.parts.toolkit.inside, rows = [{ id: '10', name: 'Pictures', folder: '/p', files: ['/p/1.heic', '/p/2.heic'] }];
  Object.defineProperty(found, 'explorer', { value: async () => rows });
  const r = await b.tell('What can you do with those?');
  assert.equal(r.asked.length, 0);
  assert.match(r.said.join(' '), /two photos.*JPG.*Shall I make JPG copies/);
  const { submit } = b.talk, seen = [];
  const at = b.talk.skillsFor.bind(b.talk);
  b.talk.skillsFor = function (text, ...a) { seen.push(text); return at(text, ...a); };
  await b.tell('Good, do the first thing you said, but don’t lose the originals.');
  assert.ok(seen.includes('convert these pictures to jpg'), seen.join(' | '));
  assert.ok(submit);
  // For a model the names go along, once "these" is said.
  await b.tell('Give these names that say who is in them');
  const m = b.asked.at(-1);
  assert.match(m.all, /Selected in File Explorer.*“1\.heic”, “2\.heic”/);
});

test('what he cannot do is told with a wish for it, and only then', () => {
  for (const s of ['Record me for thirty seconds and call it riff two', 'make a voice memo', 'can you record the lecture']) assert.deepEqual(limitsFor(s).map((l) => l.key), ['no-recorder'], s);
  for (const s of ['Give me an A, 442 hertz, for ten seconds.', 'play a steady tone']) assert.deepEqual(limitsFor(s).map((l) => l.key), ['no-tone'], s);
  for (const s of ['what is the world record', 'record my steps as a tutorial', 'record my hours in the sheet', 'give me a break', 'give me an answer', 'a tone of voice that is friendly']) assert.deepEqual(limitsFor(s), [], s);
});

test('each part of a long wish brings what it needs', () => {
  const has = (s, ...want) => { const k = keys(s); for (const w of want) assert.ok(k.includes(w), `${s}: ${w} in ${k}`); };
  has('Throw away the old CV, I only need the newer one.', 'disk.js');
  has('Please get rid of those files and stop the music.', 'disk.js', 'abilities.js');
  has('Play something calm while I read, twenty minutes, then switch it off by itself.', 'abilities.js');
  has('Mute the game but I still have to hear the others.', 'abilities.js');
  has('Open the weather and the train times, both are in my favourites', 'favourites');
  has('Stop the music, record me for thirty seconds and play it back', 'no-recorder');
  for (const s of ['What is the capital of Peru?', 'get rid of the stain on my shirt', 'make this table blue', 'put the title in bold']) assert.ok(!keys(s).some((k) => ['disk.js', 'abilities.js', 'favourites'].includes(k)), s);
});

test('what stands in the calendar goes along when it is to be moved or is off', () => {
  for (const s of ['Move the Friday thing to Monday and start a stopwatch', 'The party is off.', 'cancel my lesson on Thursday', 'The meeting got postponed']) assert.ok(aboutDay(s), s);
  for (const s of ['move the window to the left', 'cancel that', 'the light is off', 'push the button']) assert.ok(!aboutDay(s), s);
  assert.ok(spanOf('the party is off').days >= 7);
});

test('twenty past midnight, "tomorrow" is asked about here and explained to a model', () => {
  const night = new Date(2027, 2, 12, 0, 20), noon = new Date(2027, 2, 12, 12, 0);
  assert.match(afterMidnight('Tomorrow I have the interview at eleven', night), /Friday, March 12.*Saturday, March 13/);
  assert.equal(afterMidnight('Tomorrow I have the interview', noon), '');
  assert.deepEqual(twoDays('Wake me tomorrow at 8', night).map((x) => x.text), ['Wake me today at 8', 'Wake me Saturday at 8']);
  assert.deepEqual(twoDays('remind me tomorrow evening to water the plants', night).map((x) => x.text), ['remind me this evening to water the plants', 'remind me Saturday evening to water the plants']);
  for (const s of ['What is on tomorrow?', 'Wake me on Saturday at 8', 'remind me the day after tomorrow at 8']) assert.equal(twoDays(s, night), null, s);
  assert.equal(twoDays('Wake me tomorrow at 8', noon), null);
});

test('of two alarms with one name the time says which', async (t) => {
  const lines = ['task tomorrow 6:30 | Alarm at 7:00\n', 'done Changed.\n'];
  const b = await day(t, { bare: true, answers: [{ aside: false, get reply() { return lines.shift() || 'done ok\n'; } }] });
  await b.tell('set an alarm for 7 am tomorrow');
  await b.tell('set an alarm for 9 am tomorrow');
  const times = () => b.list.open().filter((x) => x.title === 'Alarm').map((x) => x.when.times[0]).sort((p, q) => p - q);
  assert.deepEqual(times(), [420, 540]);
  const r = await b.tell('Make the seven o’clock alarm a bit earlier, half an hour or so, as I have to shower first.');
  assert.match(r.asked[0].all, /put the time behind the TITLE/);
  assert.deepEqual(times(), [390, 540]);
  const asked = b.asked.length;
  await b.tell('Make the nine o’clock alarm eight thirty instead and remind me to take the blue folder when it rings.');
  assert.deepEqual([times(), b.asked.length], [[390, 510], asked], 'with an hour that is named it needs no model');
  assert.deepEqual(b.list.open().find((x) => /folder/.test(x.title)).when.times, [510]);
});
