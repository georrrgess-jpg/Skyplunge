'use strict';
// What Bob does by himself is found by everyday words, each example is understood, and the model is told of what a job may need.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const { ABILITIES } = require('../src/renderer/abilities.js');
const pack = require('../src/main/packs/abilities'), features = require('../src/main/packs/features');

let index;
test.before(async () => {
  const { commandIndex } = await import('../src/renderer/home/start-commands.js'), { COMMANDS } = await import('../src/renderer/palette.js');
  index = commandIndex([...new Set(COMMANDS.map((c) => c.page).filter(Boolean))]);
});

test('forty everyday words all find something, and the right thing first', () => {
  for (const [q, want] of [
    ['alarm', /alarm/i], ['shopping list', /shopping/i], ['birthday', /birthday/i], ['translate', /translate/i], ['recipe', /dinner/i], ['password', /./], ['scan', /./], ['screenshot', /screenshot/i], ['habit', /habit/i],
    ['music', /music/i], ['dictate', /dictate/i], ['zip', /zip/i], ['invoice', /./], ['meeting', /meeting/i], ['email', /email/i], ['volume', /volume/i], ['bluetooth', /bluetooth/i], ['stopwatch', /stopwatch/i], ['duplicate files', /duplicate/i],
    ['spotify', /music/i], ['currency', /money/i], ['tip', /tip/i], ['homework', /./], ['resume', /resume/i], ['slides', /presentation/i], ['budget', /./], ['wifi', /wi-fi/i], ['remind', /remind/i], ['photo of my dog', /photos/i], ['sign a document', /./],
    ['video subtitles', /subtitles/i], ['undo', /undo/i], ['clean up', /./], ['appointment', /calendar/i], ['essay', /essay/i], ['grocery', /./], ['logo', /draw/i], ['3d print', /3d/i], ['podcast', /music/i], ['headphones', /./],
    // and some that nobody had thought of while the list was written
    ['earbuds', /sound/i], ['dentist', /calendar/i], ['cv', /resume/i], ['usb', /usb/i], ['powerpoint', /presentation/i], ['printer', /print/i], ['celsius', /units/i], ['captions', /./], ['anniversary', /birthday/i], ['exam', /./],
  ]) assert.match(index.find(q)[0]?.text || '', want, q);
});

test('each entry is a whole one, and nothing is started by picking it', () => {
  const names = new Set();
  for (const a of ABILITIES) {
    assert.ok(a.text && a.words && a.example && !names.has(a.text), a.text);
    names.add(a.text);
    assert.ok(a.fill ? a.fill.endsWith(' ') : a.say && a.review, `${a.text}: begun, or to be looked over`);
    assert.ok(!a.on || pack.fitting(a.example).some((x) => x.text === a.text), `${a.text}: its own example is among what the model is told`);
  }
});

test('the examples are understood on this PC, but for those that are a job', async (t) => {
  const { one } = require('./menial-bench');
  for (const a of ABILITIES.filter((x) => !x.job && !x.page)) assert.equal((await one(t, a.example)).calls, 0, a.example);
});

test('the model is told of one to three things, only where the words are said', () => {
  for (const s of ['keep score for ping pong between the two of us, first to eleven', 'I need to be quizzed for my biology exam', 'make the audio come out of the tv']) {
    assert.ok(pack.when.test(s), s);
    assert.ok(pack.section.length < 620, `${pack.section.length} characters`);
    assert.match(pack.section, /bob say "/);
  }
  for (const s of ['open the settings of Chrome', 'write a mail to Ana about the plan', 'what does this error mean', 'make this table blue', 'find a cheap flight to Rome', 'a long page '.repeat(80) + 'exam', 'examine this', 'the score of the film'])
    assert.ok(!pack.when.test(s), s);
});

test('bob say: done by his own tool, once, and nothing that only the user may ask for', async (t) => {
  const b = await everyone(t, { bare: true }), lists = () => b.ctx.parts.widgets.inside.store.items;
  const { parse } = features.ops.bob;
  assert.deepEqual(parse('say "Keep score for Ana and Luis"'), { say: 'Keep score for Ana and Luis' });
  assert.match(await features.say('Keep score for Ana and Luis'), /says: “Keeping score for Ana and Luis/);
  assert.ok(lists().some((w) => w.kind === 'counter'));
  await assert.rejects(features.say('keep score for Ana and Luis'), /tried already/);
  for (const s of ['delete my study guide', 'make a study guide and send it to Ana', 'open the bank page', 'forget the score, points for Ana']) await assert.rejects(features.say(s), /never deletes/, s);
  assert.deepEqual(parse('open study'), { page: 'study' }, 'the pages are as before');
});
