'use strict';
// What people say in the middle of his work, from the examination of Bob 10: a reason after an order, two jobs with much the same
// name, a question that is a wish, a document of their own in front, and a child that has just fallen asleep.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { midway } = require('./midway-rig');
const { plainOrder, andAnew } = require('../src/main/crew/order');
const { quieting } = require('../src/main/talk/quiet');

const LOGO = ['craft:picture', 'Make a logo for a football club', 'Logo for a football club'], ESSAY = ['think', 'Write an essay about owls', 'Essay about owls'], POEM = ['think', 'Write a poem about rain', 'Poem about rain'];
const ROME = ['web', 'Research cheap flights to Rome', 'Cheap flights to Rome'], FOOD = ['craft:slides', 'Make slides about healthy food', 'Slides about healthy food'], REPORT = ['craft:document', 'Write a report about the bike market in Word', 'Report about the bike market'];
const CLASS = ['craft:slides', 'Make slides about planets for class 5', 'Planets for class 5'], PARENTS = ['craft:slides', 'Make slides about planets for the parents', 'Planets for the parents'];
const JAZZ = ['craft:music', 'Compose a jazz piece for piano', 'Jazz piece for piano'], FILM = ['craft:music', 'Compose background music for a holiday film', 'Background music for a holiday film'];

test('an order about a job is taken from its reason, and nothing else is', () => {
  for (const [t, want] of [['Forget the logo, the club has one already', /^forget the logo$/i], ['I need the essay before two, do that first', /^do the essay first$/i], ['Stop everything you’re working on', /^stop everything$/], ['stop with what you have going', /^stop everything$/], ['Could you maybe use drawings from now on instead of photos?', /^use drawings instead of photos$/],
    ['Can the music be a bit faster?', /^make the music a bit faster$/]]) assert.match(plainOrder(t), want, t);
  for (const t of ['Forget the logo', 'open Word', 'Can the file be opened?', 'Stop the music and open Word', 'What is a logo?', 'make the title blue', 'Stop with what you have', 'stop with what you’ve got now']) assert.equal(plainOrder(t), '', t);
  assert.deepEqual(andAnew('Forget the logo and make a poster of a lion instead'), ['Forget the logo', 'make a poster of a lion']);
  for (const t of ['Forget it and make a poster', 'Forget the logo and the poster', 'make a logo and write a poem']) assert.equal(andAnew(t), null, t);
});

test('a reason does not keep a job from being dropped, paused or put first', async (t) => {
  const b = await midway(t, [LOGO, ESSAY, POEM, ROME]);
  assert.deepEqual((await b.say('Hold the flights, we may not go at all')).did, ['pause Cheap flights to Rome']);
  assert.match((await b.say('The poem is urgent, please do that first')).did.join(), /^first Poem about rain/);
  assert.deepEqual((await b.say('Cancel the logo, the club has one already')).did, ['drop Logo for a football club']);
  assert.deepEqual((await b.say('Scrap the essay. It’s too late now.')).did, ['drop Essay about owls']);
  const r = await b.say('Cancel everything you’re doing, I have to shut the laptop');
  assert.deepEqual(r.left, []);
});

test('of two jobs with much the same name he asks, unless a word tells them apart', async (t) => {
  const b = await midway(t, [CLASS, PARENTS]);
  for (const s of ['Drop the planets slides', 'Make the slides blue']) { const r = await b.say(s); assert.deepEqual(r.did, [], s); assert.match(r.said, /^Which one/, s); }
  assert.match((await b.say('Make the planets for class 5 blue')).did.join(), /^change Planets for class 5/);
  assert.deepEqual((await b.say('Drop the slides for the parents')).did, ['drop Planets for the parents']);
  const two = await midway(t, [JAZZ, FILM]);
  assert.match((await two.say('Can the music be a bit faster?')).said, /^Which one/);
  assert.match((await two.say('Can the jazz piece be a bit faster?')).did.join(), /^change Jazz piece/);
});

test('a wish put as a question, and one that names no job, go to the only one there is', async (t) => {
  const b = await midway(t, [FOOD]);
  for (const s of ['Could you maybe use drawings from now on instead of photos?', 'Use drawings instead of photos', 'Could the slides have drawings instead of photos?']) assert.match((await b.say(s)).did.join(), /^change Slides about healthy food/, s);
});

test('with their own document in front, its last paragraph is meant and not that of his report', async (t) => {
  for (const window of ['minutes.docx - Word', 'minutes - Google Docs - Google Chrome']) {
    const b = await midway(t, [REPORT], { window });
    assert.match((await b.say('Make the report shorter')).did.join(), /^change Report about the bike market/);
    for (const s of ['Delete the last paragraph.', 'Make the title bigger.', 'Make it shorter.']) {
      const own = await midway(t, [REPORT], { window });
      assert.deepEqual((await own.say(s)).did.filter((d) => d.startsWith('change')), [], `${window}: ${s}`);
    }
  }
  const mail = await midway(t, [REPORT]);
  assert.match((await mail.say('Delete the last paragraph.')).did.join(), /^change Report about the bike market/);
});

test('quiet for a child does not throw his work away, and what is over is only shown then', async (t) => {
  for (const s of ['Shh, the baby’s asleep', 'not so loud', 'keep your voice down please', 'be quiet, my son is sleeping', 'whisper please', 'a bit less loud, the baby is asleep']) assert.ok(quieting(s)?.softer, s);
  for (const s of ['stop', 'stop everything', 'be quiet and open Word', 'mute the sound', 'is the baby asleep?', 'less loud please']) assert.equal(quieting(s), null, s);
  const b = await midway(t, [ESSAY, LOGO]);
  for (const s of ['Be quiet, the baby is asleep.', 'Shh.', 'Keep your voice down please, my kids are asleep']) {
    const r = await b.say(s);
    assert.equal(r.left.length, 2, s);
    assert.ok(!r.said || r.voice === '', `${s}: ${r.said}`);
  }
  assert.ok(b.talk.softUntil > Date.now() + 3600e3);
  const loud = await b.say('Speak up a bit');
  assert.match(loud.said, /./);
  assert.ok(!(b.talk.softUntil > Date.now()));
  assert.deepEqual((await b.say('Stop everything')).left, []);
});

test('“stop with what you have” wants to see that, and “stop what you’re doing” ends all of it', () => {
  const { plainOrder } = require('../src/main/crew/order');
  for (const say of ['stop with what you have', 'stop with what you’ve got so far', 'stop with everything you have']) assert.notEqual(plainOrder(say), 'stop everything', say);
  for (const say of ['stop what you’re doing', 'stop with all of it', 'cancel everything you’re working on']) assert.equal(plainOrder(say), 'stop everything', say);
});
